// node demo/shell/spectrum-test.mjs: spectrum.mjs against numbers worked out by hand and a plain DFT, no browser. The
// match with Chrome's own AnalyserNode is measured in a browser (bytes within 1); this grades the arithmetic.
// 4 of these are NEGATIVE CONTROLS: silence reads nothing, an old loud block outside the window reads nothing, a second
// reading with no new input does not smooth again, and the empty bins far from a sine stay at zero.
import { createSpectrum } from './spectrum.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const N = 2048;
const sine = (k, amp, len = N, at = 0) => Float32Array.from({ length: len }, (_, i) => amp * Math.sin(2 * Math.PI * k * (i + at) / N));
const db = (sp) => { const f = new Float32Array(sp.frequencyBinCount); sp.getFloatFrequencyData(f); return f; };
const bytes = (sp) => { const b = new Uint8Array(sp.frequencyBinCount); sp.getByteFrequencyData(b); return b; };

// a sine on bin 100: the Blackman window's coherent gain is 0.42 and a real sine splits in two, so |X| / N = 0.21 A
let sp = createSpectrum({ smoothingTimeConstant: 0 });
sp.push(sine(100, 0.5));
let f = db(sp);
ok(Math.abs(f[100] - 20 * Math.log10(0.21 * 0.5)) < 0.01, `a 0.5 sine on bin 100 reads ${f[100].toFixed(3)} dB, 20 log10(0.105) is ${(20 * Math.log10(0.105)).toFixed(3)}`);
// the window's next coefficients put a quarter of the main lobe one bin away: 0.25 / 0.42 is -4.5 dB
ok(Math.abs(f[101] - f[100] - 20 * Math.log10(0.25 / 0.42)) < 0.01, 'the bin beside it is 0.25 over 0.42 of the peak');
ok(f[103] < f[100] - 120, 'three bins away the Blackman sidelobe is below -120 dB of the peak');
// a constant c: bin 0 is 0.42 c
sp = createSpectrum({ smoothingTimeConstant: 0 });
sp.push(new Float32Array(N).fill(0.25));
ok(Math.abs(db(sp)[0] - 20 * Math.log10(0.42 * 0.25)) < 0.01, 'a constant 0.25 reads 0.42 of it in bin 0');

// against a plain DFT, on noise
let s = 3; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 * 2 - 1; };
const noise = Float32Array.from({ length: N }, rnd);
sp = createSpectrum({ smoothingTimeConstant: 0 });
sp.push(noise);
f = db(sp);
let worst = 0;
for (const k of [0, 1, 7, 333, 512, 1023]) {
  let re = 0, im = 0;
  for (let i = 0; i < N; i++) { const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / N) + 0.08 * Math.cos(4 * Math.PI * i / N); re += noise[i] * w * Math.cos(2 * Math.PI * k * i / N); im -= noise[i] * w * Math.sin(2 * Math.PI * k * i / N); }
  worst = Math.max(worst, Math.abs(20 * Math.log10(Math.hypot(re, im) / N) - f[k]));
}
ok(worst < 1e-4, `the FFT matches a plain DFT on six bins of noise (worst ${worst.toExponential(1)} dB)`);

// bytes: minDecibels is 0, maxDecibels 255, truncated
sp = createSpectrum({ smoothingTimeConstant: 0, minDecibels: -100, maxDecibels: -30 });
sp.push(sine(64, 0.5));
let b = bytes(sp);
const want = Math.floor(255 / 70 * (20 * Math.log10(0.105) + 100));
ok(b[64] === Math.min(255, want), `the peak byte is floor(255 / 70 x (dB + 100)) = ${Math.min(255, want)}, got ${b[64]}`);
sp = createSpectrum({ smoothingTimeConstant: 0, minDecibels: -100, maxDecibels: -50 });
sp.push(sine(64, 0.5));
ok(bytes(sp)[64] === 255, 'a peak above maxDecibels clamps to 255');

// NEGATIVE CONTROLS
sp = createSpectrum();
sp.push(new Float32Array(N));
ok(bytes(sp).every((x) => x === 0), 'NEGATIVE CONTROL: silence is all zero bytes');
sp = createSpectrum({ smoothingTimeConstant: 0 });
sp.push(sine(100, 0.9)); sp.push(new Float32Array(N));
ok(bytes(sp).every((x) => x === 0), 'NEGATIVE CONTROL: a loud block a whole window ago reads nothing');
sp = createSpectrum({ smoothingTimeConstant: 0 });
sp.push(sine(100, 0.5));
b = bytes(sp);
ok(b[100] > 200 && b[400] === 0 && b[900] === 0, 'NEGATIVE CONTROL: the empty bins far from the sine stay at zero');

// smoothing: 0.8 of the last reading and 0.2 of this one, and only when there is new input
sp = createSpectrum({ smoothingTimeConstant: 0.8 });
sp.push(sine(100, 0.5));
const first = db(sp)[100];
ok(Math.abs(first - 20 * Math.log10(0.2 * 0.105)) < 0.01, 'the first reading is 0.2 of the magnitude');
const again = db(sp)[100];
ok(again === first, 'NEGATIVE CONTROL: a second reading with no new input does not smooth again');
sp.push(sine(100, 0.5, 128, N));
ok(Math.abs(db(sp)[100] - 20 * Math.log10(0.36 * 0.105)) < 0.05, 'one more block makes it 0.8 x 0.2 + 0.2 of the magnitude');

let threw = false; try { createSpectrum({ fftSize: 1000 }); } catch { threw = true; }
ok(threw, 'an fftSize that is not a power of two is refused');

console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
