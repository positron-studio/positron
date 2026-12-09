// A recorded take read against its score: the clicks on L-12 input 6 find score time zero in the file, and
// each measure of analyse.mjs reads the window the score says the stimulus was in. Volts throughout, from the
// per track calibration (dBFS for 1 V RMS, plan 6.2), so a gain knob never reads as the instrument.

import { measureF0, harmonics, thirdOctaveBands, centsFromNote, noteHz } from './analyse.mjs';
import { integratedLoudness } from './loudness.mjs';

/** Click onsets in ms: the first sample over `threshold` after `quietMs` under it, interpolated between samples. */
export function findClicks(x, fs, { threshold = 0.25, quietMs = 50 } = {}) {
  const quiet = Math.round((quietMs * fs) / 1000), out = [];
  let below = quiet;
  for (let i = 1; i < x.length; i++) {
    if (x[i] >= threshold && below >= quiet) out.push(((i - 1 + (threshold - x[i - 1]) / (x[i] - x[i - 1])) * 1000) / fs);
    below = x[i] < threshold ? below + 1 : 0;
  }
  return out;
}

/**
 * Score time zero in the file. The first three score clicks (0, 200, 400 ms) are looked for as a triple in the found
 * ones, then every score click is matched to the nearest found click. `worstMs` is the largest residual.
 */
export function align(found, scoreClicks, { tolMs = 1 } = {}) {
  const [a, b, c] = scoreClicks;
  let offset = null;
  for (let i = 0; i + 2 < found.length && offset === null; i++) {
    const near = (t) => found.some((f) => Math.abs(f - t) <= tolMs);
    if (near(found[i] + (b - a)) && near(found[i] + (c - a))) offset = found[i] - a;
  }
  if (offset === null) return { ok: false, why: `no click triple at ${a}, ${b}, ${c} ms among ${found.length} clicks` };
  let worst = 0, missing = 0;
  const used = new Set();
  for (const t of scoreClicks) {
    let best = -1, bd = Infinity;
    found.forEach((f, i) => { const d = Math.abs(f - offset - t); if (d < bd) { bd = d; best = i; } });
    if (bd > tolMs) missing++; else { used.add(best); worst = Math.max(worst, bd); }
  }
  const extra = found.filter((f, i) => !used.has(i) && f >= offset).length;
  return { ok: missing === 0 && extra === 0, offsetMs: offset, worstMs: worst, missing, extra, clicks: scoreClicks.length };
}

export const toVolts = (x, calDb) => { const k = 10 ** (-calDb / 20); return Float64Array.from(x, (v) => v * k); };
export const notesOf = (score) => score.events.filter((e) => e.note !== undefined);
const cut = (x, fs, fromMs, toMs) => x.subarray(Math.max(0, Math.round((fromMs * fs) / 1000)), Math.min(x.length, Math.round((toMs * fs) / 1000)));

/** f0 per held note, read over the middle of the gate (0.5 s in, 1 s long for a 2 s gate). */
export function tuning(x, fs, offsetMs, score) {
  return notesOf(score).map((e) => {
    const from = offsetMs + e.t + Math.min(500, e.gate / 4), to = Math.min(from + 1000, offsetMs + e.t + e.gate - 100);
    const hz = measureF0(cut(x, fs, from, to), fs, { expect: noteHz(e.note) });
    return { note: e.note, hz, cents: centsFromNote(hz, e.note) };
  });
}

/**
 * Harmonics per held note, in short frames with f0 found per frame and the power averaged. One 1 s window read a
 * drifting VCO's 3rd harmonic at note 108 2.3 dB low: a glide of 2 cents a second smears harmonic k over k times as
 * many bins. A frame is 100 ms, or 12 periods at low notes so the window still parts the harmonics.
 */
export function harmonicRows(x, fs, offsetMs, score, { count = 20, maxHz = 20000 } = {}) {
  return notesOf(score).map((e) => {
    const from = offsetMs + e.t + 500, to = offsetMs + e.t + Math.min(1500, e.gate - 100);
    const frame = Math.max(100, (12 * 1000) / noteHz(e.note)), sums = [], f0s = [];
    const n = Math.min(count, Math.floor(Math.min(maxHz, fs / 2) / (noteHz(e.note) * 1.03)));  // the same harmonics in every frame
    for (let t = from; t + frame <= to + 1e-9; t += frame) {
      const r = cut(x, fs, t, t + frame), f0 = measureF0(r, fs, { expect: noteHz(e.note) });
      harmonics(r, fs, f0, { count: n }).forEach((h, i) => { sums[i] = (sums[i] ?? 0) + 10 ** (h.db / 10); });
      f0s.push(f0);
    }
    const f0 = f0s.reduce((s, v) => s + v, 0) / f0s.length;
    return { note: e.note, f0, frames: f0s.length, h: sums.map((s, i) => ({ k: i + 1, db: 10 * Math.log10(s / f0s.length) })) };
  });
}

/** Third octave bands of a stretch of score time, in dB re 1 V RMS. */
export const bandsOf = (x, fs, offsetMs, fromMs, toMs) => thirdOctaveBands(cut(x, fs, offsetMs + fromMs, offsetMs + toMs), fs);

/** Integrated loudness re 5 V full scale, so the two sides read in the same units. */
export const lufsOf = (x, fs, offsetMs, fromMs, toMs) => integratedLoudness([Float64Array.from(cut(x, fs, offsetMs + fromMs, offsetMs + toMs), (v) => v / 5)], fs).lufs;

/**
 * The MIDI to sound lag, from the sine at high notes: the first whole period after the click that is already the
 * new note's (5 % tolerance). It reads late by under one period, 0.48 ms at note 96. Positive: the sound is later.
 */
export function noteLag(x, fs, offsetMs, score, { minNote = 96, searchMs = [-20, 40] } = {}) {
  const ups = [];
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) ups.push(i - 1 + -x[i - 1] / (x[i] - x[i - 1]));
  const rows = [];
  for (const e of notesOf(score).filter((n) => n.note >= minNote)) {
    const t0 = ((offsetMs + e.t) * fs) / 1000, period = fs / noteHz(e.note);
    const lo = t0 + (searchMs[0] * fs) / 1000, hi = t0 + (searchMs[1] * fs) / 1000;
    for (let k = 0; k + 1 < ups.length; k++) {
      if (ups[k] < lo) continue;
      if (ups[k] > hi) break;
      if (Math.abs(ups[k + 1] - ups[k] - period) / period < 0.05) { rows.push({ note: e.note, ms: ((ups[k] - t0) * 1000) / fs }); break; }
    }
  }
  return rows;
}
