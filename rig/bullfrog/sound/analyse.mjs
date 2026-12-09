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
export function harmonics(x, fs, f0, { count = 20, from, to } = {}) {
  const r = region(x, fs, from, to), w = blackmanHarris(r.length), a1 = dtftAmp(r, w, fs, f0), out = [];
  for (let k = 1; k <= count && k * f0 < fs / 2; k++) out.push({ k, db: 20 * Math.log10(dtftAmp(r, w, fs, k * f0) / a1) });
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
export const compareHarmonics = (unit, model) => unit.every((u, i) =>
  Math.abs(u.db - model[i].db) <= (u.db >= -30 ? THRESHOLDS.harmonicStrongDb : THRESHOLDS.harmonicWeakDb));

// Bands: every band within 1 dB, for noise and for noise through the filter at each mark.
export function compareBands(unit, model, { spread = 0 } = {}) {
  const diffs = unit.map((u, i) => Math.abs(u.db - model[i].db)).filter((d) => !Number.isNaN(d));
  const worst = Math.max(...diffs);
  return { pass: worst <= Math.max(THRESHOLDS.bandDb, 2 * spread), worst };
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
