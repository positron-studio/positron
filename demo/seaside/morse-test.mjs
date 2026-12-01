// node demo/seaside/morse-test.mjs: synthesized Morse at several speeds, offsets, noise and jitter, no network.
// Negative controls: noise alone, a steady carrier, and a tone outside the search range must decode nothing.
// Sabotages measured 2026-12-01: no level gate 17 red, no bin hysteresis 17, word gap at 2.5 units 13, dash at 1.2 units 4, no hold 2.
import { createMorse, MORSE } from './morse.mjs';

const RATE = 12000;
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

// key timings in units: 1 dot, 3 dash, 1 inside a letter, 3 between letters, 7 between words
function keying(text) {
  const out = [];
  text.split(' ').forEach((w, wi) => {
    if (wi) out.push([false, 7]);
    [...w].forEach((ch, ci) => {
      if (ci) out.push([false, 3]);
      [...MORSE[ch]].forEach((e, ei) => { if (ei) out.push([false, 1]); out.push([true, e === '.' ? 1 : 3]); });
    });
  });
  return out;
}

function synth(text, wpm, { hz = 1000, snr = 1, jitter = 0, carrier = 0, pad = 1.5 } = {}) {
  const unit = 1.2 / wpm, seq = [[false, pad / unit], ...keying(text), [false, pad / unit]];
  const n = Math.round(seq.reduce((a, [, u]) => a + u * unit * (1 + jitter), 0) * RATE) + RATE;
  const x = new Float32Array(n), ramp = 0.005 * RATE;
  let i = 0;
  for (const [on, u] of seq) {
    const len = Math.round(u * unit * (1 + jitter * (2 * rnd() - 1)) * RATE);
    for (let j = 0; j < len && i < n; j++, i++) {
      const env = on ? Math.min(1, j / ramp, (len - j) / ramp) : 0;
      x[i] = env * 0.3 * Math.sin(2 * Math.PI * hz * i / RATE) + carrier * Math.sin(2 * Math.PI * 1000 * i / RATE);
    }
  }
  // noise power set so the tone's power over the noise in a 100 Hz bin is `snr` in the 6 kHz audio band, roughly
  const sd = 0.3 / Math.sqrt(2) / Math.sqrt(snr) * Math.sqrt(60) / 10;
  for (let k = 0; k < n; k++) x[k] += sd * gauss();
  return x;
}

function decode(x, o = {}) {
  const m = createMorse({ rate: RATE, ...o });
  // the receiver hands over frames of a few hundred samples, never block-aligned
  for (let i = 0; i < x.length; i += 487) m.push(x.subarray(i, i + 487));
  return m;
}

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = typeof want === 'function' ? want(got) : got === want;
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(got)}${ok || typeof want === 'function' ? '' : ` want ${JSON.stringify(want)}`}`);
}
const clean = (m) => m.text().trim();

const MSG = 'CQ DE K7ABC 73';
for (const wpm of [5, 8, 12, 20, 25, 30]) {
  const m = decode(synth(MSG, wpm, { snr: 4, jitter: 0.1 }));
  check(`${wpm} wpm, 10% jitter, noise`, clean(m), MSG);
  check(`${wpm} wpm speed estimate`, m.wpm(), (w) => Math.abs(w - wpm) <= Math.max(2, wpm * 0.2));
}
check('1150 Hz, 18 wpm', clean(decode(synth('PARIS PARIS', 18, { hz: 1150, snr: 4, jitter: 0.05 }))), 'PARIS PARIS');
check('850 Hz, 15 wpm', clean(decode(synth('SOS 599', 15, { hz: 850, snr: 4, jitter: 0.05 }))), 'SOS 599');
check('weak, 15 wpm', clean(decode(synth('TEST ONE', 15, { snr: 0.5, jitter: 0.1 }))), 'TEST ONE');
check('all dashes at first: T M O then E', clean(decode(synth('TMO TMO E I', 12, { snr: 4 }))), 'TMO TMO E I');
// an aviation beacon: steady carrier at 1 kHz, its identifier as a keyed 1020 Hz tone heard at 2020 Hz
{
  const m = decode(synth('SEA SEA SEA', 7, { hz: 2020, carrier: 0.3, snr: 4, jitter: 0.05 }));
  check('beacon: keyed tone beside a steady carrier', clean(m), 'SEA SEA SEA');
  check('beacon: picked the keyed tone, not the carrier', m.hz(), (h) => Math.abs(h - 2020) <= 50);
}

// negative controls
check('noise alone decodes nothing', clean(decode(synth('', 15, { snr: 4, pad: 8 }))), (t) => t.length <= 1);
check('a steady carrier decodes nothing', clean(decode(synth('', 15, { carrier: 0.3, snr: 4, pad: 8 }))), (t) => t.length <= 1);
check('a tone outside 850..1150 decodes nothing', clean(decode(synth(MSG, 15, { hz: 1600, snr: 4 }), { lo: 850, hi: 1150 })), (t) => t.length <= 1);
check('word gaps are spaces', clean(decode(synth('AN NA AN', 12, { snr: 4 }))), 'AN NA AN');
check('letter gaps are not spaces', clean(decode(synth('ANNAAN', 12, { snr: 4 }))), 'ANNAAN');
// a dot and its gap fit a slow dot or a fast dash, so a lone run of one length is held rather than guessed
check('three lone dots are held, not spelled', clean(decode(synth('E E E', 12, { snr: 4 }))), '');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
