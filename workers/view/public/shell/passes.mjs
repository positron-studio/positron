// demo/shell/passes.mjs: GPU passes, one shader each, for the video nodes in nodes.mjs (trace, feedback, yoke, tape,
// weak). A video port is a texture; a page builds the passes it needs on one WebGL2 canvas and runs them in its own
// order each frame. After the Video Research Unit's modules and weak.c, written from their documented behaviour
// (plans/plan-vru-browser.md). No DOM beyond the canvas it is given.

const FULL = `#version 300 es
in vec2 a; out vec2 uv; void main() { uv = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

/** The runtime: a WebGL2 context on `canvas`, render targets, and the passes. Null when there is no WebGL2. */
export function createPasses(canvas, { log = () => {} } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  const float = !!gl.getExtension('EXT_color_buffer_float');

  function program(vs, fs, attrs = { a: 0 }) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) log(gl.getShaderInfoLog(sh), 'warn');
      gl.attachShader(p, sh);
    }
    for (const [n, i] of Object.entries(attrs)) gl.bindAttribLocation(p, i, n);
    gl.linkProgram(p);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const fullVao = gl.createVertexArray(); gl.bindVertexArray(fullVao);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const params = (tx, filter, wrap = gl.CLAMP_TO_EDGE) => {
    gl.bindTexture(gl.TEXTURE_2D, tx);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  /** A texture and its framebuffer. `hdr` asks for half float where the GPU can draw into it; `mips` for a mip chain. */
  function target(w, h, { hdr = false, mips = false } = {}) {
    const tx = gl.createTexture(); params(tx, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (hdr && float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tx, fb, w, h, mips, free() { gl.deleteTexture(tx); gl.deleteFramebuffer(fb); } };
  }
  /** Bind `out` (or the screen when null) and its viewport. */
  function into(out) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height);
  }
  function bindTex(unit, tx, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(loc, unit); }
  function full() { gl.bindVertexArray(fullVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); }
  /** A 1 x n float texture of samples, nearest, rewritten each frame. */
  function sampleTex(n) {
    const tx = gl.createTexture(); params(tx, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, n, 1, 0, gl.RED, gl.FLOAT, null);
    return { tx, n, write(a) { gl.bindTexture(gl.TEXTURE_2D, tx); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, 1, gl.RED, gl.FLOAT, a); } };
  }

  return { gl, float, canvas, target, into, bindTex, full, program, sampleTex,
    trace: () => tracePass(api()), feedback: () => feedbackPass(api()), yoke: () => yokePass(api()),
    tape: () => tapePass(api()), weak: (o) => weakPass(api(), o), present: () => presentPass(api()) };
  function api() { return { gl, float, canvas, target, into, bindTex, full, program, sampleTex }; }
}

const hsv = (h) => { const f = (n) => { const k = (n + h * 6) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };

// ── trace: Scope Trace. x and y from two sample arrays, each segment a quad whose brightness falls with its length,
// so a fast figure spreads the same energy along a longer path (VRU's energy per pixel of travel). Additive.
function tracePass(r) {
  const { gl } = r, N = 2048;
  const pr = r.program(`#version 300 es
    in vec2 corner; in vec2 p0; in vec2 p1;
    uniform vec2 res; uniform float scale, width;
    out float across; out float energy;
    void main() {
      vec2 k = vec2(res.y / res.x, 1.0) * scale, a = p0 * k, b = p1 * k;
      vec2 dpx = (b - a) * res * 0.5; float L = length(dpx);
      vec2 dir = L > 0.001 ? dpx / L : vec2(1.0, 0.0), n = vec2(-dir.y, dir.x);
      vec2 off = (n * corner.y * width + dir * (corner.x * 2.0 - 1.0) * width * 0.5) * 2.0 / res;
      gl_Position = vec4(mix(a, b, corner.x) + off, 0.0, 1.0);
      across = corner.y; energy = 1.0 / max(L, 1.0);
    }`, `#version 300 es
    precision highp float; in float across; in float energy;
    uniform vec3 colour; uniform float gain; out vec4 o;
    void main() { o = vec4(colour * gain * energy * exp(-across * across * 2.5), 1.0); }`, { corner: 0, p0: 1, p1: 2 });
  const pts = new Float32Array(N * 2), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pts.byteLength, gl.DYNAMIC_DRAW);
  for (const [i, off] of [[1, 0], [2, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 8, off); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);
  return {
    /** Draw x[i], y[i] (equal length, at most 2048) into `out`, cleared first. hue 0 to 1, gain 0 to 1. */
    run(out, xs, ys, { hue = 0, gain = 1, scale = 2.4 } = {}) {
      r.into(out); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      if (gain <= 0) return;
      const n = Math.min(N, xs.length);
      for (let i = 0; i < n; i++) { pts[2 * i] = xs[i]; pts[2 * i + 1] = ys[i]; }
      gl.useProgram(pr.p); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pts, 0, n * 2);
      gl.uniform2f(pr.u.res, out.w, out.h); gl.uniform1f(pr.u.scale, scale); gl.uniform1f(pr.u.width, Math.max(2, out.h / 160));
      gl.uniform3fv(pr.u.colour, hsv(((hue % 1) + 1) % 1)); gl.uniform1f(pr.u.gain, 1.6 * gain);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n - 1);
      gl.disable(gl.BLEND); gl.bindVertexArray(null);
    },
  };
}

// ── feedback: the last picture zoomed, turned and hue shifted, under the new one. Two buffers in turn; frame rate
// independent through dt (seconds).
function feedbackPass(r) {
  const { gl } = r;
  const pr = r.program(FULL, `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D prev, fresh; uniform float zoom, turn, shift, decay; uniform vec2 asp; out vec4 o;
    vec3 hueTurn(vec3 c, float a) { const vec3 k = vec3(0.57735); float cs = cos(a); return c * cs + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cs); }
    void main() {
      vec2 p = (uv - 0.5) * asp; float c = cos(turn), s = sin(turn);
      p = mat2(c, -s, s, c) * p / zoom; vec2 q = p / asp + 0.5;
      vec3 f = all(greaterThanEqual(q, vec2(0.0))) && all(lessThanEqual(q, vec2(1.0))) ? texture(prev, q).rgb : vec3(0.0);
      o = vec4(max(hueTurn(f, shift), 0.0) * decay + texture(fresh, uv).rgb, 1.0);
    }`);
  let buf = [], flip = 0;
  return {
    /** The fed back picture of `input` (a target), w x h; returns the target holding it. zoom, rotate 0 to 1. */
    run(input, { zoom = 0, rotate = 0, shift = 0.02, decay = 0.88, dt = 1 / 60 } = {}) {
      if (!buf.length || buf[0].w !== input.w || buf[0].h !== input.h) { buf.forEach((b) => b.free()); buf = [r.target(input.w, input.h, { hdr: true }), r.target(input.w, input.h, { hdr: true })]; }
      const [a, b] = [buf[flip], buf[1 - flip]]; flip ^= 1;
      const k = dt * 60;
      r.into(b); gl.useProgram(pr.p);
      r.bindTex(0, a.tx, pr.u.prev); r.bindTex(1, input.tx, pr.u.fresh);
      gl.uniform1f(pr.u.zoom, (1.004 + 0.05 * zoom) ** k); gl.uniform1f(pr.u.turn, (0.001 + 0.03 * rotate) * k);
      gl.uniform1f(pr.u.shift, shift * k); gl.uniform1f(pr.u.decay, (r.float ? decay : decay - 0.03) ** k);
      gl.uniform2f(pr.u.asp, b.w / b.h, 1);
      r.full();
      return b;
    },
  };
}

// ── yoke: Deflection Yoke. Each scan line moved sideways by the sound, one sample per line; tone mapped, so it can be
// the last pass before the screen.
function yokePass(r) {
  const { gl } = r, line = r.sampleTex(1024);
  const pr = r.program(FULL, `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D img, line; uniform float depth; out vec4 o;
    void main() {
      float s = texture(line, vec2(1.0 - uv.y, 0.5)).r;
      vec3 c = texture(img, vec2(uv.x + depth * s, uv.y)).rgb;
      o = vec4(1.0 - exp(-c * 1.6), 1.0);
    }`);
  return {
    /** `input` bent by `samples` (1024 of them, -1 to 1) by `bend` 0 to 1, into `out` (null for the screen). */
    run(input, out, samples, { bend = 0 } = {}) {
      line.write(samples);
      r.into(out); gl.useProgram(pr.p);
      r.bindTex(0, input.tx, pr.u.img); r.bindTex(1, line.tx, pr.u.line);
      gl.uniform1f(pr.u.depth, 0.12 * bend);
      r.full();
    },
  };
}

// ── tape: a landscape as a tape the window drifts along: sky, four ridges of seeded noise, and water reflecting
// them. A scene is a palette and a seed; `pos` is where on the tape the window is (any real number).
export const SCENES = [
  { name: 'shore', sky: [[0.98, 0.72, 0.48], [0.30, 0.38, 0.62]], ridge: [[0.42, 0.40, 0.55], [0.30, 0.28, 0.42], [0.18, 0.17, 0.28], [0.09, 0.08, 0.14]], water: [0.20, 0.26, 0.42] },
  { name: 'forest', sky: [[0.80, 0.86, 0.78], [0.42, 0.56, 0.58]], ridge: [[0.40, 0.50, 0.46], [0.24, 0.36, 0.30], [0.12, 0.22, 0.17], [0.05, 0.11, 0.08]], water: [0.18, 0.28, 0.26] },
  { name: 'ice', sky: [[0.92, 0.96, 1.00], [0.62, 0.76, 0.90]], ridge: [[0.82, 0.88, 0.94], [0.66, 0.76, 0.86], [0.50, 0.60, 0.74], [0.34, 0.42, 0.56]], water: [0.56, 0.68, 0.80] },
  { name: 'fog', sky: [[0.78, 0.78, 0.76], [0.58, 0.60, 0.62]], ridge: [[0.66, 0.66, 0.66], [0.52, 0.53, 0.54], [0.38, 0.39, 0.41], [0.24, 0.25, 0.27]], water: [0.44, 0.46, 0.48] },
  { name: 'dusk', sky: [[0.92, 0.48, 0.56], [0.26, 0.16, 0.40]], ridge: [[0.42, 0.24, 0.42], [0.30, 0.16, 0.32], [0.18, 0.09, 0.22], [0.08, 0.04, 0.12]], water: [0.24, 0.14, 0.32] },
  { name: 'night', sky: [[0.16, 0.20, 0.36], [0.02, 0.03, 0.08]], ridge: [[0.12, 0.15, 0.26], [0.08, 0.10, 0.19], [0.05, 0.06, 0.12], [0.02, 0.02, 0.05]], water: [0.04, 0.06, 0.12] },
];
function tapePass(r) {
  const { gl } = r;
  const pr = r.program(FULL, `#version 300 es
    precision highp float; in vec2 uv; uniform float pos, seed, asp; uniform vec3 sky0, sky1, water, ridge[4]; out vec4 o;
    float h(float x) { return fract(sin(x * 127.1 + seed * 311.7) * 43758.5453); }
    float n(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
    float fbm(float x) { return n(x) * 0.55 + n(x * 2.1 + 7.0) * 0.28 + n(x * 4.3 + 13.0) * 0.12 + n(x * 9.1 + 29.0) * 0.05; }
    // four ridges, far to near: the far ones lighter, higher and slower as the window drifts
    vec3 land(vec2 p) {
      vec3 c = mix(sky1, sky0, pow(1.0 - clamp((p.y - 0.34) / 0.66, 0.0, 1.0), 1.6));
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float x = p.x * asp * (1.2 + fi * 0.45) + pos * (0.25 + fi * 0.25) + fi * 17.0;
        if (p.y < 0.62 - fi * 0.07 + fbm(x) * (0.12 - fi * 0.015)) c = ridge[i];
      }
      return c;
    }
    void main() {
      vec2 p = uv;
      float horizon = 0.34;
      vec3 c;
      if (p.y >= horizon) c = land(p);
      else {
        float d = horizon - p.y, w = sin(p.y * 220.0 + pos * 3.0) * 0.004 * (1.0 + d * 6.0);
        c = mix(land(vec2(p.x + w, horizon + d)), water, 0.45 + d * 0.8);
      }
      o = vec4(c, 1.0);
    }`);
  return {
    /** The landscape of `scene` (an index into SCENES) at tape position `pos`, into `out`. */
    run(out, { scene = 0, pos = 0, seed = 1 } = {}) {
      const sc = SCENES[((scene % SCENES.length) + SCENES.length) % SCENES.length];
      r.into(out); gl.useProgram(pr.p);
      gl.uniform1f(pr.u.pos, pos); gl.uniform1f(pr.u.seed, seed); gl.uniform1f(pr.u.asp, out.w / out.h);
      gl.uniform3fv(pr.u.sky0, sc.sky[0]); gl.uniform3fv(pr.u.sky1, sc.sky[1]); gl.uniform3fv(pr.u.water, sc.water);
      gl.uniform3fv(pr.u.ridge, sc.ridge.flat());
      r.full();
    },
  };
}

// ── weak: weak.c's weak digital signal on the GPU. Per frame a seeded block model decides, for each 16 px block,
// what arrives: the new picture (clean), the last one kept (stale), the last one moved by one wrong motion vector
// per burst (smear), the block's average (flat), a tint, or only the change since the last frame on top of a
// damaged block (residual), which is how an old scene shows through a new one until a key frame heals it.
// why: lessons/rig-pico-weak.md
export const WEAK = { clean: 0, stale: 1, smear: 2, flat: 3, tint: 4, residual: 5 };
export function createWeakModel({ bw, bh, seed = 1, gop = 50 }) {
  const nb = bw * bh, state = new Uint8Array(nb * 4), damaged = new Uint8Array(nb);
  let rng = (seed >>> 0) || 1, frame = 0;
  const rnd = () => { let x = rng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; rng = x; return x / 4294967296; };
  return {
    state, bw, bh,
    /** One frame at signal `s` 0 to 1; `cut` when the picture jumped to another place. Returns what it did. */
    step(s, cut = false) {
      frame++;
      const counts = { lost: 0, bursts: 0, healed: false, frozen: s < 0.06, cutLost: false };
      // a key frame comes with every cut and every gop frames; it arrives with probability s, and heals all
      if (cut || frame % gop === 0) {
        if (rnd() < s) { damaged.fill(0); counts.healed = true; } else if (cut) { damaged.fill(1); counts.cutLost = true; }
      }
      for (let b = 0; b < nb; b++) { state[b * 4] = counts.frozen ? WEAK.stale : damaged[b] ? WEAK.residual : WEAK.clean; state[b * 4 + 1] = 128; state[b * 4 + 2] = 128; }
      if (counts.frozen) { counts.lost = nb; return counts; }
      // up to six bursts, likelier as the signal falls, each running on in raster order
      for (let k = 0; k < 6; k++) {
        if (rnd() >= (1 - s) ** 2 * 0.55) continue;
        counts.bursts++;
        const start = Math.floor(rnd() * nb), len = 1 + Math.floor(rnd() * bw * 4 * (1 - s));
        const m = rnd(), mode = m < 0.55 ? WEAK.stale : m < 0.85 ? WEAK.smear : m < 0.98 ? WEAK.flat : WEAK.tint;
        const dx = Math.round((rnd() - 0.5) * 24), dy = Math.round((rnd() - 0.5) * 24), tint = rnd() < 0.5 ? 40 : 220;
        for (let j = 0; j < len; j++) {
          const b = (start + j) % nb;
          state[b * 4] = mode; state[b * 4 + 1] = 128 + dx; state[b * 4 + 2] = 128 + dy; state[b * 4 + 3] = tint;
          damaged[b] = 1; counts.lost++;
        }
      }
      return counts;
    },
  };
}
function weakPass(r, { block = 16, seed = 1 } = {}) {
  const { gl } = r;
  const pr = r.program(FULL, `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D fresh, before, shown, state; uniform vec2 res; uniform float block; out vec4 o;
    void main() {
      vec2 px = gl_FragCoord.xy, b = floor(px / block);
      vec4 st = texelFetch(state, ivec2(b), 0);
      int mode = int(st.r * 255.0 + 0.5);
      vec3 c;
      if (mode == 0) c = texture(fresh, uv).rgb;
      else if (mode == 1) c = texture(shown, uv).rgb;
      else if (mode == 2) c = texture(shown, uv + (st.gb * 255.0 - 128.0) / res).rgb;
      else if (mode == 3) c = textureLod(fresh, (b + 0.5) * block / res, log2(block)).rgb;
      else if (mode == 4) c = texture(shown, uv).rgb * (st.a > 0.5 ? vec3(0.7, 1.15, 0.7) : vec3(1.15, 0.7, 1.1));
      else c = texture(shown, uv).rgb + texture(fresh, uv).rgb - texture(before, uv).rgb;
      o = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`);
  let shown = [], model = null, stateTx = gl.createTexture(), fresh = [], fi = 0, si = 0;
  const alloc = (w, h) => {
    [...shown, ...fresh].forEach((t) => t.free());
    shown = [r.target(w, h), r.target(w, h)]; fresh = [r.target(w, h, { mips: true }), r.target(w, h, { mips: true })];
    model = createWeakModel({ bw: Math.ceil(w / block), bh: Math.ceil(h / block), seed });
    gl.bindTexture(gl.TEXTURE_2D, stateTx);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, model.bw, model.bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  };
  return {
    /** The target the picture to send should be drawn into this frame (it keeps a mip chain for the flat blocks). */
    input(w, h) { if (!shown.length || shown[0].w !== w || shown[0].h !== h) alloc(w, h); return fresh[fi]; },
    /** Send the picture drawn into input() through the signal at `signal` 0 to 1; returns { out, ...what the model did }. */
    run({ signal = 1, cut = false } = {}) {
      const did = model.step(signal, cut);
      gl.bindTexture(gl.TEXTURE_2D, stateTx);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, model.bw, model.bh, gl.RGBA, gl.UNSIGNED_BYTE, model.state);
      const now = fresh[fi], before = fresh[1 - fi], last = shown[si], next = shown[1 - si];
      gl.bindTexture(gl.TEXTURE_2D, now.tx); gl.generateMipmap(gl.TEXTURE_2D);   // the flat blocks read its average
      r.into(next); gl.useProgram(pr.p);
      r.bindTex(0, now.tx, pr.u.fresh); r.bindTex(1, before.tx, pr.u.before); r.bindTex(2, last.tx, pr.u.shown); r.bindTex(3, stateTx, pr.u.state);
      gl.uniform2f(pr.u.res, next.w, next.h); gl.uniform1f(pr.u.block, block);
      r.full();
      fi ^= 1; si ^= 1;
      return { out: next, lostShare: did.lost / (model.bw * model.bh), ...did };
    },
    /** What is on the screen now. */
    shown: () => shown[si],
  };
}

// ── present: a target to the screen with scan lines and a vignette, a tube's face without the bulge.
function presentPass(r) {
  const { gl } = r;
  const pr = r.program(FULL, `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D img; uniform float lines, bright; out vec4 o;
    void main() {
      vec3 c = texture(img, uv).rgb * bright;
      c *= 1.0 - lines * 0.18 * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159));
      vec2 d = uv - 0.5; c *= 1.0 - dot(d, d) * 0.6;
      o = vec4(c, 1.0);
    }`);
  return {
    run(input, { lines = 1, bright = 1.15 } = {}) {
      r.into(null); gl.useProgram(pr.p); r.bindTex(0, input.tx, pr.u.img);
      gl.uniform1f(pr.u.lines, lines); gl.uniform1f(pr.u.bright, bright);
      r.full();
    },
  };
}
