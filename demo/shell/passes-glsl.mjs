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

  // present: scan lines and a vignette, a tube's face without the bulge
  // bands: each output row reads its band's offset across, source row offset and mode from three row tables (0 at the
  // top), then the picture (cover fitted by fit, v 0 at its top): 0 shift (the clamped edge streaks), 1 smear (one
  // column stretched across), 2 repeat (twice across), 3 flat (the band's average). keep 0 is colour, 1 greys all but
  // the reds
  bandsFrag: FRAG + `in vec2 uv; uniform sampler2D img, dx, dy, md; uniform float rows, keep; uniform vec4 fit; out vec4 o;
void main() {
  int r = int(clamp((1.0 - uv.y) * rows, 0.0, rows - 1.0));
  float sx = texelFetch(dx, ivec2(r, 0), 0).r, sy = texelFetch(dy, ivec2(r, 0), 0).r, m = texelFetch(md, ivec2(r, 0), 0).r;
  vec2 p = vec2(uv.x + sx, (1.0 - uv.y) + sy);
  if (m > 0.5 && m < 1.5) p.x = 0.5 + sx;
  if (m > 1.5 && m < 2.5) p.x = fract(uv.x * 2.0 + sx);
  vec2 q = (p - 0.5) * fit.xy + 0.5;
  vec3 c = m > 2.5 ? textureLod(img, vec2(0.5, q.y), 7.0).rgb : texture(img, q).rgb;
  float l = dot(c, vec3(0.3, 0.55, 0.15)), red = clamp((c.r - max(c.g, c.b)) * 4.0, 0.0, 1.0);
  o = vec4(mix(c, mix(vec3(l), c, red), keep), 1.0);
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

/** A body with the runner's version line on top: `300 es` in the browser, `310 es` on the Pi. */
export const withVersion = (body, version = '300 es') => `#version ${version}\n${body}`;
