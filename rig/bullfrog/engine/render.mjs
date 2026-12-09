// rig/bullfrog/engine/render.mjs: the Bullfrog engine rendered offline in node by the vendored SuperSonic
// wasm (workers/cast/light/wasm-scsynth.mjs hosts its worklet with no AudioContext). Nothing reaches a speaker.

import { bootWasm, QUANTUM } from '../../../workers/cast/light/wasm-scsynth.mjs';
import { createBullfrogEngine } from '../../../demo/devices/bullfrog/engine/engine.mjs';

export const SR = 48000;

/**
 * Boot, load every definition and wait for each `/done /d_recv`. Resolves `{ w, engine, failed, render(seconds) }`;
 * `failed` lists every `/fail` the engine sent, which is how a class missing from the wasm shows.
 */
export async function bootBullfrog({ base = 16, speaker = 0, compileFn } = {}) {
  const failed = [];
  const w = await bootWasm({ inputs: 2, outputs: 2, sr: SR, onReply: (m) => {
    if (m[0] === '/fail') failed.push(m.slice(1).join(' '));
    return false;
  } });
  // Replies leave only from process(), so a wait pumps silent quanta (grains-light.mjs's boot).
  const pumped = async (p) => {
    let r; p.then((x) => { r = x; });
    for (let i = 0; i < 4000 && r === undefined; i++) { w.quantum((c, buf) => buf.fill(0)); if (i % 8 === 7) await new Promise((s) => setImmediate(s)); }
    return r;
  };
  const done = (what) => (m) => (m[0] === '/done' && m[1] === what) || (m[0] === '/fail' && m[1] === what);
  await pumped(w.ask(done('/notify'), 3000, '/notify', 1));
  const sent = [];
  const engine = createBullfrogEngine({ base, speaker, ...(compileFn ? { compileFn } : {}), send: (...m) => { sent.push(m); if (m[0] !== '/d_recv') w.send(...m); } });
  const loaded = [];
  for (const d of engine.defs) loaded.push({ name: d.name, reply: await pumped(w.ask(done('/d_recv'), 5000, '/d_recv', d.bytes)) });
  /** `seconds` of the stereo output, left channel only (both are the same), as one Float32Array. */
  function render(seconds) {
    const n = Math.ceil((seconds * SR) / QUANTUM);
    const outL = new Float32Array(n * QUANTUM);
    for (let i = 0; i < n; i++) outL.set(w.quantum((c, buf) => buf.fill(0))[0], i * QUANTUM);
    return outL;
  }
  return { w, engine, failed, loaded, sent, render, pumped };
}

// ── analysis, all on the rendered samples ──

export const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
export const dbfs = (x) => 20 * Math.log10(Math.max(rms(x), 1e-12));
export const finite = (x) => x.every(Number.isFinite);

/** Hann windowed DFT magnitude at one frequency. */
export function magAt(x, f) {
  let re = 0, im = 0;
  const n = x.length, w = (2 * Math.PI * f) / SR;
  for (let i = 0; i < n; i++) {
    const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    re += x[i] * h * Math.cos(w * i); im -= x[i] * h * Math.sin(w * i);
  }
  return Math.hypot(re, im) / n;
}

/** The strongest frequency between lo and hi: a coarse scan at `step` Hz, then a fine one at 0.05 Hz around it. */
export function peak(x, lo, hi, step = 2) {
  let best = lo, bm = -1;
  for (let f = lo; f <= hi; f += step) { const m = magAt(x, f); if (m > bm) { bm = m; best = f; } }
  for (let f = best - step; f <= best + step; f += 0.05) { const m = magAt(x, f); if (m > bm) { bm = m; best = f; } }
  return { hz: best, mag: bm };
}

/** Frequency from rising zero crossings with linear interpolation, the period averaged over the whole take. */
export function zeroCrossHz(x) {
  const t = [];
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) t.push(i - 1 + -x[i - 1] / (x[i] - x[i - 1]));
  return t.length > 2 ? (SR * (t.length - 1)) / (t[t.length - 1] - t[0]) : 0;
}

export const cents = (a, b) => 1200 * Math.log2(a / b);
