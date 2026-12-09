// The Bullfrog analysis read against synthetic signals with known answers. Every measurement
// has a NEGATIVE CONTROL: a sabotaged signal or a wrong expectation that must read red.
// Run: node rig/bullfrog/sound/analyse-test.mjs

import { whiteNoise, lowpass } from './dsp.mjs';
import { parseWav } from './wav.mjs';
import { kWeighting, integratedLoudness, matchGainDb } from './loudness.mjs';
import { noteHz, centsFromNote, measureF0, harmonics, thirdOctaveBands, judge, compareHarmonics, compareBands } from './analyse.mjs';
import { binomTail, criticalCorrect, listenerHears, patchVerdict, upperLimit } from './abx.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) pass++; else fail++;
  console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ' | ' + detail : ''}`);
};
const within = (a, b, tol) => Math.abs(a - b) <= tol;
const fs = 48000, f = (v, d = 3) => Number(v).toFixed(d);
const sine = (hz, s, amp = 1) => Float64Array.from({ length: Math.round(s * fs) }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / fs + 1));
const plus = (a, b) => a.map((v, i) => v + b[i]);

console.log('\n== WAV reader, against headers built by hand from the spec ==');
{
  const wav = (format, bits, nch, samples, ext = false) => {
    const bytes = bits / 8, fmtLen = ext ? 40 : 16, b = Buffer.alloc(20 + fmtLen + 8 + samples.length * bytes);
    b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(fmtLen, 16);
    b.writeUInt16LE(ext ? 0xFFFE : format, 20); b.writeUInt16LE(nch, 22); b.writeUInt32LE(48000, 24);
    b.writeUInt32LE(48000 * nch * bytes, 28); b.writeUInt16LE(nch * bytes, 32); b.writeUInt16LE(bits, 34);
    if (ext) { b.writeUInt16LE(22, 36); b.writeUInt16LE(bits, 38); b.writeUInt16LE(format, 44); }
    const d = 20 + fmtLen;
    b.write('data', d); b.writeUInt32LE(samples.length * bytes, d + 4);
    samples.forEach((v, i) => { const o = d + 8 + i * bytes; if (format === 3) b.writeFloatLE(v, o); else b.writeIntLE(v, o, bytes); });
    return b;
  };
  const w16 = parseWav(wav(1, 16, 2, [16384, -32768, 0, 8192]));
  ok('16 bit stereo: channel 2 reads -1.0 then 0.25', w16.channels[1][0] === -1 && w16.channels[1][1] === 0.25);
  ok('24 bit WAVE_FORMAT_EXTENSIBLE reads -0.5', parseWav(wav(1, 24, 1, [-4194304], true)).channels[0][0] === -0.5);
  ok('32 bit float reads 0.75', parseWav(wav(3, 32, 1, [0.75])).channels[0][0] === 0.75);
  let threw = false;
  try { parseWav(wav(2, 16, 1, [0])); } catch { threw = true; }
  ok('NEGATIVE CONTROL: an ADPCM header (format 2) is refused, not read as noise', threw);
}

console.log('\n== tuning: f0 and cents (plan 4.2: 5 cents; the tool must read far finer) ==');
{
  for (const [note, detune] of [[21, -12.4], [60, 7.3], [108, 3.1]]) {
    const x = plus(sine(noteHz(note) * 2 ** (detune / 1200), 2, 0.5), whiteNoise(2 * fs, 7, 0.0005));
    const c = centsFromNote(measureF0(x, fs, { expect: noteHz(note), from: 0.5, to: 1.5 }), note);
    ok(`note ${note} at ${detune} cents reads within 0.05 cent`, within(c, detune, 0.05), `${f(c, 4)} cents`);
  }
  const saw = new Float64Array(2 * fs), f0 = noteHz(45) * 2 ** (-4 / 1200);
  for (let k = 1; k <= 40; k++) for (let i = 0; i < saw.length; i++) saw[i] += Math.sin(2 * Math.PI * k * f0 * i / fs) / k;
  const cs = centsFromNote(measureF0(saw, fs, { expect: noteHz(45), from: 0.5, to: 1.5 }), 45);
  ok('a 40 harmonic saw at -4 cents reads within 0.05 cent', within(cs, -4, 0.05), `${f(cs, 4)} cents`);
  const sharp = centsFromNote(measureF0(sine(noteHz(60) * 2 ** (7.6 / 1200), 2, 0.5), fs, { expect: noteHz(60), from: 0.5, to: 1.5 }), 60);
  ok('NEGATIVE CONTROL: a tone 0.3 cent sharp fails a 0.05 cent check against 7.3', !within(sharp, 7.3, 0.05), `${f(sharp, 4)} cents`);
  ok('NEGATIVE CONTROL: a model 5.4 cents off the unit fails the 5 cent threshold', !judge('cents', 0, 5.4).pass);
  ok('and passes when the unit itself spread 3 cents (limit twice the spread)', judge('cents', 0, 5.4, { spread: 3 }).pass);
}

console.log('\n== waveshape: harmonic levels (plan 4.2: 1 dB within 30 dB of the fundamental, 3 dB below) ==');
{
  const saw = new Float64Array(1.5 * fs);
  for (let k = 1; k <= 20; k++) for (let i = 0; i < saw.length; i++) saw[i] += 0.5 * Math.sin(2 * Math.PI * k * 110 * i / fs + k) / k;
  const h = harmonics(saw, fs, measureF0(saw, fs, { expect: 110 }), { from: 0.25, to: 1.25 });
  const err = Math.max(...h.map((r) => Math.abs(r.db + 20 * Math.log10(r.k))));
  ok('a band limited saw reads -20 log10(k) for harmonics 1 to 20 within 0.05 dB', err < 0.05, `worst ${f(err)} dB`);
  const weak = plus(sine(220, 1.5, 0.5), sine(660, 1.5, 0.5 * 10 ** (-50 / 20)));
  const hw = harmonics(weak, fs, measureF0(weak, fs, { expect: 220 }), { count: 4 });
  ok('a third harmonic at -50 dB reads within 0.5 dB', within(hw[2].db, -50, 0.5), `${f(hw[2].db)} dB`);
  const ideal = h.map((r) => ({ k: r.k, db: -20 * Math.log10(r.k) }));
  ok('the saw passes against its own 1/k ideal', compareHarmonics(ideal, h));
  ok('NEGATIVE CONTROL: a 7th harmonic 1.5 dB low fails the 1 dB rule', !compareHarmonics(ideal, h.map((r) => (r.k === 7 ? { ...r, db: r.db - 1.5 } : r))));
}

console.log('\n== noise and the filter: third octave bands (plan 4.4: each band within 1 dB) ==');
{
  const sd = 0.1, n = whiteNoise(30 * fs, 11, sd), bands = thirdOctaveBands(n, fs);
  const errs = bands.map((b) => Math.abs(b.db - 10 * Math.log10(sd * sd * (b.hi - b.lo) / (fs / 2))));
  ok('30 s of white noise reads its expected power in all 28 bands within 0.5 dB', Math.max(...errs) < 0.5, `worst ${f(Math.max(...errs))} dB`);
  const tone = thirdOctaveBands(sine(1000, 5, 0.5), fs), k = tone.findIndex((b) => b.nominal === 1000);
  ok('a 1 kHz sine lands whole in the 1 kHz band, neighbours 40 dB down',
    within(tone[k].db, 10 * Math.log10(0.125), 0.05) && tone[k - 1].db < tone[k].db - 40 && tone[k + 1].db < tone[k].db - 40);
  // The filter as the unit would show it: noise through a resonant low pass, two recordings of it.
  const unit = thirdOctaveBands(lowpass(whiteNoise(30 * fs, 21, sd), 1000, 4, fs), fs);
  const again = thirdOctaveBands(lowpass(whiteNoise(30 * fs, 22, sd), 1000, 4, fs), fs);
  const c = compareBands(unit, again);
  ok('the same filter on different noise matches within 1 dB in every band', c.pass, `worst ${f(c.worst, 2)} dB`);
  const off = compareBands(unit, thirdOctaveBands(lowpass(whiteNoise(30 * fs, 23, sd), 1150, 4, fs), fs));
  ok('NEGATIVE CONTROL: the cutoff 15 % higher fails', !off.pass, `worst ${f(off.worst, 2)} dB`);
  const q = compareBands(unit, thirdOctaveBands(lowpass(whiteNoise(30 * fs, 24, sd), 1000, 2, fs), fs));
  ok('NEGATIVE CONTROL: resonance Q 2 instead of 4 fails', !q.pass, `worst ${f(q.worst, 2)} dB`);
}

console.log('\n== loudness, ITU-R BS.1770-4 (plan 4.6: A and B matched to 0.1 LU) ==');
{
  // BS.1770-4 Annex 1, Table 1 (pre filter) and Table 2 (RLB) coefficients at 48 kHz.
  const kw = kWeighting(48000), want = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585, -1.99004745483398, 0.99007225036621];
  const got = [...kw.shelf.b, kw.shelf.a[1], kw.shelf.a[2], kw.highpass.a[1], kw.highpass.a[2]];
  ok('K weighting at 48 kHz matches BS.1770-4 Tables 1 and 2', want.every((v, i) => within(v, got[i], 1e-7)));
  // BS.1770-4 Annex 1: a 0 dBFS 1 kHz sine on one front channel reads -3.01 LKFS; at 997 Hz the
  // K weighting differs from 1 kHz by under 0.001 dB.
  const one = integratedLoudness([sine(997, 10)], fs).lufs;
  ok('a 0 dBFS 997 Hz sine reads -3.01 LUFS (BS.1770-4 Annex 1)', within(one, -3.01, 0.02), `${f(one)} LUFS`);
  // EBU Tech 3341 (2016) case 1: stereo 1 kHz at -23 dBFS reads -23.0 +- 0.1 LUFS.
  const a = sine(997, 20, 10 ** (-23 / 20)), l = integratedLoudness([a, a], fs).lufs;
  ok('stereo 997 Hz at -23 dBFS reads -23.0 LUFS (EBU Tech 3341 case 1)', within(l, -23, 0.05), `${f(l)} LUFS`);
  // EBU Tech 3341 case 3 (from memory): -36, -23, -36 dBFS for 10, 60, 10 s reads -23.0.
  const c3 = Float64Array.from([...sine(997, 10, 10 ** -1.8), ...sine(997, 60, 10 ** -1.15), ...sine(997, 10, 10 ** -1.8)]);
  const g = integratedLoudness([c3, c3], fs).lufs, u = integratedLoudness([c3, c3], fs, { gate: false }).lufs;
  ok('-36, -23, -36 dBFS reads -23.0 LUFS through the relative gate', within(g, -23, 0.1), `${f(g)} LUFS`);
  ok('NEGATIVE CONTROL: with gating off it misses -23.0 by over 0.5 LU', Math.abs(u + 23) > 0.5, `${f(u)} LUFS`);
  const A = whiteNoise(6 * fs, 31, 0.05), B = lowpass(whiteNoise(6 * fs, 32, 0.2), 2000, 0.707, fs);
  const gain = 10 ** (matchGainDb([A], [B], fs) / 20), lA = integratedLoudness([A], fs).lufs;
  const d = lA - integratedLoudness([B.map((v) => v * gain)], fs).lufs;
  ok('a pair matched by matchGainDb is within 0.01 LU', Math.abs(d) < 0.01, `${f(d, 4)} LU`);
  const d2 = lA - integratedLoudness([B.map((v) => v * gain * 10 ** (0.15 / 20))], fs).lufs;
  ok('NEGATIVE CONTROL: the pair 0.15 dB off fails the 0.1 LU match', !judge('abxMatchLu', 0, d2).pass, `${f(d2)} LU`);
}

console.log('\n== ABX statistics (plan 4.6) ==');
{
  for (const [n, k, g, p7, p8] of [[16, 12, 3.8, 45, 80], [25, 18, 2.2, 51, 89], [30, 20, 4.9, 73, 97]]) {
    const got = [Math.round(binomTail(n, k) * 1000) / 10, Math.round(binomTail(n, k, 0.7) * 100), Math.round(binomTail(n, k, 0.8) * 100)];
    ok(`${k} of ${n}: guessing ${g} %, caught at 70 % ${p7} %, at 80 % ${p8} %, as the plan's table`, got.join() === [g, p7, p8].join(), got.join(' '));
  }
  ok('16 trials need 12 right; 100 need 59', criticalCorrect(16) === 12 && listenerHears(12).hears && !listenerHears(11).hears && criticalCorrect(100) === 59);
  ok('58 of 100 passes, upper one sided 95 % limit 66 %', patchVerdict(58, 100).verdict === 'not reliably told apart' && within(upperLimit(58, 100), 0.664, 0.002));
  ok('NEGATIVE CONTROL: 59 of 100 is told apart', patchVerdict(59, 100).verdict === 'told apart');
  ok('NEGATIVE CONTROL: 8 of 16 is too few trials, not a pass', patchVerdict(8, 16).verdict === 'too few trials');
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
