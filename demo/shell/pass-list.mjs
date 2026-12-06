// demo/shell/pass-list.mjs: the pass list both runners read (passes.mjs in the browser, rig/vis/passes.c on the Pi),
// and the CPU half of each pass: uniform maths and the weak block model. Plain JS, no DOM, importable by node.
// plans/plan-building-blocks.md section 10.2.
//
// A list:  { screen: { w, h }, targets, data, steps }
//   target  { name, w, h, format: 'half' | '8', pingpong, mips }   half falls back to 8 bit where it cannot be drawn
//   data    { name, kind: 'line' (1 x n float texture) | 'block' (w x h RGBA8 texture) | 'points' (n vec2 vertices)
//             | 'table' (w x h R32F texture), n | w, h }
//   step    { program, kind: 'full' | 'lines' | 'points', inputs: { sampler: ref }, output: target name | 'screen',
//             uniforms: [names], clear, blend: 'add', points: data name (lines only), n: points drawn (points only) }
//   a slot   { program: 'slot', frag: body, ... }  a fragment body somebody edits, over fullVert; each runner swaps it
//             live and keeps the last good one (passes.mjs swap(), passes.c's `program <step> <base64>` line)
// A ref is a target name (the buffer written last), `name^` (a ping-pong target's other buffer) or a data name.
// Writing a ping-pong target writes its other buffer and makes it the last written; a mips target regrows its chain.
// A frame: { uniforms: [ { name: value } per step ], data: { name: typed array }, count: { points: n }, off: [step],
//   row: { table name: row index } }   a step in `off` clears its output and draws nothing; a table named in `row`
//   carries that one row, otherwise the whole table.

import { createCloudHistory } from './cloud-history.mjs';
import { MIRROR_SOURCE } from './passes-glsl.mjs';
import { findParams } from './code-lang.mjs';

export const TRACE_N = 2048, LINE_N = 1024;

/** Programs by name: one vertex body, one fragment body (passes-glsl.mjs), the attribute slots. */
export const PROGRAMS = {
  trace: { vert: 'traceVert', frag: 'traceFrag', attrs: { corner: 0, p0: 1, p1: 2 } },
  feedback: { vert: 'fullVert', frag: 'feedbackFrag', attrs: { a: 0 } },
  yoke: { vert: 'fullVert', frag: 'yokeFrag', attrs: { a: 0 } },
  weak: { vert: 'fullVert', frag: 'weakFrag', attrs: { a: 0 } },
  present: { vert: 'fullVert', frag: 'presentFrag', attrs: { a: 0 } },
  bands: { vert: 'fullVert', frag: 'bandsFrag', attrs: { a: 0 } },
  cloud: { vert: 'cloudVert', frag: 'cloudFrag', attrs: {} },
  mirror: { vert: 'fullVert', frag: 'mirrorFrag', attrs: { a: 0 } },
  copy: { vert: 'fullVert', frag: 'copyFrag', attrs: { a: 0 } },
};

/** The mirror's modes by number, as its `mode` uniform takes them. */
export const MIRROR_MODES = ['through', 'left right', 'top bottom', 'four', 'kaleidoscope', 'tiles', 'polar'];
const modeOf = (m) => (typeof m === 'string' ? Math.max(0, MIRROR_MODES.indexOf(m)) : Math.max(0, Math.min(MIRROR_MODES.length - 1, Math.round(m))));

export const hsv = (h) => { const f = (n) => { const k = (n + h * 6) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };

/** Uniform values per program from a pass's knobs and its output size; `float` says whether half float is drawn. */
export const UNIFORMS = {
  trace: ({ hue = 0, sat = 1, gain = 1, scale = 2.4 } = {}, { w, h }) =>
    ({ res: [w, h], scale, width: Math.max(2, h / 160), colour: hsv(((hue % 1) + 1) % 1).map((c) => 1 - sat * (1 - c)), gain: 1.6 * gain }),
  // drift and spin: the zoom and turn a frame with both knobs at 0, so a calm page can slow the whole tunnel down
  feedback: ({ zoom = 0, rotate = 0, shift = 0.02, decay = 0.88, drift = 0.004, spin = 0.001, dt = 1 / 60 } = {}, { w, h }, { float = true } = {}) => {
    const k = dt * 60;
    return { zoom: (1 + drift + 0.05 * zoom) ** k, turn: (spin + 0.03 * rotate) * k, shift: shift * k,
      decay: (float ? decay : decay - 0.03) ** k, asp: [w / h, 1] };
  },
  yoke: ({ bend = 0 } = {}) => ({ depth: 0.12 * bend }),
  weak: ({ block = 16 } = {}, { w, h }) => ({ res: [w, h], block }),
  present: ({ lines = 1, bright = 1.15 } = {}) => ({ lines, bright }),
  // fit: the picture cover fitted into the output (its share of the picture per output unit, across and down)
  // grid: the points across and deep; size: the history's columns and rows; warm -1 to 1, shimmer and glow 0 to 1 from the page
  cloud: ({ t = 0, head = 0, size = [160, 72], grid = [240, 90], gain = 1, swell = 0.3, shimmer = 0, warm = 0, glow = 1 } = {}, { w, h }) =>
    ({ res: [w, h], grid, size, t, head, gain, swell, shimmer, warm, glow }),
  // mode a number or a MIRROR_MODES name; segments 1 to 64 (the board's clamp); turn 0 to 1 turns of the mirror lines;
  // centre 0 to 1; fit defaults to a source that fills the output
  mirror: ({ mode = 4, segments = 8, turn = 0, centre, zoom = 1, fit } = {}, { w, h }) =>
    ({ res: [w, h], mode: modeOf(mode), segments: Math.max(1, Math.min(64, segments)), turn, centre: centre || [0.5, 0.5], zoom, fit: fit || [w / h, 1] }),
  copy: () => ({}),
  bands: ({ rows = 1024, keep = 0, fit = [1, 1], t = 0 } = {}, { w, h }) => ({ rows, keep, t, res: [w, h], fit: [fit[0], fit[1], 0, 0] }),
};

// ── weak: weak.c's weak digital signal. Per frame a seeded block model decides, for each 16 px block, what arrives:
// the new picture (clean), the last one kept (stale), the last one moved by one wrong motion vector per burst
// (smear), the block's average (flat), a tint, or only the change since the last frame on top of a damaged block
// (residual), which is how an old scene shows through a new one until a key frame heals it.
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

/** The base figure /kit/video/ draws: two sines a fifth apart at time `t` s, as points (x, y interleaved) and a line. */
export function twoSines(t, ratio = 1.5, points = new Float32Array(TRACE_N * 2), line = new Float32Array(LINE_N)) {
  for (let i = 0; i < TRACE_N; i++) {
    const p = t * 2 + i / 48000 * 2 * Math.PI * 110;
    points[2 * i] = 0.3 * Math.sin(p); points[2 * i + 1] = 0.3 * Math.sin(p * ratio + 0.4);
  }
  for (let i = 0; i < LINE_N; i++) line[i] = points[2 * (TRACE_N - LINE_N + i)] + points[2 * (TRACE_N - LINE_N + i) + 1];
  return { points, line };
}

// ── two lists, the first two blocks of /ambient/below/ (section 10.7 step 0), and their frames ──

/** Base figure into feedback, onto the screen. */
export function figureFeedbackList({ w = 640, h = 360 } = {}) {
  return {
    screen: { w, h },
    targets: [{ name: 'fig', w, h, format: 'half' }, { name: 'fb', w, h, format: 'half', pingpong: true }],
    data: [{ name: 'points', kind: 'points', n: TRACE_N }],
    steps: [
      { program: 'trace', kind: 'lines', points: 'points', inputs: {}, output: 'fig', clear: true, blend: 'add', uniforms: ['res', 'scale', 'width', 'colour', 'gain'] },
      { program: 'feedback', kind: 'full', inputs: { prev: 'fb', fresh: 'fig' }, output: 'fb', uniforms: ['zoom', 'turn', 'shift', 'decay', 'asp'] },
      { program: 'present', kind: 'full', inputs: { img: 'fb' }, output: 'screen', uniforms: ['lines', 'bright'] },
    ],
  };
}
/** Frame `i` of figureFeedbackList at 60 fps. */
export function figureFeedbackFrame(list, i, { hue = 0.78, zoom = 0.3, rotate = 0.2, float = true } = {}) {
  const { w, h } = list.screen, { points } = twoSines(i / 60);
  return {
    uniforms: [UNIFORMS.trace({ hue }, { w, h }), UNIFORMS.feedback({ zoom, rotate, dt: 1 / 60 }, { w, h }, { float }), UNIFORMS.present({})],
    data: { points }, count: { points: TRACE_N }, off: [],
  };
}

/** Base figure through the weak signal, onto the screen. One frame here is one broadcast frame. */
export function weakList({ w = 640, h = 360, block = 16 } = {}) {
  const bw = Math.ceil(w / block), bh = Math.ceil(h / block);
  return {
    screen: { w, h }, block,
    targets: [{ name: 'fresh', w, h, format: '8', pingpong: true, mips: true }, { name: 'shown', w, h, format: '8', pingpong: true }],
    data: [{ name: 'points', kind: 'points', n: TRACE_N }, { name: 'state', kind: 'block', w: bw, h: bh }],
    steps: [
      { program: 'trace', kind: 'lines', points: 'points', inputs: {}, output: 'fresh', clear: true, blend: 'add', uniforms: ['res', 'scale', 'width', 'colour', 'gain'] },
      { program: 'weak', kind: 'full', inputs: { fresh: 'fresh', before: 'fresh^', shown: 'shown', state: 'state' }, output: 'shown', uniforms: ['res', 'block'] },
      { program: 'present', kind: 'full', inputs: { img: 'shown' }, output: 'screen', uniforms: ['lines', 'bright'] },
    ],
  };
}
/** A frame source for weakList: the model is stateful, so frames are made in order. A cut at `cutAt` changes the figure. */
export function weakFrames(list, { seed = 7, signal = 0.4, hue = 0.78, cutAt = 30 } = {}) {
  const { w, h } = list.screen, st = list.data.find((d) => d.name === 'state');
  const model = createWeakModel({ bw: st.w, bh: st.h, seed });
  let i = 0;
  return () => {
    const cut = i === cutAt, ratio = i >= cutAt ? 4 / 3 : 1.5, { points } = twoSines(i / 25, ratio);
    model.step(signal, cut); i++;
    return {
      uniforms: [UNIFORMS.trace({ hue }, { w, h }), UNIFORMS.weak({ block: list.block }, { w, h }), UNIFORMS.present({})],
      data: { points, state: model.state }, count: { points: TRACE_N }, off: [],
    };
  };
}

// ── mirror: the base figure folded, then present, as the MIRROR block on /kit/video/ draws it ──

/** Base figure into the mirror, onto the screen. */
export function mirrorList({ w = 640, h = 360 } = {}) {
  return {
    screen: { w, h },
    targets: [{ name: 'fig', w, h, format: 'half' }, { name: 'mir', w, h, format: 'half' }],
    data: [{ name: 'points', kind: 'points', n: TRACE_N }],
    steps: [
      { program: 'trace', kind: 'lines', points: 'points', inputs: {}, output: 'fig', clear: true, blend: 'add', uniforms: ['res', 'scale', 'width', 'colour', 'gain'] },
      { program: 'mirror', kind: 'full', inputs: { img: 'fig' }, output: 'mir', uniforms: ['res', 'mode', 'segments', 'turn', 'centre', 'zoom', 'fit'] },
      { program: 'present', kind: 'full', inputs: { img: 'mir' }, output: 'screen', uniforms: ['lines', 'bright'] },
    ],
  };
}
/** Frame `i` of mirrorList at 60 fps; `mode` a number, a name, or a function of i. */
export function mirrorFrame(list, i, { hue = 0.78, mode = 4, segments = 8, turn = 0, centre } = {}) {
  const { w, h } = list.screen, { points } = twoSines(i / 60);
  return {
    uniforms: [UNIFORMS.trace({ hue }, { w, h }), UNIFORMS.mirror({ mode: typeof mode === 'function' ? mode(i) : mode, segments, turn, centre }, { w, h }), UNIFORMS.present({})],
    data: { points }, count: { points: TRACE_N }, off: [],
  };
}

// ── /shader/mirror/: a code box body (a slot) draws the source, the mirror folds it into wedges, copy shows it ──

/** The source target covers the disc the fold reads: 2.06 output heights across, square. */
export const MIRROR_SPAN = 2.06;
/** Slot (body) into a square `src`, mirror (kaleidoscope) into `out`, copy to the screen. Next frame the slot reads
 *  `out` as uPrev, the feedback. */
export function mirrorSourceList({ w = 640, h = 360, body = MIRROR_SOURCE } = {}) {
  const s = 2 * Math.ceil(h * MIRROR_SPAN / 2);
  return {
    screen: { w, h }, span: MIRROR_SPAN,
    targets: [{ name: 'src', w: s, h: s, format: '8' }, { name: 'out', w, h, format: '8' }],
    data: [],
    steps: [
      { program: 'slot', frag: body, kind: 'full', inputs: { uPrev: 'out' }, output: 'src', uniforms: ['uT', 'uRes', 'uSegments'] },
      { program: 'mirror', kind: 'full', inputs: { img: 'src' }, output: 'out', uniforms: ['res', 'mode', 'segments', 'turn', 'centre', 'zoom', 'fit'] },
      { program: 'copy', kind: 'full', inputs: { img: 'out' }, output: 'screen', uniforms: [] },
    ],
  };
}
/** The knob uniforms a body declares (code-lang.mjs glsl), each at its annotated default: `{ name: value }`. */
export function slotDefaults(body) {
  return Object.fromEntries(findParams(body, 'glsl').map((p) => [p.name, p.value]));
}
const listDefaults = new WeakMap();
/** Frame `i` of mirrorSourceList: uT rises by 1/30 a rendered frame, as mirror-shader.mjs's does; `t` overrides it.
 *  uSegments, for a body that reads it, is `segments` unless given. `params` are the body's knob uniforms by name;
 *  left out, the list body's annotated defaults, so a runner with no knobs (the Pi feed) draws the default picture. */
export function mirrorSourceFrame(list, i, { segments = 8, uSegments, t, params } = {}) {
  const src = list.targets[0], { w, h } = list.screen;
  if (!params && !listDefaults.has(list)) listDefaults.set(list, slotDefaults(list.steps[0].frag ?? ''));
  return {
    uniforms: [{ ...(params ?? listDefaults.get(list)), uT: t ?? i / 30, uRes: [src.w, src.h], uSegments: uSegments ?? segments },
      UNIFORMS.mirror({ mode: 'kaleidoscope', segments, fit: [list.span, list.span] }, { w, h }), {}],
    off: [],
  };
}

// ── the cloud (/glow/'s picture): the spectrum history as a table, 21,600 points from gl_VertexID, additive ──

/** The cloud onto the screen, history cols x rows, grid points across and deep. */
export function cloudList({ w = 640, h = 360, cols = 160, rows = 72, grid = [240, 90] } = {}) {
  return {
    screen: { w, h }, grid,
    targets: [],
    data: [{ name: 'hist', kind: 'table', w: cols, h: rows }],
    steps: [{ program: 'cloud', kind: 'points', n: grid[0] * grid[1], inputs: { hist: 'hist' }, output: 'screen', clear: true, blend: 'add',
      uniforms: ['res', 'grid', 'size', 't', 'head', 'gain', 'swell', 'shimmer', 'warm', 'glow'] }],
  };
}
/** A synthetic spectrum at `t` s: byte bins (as getByteFrequencyData at fftSize 2048) with three slow bumps in the
 *  bins the history reads and a seeded floor, the same bytes every run. */
export function cloudBins(t, bins = new Uint8Array(1024)) {
  const bumps = [[6 + 3 * Math.sin(t * 0.9), 2.5, 230], [22 + 10 * Math.sin(t * 0.5 + 1), 5, 200], [60 + 30 * Math.sin(t * 0.3 + 2), 9, 170]];
  for (let b = 0; b < bins.length; b++) {
    let v = 30 + ((Math.imul(b + 1, 2654435761) ^ Math.imul(Math.floor(t * 30) + 7, 40503)) >>> 0) % 25;
    for (const [c, wd, a] of bumps) v += a * Math.exp(-(((b - c) / wd) ** 2)) * (0.75 + 0.25 * Math.sin(t * 2 + c));
    bins[b] = Math.min(255, Math.round(v));
  }
  return bins;
}
/** A frame source for cloudList at 60 fps: a history row every other frame (the page pushes about every 33 ms), only
 *  that row sent; glow eased as /glow/ eases it. `next.history` is the history, `frame.look` the cloud pass options. */
export function cloudFrames(list, { swell = 0.5, shimmer = 0.4, warm = 0 } = {}) {
  const { w, h } = list.screen, tb = list.data.find((d) => d.name === 'hist');
  const history = createCloudHistory({ cols: tb.w, rows: tb.h }), bins = new Uint8Array(1024);
  let i = 0, glow = 0;
  const next = () => {
    const t = i / 60, push = i % 2 === 0;
    if (push) history.push(cloudBins(t, bins));
    const lit = Math.min(1, 0.03 + history.level() * 9);
    glow += (lit - glow) * (lit > glow ? 0.08 : 0.006);
    const look = { t, gain: 1, swell, shimmer, warm, glow, grid: list.grid };
    const row = (history.head - 1 + tb.h) % tb.h;
    i++;
    return {
      uniforms: [UNIFORMS.cloud({ ...look, head: history.head, size: [tb.w, tb.h] }, { w, h })],
      data: push ? { hist: history.data.subarray(row * tb.w, (row + 1) * tb.w) } : {}, row: push ? { hist: row } : {}, off: [], look,
    };
  };
  next.history = history;
  return next;
}
