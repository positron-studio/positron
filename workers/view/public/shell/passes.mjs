// demo/shell/passes.mjs: the browser runner of the video passes (trace, feedback, yoke, weak, mirror, present) on one WebGL2
// canvas. The shader bodies are in passes-glsl.mjs and the uniform maths, the weak model and the pass list format in
// pass-list.mjs, shared with the Pi's rig/vis/passes.c. A page either runs passes one by one in its own order (trace(),
// feedback(), ...) or hands over a whole list (list(), whose slot steps take a new body live with swap()). After the
// Video Research Unit's modules and weak.c (plans/plan-vru-browser.md, plans/plan-building-blocks.md section 10). No
// DOM beyond the canvas it is given.

import { GLSL, withVersion } from './passes-glsl.mjs';
import { PROGRAMS, UNIFORMS, TRACE_N, LINE_N, createWeakModel } from './pass-list.mjs';
import { TABLE_H } from './band-model.mjs';

export { WEAK, createWeakModel, MIRROR_MODES } from './pass-list.mjs';

/** The runtime: a WebGL2 context on `canvas`, render targets, and the passes. Null when there is no WebGL2. */
export function createPasses(canvas, { log = () => {} } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  const float = !!gl.getExtension('EXT_color_buffer_float');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  /** A program from full sources (with their #version line); `u` holds every active uniform's location. */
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
  /** The same from a fragment body somebody typed: `{ ok, pr }`, or `{ ok: false, error }` with the GL's log and
   *  nothing left behind. A leading `#version` line is dropped, since this adds its own. */
  function tryProgram(vs, body, attrs = { a: 0 }) {
    const fs = withVersion(String(body).replace(/^\s*#version[^\n]*\n/, ''));
    const p = gl.createProgram(), made = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); made.push(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const error = (gl.getShaderInfoLog(sh) || 'the shader did not compile').trim();
        made.forEach((m) => gl.deleteShader(m)); gl.deleteProgram(p);
        return { ok: false, error };
      }
      gl.attachShader(p, sh);
    }
    for (const [n, i] of Object.entries(attrs)) gl.bindAttribLocation(p, i, n);
    gl.linkProgram(p);
    made.forEach((m) => gl.deleteShader(m));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const error = (gl.getProgramInfoLog(p) || 'the shader did not link').trim();
      gl.deleteProgram(p);
      return { ok: false, error };
    }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name); }
    return { ok: true, pr: { p, u } };
  }
  const compiled = {};
  /** A program of PROGRAMS by name, compiled once per context. */
  const named = (name) => compiled[name] ||= (({ vert, frag, attrs }) => program(withVersion(GLSL[vert]), withVersion(GLSL[frag]), attrs))(PROGRAMS[name]);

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
  /** A w x h R32F table, nearest, rewritten each frame (the band model's cells). */
  function floatTex(w, h) {
    const tx = gl.createTexture(); params(tx, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, null);
    return { tx, w, h, write(a) { gl.bindTexture(gl.TEXTURE_2D, tx); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.FLOAT, a); } };
  }
  /** A w x h RGBA8 texture, nearest, rewritten each frame (the weak model's block state). */
  function blockTex(w, h) {
    const tx = gl.createTexture(); params(tx, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return { tx, w, h, write(a) { gl.bindTexture(gl.TEXTURE_2D, tx); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); } };
  }
  /** A picture (an ImageBitmap, image or canvas) as a texture with a mip chain, clamped at its edges, v 0 at its top. */
  function imageTex(src) {
    const tx = gl.createTexture(); params(tx, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    return { tx, w: src.width, h: src.height, free() { gl.deleteTexture(tx); } };
  }
  /** n points (x, y interleaved) as instanced segments for a `lines` step: a unit quad per segment p0 to p1. */
  function pointsBuf(n) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, n * 8, gl.DYNAMIC_DRAW);
    for (const [i, off] of [[1, 0], [2, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 8, off); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { vao, n, write(a, count) { gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, 0, count * 2); } };
  }
  function uniform(loc, v) {
    if (loc == null) return;
    if (typeof v === 'number') gl.uniform1f(loc, v);
    else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
    else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
    else gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
  }
  /** One step, the same for every pass and for list(): textures by sampler name, the output (null for the screen),
   *  uniform values, and for `lines` the points and how many. `off` clears and draws nothing. */
  function draw(pr, { kind = 'full', tex = [], out = null, uniforms = {}, points = null, count = 0, clear = false, blend = null, off = false }) {
    into(out);
    if (clear || off) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (off) return;
    gl.useProgram(pr.p);
    tex.forEach(([name, tx], unit) => bindTex(unit, tx, pr.u[name]));
    for (const [k, v] of Object.entries(uniforms)) uniform(pr.u[k], v);
    if (blend === 'add') { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
    if (kind === 'points') { gl.bindVertexArray(points); gl.drawArrays(gl.POINTS, 0, count); gl.bindVertexArray(null); }
    else if (kind === 'lines') { gl.bindVertexArray(points.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count - 1); gl.bindVertexArray(null); }
    else full();
    if (blend) gl.disable(gl.BLEND);
  }

  const r = { gl, float, renderer, canvas, log, target, into, bindTex, full, program, tryProgram, sampleTex, floatTex, blockTex, pointsBuf, imageTex, named, draw };
  return { ...r,
    trace: () => tracePass(r), feedback: () => feedbackPass(r), yoke: () => yokePass(r), bands: () => bandsPass(r), cloud: () => cloudPass(r),
    weak: (o) => weakPass(r, o), mirror: () => mirrorPass(r), copy: () => copyPass(r), present: () => presentPass(r), list: (l) => listRunner(r, l) };
}

// ── trace: Scope Trace. x and y from two sample arrays, each segment a quad whose brightness falls with its length,
// so a fast figure spreads the same energy along a longer path (VRU's energy per pixel of travel). Additive.
function tracePass(r) {
  const pr = r.named('trace'), pts = new Float32Array(TRACE_N * 2), buf = r.pointsBuf(TRACE_N);
  return {
    /** Draw x[i], y[i] (equal length, at most 2048) into `out`, cleared first. hue 0 to 1, sat 0 (white) to 1, gain 0 to 1. */
    run(out, xs, ys, { hue = 0, sat = 1, gain = 1, scale = 2.4 } = {}) {
      if (gain <= 0) { r.draw(pr, { out, off: true }); return; }
      const n = Math.min(TRACE_N, xs.length);
      for (let i = 0; i < n; i++) { pts[2 * i] = xs[i]; pts[2 * i + 1] = ys[i]; }
      buf.write(pts, n);
      r.draw(pr, { kind: 'lines', out, points: buf, count: n, clear: true, blend: 'add', uniforms: UNIFORMS.trace({ hue, sat, gain, scale }, out) });
    },
  };
}

// ── feedback: the last picture zoomed, turned and hue shifted, under the new one. Two buffers in turn; frame rate
// independent through dt (seconds).
function feedbackPass(r) {
  const pr = r.named('feedback');
  let buf = [], flip = 0;
  return {
    /** The fed back picture of `input` (a target), w x h; returns the target holding it. zoom, rotate 0 to 1. */
    run(input, opts = {}) {
      if (!buf.length || buf[0].w !== input.w || buf[0].h !== input.h) { buf.forEach((b) => b.free()); buf = [r.target(input.w, input.h, { hdr: true }), r.target(input.w, input.h, { hdr: true })]; }
      const [a, b] = [buf[flip], buf[1 - flip]]; flip ^= 1;
      r.draw(pr, { out: b, tex: [['prev', a.tx], ['fresh', input.tx]], uniforms: UNIFORMS.feedback(opts, b, { float: r.float }) });
      return b;
    },
  };
}

// ── yoke: Deflection Yoke. Each scan line moved sideways by the sound, one sample per line; tone mapped, so it can be
// the last pass before the screen.
function bandsPass(r) {
  const pr = r.named('bands'), cells = r.floatTex(LINE_N, TABLE_H);
  return {
    /** A picture (from imageTex) through the cell table (band-model.mjs tables(), LINE_N wide) into out, null for the
     *  screen, cover fitted to out; keep 0 is colour, 1 greys all but the reds; t seconds moves the marks and dither. */
    run(pic, out, table, { keep = 0, t = 0 } = {}) {
      cells.write(table);
      const w = out ? out.w : r.canvas.width, h = out ? out.h : r.canvas.height, a = (w / h) / (pic.w / pic.h);
      const fit = a > 1 ? [1, 1 / a] : [a, 1];
      r.draw(pr, { out, tex: [['img', pic.tx], ['cells', cells.tx]], uniforms: UNIFORMS.bands({ rows: LINE_N, keep, fit, t }, { w, h }) });
    },
  };
}

// ── cloud: a field of points raised by the spectrum history (cloud-history.mjs) and two slow waves, gold, additive.
function cloudPass(r) {
  const pr = r.named('cloud'), vao = r.gl.createVertexArray();
  let hist = null;
  return {
    /** history from createCloudHistory into out (null for the screen), cleared first. */
    run(history, out, { t = 0, gain = 1, swell = 0.3, shimmer = 0, warm = 0, glow = 1, grid = [240, 90] } = {}) {
      if (!hist || hist.w !== history.cols || hist.h !== history.rows) hist = r.floatTex(history.cols, history.rows);
      hist.write(history.data);
      const w = out ? out.w : r.canvas.width, h = out ? out.h : r.canvas.height;
      r.draw(pr, { kind: 'points', points: vao, count: grid[0] * grid[1], out, clear: true, blend: 'add', tex: [['hist', hist.tx]],
        uniforms: UNIFORMS.cloud({ t, head: history.head, size: [history.cols, history.rows], grid, gain, swell, shimmer, warm, glow }, { w, h }) });
    },
  };
}

function yokePass(r) {
  const pr = r.named('yoke'), line = r.sampleTex(LINE_N);
  return {
    /** `input` bent by `samples` (1024 of them, -1 to 1) by `bend` 0 to 1, into `out` (null for the screen). */
    run(input, out, samples, opts = {}) {
      line.write(samples);
      r.draw(pr, { out, tex: [['img', input.tx], ['line', line.tx]], uniforms: UNIFORMS.yoke(opts) });
    },
  };
}

// ── weak: weak.c's weak digital signal on the GPU, the block model (pass-list.mjs createWeakModel) deciding per frame
// what each 16 px block shows. why: lessons/rig-pico-weak.md
function weakPass(r, { block = 16, seed = 1 } = {}) {
  const { gl } = r, pr = r.named('weak');
  let shown = [], model = null, state = null, fresh = [], fi = 0, si = 0;
  const alloc = (w, h) => {
    [...shown, ...fresh].forEach((t) => t.free());
    shown = [r.target(w, h), r.target(w, h)]; fresh = [r.target(w, h, { mips: true }), r.target(w, h, { mips: true })];
    model = createWeakModel({ bw: Math.ceil(w / block), bh: Math.ceil(h / block), seed });
    if (state) gl.deleteTexture(state.tx);
    state = r.blockTex(model.bw, model.bh);
  };
  return {
    /** The target the picture to send should be drawn into this frame (it keeps a mip chain for the flat blocks). */
    input(w, h) { if (!shown.length || shown[0].w !== w || shown[0].h !== h) alloc(w, h); return fresh[fi]; },
    /** Send the picture drawn into input() through the signal at `signal` 0 to 1; returns { out, ...what the model did }. */
    run({ signal = 1, cut = false } = {}) {
      const did = model.step(signal, cut);
      state.write(model.state);
      const now = fresh[fi], before = fresh[1 - fi], last = shown[si], next = shown[1 - si];
      gl.bindTexture(gl.TEXTURE_2D, now.tx); gl.generateMipmap(gl.TEXTURE_2D);   // the flat blocks read its average
      r.draw(pr, { out: next, tex: [['fresh', now.tx], ['before', before.tx], ['shown', last.tx], ['state', state.tx]], uniforms: UNIFORMS.weak({ block }, next) });
      fi ^= 1; si ^= 1;
      return { out: next, lostShare: did.lost / (model.bw * model.bh), ...did };
    },
    /** What is on the screen now. */
    shown: () => shown[si],
  };
}

// ── mirror: the picture folded about the centre, one of seven modes (pass-list.mjs MIRROR_MODES).
function mirrorPass(r) {
  const pr = r.named('mirror');
  return {
    /** `input` (a target) folded into `out` (null for the screen). mode a number or a name, segments 1 to 64, turn 0 to 1. */
    run(input, out, opts = {}) {
      const w = out ? out.w : r.canvas.width, h = out ? out.h : r.canvas.height;
      r.draw(pr, { out, tex: [['img', input.tx]], uniforms: UNIFORMS.mirror(opts, { w, h }) });
    },
  };
}

// ── copy: a target as it is into another, or onto the screen, with no scan lines or vignette.
function copyPass(r) {
  const pr = r.named('copy');
  return { run(input, out = null) { r.draw(pr, { out, tex: [['img', input.tx]] }); } };
}

// ── present: a target to the screen with scan lines and a vignette, a tube's face without the bulge.
function presentPass(r) {
  const pr = r.named('present');
  return { run(input, opts = {}) { r.draw(pr, { tex: [['img', input.tx]], uniforms: UNIFORMS.present(opts) }); } };
}

// ── list: a whole pass list (pass-list.mjs), the way rig/vis/passes.c runs it on the Pi.
function listRunner(r, list) {
  const { gl, canvas } = r;
  canvas.width = list.screen.w; canvas.height = list.screen.h;
  const T = {}, D = {};
  for (const t of list.targets) {
    const make = () => r.target(t.w, t.h, { hdr: t.format === 'half', mips: !!t.mips });
    T[t.name] = { bufs: t.pingpong ? [make(), make()] : [make()], cur: 0, dirty: false, mips: !!t.mips };
  }
  for (const d of list.data) D[d.name] = d.kind === 'line' ? r.sampleTex(d.n) : d.kind === 'block' ? r.blockTex(d.w, d.h) : r.pointsBuf(d.n);
  const read = (ref) => {
    if (D[ref]) return D[ref].tx;
    const other = ref.endsWith('^'), t = T[other ? ref.slice(0, -1) : ref], b = t.bufs[other ? (t.bufs.length - 1 - t.cur) : t.cur];
    if (t.mips && t.dirty && !other) { gl.bindTexture(gl.TEXTURE_2D, b.tx); gl.generateMipmap(gl.TEXTURE_2D); t.dirty = false; }
    return b.tx;
  };
  // A slot step's program is its body, compiled here; a body that does not compile leaves the step drawing nothing
  // until swap() brings one that does. slots[i] is { body, error, compiles } for the body running now.
  const slots = {};
  const slotVert = withVersion(GLSL.fullVert);
  const programs = list.steps.map((s, i) => {
    if (s.program !== 'slot') return r.named(s.program);
    const got = r.tryProgram(slotVert, s.frag ?? '');
    slots[i] = { body: got.ok ? s.frag : null, error: got.ok ? '' : got.error, compiles: got.ok ? 1 : 0 };
    if (!got.ok) r.log(`step ${i} did not compile: ${got.error}`, 'warn');
    return got.ok ? got.pr : null;
  });
  return {
    float: r.float,
    /** A new body for slot step `i`: `{ ok: true }` and it draws from the next frame, or `{ ok: false, error }` and
     *  the last good body goes on drawing. */
    swap(i, body) {
      if (!slots[i]) return { ok: false, error: `step ${i} is not a slot` };
      const got = r.tryProgram(slotVert, body);
      if (!got.ok) { slots[i].error = got.error; return { ok: false, error: got.error }; }
      if (programs[i]) gl.deleteProgram(programs[i].p);
      programs[i] = got.pr; slots[i] = { body, error: '', compiles: slots[i].compiles + 1 };
      return { ok: true };
    },
    /** Slot step `i`: the body running (null when none has compiled), the last refusal, how many compiled. */
    slot: (i) => (slots[i] ? { ...slots[i] } : null),
    /** A uniform's value as step `i`'s program holds it, null when that program does not use it. */
    uniform(i, name) { const pr = programs[i]; return pr && pr.u[name] != null ? gl.getUniform(pr.p, pr.u[name]) : null; },
    /** The buffer of target `name` written last, as RGBA bytes, rows bottom first. Reading moves nothing. */
    pixels(name) {
      const t = T[name], b = t.bufs[t.cur], px = new Uint8Array(b.w * b.h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.readPixels(0, 0, b.w, b.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return px;
    },
    /** Run every step once with this frame's uniforms and data. */
    frame(f) {
      for (const [name, a] of Object.entries(f.data || {})) D[name].write(a, f.count?.[name]);
      list.steps.forEach((s, i) => {
        const tex = Object.entries(s.inputs).map(([k, ref]) => [k, read(ref)]);
        let out = null, t = null;
        if (s.output !== 'screen') { t = T[s.output]; out = t.bufs[t.bufs.length - 1 - t.cur]; }
        r.draw(programs[i], { kind: s.kind, tex, out, uniforms: f.uniforms[i], points: s.points && D[s.points], count: f.count?.[s.points] ?? 0,
          clear: s.clear, blend: s.blend, off: !programs[i] || (f.off || []).includes(i) });
        if (t) { t.cur = t.bufs.length - 1 - t.cur; t.dirty = true; }
      });
    },
  };
}
