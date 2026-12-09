// The Bullfrog measurements kept from plans/plan-bullfrog-sound.md section 4: tuning, waveshape
// and third octave bands (noise, and noise through the filter). Run as a script for one WAV.

import { fft, nextPow2, blackmanHarris, dtftAmp, welch, bandPower, goldenMax } from './dsp.mjs';

export const noteHz = (note) => 440 * 2 ** ((note - 69) / 12);
export const centsFromNote = (hz, note) => 1200 * Math.log2(hz / noteHz(note));

function region(x, fs, from = 0, to = x.length / fs) {
  return x.subarray(Math.max(0, Math.round(from * fs)), Math.min(x.length, Math.round(to * fs)));
}

// Fundamental: the FFT peak near `expect`, refined to the maximum of the windowed DTFT.
export function measureF0(x, fs, { expect, from, to } = {}) {
  const r = region(x, fs, from, to), n = r.length, w = blackmanHarris(n);
  const nfft = nextPow2(n) * 4, re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let i = 0; i < n; i++) re[i] = r[i] * w[i];
  fft(re, im);
  const df = fs / nfft, lo = expect ? expect / 1.2 : 10, hi = expect ? expect * 1.2 : fs / 2;
  let best = -1, bk = 0;
  for (let k = Math.max(1, Math.floor(lo / df)); k <= Math.min(nfft / 2 - 1, Math.ceil(hi / df)); k++) {
    const m = re[k] * re[k] + im[k] * im[k];
    if (m > best) { best = m; bk = k; }
  }
  return goldenMax((f) => dtftAmp(r, w, fs, f), (bk - 2) * df, (bk + 2) * df);
}

// Harmonic levels in dB relative to the fundamental, read at exact multiples of f0.
// `maxHz`: a recorder's anti-alias filter starts near 20 kHz, so a harmonic above it reads the converter, not the unit.
export function harmonics(x, fs, f0, { count = 20, from, to, maxHz = fs / 2 } = {}) {
  const r = region(x, fs, from, to), w = blackmanHarris(r.length), a1 = dtftAmp(r, w, fs, f0), out = [];
  for (let k = 1; k <= count && k * f0 < Math.min(fs / 2, maxHz); k++) out.push({ k, db: 20 * Math.log10(dtftAmp(r, w, fs, k * f0) / a1) });
  return out;
}

export const THIRD_OCTAVE_NOMINAL = [31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800,
  1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000];

// IEC 61260 base ten bands: centre 1000 * 10^(n/10), edges 10^(+-1/20) of it. dB of mean square.
export function thirdOctaveBands(x, fs, { nfft = 32768 } = {}) {
  const spec = welch(x, fs, nfft);
  return THIRD_OCTAVE_NOMINAL.map((nominal, i) => {
    const fc = 1000 * 10 ** ((i - 15) / 10), lo = fc * 10 ** (-1 / 20), hi = fc * 10 ** (1 / 20);
    return { nominal, lo, hi, db: hi > fs / 2 ? NaN : 10 * Math.log10(bandPower(spec, lo, hi)) };
  });
}

// The plan's thresholds that remain. A limit is the larger of the stated number and twice the
// unit's own spread between its first and last repeatability take (plan 4.1).
export const THRESHOLDS = { cents: 5, harmonicStrongDb: 1, harmonicWeakDb: 3, bandDb: 1, loudnessLu: 1, abxMatchLu: 0.1 };

export function judge(measure, unit, model, { spread = 0 } = {}) {
  const limit = Math.max(THRESHOLDS[measure], 2 * spread), diff = Math.abs(model - unit);
  return { pass: diff <= limit, diff, limit };
}

// Harmonics: 1 dB where the unit's harmonic is within 30 dB of the fundamental, 3 dB where weaker.
// `floorDb`: a harmonic under it on both sides agrees (the even harmonics of a square are noise on both,
// and two noise readings 3 dB apart say nothing). One side above it and the other below still fails.
export const compareHarmonics = (unit, model, { floorDb = -Infinity, spread = 0 } = {}) => unit.every((u, i) =>
  (u.db < floorDb && model[i].db < floorDb)
  || Math.abs(u.db - model[i].db) <= Math.max(u.db >= -30 ? THRESHOLDS.harmonicStrongDb : THRESHOLDS.harmonicWeakDb, 2 * spread));

// Tuning after anchoring one note (plan 4.2): TUNE is a knob, so only the cents between notes are the VCO's.
export function anchoredCents(rows, anchor) {
  const a = rows.find((r) => r.note === anchor);
  if (!a) throw new Error(`anchor note ${anchor} was not measured`);
  return rows.map((r) => ({ ...r, anchored: r.cents - a.cents }));
}

// A filter response is the bands through it less the bands of the same noise bypassed (plan 4.3 (a)).
export const responseDb = (through, bypass) => through.map((b, i) => ({ ...b, db: b.db - bypass[i].db }));

// Responses within 1 dB from the passband down to `downTo` under the unit's loudest band; under that the
// unit's reading is the room's floor, not the filter.
export function compareResponse(unit, model, { downTo = -30, spread = 0 } = {}) {
  const top = Math.max(...unit.filter((b) => !Number.isNaN(b.db)).map((b) => b.db));
  const used = unit.map((u, i) => ({ u, m: model[i] })).filter(({ u }) => !Number.isNaN(u.db) && u.db >= top + downTo);
  const diffs = used.map(({ u, m }) => ({ nominal: u.nominal, d: Math.abs(u.db - m.db) }));
  const worst = diffs.reduce((w, x) => (x.d > w.d ? x : w), { d: 0, nominal: null });
  return { pass: worst.d <= Math.max(THRESHOLDS.bandDb, 2 * spread), worst: worst.d, at: worst.nominal, bands: used.length };
}

// Bands: every band within 1 dB, for noise and for noise through the filter at each mark. `spread` is one number
// or one per band: a scalar taken as the worst band of two short repeat takes is the 31.5 Hz band's estimate
// scatter, and it widened every band's limit enough to pass a 2 dB level error (dryrun-test.mjs).
export function compareBands(unit, model, { spread = 0 } = {}) {
  const lim = (i) => Math.max(THRESHOLDS.bandDb, 2 * (Array.isArray(spread) ? spread[i] ?? 0 : spread));
  const diffs = unit.map((u, i) => ({ d: Math.abs(u.db - model[i].db), at: u.nominal, over: Math.abs(u.db - model[i].db) - lim(i) })).filter((x) => !Number.isNaN(x.d));
  const w = diffs.reduce((a, x) => (x.over > a.over ? x : a), { over: -Infinity, d: -Infinity, at: null });
  return { pass: w.over <= 0, worst: w.d, at: w.at, limit: w.d - w.over };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { readChannel } = await import('./wav.mjs');
  const { integratedLoudness } = await import('./loudness.mjs');
  const [cmd, file, ...rest] = process.argv.slice(2);
  const o = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, Number(v)]));
  if (!['f0', 'harmonics', 'bands', 'lufs'].includes(cmd) || !file) {
    console.log('usage: node analyse.mjs <f0|harmonics|bands|lufs> file.wav [--ch=0] [--note=60] [--from=0.5] [--to=1.5]');
    process.exit(2);
  }
  const { x, fs } = readChannel(file, o.ch ?? 0), r = region(x, fs, o.from, o.to);
  const expect = o.note !== undefined ? noteHz(o.note) : undefined;
  if (cmd === 'f0') { const hz = measureF0(r, fs, { expect }); console.log(hz.toFixed(4), 'Hz', o.note !== undefined ? `${centsFromNote(hz, o.note).toFixed(2)} cents` : ''); }
  if (cmd === 'harmonics') for (const h of harmonics(r, fs, measureF0(r, fs, { expect }))) console.log(h.k, h.db.toFixed(2), 'dB');
  if (cmd === 'bands') for (const b of thirdOctaveBands(r, fs)) console.log(b.nominal, b.db.toFixed(2), 'dB');
  if (cmd === 'lufs') console.log(integratedLoudness([r], fs).lufs.toFixed(2), 'LUFS');
}
