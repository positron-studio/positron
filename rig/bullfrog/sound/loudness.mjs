// Integrated loudness after ITU-R BS.1770-4: K weighting, 400 ms blocks with 75 % overlap,
// an absolute gate at -70 LUFS and a relative gate 10 LU under the absolute gated level.

import { biquad } from './dsp.mjs';

// K weighting for any rate. The analogue prototype values are libebur128's, which reproduce
// BS.1770-4 Table 1 and Table 2 at 48 kHz to 1e-8 (checked in analyse-test.mjs).
export function kWeighting(fs) {
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan(Math.PI * f0 / fs);
  const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
  const shelf = {
    b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0],
    a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0],
  };
  f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / fs);
  const d = 1 + K / Q + K * K;
  const highpass = { b: [1, -2, 1], a: [1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d] };
  return { shelf, highpass };
}

// Channel weights: 1 for left, right, centre; 1.41 for surrounds (pass weights for those).
export function integratedLoudness(channels, fs, { weights, gate = true } = {}) {
  const { shelf, highpass } = kWeighting(fs);
  const w = weights || channels.map(() => 1);
  const z = channels.map((x) => {
    const y = biquad(biquad(x, shelf.b, shelf.a), highpass.b, highpass.a);
    for (let i = 0; i < y.length; i++) y[i] *= y[i];
    return y;
  });
  const block = Math.round(0.4 * fs), hop = Math.round(0.1 * fs), n = channels[0].length;
  const blocks = [];
  const cum = z.map((y) => { const c = new Float64Array(y.length + 1); for (let i = 0; i < y.length; i++) c[i + 1] = c[i] + y[i]; return c; });
  for (let s = 0; s + block <= n; s += hop) {
    let p = 0;
    for (let c = 0; c < z.length; c++) p += w[c] * (cum[c][s + block] - cum[c][s]) / block;
    blocks.push(p);
  }
  const lk = (p) => -0.691 + 10 * Math.log10(p);
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  if (!blocks.length) return { lufs: -Infinity, blocks: 0 };
  if (!gate) return { lufs: lk(mean(blocks)), blocks: blocks.length };
  const abs = blocks.filter((p) => lk(p) > -70);
  if (!abs.length) return { lufs: -Infinity, blocks: 0 };
  const rel = lk(mean(abs)) - 10;
  const kept = abs.filter((p) => lk(p) > rel);
  return { lufs: lk(mean(kept)), blocks: kept.length, relativeGate: rel };
}

// Gain in dB that brings b to a's integrated loudness (the ABX pair's 0.1 LU match).
export function matchGainDb(a, b, fs) {
  return integratedLoudness(a, fs).lufs - integratedLoudness(b, fs).lufs;
}
