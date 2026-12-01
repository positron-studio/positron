// The map in the corner (plans/drift-room.md, "The look, and the map in the corner").
// Where a picture "is", as a watercolour wash over a thin outline of Europe around the Baltic, greys only;
// when the judge sends a picture to Canada or New Zealand, the map flies out to show the world.
// No dependencies: WebGL 1, one fragment shader. Outline: ./world.json (Natural Earth, public domain, 50m
// detail around Europe and about 110m elsewhere; written by evals/estonian-visuals/places.mjs outline;
// ./outline.json, the Europe-only file, still works). Points: places.json entries or arrays of
// { lat, lon, w, r?, name? } (r = spread in km; name is shown when the place is off the map).
//
//   import { createDriftMap } from './map/heatmap.js?v=contrast';
//   const map = createDriftMap(canvas, { theme: 'dark' });   // outline: fetched from beside this file unless given
//   map.show(places[file]);                                  // drifts from what is shown to this over ~3 s, and flies to frame it
//   map.show(points, { asked: { lat, lon, label }, duration: 3000 });
//   map.setBlend(t, a, b);   // driven frame by frame (the room's morph factor); a, b: entries or point arrays
//   map.setView({ lat, lon, zoom }, { duration });   // fly there (duration 0: jump); also setView('europe' | 'world')
//   map.frame(points, { asked, duration });          // fly to the view that frames these points and the asked place
//   map.autoFrame(false);    // show() and setBlend() leave the view alone (true, the default: they frame each set)
//   map.getView();           // { lat, lon, zoom } now
//   map.setTheme('light'); map.resize(); map.destroy();
// Options: ink [r, g, b] 0..1 (the heat's colour, default the flag blue), askInk (the asked place's ring, the same default), askR (the ring's radius, 4; ai-estonia.html 2.4), gain and gamma (contrast: 2.2 and 0.8 since 2026-11-18 for the
// projector; 1 and 1 = before; any page: ?contrast=0), lines false (no outline: for a second map
// laid over a first, as a second colour), fade false (a transparent map keeps its heat to the edge); theme 'dark' | 'light'; edge (0 to 0.5: alpha fade at the canvas edge, as a share of its short side);
// backdrop (1 = solid paper; 0 = none, the canvas transparent and the whole map fading out radially, so it
// floats on the page; between, a faint paper wash); heat (peak opacity of the glow); borders; labels
// (place names drawn on the canvas, off by default: put words in the page); pixelRatio; duration (ms, the
// heat's drift); fly (ms, the camera's flight, 2800); frameMin (a point counts for framing from this weight, 0.1).
//
// The camera: { lat, lon, zoom }, the centre and a zoom where the canvas's short side spans 360 / 2^zoom
// degrees of the plane below (zoom 0: the whole world across it; Europe is about 3.3).
// The plane: equirectangular around the Baltic (23 E, 58.5 N) with x scaled by cos 56 deg, then a radial zoom
// centred on the Baltic (radius to the power 0.72), so Estonia is about 1.4 times larger than at the edges.
// Zoomed out, the plane morphs into Equal Earth (an equal-area world map, centred on 23 E, scaled to match at
// the Baltic) between zoom 2.8 and 1.2, and the radial zoom eases off between zoom 3.0 and 1.6, so nothing
// jumps; at the Europe zoom and closer the plane is exactly the old one.
// The Europe view: 12 W to 42 E, 35 to 71 N (Ireland, Brittany, northern Iberia, Crimea), fitted to the canvas.
// Framing (autoFrame, on by default): show() takes the points with weight at least frameMin and the asked
// place (else Estonia). All inside the Europe view: the Europe view, so a European slide looks as it always
// did. Otherwise the closest zoom that keeps them all inside the visible disc (backdrop < 1) or the inner 80 %
// of the canvas (a solid map), centred on them. The flight is van Wijk and Nuij's smooth zoom and pan (as
// d3.interpolateZoom): on a long jump it zooms out first, pans, and zooms in; eased in and out over `fly` ms.
// The heat: each point is a Gaussian (sigma = r at the local scale, at least 5 % of the canvas). Sets of
// up to 6 points (a judge answer) are broken into 5 offset sub-blobs each, placed by a hash of the point,
// so one answer is an irregular stain and not a disc. A set is scaled so its strongest place reaches
// min(1, total weight) in the view it is framed in: one answer at 0.6 confidence is a paler wash than ten
// neighbours agreeing. Blobs live in lat/lon and are projected every frame, so they ride along with the camera.
// Places beyond the canvas (whatever the frame leaves out) come in as a wash from the nearest edge, sliding
// there smoothly as they leave the canvas; offMap() gives their names and positions so the page can set them
// in its own type (or labels: true draws them on the canvas).
// The look: a soft glow, not a chart. A wide halo (the same points at 2.2 times the sigma) under a body
// whose front wanders with noise (bleed), both read through three-scale domain warping (slowly moving,
// small enough that a place stays put), granulation, no rim. Warm white at about 70 % at most (heat); on the light theme a graphite grey pigment.
// Lines: coastlines and lakes only, 1 px soft white at 35 % (light theme: graphite at 42 %), Estonia brighter (borders: true adds land
// borders, near Europe only). Redrawn on a 2D canvas only when the camera moves. The asked place is a small
// soft ring; no text on the canvas unless labels: true.
// lock (ai-estonia.html, asked 2026-11-20: "heat should not moving independently"): the heat holds to the map. No
// change over time (the warp is still), the warp rides with the map when it pans (anchored on the Baltic), a blob's
// size is in km only (minKm, no screen floor), no wash from places off the canvas, the weights drawn as given (no
// rescaling per view); max (blobs per set, 32; at most 64) lets one set use every slot. src: the outline file
// beside this one (world.json; world-fine.json has 10m detail around the Baltic).
// Drift: each old blob slides to the nearest new one while fading, each new one slides out of the
// nearest old one while growing, so heat travels across the map instead of blinking.

const MAX = 32; // blobs per set (two sets during a drift = 64 uniforms); o.max overrides
const VIEW = { lon: [-12, 42], lat: [35, 71] };
const ZOOM = { lon: 23, lat: 58.5, k: Math.cos((56 * Math.PI) / 180), R: 20, p: 0.72 };
const MORPH = [1.2, 2.8], EMPH = [1.6, 3.0]; // zoom ranges: Equal Earth below the first, the radial zoom above the second
const ESTONIA = { lat: 58.6, lon: 25.0 };

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec4 uP[64]; uniform int uN;
uniform sampler2D uLines; uniform sampler2D uLabels; uniform vec3 uAsk; uniform float uDark; uniform float uEdge; uniform float uBackdrop; uniform float uHeat; uniform vec3 uInk; uniform float uLinesOn; uniform float uFade; uniform vec3 uAskInk; uniform float uAskR; uniform float uGain; uniform float uGamma; uniform vec2 uAnchor;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
float field(vec2 p, float k){ float f = 0.; for (int i = 0; i < 64; i++) { if (i >= uN) break; vec4 q = uP[i]; vec2 d = p - q.xy; float z = q.z * k; f += q.w * exp(-dot(d, d) / (2. * z * z)); } return f; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float S = min(uRes.x, uRes.y);
  vec2 u = (px - uAnchor) / S;   // uAnchor: 0, 0 unless lock (then the Baltic on screen, so the warp pans with the map)
  float t = uTime * .025;
  // domain warp: bends the edges of the glow; small enough that a place stays where it is
  vec2 w1 = vec2(fbm(u * 3. + vec2(t, 0.)), fbm(u * 3. + vec2(5.2, 1.3) - vec2(0., t)));
  vec2 w2 = vec2(fbm(u * 7. + w1 * 2.5 + vec2(1.7, 9.2)), fbm(u * 7. + w1 * 2.5 + vec2(8.3, 2.8)));
  vec2 w3 = vec2(fbm(u * 19. + w2 * 3.), fbm(u * 19. + w2 * 3. + 7.7));
  vec2 q = px + (w1 - .5) * S * .04 + (w2 - .5) * S * .07 + (w3 - .5) * S * .03;
  // uGain, uGamma: contrast (asked 2026-11-18, "UK, central Europe too subtle, cannot see on projector"): weak places
  // gain more than strong ones, which are near full already; 1 and 1 = the look before
  float f = 1. - exp(-1.6 * uGain * field(q, 1.));
  float wide = 1. - exp(-1.2 * mix(1., uGain, .5) * field(px + (w1 - .5) * S * .06, 2.2));
  float bn = fbm(u * 11. + w2 * 2. + 3.1);
  // the glow: a wide soft halo, and a body that soaks out along a noisy front (bleed), no rim
  float th = .22 + (bn - .5) * .28;
  float body = smoothstep(th - .2, th + .2, f) * (.5 + .5 * f);
  float d = .58 * wide + .45 * body; // more halo than body: misty
  // granulation and paper: the pigment is uneven where it settles
  float gr = vnoise((px - uAnchor) * (3. / max(S / 240., 1.)) + 13.) * .5 + fbm(u * 40.) * .5;
  d *= .78 + .4 * gr;
  d = pow(clamp(d, 0., 1.), uGamma) * uHeat;
  float pn = fbm(px * .045) * .6 + vnoise(px * .7) * .4;
  float paper = uDark > .5 ? .035 + .035 * pn : .955 - .05 * pn;
  // the heat in the Estonian flag's blue (#0072CE); a lighter blue on dark paper
  vec3 ink = uInk.r >= 0. ? uInk : uDark > .5 ? vec3(.36, .62, .95) : vec3(0., .447, .808);   // ink: option, else the flag blue
  vec2 rr = (px / uRes - .5) * 2.;
  float radial = 1. - smoothstep(.62, 1.05, length(rr) + (bn - .5) * .2);
  // premultiplied layers: paper (solid when uBackdrop = 1, else a faint wash), then glow, lines, mark
  float bg = uBackdrop >= 1. ? 1. : uBackdrop * radial;
  vec4 acc = vec4(vec3(paper) * bg, bg);
  acc = vec4(ink * d, d) + acc * (1. - d);
  float line = texture2D(uLines, px / uRes).a * uLinesOn;
  acc = vec4(vec3(uDark > .5 ? 1. : .18) * line, line) + acc * (1. - line);
  float s = S / 240.;
  float r = length(px - uAsk.xy);
  // the asked place: a ring only, no dot, in the accent blue (asked 2026-11-16)
  float mark = (1. - smoothstep(.35 * s, 1.1 * s, abs(r - uAskR * s))) * .9;   // uAskR: the ring's radius (askR option, 4 by default)
  // and a soft glow around it in the same ink, like the heat's own halo (asked 2026-11-17: "same glow on circle too")
  float glow = 0.;   // no glow around the ring (asked 2026-11-17)
  float mk = min(1., max(mark, glow)) * uAsk.z;
  float ink2 = uDark > .5 ? 1. : .2;
  vec3 accent = uAskInk.r >= 0. ? uAskInk : uDark > .5 ? vec3(.36, .62, .95) : vec3(0., .447, .808);   // askInk: option
  acc = vec4(accent * mk, mk) + acc * (1. - mk);
  float lb = texture2D(uLabels, px / uRes).a * .85;
  acc = vec4(vec3(ink2) * lb, lb) + acc * (1. - lb);
  // the whole map fades out at its edges when it floats; or a plain edge fade
  if (uBackdrop < 1. && uFade > .5) acc *= radial;
  vec2 e = min(px, uRes - px) / S;
  float a = uEdge > 0. ? smoothstep(0., uEdge, min(e.x, e.y) + (bn - .5) * uEdge * .7) : 1.;
  gl_FragColor = acc * a;
}`;

const ease = (t) => t * t * (3 - 2 * t);
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const toPoints = (x) => (Array.isArray(x) ? x : x?.points ?? []);
const askedOf = (x) => (Array.isArray(x) ? null : x?.asked ?? null);
// A small deterministic random stream per point, so a place always stains the same way.
const rng = (lat, lon) => { let h = Math.floor((lat * 1000 + 7) * 7919 + lon * 1000 * 104729) >>> 0; return () => ((h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296); };

// Equal Earth (Savric, Patterson, Jenny 2018), in degrees, y up; scaled so a degree of latitude at the Baltic is 1.
const DEG = 180 / Math.PI;
const equalEarth = (lat, d) => {
  const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
  const l = Math.asin(M * Math.sin(lat / DEG)), l2 = l * l, l6 = l2 * l2 * l2;
  return [(((d / DEG) * Math.cos(l)) / (M * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2)))) * DEG, l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2)) * DEG];
};
const EE0 = equalEarth(ZOOM.lat, 0)[1], EEK = 1 / (equalEarth(ZOOM.lat + 0.5, 0)[1] - equalEarth(ZOOM.lat - 0.5, 0)[1]);
// The plane at a zoom: lat, lon -> x, y (degrees, y down, the Baltic at 0, 0).
function planeAt(zoom) {
  const m = 1 - sstep(MORPH[0], MORPH[1], zoom), p = lerp(1, ZOOM.p, sstep(EMPH[0], EMPH[1], zoom));
  return (lat, lon) => {
    const d = wrap(lon - ZOOM.lon);
    let x = d * ZOOM.k, y = ZOOM.lat - lat;
    if (m > 0) { const [ex, ey] = equalEarth(lat, d); x += (ex * EEK - x) * m; y += ((EE0 - ey) * EEK - y) * m; }
    if (p !== 1) { const r = Math.hypot(x, y); if (r > 1e-9) { const f = (ZOOM.R * (r / ZOOM.R) ** p) / r; x *= f; y *= f; } }
    return [x, y];
  };
}
// x, y on a plane -> lat, lon (Newton's method; the plane is smooth away from the Baltic itself).
function unplane(plane, tx, ty, lat, lon) {
  for (let i = 0; i < 20; i++) {
    const [x, y] = plane(lat, lon), ex = tx - x, ey = ty - y;
    if (Math.hypot(ex, ey) < 1e-7) break;
    const h = 1e-4, [xa, ya] = plane(lat + h, lon), [xb, yb] = plane(lat, lon + h);
    const a = (xa - x) / h, b = (xb - x) / h, c = (ya - y) / h, d = (yb - y) / h, det = a * d - b * c;
    if (!det) break;
    lat = Math.max(-85, Math.min(85, lat + (d * ex - b * ey) / det)); lon += (a * ey - c * ex) / det;
  }
  return { lat, lon: ZOOM.lon + wrap(lon - ZOOM.lon) };
}
// van Wijk and Nuij's smooth zoom and pan (as d3.interpolateZoom): [ux, uy, w] -> [ux, uy, w] for s in 0..1.
function zoomPath([ux0, uy0, w0], [ux1, uy1, w1], rho = Math.SQRT2) {
  const dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy, r2 = rho * rho, r4 = r2 * r2;
  if (d2 < 1e-12) { const S = Math.log(w1 / w0) / rho; return (t) => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(rho * t * S)]; }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1);
  const q0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), q1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (q1 - q0) / rho;
  return (t) => {
    if (t >= 1) return [ux1, uy1, w1];
    const s = t * S, u = (w0 / (r2 * d1)) * (Math.cosh(q0) * Math.tanh(rho * s + q0) - Math.sinh(q0));
    return [ux0 + u * dx, uy0 + u * dy, (w0 * Math.cosh(q0)) / Math.cosh(rho * s + q0)];
  };
}
const UK = 0.7; // lon -> flight units (about cos 45 deg)

export function createDriftMap(canvas, opts = {}) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) throw new Error('WebGL is not available');
  const o = { theme: 'dark', edge: 0, backdrop: 1, heat: 0.7, ink: null, askInk: null, askR: 4, gain: 2.2, gamma: 0.8, lines: true, fade: true, borders: false, labels: false, duration: 3000, fly: 2800, frameMin: 0.1, view: VIEW, loop: true, lock: false, minKm: 120, max: MAX, src: './world.json', ...opts };
  if (new URLSearchParams(location.search).get('contrast') === '0') { o.gain = 1; o.gamma = 1; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['uRes', 'uTime', 'uP', 'uN', 'uLines', 'uLabels', 'uAsk', 'uDark', 'uEdge', 'uBackdrop', 'uHeat', 'uInk', 'uLinesOn', 'uFade', 'uAskInk', 'uAskR', 'uGain', 'uGamma', 'uAnchor'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  const texture = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const lineTex = texture(), labelTex = texture();
  const lines = document.createElement('canvas'), labels = document.createElement('canvas');
  const buf = new Float32Array(256);

  let outline = o.outline ?? null, paths = null;
  let W = 0, H = 0;
  let from = { v: [] }, to = { v: [] }, pair = null, src = null, t0 = 0, dur = o.duration, manual = null;
  let askA = null, askB = null, raf = 0, dead = false, lineKey = '', labelKey = '', last = null;
  // the camera: where it is (cam), where it flies (fly), what it frames on a resize (framed), the Europe view
  let cam = null, fly = null, framed = null, europe = null, auto = true;

  if (!outline) {
    const get = (f) => fetch(new URL(f, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });
    get(o.src).catch(() => get('./outline.json')).then((j) => { outline = j; lineKey = ''; }).catch((e) => console.warn('map outline:', e.message));
  }

  const S_ = () => Math.max(1, Math.min(W, H));
  // A camera -> pixels: { at(lat, lon) -> [x, y], local(lat, lon) -> pixels per degree of latitude there }.
  function viewOf(c) {
    const plane = planeAt(c.zoom), [cx, cy] = plane(c.lat, c.lon), s = (S_() * 2 ** c.zoom) / 360;
    const at = (lat, lon) => { const [x, y] = plane(lat, lon); return [W / 2 + (x - cx) * s, H / 2 + (y - cy) * s]; };
    const local = (lat, lon) => { const a = at(lat - 0.5, lon), b = at(lat + 0.5, lon), e = at(lat, lon - 0.5 / ZOOM.k), d = at(lat, lon + 0.5 / ZOOM.k); return (Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.hypot(e[0] - d[0], e[1] - d[1])) / 2; };
    return { at, local, cam: c, key: `${W}x${H}|${c.lat.toFixed(5)},${c.lon.toFixed(5)},${c.zoom.toFixed(5)}` };
  }
  // The Europe view: the view box (o.view) fitted to the canvas, as the map has always been.
  function europeCam() {
    const v = o.view, plane = planeAt(9), edge = [];
    for (let i = 0; i <= 40; i++) {
      const a = lerp(v.lon[0], v.lon[1], i / 40), b = lerp(v.lat[0], v.lat[1], i / 40);
      edge.push(plane(v.lat[0], a), plane(v.lat[1], a), plane(b, v.lon[0]), plane(b, v.lon[1]));
    }
    const xs = edge.map((p) => p[0]), ys = edge.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = Math.min(Math.max(W, 1) / (x1 - x0), Math.max(H, 1) / (y1 - y0));
    // the centre back to lat, lon: undo the radial zoom, then the equirectangular
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r1 = Math.hypot(cx, cy), f = r1 > 1e-9 ? (ZOOM.R * (r1 / ZOOM.R) ** (1 / ZOOM.p)) / r1 : 1;
    return { lat: ZOOM.lat - cy * f, lon: ZOOM.lon + (cx * f) / ZOOM.k, zoom: Math.log2((s * 360) / S_()) };
  }
  const inEurope = (p) => p.lon >= o.view.lon[0] && p.lon <= o.view.lon[1] && p.lat >= o.view.lat[0] && p.lat <= o.view.lat[1];
  // The view that frames these places: Europe when they are all in it, else the closest zoom that keeps them
  // inside the visible disc (a floating map) or the inner 80 % (a solid one), centred on them.
  function frameAll(pts) {
    if (!pts.length || pts.every(inEurope)) return europe;
    const float = o.backdrop < 1, RHO = 0.62;
    const fitAt = (zoom) => {
      const plane = planeAt(zoom), xy = pts.map((p) => plane(p.lat, p.lon));
      const xs = xy.map((q) => q[0]), ys = xy.map((q) => q[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      let need = 1e-9;
      for (const [x, y] of xy) {
        const nx = (x - cx) / (W / 2 || 1), ny = (y - cy) / (H / 2 || 1);
        need = Math.max(need, float ? Math.hypot(nx, ny) / RHO : Math.max(Math.abs(nx), Math.abs(ny)) / 0.8);
      }
      return { plane, cx, cy, smax: 1 / need };
    };
    let lo = -1, hi = europe.zoom;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if ((S_() * 2 ** mid) / 360 <= fitAt(mid).smax) lo = mid; else hi = mid; }
    const f = fitAt(lo);
    const lat = pts.reduce((a, p) => a + p.lat, 0) / pts.length, lon = ZOOM.lon + pts.reduce((a, p) => a + wrap(p.lon - ZOOM.lon), 0) / pts.length;
    return { ...unplane(f.plane, f.cx, f.cy, lat, lon), zoom: lo };
  }
  const WORLD = [{ lat: 70, lon: -150 }, { lat: 72, lon: 175 }, { lat: -52, lon: -70 }, { lat: -45, lon: 168 }, { lat: -35, lon: 20 }];
  function frameOf(inputs, asked) {
    const pts = inputs.flatMap((x) => toPoints(x)).filter((p) => p && p.w >= o.frameMin && Number.isFinite(p.lat)).map((p) => ({ lat: p.lat, lon: p.lon }));
    const a = asked ?? inputs.map(askedOf).find(Boolean) ?? ESTONIA;
    pts.push({ lat: a.lat, lon: a.lon });
    return frameAll(pts);
  }
  const reframe = () => (framed === 'europe' ? europe : framed === 'world' ? frameAll(WORLD) : framed ? frameOf(framed.inputs, framed.asked) : cam ?? europe);

  function camNow(now) {
    if (!fly) return cam;
    const t = (now - fly.t0) / fly.dur;
    if (t >= 1) { cam = fly.to; fly = null; return cam; }
    const [ux, uy, w] = fly.path(easeIO(Math.max(0, t)));
    return { lon: ZOOM.lon + wrap(ux / UK), lat: -uy, zoom: Math.log2(360 / w) };
  }
  const target = () => fly?.to ?? cam;
  const same = (a, b) => Math.abs(a.zoom - b.zoom) < 1e-4 && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(wrap(a.lon - b.lon)) < 1e-4;
  function flyTo(c, duration = o.fly) {
    const now = performance.now(), a = camNow(now);
    if (fly && same(fly.to, c)) return;
    cam = a; fly = null;
    if (same(a, c) || !(duration > 0)) { cam = c; return; }
    const u = (q) => [wrap(q.lon - ZOOM.lon) * UK, -q.lat, 360 / 2 ** q.zoom];
    fly = { t0: now, dur: duration, to: c, path: zoomPath(u(a), u(c)) };
  }

  function fit() {
    W = canvas.width; H = canvas.height;
    europe = europeCam();
    cam = reframe(); fly = null;
    lineKey = ''; labelKey = '';
  }

  // A set as blobs in lat, lon: { lat, lon, r, ox, oy, sf, w, tag, tw, ta }: a place (r in km), an offset and
  // a size as shares of the place's sigma (a sub-blob), weight, and the name shown when it is off the map.
  const built = new WeakMap();
  function build(input) {
    const pts = toPoints(input);
    if (built.has(pts)) return built.get(pts);
    const use = pts.filter((p) => p && p.w > 0 && Number.isFinite(p.lat)).sort((a, b) => b.w - a.w);
    const split = use.length <= 6;
    let v = [];
    for (const p of use) {
      const base = { lat: p.lat, lon: p.lon, r: p.r ?? 120, tag: p.name ?? null, tw: p.w, ta: 1 };
      if (!split) { v.push({ ...base, ox: 0, oy: 0, sf: 1, w: p.w }); continue; }
      const rand = rng(p.lat, p.lon); // an irregular stain: one core and four offset lobes
      const parts = [0.4, ...Array.from({ length: 4 }, () => 0.08 + rand() * 0.14)];
      const sum = parts.reduce((a, b) => a + b, 0);
      parts.forEach((k, i) => {
        const a = rand() * Math.PI * 2, d = i ? 0.3 + rand() * 0.35 : 0.1 * rand();
        v.push({ ...base, tag: i ? null : base.tag, ox: Math.cos(a) * d, oy: Math.sin(a) * d, sf: i ? 0.42 + rand() * 0.25 : 0.75, w: (p.w * k) / sum });
      });
    }
    v = v.sort((a, b) => b.w - a.w).slice(0, Math.min(64, o.max));
    const b = { v, total: use.reduce((a, p) => a + p.w, 0), key: '', scaled: null };
    built.set(pts, b);
    return b;
  }
  // ...scaled so its strongest place reaches min(1, total weight), in this view.
  function scaled(input, view) {
    const b = build(input);
    if (b.key !== view.key) {
      const v = pixelize(b.v, view).v;
      const peak = Math.max(...v.map((p) => v.reduce((a, q) => a + q.w * Math.exp(-((p.x - q.x) ** 2 + (p.y - q.y) ** 2) / (2 * q.s * q.s)), 0)), 1e-9);
      const k = o.lock ? 1 : Math.min(1, b.total) / peak;
      b.key = view.key; b.scaled = { v: b.v.map((p) => ({ ...p, w: p.w * k })) };
    }
    return b.scaled;
  }
  // Blobs -> pixels {x, y, s, w}, and the names of the places off the canvas {x, y, name, w, side, a}.
  function pixelize(blobs, view) {
    const S = S_(), v = [], tags = new Map();
    for (const b of blobs) {
      const loc = view.local(b.lat, b.lon);
      let [x, y] = view.at(b.lat, b.lon), s = o.lock ? (Math.max(b.r, o.minKm) / 111) * loc : Math.max((b.r / 111) * loc, S * 0.05), w = b.w;
      const dx = x - W / 2, dy = y - H / 2, off = o.lock ? 0 : sstep(1, 1.3, Math.max(Math.abs(dx) / (W / 2), Math.abs(dy) / (H / 2)));
      if (off > 0) { // beyond the canvas: a wash bleeding in from the edge it lies beyond, with its name
        const L = Math.hypot(dx, dy) || 1;
        let ex, ey, se;
        if (o.backdrop < 1) { // floating map: on the rim of the radial fade (0.9 of the way out), where it is half seen
          const k = 0.9 / Math.hypot(dx / (W / 2), dy / (H / 2));
          ex = W / 2 + dx * k; ey = H / 2 + dy * k; se = S * 0.09;
        } else { // a solid map: against the canvas edge, inside the faded edge if there is one
          const m = Math.max(S * 0.04, o.edge * S * 0.9);
          const f = Math.min((W / 2 - m) / Math.abs(dx || 1e-9), (H / 2 - m) / Math.abs(dy || 1e-9));
          ex = W / 2 + dx * f; ey = H / 2 + dy * f; se = S * 0.11;
        }
        if (b.tag && b.ta > 0.05) {
          const in_ = S * 0.07, side = Math.abs(dx) / (W / 2) > Math.abs(dy) / (H / 2) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'top' : 'bottom';
          const tx = Math.min(W - in_, Math.max(in_, ex - (dx / L) * in_)), ty = Math.min(H - in_ * 0.6, Math.max(in_ * 0.6, ey - (dy / L) * in_ * 0.6));
          const a = off * b.ta, old = tags.get(b.tag);
          if (!old || old.a < a) tags.set(b.tag, { x: tx, y: ty, name: b.tag, w: Math.min(1, b.tw), side, a });
        }
        x = lerp(x, ex, off); y = lerp(y, ey, off); s = lerp(s, se, off); w *= 1 - 0.2 * off;
      }
      v.push({ x: x + b.ox * s, y: y + b.oy * s, s: b.sf * s, w });
    }
    return { v, tags: [...tags.values()].filter((g) => g.a > 0.05) };
  }

  // Each blob of A paired with the nearest of B and the other way round, in the view the drift ends in.
  function pairOf(A, B, view) {
    const a = pixelize(A.v, view).v, b = pixelize(B.v, view).v;
    const near = (p, set) => { let k = -1, d = Infinity; set.forEach((q, i) => { const e = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (e < d) { d = e; k = i; } }); return k; };
    return { ab: a.map((p) => near(p, b)), ba: b.map((p) => near(p, a)) };
  }
  const blend = (a, b, e, w, ta, own) => ({ lat: lerp(a.lat, b.lat, e), lon: a.lon + wrap(b.lon - a.lon) * e, r: lerp(a.r, b.r, e), ox: lerp(a.ox, b.ox, e), oy: lerp(a.oy, b.oy, e), sf: lerp(a.sf, b.sf, e), w, tag: own.tag, tw: own.tw, ta });
  function mix(A, B, P, t) {
    const e = ease(Math.min(1, Math.max(0, t))), v = [];
    A.v.forEach((a, i) => { const b = B.v[P.ab[i]] ?? a; v.push(blend(a, b, e, a.w * (1 - e), a.ta * (1 - e), a)); });
    B.v.forEach((b, i) => { const a = A.v[P.ba[i]] ?? b; v.push(blend(a, b, e, b.w * e, b.ta * e, b)); });
    return v;
  }
  const askAt = (a, b, t) => {
    if (!a && !b) return null;
    if (!a || !b) return a ?? b;
    const e = ease(t);
    return { lat: lerp(a.lat, b.lat, e), lon: a.lon + wrap(b.lon - a.lon) * e, label: e < 0.5 ? a.label : b.label };
  };

  function state(now) {
    const view = viewOf(camNow(now));
    let geo, ask;
    if (manual) {
      const tv = viewOf(target()), A = scaled(manual.a, tv), B = scaled(manual.b, tv);
      if (manual.A !== A || manual.B !== B) { manual.A = A; manual.B = B; manual.P = pairOf(A, B, tv); }
      geo = mix(A, B, manual.P, manual.t); ask = askAt(manual.askA, manual.askB, manual.t);
    } else {
      const t = dur > 0 ? Math.min(1, (now - t0) / dur) : 1;
      geo = mix(from, to, pair ?? { ab: [], ba: [] }, t); ask = askAt(askA, askB, t);
    }
    return { view, geo, ask, ...pixelize(geo, view) };
  }

  const upload = (t, c) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); };
  // The outline as lat, lon arrays per kind, made once per file.
  function linesOf() {
    if (paths?.src === outline) return paths;
    const q = outline.scale ?? 100, kinds = {};
    for (const [kind, ...xy] of outline.lines) {
      const a = new Float32Array(xy.length);
      for (let i = 0; i < xy.length; i += 2) { a[i] = xy[i + 1] / q; a[i + 1] = xy[i] / q; }
      (kinds[kind] ??= []).push(a);
    }
    return (paths = { src: outline, kinds });
  }
  let lastLines = 0, settle = 0;
  function drawLines(view) {
    const key = `${view.key}|${!!outline}|${o.theme}|${o.borders}`;
    // moving (redrawn within the last 150 ms): no blur, which costs most at full screen; once still, drawn once more with
    // it (2026-11-20: "map scroll is super janky")
    const now = performance.now(), moving = now - lastLines < 150;
    if (key === lineKey) { if (settle && now - lastLines > 150) { settle = 0; lineKey = ''; drawLines(view); } return; }
    lineKey = key; lastLines = now; settle = moving ? 1 : 0;
    if (lines.width !== W || lines.height !== H) { lines.width = W; lines.height = H; }
    const c = lines.getContext('2d');
    c.clearRect(0, 0, W, H);
    if (outline) {
      const px = o.pixelRatio ?? (canvas.clientWidth ? W / canvas.clientWidth : 1);
      // coastlines and lakes thin and soft; Estonia a little brighter; land borders only when asked for
      const dark = o.theme === 'dark';
      const style = { 0: dark ? 0.35 : 0.42, 2: dark ? 0.25 : 0.3, 3: dark ? 0.6 : 0.7, 1: o.borders ? 0.18 : 0 };
      c.filter = settle ? 'none' : `blur(${(0.35 * px).toFixed(2)}px)`;
      c.lineWidth = px;
      c.lineJoin = 'round';
      c.strokeStyle = '#fff';
      const M = Math.max(W, H) * 0.5;
      for (const kind of [1, 2, 0, 3]) {
        const list = linesOf().kinds[kind];
        if (!style[kind] || !list) continue;
        c.globalAlpha = style[kind];
        c.beginPath();
        for (const a of list) {
          let pd = 0, pin = false;
          // moving: every third point (the full detail comes back with the blur once still)
          const st2 = settle && a.length > 12 ? 6 : 2;
          for (let i = 0; i < a.length; i = i + st2 >= a.length && i < a.length - 2 ? a.length - 2 : i + st2) {
            const [x, y] = view.at(a[i], a[i + 1]), d = wrap(a[i + 1] - ZOOM.lon);
            const inside = x > -M && x < W + M && y > -M && y < H + M;
            // a break at the seam behind the map (157 W); runs far outside the canvas are skipped
            if (i && Math.abs(d - pd) < 180 && (inside || pin)) c.lineTo(x, y); else c.moveTo(x, y);
            pd = d; pin = inside;
          }
        }
        c.stroke();
      }
      c.filter = 'none';
    }
    upload(lineTex, lines);
  }
  function drawLabels(view, ask, tags) {
    const key = o.labels ? `${view.key}|${ask ? `${ask.lat.toFixed(2)},${ask.lon.toFixed(2)},${ask.label}` : ''}|${tags.map((g) => `${g.name}:${g.a.toFixed(2)}:${g.x.toFixed(0)},${g.y.toFixed(0)}`).join(',')}` : `${W}x${H}`;
    if (key === labelKey) return;
    labelKey = key;
    labels.width = W; labels.height = H;
    const c = labels.getContext('2d');
    c.clearRect(0, 0, W, H);
    if (o.labels) {
      const S = S_();
      c.font = `${Math.round(S / 26)}px system-ui, sans-serif`;
      c.textBaseline = 'middle';
      if (ask?.label) {
        const [x, y] = view.at(ask.lat, ask.lon);
        const right = x > W * 0.72;
        c.globalAlpha = 0.85; c.textAlign = right ? 'right' : 'left';
        c.fillText(ask.label, x + (right ? -1 : 1) * S * 0.035, y - S * 0.03);
      }
      c.font = `italic ${Math.round(S / 30)}px system-ui, sans-serif`;
      for (const g of tags) {
        c.globalAlpha = 0.75 * g.a;
        c.textAlign = g.side === 'left' ? 'left' : g.side === 'right' ? 'right' : 'center';
        c.fillText(g.name, g.x, g.y);
      }
    }
    upload(labelTex, labels);
  }

  function render(now = performance.now()) {
    if (dead) return;
    if (canvas.width !== W || canvas.height !== H || !europe) fit();
    const st = (last = state(now)), v = st.v;
    drawLines(st.view);
    drawLabels(st.view, st.ask, st.tags);
    buf.fill(0);
    const n = Math.min(64, v.length);
    for (let i = 0; i < n; i++) buf.set([v[i].x, v[i].y, v[i].s, v[i].w], i * 4);
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uTime, o.lock ? 0 : now / 1000);
    { const p = o.lock ? st.view.at(ZOOM.lat, ZOOM.lon) : [0, 0]; gl.uniform2f(U.uAnchor, p[0], p[1]); }
    gl.uniform4fv(U.uP, buf);
    gl.uniform1i(U.uN, n);
    const a = st.ask ? st.view.at(st.ask.lat, st.ask.lon) : [0, 0];
    gl.uniform3f(U.uAsk, a[0], a[1], st.ask ? 1 : 0);
    gl.uniform1f(U.uDark, o.theme === 'dark' ? 1 : 0);
    gl.uniform1f(U.uEdge, o.edge);
    gl.uniform1f(U.uBackdrop, o.backdrop);
    gl.uniform3fv(U.uInk, o.ink ?? [-1, -1, -1]); gl.uniform1f(U.uLinesOn, o.lines ? 1 : 0); gl.uniform1f(U.uFade, o.fade ? 1 : 0); gl.uniform3fv(U.uAskInk, o.askInk ?? [-1, -1, -1]); gl.uniform1f(U.uAskR, o.askR); gl.uniform1f(U.uGain, o.gain); gl.uniform1f(U.uGamma, o.gamma);
    gl.uniform1f(U.uHeat, o.heat);
    gl.uniform1i(U.uLines, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lineTex);
    gl.uniform1i(U.uLabels, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, labelTex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const tick = (now) => { if (!window.deckPaused) render(now); raf = requestAnimationFrame(tick); };   // not while its page is paused (talk.html)
  fit();
  if (o.loop) raf = requestAnimationFrame(tick);

  return {
    // Drift from whatever is on screen now to these points, and (autoFrame) fly to the view that frames them.
    show(input, { asked, duration = o.duration } = {}) {
      const now = performance.now();
      const cur = state(now);
      from = { v: cur.geo.filter((p) => p.w > 0.01).sort((a, b) => b.w - a.w).slice(0, MAX).map((p) => ({ ...p, ta: p.ta > 0.5 ? 1 : 0 })) };
      askA = cur.ask;
      manual = null; src = input; dur = duration; t0 = now;
      askB = asked ?? askedOf(input) ?? askA;
      if (auto) { framed = { inputs: [input], asked: askB }; flyTo(frameOf([input], askB)); }
      const tv = viewOf(target());
      to = scaled(input, tv);
      pair = pairOf(from, to, tv);
    },
    // The room's morph factor, frame by frame: t = 0 shows a, t = 1 shows b. (autoFrame: a new pair flies to frame both.)
    setBlend(t, a, b, { askedA, askedB } = {}) {
      const changed = !manual || manual.a !== a || manual.b !== b;
      manual = { ...(changed ? {} : manual), t, a, b, askA: askedA ?? askedOf(a) ?? askA ?? askB, askB: askedB ?? askedOf(b) ?? askB ?? askA };
      if (changed && auto) { framed = { inputs: [a, b], asked: manual.askB }; flyTo(frameOf([a, b], manual.askB)); }
    },
    // Fly to a view: { lat, lon, zoom } (see "The camera"), or 'europe', or 'world'. duration 0 jumps.
    setView(v, { duration = o.fly } = {}) {
      framed = v === 'europe' || v === 'world' ? v : null;
      flyTo(v === 'europe' ? europe : v === 'world' ? frameAll(WORLD) : { lat: v.lat, lon: v.lon, zoom: v.zoom }, duration);
    },
    // Fly to the view that frames these points (an entry or a point array, or a list of them) and the asked place.
    frame(input, { asked, duration = o.fly } = {}) {
      const inputs = Array.isArray(input) && input.length && !Number.isFinite(input[0]?.lat) ? input : [input];
      framed = { inputs, asked }; flyTo(frameOf(inputs, asked), duration);
    },
    // On (the default): show() and setBlend() frame every new set. Off: the view stays where it is put.
    autoFrame(on = true) { auto = !!on; },
    getView() { const c = camNow(performance.now()); return { lat: c.lat, lon: c.lon, zoom: c.zoom }; },
    setTheme(theme) { o.theme = theme; },
    resize() { fit(); const tv = viewOf(target()); if (src && !manual) { to = scaled(src, tv); pair = pairOf(from, to, tv); } },
    render,
    project: (lat, lon) => (last?.view ?? viewOf(camNow(performance.now()))).at(lat, lon),
    // places off the map now showing, for the page to name in its own type: [{ x, y, name, w, side, a }] in canvas pixels
    offMap: () => (last ?? state(performance.now())).tags,
    destroy() { dead = true; cancelAnimationFrame(raf); },
  };
}
