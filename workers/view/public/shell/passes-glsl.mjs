// demo/shell/passes-glsl.mjs: the shader bodies of the video passes, shared by the browser (passes.mjs, WebGL2) and the
// Pi (rig/vis/passes.c, V3D through EGL). Written in the subset GLSL ES 3.00 and 3.10 share: no extensions, explicit
// precision. No `#version` line: each runner adds its own (`300 es` here, `310 es` on the Pi). No DOM.

// highp samplers too: ES leaves a fragment sampler's default at lowp, and the sample line is R32F
const FRAG = `precision highp float;
precision highp int;
precision highp sampler2D;
`;
const VERT = `precision highp float;
precision highp int;
`;

/** Every body by name. A program in pass-list.mjs PROGRAMS names one vertex and one fragment body. */
export const GLSL = {
  // one quad over the output, uv 0 to 1
  fullVert: VERT + `in vec2 a; out vec2 uv;
void main() { uv = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }
`,

  // Scope Trace: one instance per segment p0 to p1, a quad whose energy falls with its length in pixels
  traceVert: VERT + `in vec2 corner; in vec2 p0; in vec2 p1;
uniform vec2 res; uniform float scale, width;
out float across; out float energy;
void main() {
  vec2 k = vec2(res.y / res.x, 1.0) * scale, a = p0 * k, b = p1 * k;
  vec2 dpx = (b - a) * res * 0.5; float L = length(dpx);
  vec2 dir = L > 0.001 ? dpx / L : vec2(1.0, 0.0), n = vec2(-dir.y, dir.x);
  vec2 off = (n * corner.y * width + dir * (corner.x * 2.0 - 1.0) * width * 0.5) * 2.0 / res;
  gl_Position = vec4(mix(a, b, corner.x) + off, 0.0, 1.0);
  across = corner.y; energy = 1.0 / max(L, 1.0);
}
`,
  traceFrag: FRAG + `in float across; in float energy;
uniform vec3 colour; uniform float gain; out vec4 o;
void main() { o = vec4(colour * gain * energy * exp(-across * across * 2.5), 1.0); }
`,

  // Feedback: the last picture zoomed, turned and hue shifted, under the new one
  feedbackFrag: FRAG + `in vec2 uv; uniform sampler2D prev, fresh; uniform float zoom, turn, shift, decay; uniform vec2 asp; out vec4 o;
vec3 hueTurn(vec3 c, float a) { const vec3 k = vec3(0.57735); float cs = cos(a); return c * cs + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cs); }
void main() {
  vec2 p = (uv - 0.5) * asp; float c = cos(turn), s = sin(turn);
  p = mat2(c, -s, s, c) * p / zoom; vec2 q = p / asp + 0.5;
  vec3 f = all(greaterThanEqual(q, vec2(0.0))) && all(lessThanEqual(q, vec2(1.0))) ? texture(prev, q).rgb : vec3(0.0);
  o = vec4(max(hueTurn(f, shift), 0.0) * decay + texture(fresh, uv).rgb, 1.0);
}
`,

  // Deflection Yoke: each scan line moved sideways by one sample; tone mapped, so it can be the last pass
  yokeFrag: FRAG + `in vec2 uv; uniform sampler2D img, line; uniform float depth; out vec4 o;
void main() {
  float s = texture(line, vec2(1.0 - uv.y, 0.5)).r;
  vec3 c = texture(img, vec2(uv.x + depth * s, uv.y)).rgb;
  o = vec4(1.0 - exp(-c * 1.6), 1.0);
}
`,

  // weak signal: per block what arrived, from the block state texture the weak model writes
  // why: lessons/rig-pico-weak.md
  weakFrag: FRAG + `in vec2 uv; uniform sampler2D fresh, before, shown, state; uniform vec2 res; uniform float block; out vec4 o;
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
}
`,

  // Mirror: the picture folded about centre. mode 0 through (a plain copy), 1 left right, 2 top bottom, 3 four, 4 kaleidoscope
  // (segments wedges), 5 tiles (segments x segments, every seam a mirror), 6 polar (angle across, radius down). mode is a
  // float because both runners set only floats from a frame. fit is the source's extent in output heights.
  mirrorFrag: FRAG + `in vec2 uv; uniform sampler2D img; uniform vec2 res, centre, fit; uniform float mode, segments, turn, zoom; out vec4 o;
float tri(float x) { return 1.0 - abs(1.0 - mod(x, 2.0)); }
void main() {
  if (mode < 0.5) { o = vec4(texture(img, uv).rgb, 1.0); return; }
  vec2 p = (uv - centre) * vec2(res.x / res.y, 1.0) / max(zoom, 1e-3);
  float c = cos(6.2831853 * turn), s = sin(6.2831853 * turn), seg = clamp(segments, 1.0, 64.0);
  mat2 R = mat2(c, -s, s, c);
  p = R * p;
  if (mode < 1.5) p.x = abs(p.x);
  else if (mode < 2.5) p.y = abs(p.y);
  else if (mode < 3.5) p = abs(p);
  else if (mode < 4.5) {
    float w = 6.2831853 / seg, r = length(p), a = atan(p.y, p.x + 1e-6);
    a = abs(mod(a + 0.5 * w, w) - 0.5 * w); p = vec2(cos(a), sin(a)) * r;
  }
  if (mode < 4.5) p = transpose(R) * p;
  else if (mode < 5.5) { vec2 q = p / fit + 0.5; p = (vec2(tri(q.x * seg), tri(q.y * seg)) - 0.5) * fit; }
  else {
    // the angle mirrored about the turn line, so the unrolled picture has no seam at the back
    vec2 q = vec2(tri(abs(atan(p.y, p.x + 1e-6)) / 3.14159265 * seg), length(p) / (0.5 * length(fit)));
    p = (q - 0.5) * fit;
  }
  o = vec4(texture(img, clamp(p / fit + 0.5, 0.0, 1.0)).rgb, 1.0);
}
`,
  // copy: a target as it is, for a list that ends without present's scan lines and vignette
  copyFrag: FRAG + `in vec2 uv; uniform sampler2D img; out vec4 o;
void main() { o = vec4(texture(img, uv).rgb, 1.0); }
`,

  // present: scan lines and a vignette, a tube's face without the bulge
  // bands: each output row reads its band's offset across, source row offset and mode from three row tables (0 at the
  // top), then the picture (cover fitted by fit, v 0 at its top): 0 shift (the clamped edge streaks), 1 smear (one
  // column stretched across), 2 repeat (twice across), 3 flat (the band's average). keep 0 is colour, 1 greys all but
  // the reds
  // the cell table of band-model.mjs: per row the splits, then per cell mode, dx, dy, p and its block's top and height
  bandsFrag: FRAG + `in vec2 uv; uniform sampler2D img, cells; uniform float rows, keep, t; uniform vec4 fit; uniform vec2 res; out vec4 o;
float F(int r, int k) { return texelFetch(cells, ivec2(r, k), 0).r; }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 pic(vec2 p, float lod) { return textureLod(img, (p - 0.5) * fit.xy + 0.5, lod).rgb; }
float lum(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
void main() {
  float yy = 1.0 - uv.y, sc = res.y / 1350.0;
  int r = int(clamp(yy * rows, 0.0, rows - 1.0));
  int c = uv.x < F(r, 0) ? 0 : uv.x < F(r, 1) ? 1 : 2, b = 2 + c * 6;
  float m = F(r, b), dx = F(r, b + 1), dy = F(r, b + 2), pr = F(r, b + 3), y0 = F(r, b + 4), bh = max(F(r, b + 5), 1e-4);
  vec2 p = vec2(fract(uv.x + dx), clamp(yy + dy, 0.0, 1.0)), fc = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec3 col;
  if (m < 0.5) col = pic(p, 0.0);
  else if (m < 1.5) col = pic(vec2(pr, p.y), 0.0);
  else if (m < 2.5) {
    // stepped colour: the band's column of picture in pr flat steps, saturated and deepened downwards
    float k = floor((yy - y0) / bh * pr) / pr;
    col = pic(vec2(fract(0.37 + dx + float(c) * 0.21), y0 + k * bh), 4.0);
    col = clamp(mix(vec3(lum(col)), col, 1.9), 0.0, 1.0) * (1.05 - 0.35 * k);
  } else if (m < 3.5) {
    // a pale field of marks: a grid read off the picture, an ink mark where it is dark or red
    vec2 cell = vec2(22.0, 30.0) * sc, g = floor(fc / cell), f = fract(fc / cell);
    vec3 s = pic((g + 0.5) * cell / res, 3.0);
    col = mix(pic(p, 3.0), vec3(0.93, 0.93, 0.9), 0.84);
    vec2 sub = floor(f * vec2(3.0, 3.0)), sf = fract(f * vec2(3.0, 3.0));
    float ink = clamp((0.7 - lum(s)) * 1.6 + (s.r - max(s.g, s.b)) * 3.0, 0.0, 1.0);
    bool on = h21(g * 1.7 + sub * 0.37 + floor(t * 0.5 + pr) * 3.1) > 0.45 && sf.x > 0.2 && sf.x < 0.62 && sf.y > 0.12 && sf.y < 0.88
      && f.x > 0.15 && f.x < 0.85 && f.y > 0.1 && f.y < 0.9 && h21(g) < ink;
    if (on) col = mix(s, vec3(0.74, 0.1, 0.13), 0.75);
  } else if (m < 4.5) {
    // dither: the picture's light against noise in short horizontal dashes, navy on pale
    float n = h21(vec2(floor(fc.x / (3.0 * sc)), floor(fc.y / max(1.0, sc))) + floor(t * 8.0) * 0.13);
    col = lum(pic(p, 1.0)) > n ? vec3(0.9, 0.9, 0.87) : vec3(0.07, 0.11, 0.33);
  } else {
    // a dark bar with thin pale lines in it
    float line = step(0.9, h21(vec2(floor(fc.y / max(1.0, 2.0 * sc)), float(r / 3))));
    col = mix(vec3(0.03, 0.035, 0.05), pic(vec2(pr, p.y), 1.0) * 0.4 + 0.5, line * step(0.3, h21(vec2(floor(fc.x / (40.0 * sc)), fc.y))));
  }
  float l = lum(col), red = clamp((col.r - max(col.g, col.b)) * 4.0, 0.0, 1.0);
  o = vec4(mix(col, mix(vec3(l), col, red), keep), 1.0);
}
`,
  // the cloud: one point per vertex id over a grid laid on the floor, raised by the spectrum history (newest row at the
  // front) and by two slow waves; every point twinkles, and the wave crests run through it as bands of gold
  cloudVert: VERT + `precision highp sampler2D;
uniform sampler2D hist; uniform vec2 res, grid, size; uniform float t, head, gain, swell, shimmer; out float vb; out float vtw;
float h11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float id = float(gl_VertexID), gx = mod(id, grid.x), gz = floor(id / grid.x);
  float u = clamp(gx / (grid.x - 1.0) + (h11(id) - 0.5) / grid.x, 0.0, 1.0), w = clamp(gz / (grid.y - 1.0) + (h11(id + 7.1) - 0.5) / grid.y, 0.0, 1.0);
  int col = int(u * (size.x - 1.0)), row = int(mod(head - 1.0 - floor(w * (size.y - 1.0)) + size.y, size.y));
  float e = texelFetch(hist, ivec2(col, row), 0).r;
  float wave = sin(u * 7.0 - t * 0.2 + w * 4.0) * 0.6 + sin(u * 13.0 + t * 0.12 - w * 9.0) * 0.4;
  float y = e * gain * 0.22 + wave * (0.06 + swell * 0.12) + (h11(id + 3.3) - 0.5) * 0.02 * (1.0 + e * 4.0);
  vec3 p = vec3((u - 0.5) * 3.4, y - 0.3, 0.7 + w * 2.6);
  gl_Position = vec4(p.x / (p.z * 0.55 * res.x / res.y), p.y / (p.z * 0.55) + 0.1, 0.0, 1.0);
  float tw = h11(id + 1.7), crest = smoothstep(0.55, 1.0, sin(u * 5.0 + w * 7.0 - t * (0.3 + shimmer * 0.15)));
  vtw = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(t * (0.27 + tw * 0.8) * (1.0 + shimmer * 0.5) + tw * 60.0), 3.0) + crest * 0.9;
  vb = (0.6 + e * 1.4) * (1.0 - w * 0.55);
  gl_PointSize = clamp(3.2 / p.z * res.y / 800.0, 1.2, 7.0);
}
`,
  cloudFrag: FRAG + `in float vb; in float vtw; uniform float warm, glow; out vec4 o;
void main() {
  float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), k = clamp(vb * vtw, 0.0, 1.0);
  vec3 gold = mix(vec3(0.42, 0.26, 0.07), vec3(1.0, 0.84, 0.46), k);
  // gold, a little silver as the throw goes up and a little bronze as it goes down
  vec3 metal = warm > 0.0 ? mix(vec3(0.34, 0.37, 0.42), vec3(0.9, 0.93, 1.0), k) : mix(vec3(0.36, 0.17, 0.06), vec3(0.85, 0.52, 0.26), k);
  gold = mix(gold, metal, abs(warm) * 0.4);
  o = vec4(gold * pow(vb * vtw * 0.75, 0.75) * a * 0.7 * glow, 1.0);
}
`,
  presentFrag: FRAG + `in vec2 uv; uniform sampler2D img; uniform float lines, bright; out vec4 o;
void main() {
  vec3 c = texture(img, uv).rgb * bright;
  c *= 1.0 - lines * 0.18 * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159));
  vec2 d = uv - 0.5; c *= 1.0 - dot(d, d) * 0.6;
  o = vec4(c, 1.0);
}
`,
};

/** /shader/mirror/'s default code box body, a program slot's (pass-list.mjs mirrorSourceList): MIRROR_FS
 *  (mirror-shader.mjs) without its fold, its four constants as annotated uniforms (a knob each, code-lang.mjs glsl)
 *  at the same values. The mirror pass folds it. uSpan: the target covers the disc the fold reads, 2.06 picture
 *  heights across, or the corners streak (plans/plan-mirror-passes.md 3.1). */
export const MIRROR_SOURCE = `precision highp float;
uniform float uT; uniform vec2 uRes; uniform sampler2D uPrev;
uniform float trail; // 0.78, 0 to 0.95
uniform float grain; // 4, 1 to 12
uniform float warp; // 0.08, 0 to 0.3
uniform float hue; // 1, 0 to 1
const float uSpan = 2.06;  // covers what the fold reads
out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1,0)), f.x),
    mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
void main(){
  vec2 k = (gl_FragCoord.xy / uRes - 0.5) * uSpan;
  float w = n(k * grain + uT * 0.3) + 0.5 * n(k * grain * 2.0 - uT * 0.2)
    + 0.25 * n(k * grain * 4.0 + uT * 0.5);
  vec2 dd = k + warp * vec2(cos(w * 6.2831), sin(w * 6.2831));
  vec3 c = 0.5 + 0.5 * cos(6.2831 * (w + vec3(0.0, 0.33, 0.67) * hue) + uT);
  vec3 fb = texture(uPrev, dd * 0.9 + 0.5).rgb;
  o = vec4(mix(c, fb, trail), 1.0); }
`;

/** A body with the runner's version line on top: `300 es` in the browser, `310 es` on the Pi. */
export const withVersion = (body, version = '300 es') => `#version ${version}\n${body}`;
