// rig/bullfrog/engine/render-test.mjs: the engine played offline in node by the vendored wasm scsynth and
// judged on its samples. No speaker, no browser, no MIDI.   node rig/bullfrog/engine/render-test.mjs
// Reference patch 1 is manual p.38 and p.39: MIX OUT to VCF AUDIO IN, VCF OUT to VCA AUDIO IN, pulse in the mix,
// resonance at about 1 PM. The numbers it is judged on are this engine's guesses, not the Bullfrog's.

import { bootBullfrog, dbfs, finite, peak, magAt, zeroCrossHz, cents, SR } from './render.mjs';
import { compile } from '../../../demo/shell/sclang-lite.mjs';
import { parseAddress } from '../../../demo/devices/bullfrog/engine/engine.mjs';
import { PRESETS } from '../../../demo/devices/bullfrog/engine/presets.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};
const db = (x) => 20 * Math.log10(Math.max(x, 1e-12));
const top = (x) => x.reduce((m, v) => (v > m ? v : m), -Infinity);
let p1out = null;

/** One fresh engine per take, so no take inherits another's buses. */
async function take(patch, play, opts = {}) {
  const r = await bootBullfrog(opts);
  r.engine.start(patch);
  r.render(0.1);
  return { ...r, out: await play(r) };
}

const P1 = { cables: [{ from: 'mixout', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }],
  knobs: { sinelvl: 0, pulselvl: 1, noiselvl: 0, cutoff: 0.6, reso: 0.6, vcaoffset: 1, volume: 1, drywet: 0 } };
// TUNE 261.63 Hz is MIDI 60 (GUESS), so 57 is 220.00 Hz and 69 is 440.00 Hz.
const A3 = 261.63 * 2 ** (-3 / 12);

{
  const t = await take(P1, (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  ok(`all ${t.loaded.length} definitions are taken by the vendored wasm, so every class they use is installed in it`,
    t.loaded.every((l) => l.reply?.[0] === '/done') && t.failed.length === 0, t.failed.join('; ') || t.loaded.map((l) => l.name).join(' '));
  const p = peak(t.out, 50, 2000);
  ok('reference patch 1 sounds, and its strongest partial is the note: 220 Hz within 5 cents',
    finite(t.out) && dbfs(t.out) > -30 && Math.abs(cents(p.hz, A3)) < 5, `${dbfs(t.out).toFixed(1)} dBFS, peak ${p.hz.toFixed(2)} Hz, ${cents(p.hz, A3).toFixed(2)} cents`);
  // A square at SHAPE 12 o'clock has no even harmonics; the filter keeps it so.
  const odd = db(magAt(t.out, 3 * A3)), even = db(magAt(t.out, 2 * A3));
  ok('SHAPE at 12 o\'clock is a square: the 2nd harmonic sits 40 dB or more under the 3rd', odd - even > 40, `3rd ${odd.toFixed(1)} dB, 2nd ${even.toFixed(1)} dB`);
  p1out = t.out;
}
{
  const flat = await take({ ...P1, knobs: { ...P1.knobs, reso: 0 } }, (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  // cutoff 0.6 is 20 * 2^(0.6 * 9.97) = 1264 Hz (GUESS law), between the 5th (1100 Hz) and the 7th (1540 Hz).
  const near = (x) => db(magAt(x, 5 * A3)) - db(magAt(x, A3));
  const lift = near(p1out) - near(flat.out);
  ok('RESONANCE at 1 PM lifts the 5th harmonic near the cutoff by 3 dB or more against the fundamental',
    lift > 3, `${lift.toFixed(1)} dB more than at RESONANCE 0`);
}
{
  const t = await take(P1, (r) => { r.engine.noteOn(69); r.render(0.5); return r.render(1); });
  // The 3rd harmonic of 440 Hz sits on the 1264 Hz resonance and is the loudest partial, so the fundamental is
  // looked for below it, and 220 Hz must be gone.
  const p = peak(t.out, 300, 600);
  const gone = db(magAt(t.out, A3)) - db(p.mag);
  ok('NEGATIVE CONTROL: note 69 moves the fundamental an octave up, to 440 Hz within 5 cents, and 220 Hz is 60 dB under it',
    Math.abs(cents(p.hz, 2 * A3)) < 5 && gone < -60, `${p.hz.toFixed(2)} Hz, 220 Hz at ${gone.toFixed(1)} dB`);
}
{
  const t = await take(P1, (r) => { r.engine.noteOn(57); r.render(0.3); r.engine.unplug('vcfin'); r.render(0.3); return r.render(0.5); });
  ok('NEGATIVE CONTROL: pulling the cable from VCF AUDIO IN silences it, since the voice card normal carries nothing',
    dbfs(t.out) < -100, `${dbfs(t.out).toFixed(1)} dBFS`);
  const none = await take({ knobs: P1.knobs }, (r) => { r.engine.noteOn(57); r.render(0.3); return r.render(0.5); });
  ok('NEGATIVE CONTROL: with no cables at all there is no sound (p.27: not on its own unless patched)', dbfs(none.out) < -100, `${dbfs(none.out).toFixed(1)} dBFS`);
}
{
  // Self oscillation: no input, cutoff 0.5 is 632.4 Hz by the GUESS law.
  const fc = 20 * 2 ** (0.5 * 9.9658);
  const ring = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: { cutoff: 0.5, reso: 0.8, vcaoffset: 1, volume: 1 } },
    (r) => [r.render(1), r.render(1), r.render(1)]);
  const lv = ring.out.map(dbfs), hz = zeroCrossHz(ring.out[2]);
  ok('past 3 PM the filter sings alone at its cutoff, within 10 cents, its level steady to 0.5 dB over 3 s',
    Math.abs(cents(hz, fc)) < 10 && Math.max(...lv) - Math.min(...lv) < 0.5 && lv[2] > -20,
    `${hz.toFixed(2)} Hz against ${fc.toFixed(2)}, ${lv.map((x) => x.toFixed(2)).join(' ')} dBFS`);
  const below = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: { cutoff: 0.5, reso: 0.6, vcaoffset: 1, volume: 1 } }, (r) => r.render(1));
  ok('NEGATIVE CONTROL: at 1 PM with no input it is silent', dbfs(below.out) < -100, `${dbfs(below.out).toFixed(1)} dBFS`);
}
{
  // EG 1 into VCA CV1, OFFSET 0: the note is heard only while the gate is up.
  const patch = { cables: [...P1.cables, { from: 'eg1out', to: 'vcacv1' }], knobs: { ...P1.knobs, vcaoffset: 0, vcacv1lvl: 1, attack1: 0.1, release1: 0.3 } };
  const t = await take(patch, (r) => {
    const before = r.render(0.3);
    r.engine.noteOn(57);
    r.render(0.2);
    const held = r.render(0.3);
    r.engine.noteOff(57);
    r.render(0.5);
    return { before, held, after: r.render(0.3) };
  });
  const [b, h, a] = [t.out.before, t.out.held, t.out.after].map(dbfs);
  ok('EG 1 into VCA CV1 opens the VCA while the MIDI gate is high and closes it after the release',
    h > -30 && b < -100 && a < -90, `before ${b.toFixed(1)}, held ${h.toFixed(1)}, after ${a.toFixed(1)} dBFS`);
  // EG 1 OUT straight into the VCA's audio, so the output is the envelope's volts times 0.2. ATTACK and RELEASE 0.6
  // are 380 ms 60 dB times (GUESS law); a loop from 0.25 V to 4.75 V and back is 0.426 of their sum, 324 ms.
  const egPatch = (sw) => ({ cables: [{ from: 'eg1out', to: 'vcain' }], switches: { loop1: sw },
    knobs: { vcaoffset: 1, volume: 1, attack1: 0.6, release1: 0.6 } });
  const ups = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0.5 && x[i] >= 0.5) n++; return n; };
  const loop = await take(egPatch('LOOP'), (r) => r.render(3));
  const free = await take(egPatch('FREE'), (r) => r.render(3));
  const want = 3 / (0.426 * 2 * 0.001 * 20000 ** 0.6);
  ok(`LOOP cycles with no gate, about ${want.toFixed(1)} times in 3 s, between 0.25 V and 4.75 V`,
    Math.abs(ups(loop.out) - want) <= 1.5 && top(loop.out) < 0.96 && top(loop.out) > 0.9,
    `${ups(loop.out)} rises, top ${(top(loop.out) * 5).toFixed(2)} V`);
  ok('NEGATIVE CONTROL: the same envelope on FREE with no gate stays at 0 V', ups(free.out) === 0 && top(free.out) < 1e-6, `top ${top(free.out)}`);
}
{
  // Divider: PULSE OUT into IN, /2 into the filter instead of MIX OUT.
  const t = await take({ cables: [{ from: 'pulseout', to: 'divin' }, { from: 'div2', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }],
    knobs: { ...P1.knobs, cutoff: 1, reso: 0 } }, (r) => { r.engine.noteOn(57); r.render(0.3); return r.render(1); });
  const p = peak(t.out, 50, 2000);
  ok('the divider\'s /2 of the 220 Hz pulse peaks at 110 Hz within 5 cents', Math.abs(cents(p.hz, A3 / 2)) < 5, `${p.hz.toFixed(2)} Hz`);
}
{
  // Delay: a short burst through EG 1, DRY/WET full wet, DELAY TIME 100 ms; the first sound comes 100 ms after the gate.
  const t = await take({ cables: [...P1.cables, { from: 'eg1out', to: 'vcacv1' }],
    knobs: { ...P1.knobs, vcaoffset: 0, vcacv1lvl: 1, attack1: 0, release1: 0.2, drywet: 1, time: 100, feedback: 0 } },
  (r) => { r.render(0.2); r.engine.noteOn(57); const x = r.render(0.02); r.engine.noteOff(57); return new Float32Array([...x, ...r.render(0.4)]); });
  const first = t.out.findIndex((v) => Math.abs(v) > 0.01);
  const ms = (first / SR) * 1000;
  // The gate lands on a 128 frame boundary, so the onset is known to 2.7 ms.
  ok('full wet, DELAY TIME 100 ms: the first sound is 100 ms after the gate, within 3 ms', Math.abs(ms - 100) < 3, `${ms.toFixed(1)} ms`);
}
{
  // S&H FREE at RATE 0.5 (2.26 Hz by the GUESS law) holding NOISE OUT, straight into the VCA: steps of DC.
  const t = await take({ cables: [{ from: 'noiseout', to: 'shcvin' }, { from: 'shout', to: 'vcain' }],
    knobs: { noiselvl: 1, rate: 0.5, vcaoffset: 1, volume: 1 } }, (r) => r.render(4));
  let steps = 0;
  for (let i = 1; i < t.out.length; i++) if (Math.abs(t.out[i] - t.out[i - 1]) > 1e-3) steps++;
  const want = 4 * 0.1 * 2 ** 4.5;
  ok(`S&H FREE takes about ${want.toFixed(1)} samples in 4 s at RATE 0.5 and holds between them`, Math.abs(steps - want) <= 2, `${steps} steps`);
}

// ── the CV inputs, each fed by EG 2 held at its top (attack 1 ms, release 20 s): a steady +5 V ──
const OPEN = { ...P1.knobs, cutoff: 1, reso: 0 };
const HOLD = { attack2: 0, release2: 1 };
const fundamental = (x) => peak(x, 100, 600).hz;
{
  const run = (fmamt) => take({ cables: [...P1.cables, { from: 'eg2out', to: 'fmin' }], knobs: { ...OPEN, ...HOLD, fmamt } },
    (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  const [up, flat] = [await run(0.2), await run(0)];
  const fu = fundamental(up.out), ff = fundamental(flat.out);
  ok('FM IN: +5 V at FM 0.2 is one octave up, 440 Hz within 5 cents (GUESS law: 1 octave per volt at full FM)',
    Math.abs(cents(fu, 2 * A3)) < 5, `${fu.toFixed(2)} Hz`);
  ok('NEGATIVE CONTROL: the same CV at FM 0 leaves 220 Hz', Math.abs(cents(ff, A3)) < 5, `${ff.toFixed(2)} Hz`);
}
{
  const h2 = (x) => db(magAt(x, 2 * A3)) - db(magAt(x, A3));
  const run = (jack, lvl, shapecv) => take({ cables: [...P1.cables, { from: 'eg2out', to: jack }], knobs: { ...OPEN, ...HOLD, ...lvl, shapecv } },
    (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  const sine = { sinelvl: 1, pulselvl: 0 }, pulse = { sinelvl: 0, pulselvl: 1 };
  const [s1, s0, p1, p0] = [await run('shcv', sine, 1), await run('shcv', sine, 0), await run('pwmcv', pulse, 1), await run('pwmcv', pulse, 0)];
  ok('SINE SH CV: +5 V at full SHAPE CV bends the sine, its 2nd harmonic within 30 dB of the fundamental',
    h2(s1.out) > -30, `2nd at ${h2(s1.out).toFixed(1)} dB`);
  ok('NEGATIVE CONTROL: at SHAPE CV 0 the sine has no 2nd harmonic (under -60 dB)', h2(s0.out) < -60, `${h2(s0.out).toFixed(1)} dB`);
  ok('PWM CV: +5 V at full SHAPE CV pushes the pulse to 90 %, its 2nd harmonic within 20 dB of the fundamental',
    h2(p1.out) > -20, `2nd at ${h2(p1.out).toFixed(1)} dB`);
  ok('NEGATIVE CONTROL: at SHAPE CV 0 the pulse stays square (2nd under -60 dB)', h2(p0.out) < -60, `${h2(p0.out).toFixed(1)} dB`);
}
{
  // EG 1 OUT straight into the VCA's audio: the output is EG 1's volts times 0.2, so 0.5 is 2.5 V.
  const cross = (x, up) => { const i = x.findIndex((v) => (up ? v >= 0.5 : v <= 0.1)); return i < 0 ? Infinity : (i / SR) * 1000; };
  const att = (cv) => take({ cables: [{ from: 'eg1out', to: 'vcain' }, ...(cv ? [{ from: 'eg2out', to: 'attackcv' }] : [])],
    knobs: { vcaoffset: 1, volume: 1, attack1: 0.5, ...HOLD } }, (r) => { r.engine.noteOn(57); return r.render(0.6); });
  const [a0, a1] = [cross((await att(false)).out, true), cross((await att(true)).out, true)];
  ok('ATTACK CV: +5 V makes EG 1 reach 2.5 V at least 10 times later (GUESS: 0.1 of travel per volt, ATTACK 0.5 to 1.0)',
    a0 < 40 && a1 > 10 * a0, `${a0.toFixed(1)} ms without, ${a1 === Infinity ? 'not within 600 ms' : `${a1.toFixed(1)} ms`} with`);
  const rel = (cv) => take({ cables: [{ from: 'eg1out', to: 'vcain' }, ...(cv ? [{ from: 'eg2out', to: 'releasecv' }] : [])],
    knobs: { vcaoffset: 1, volume: 1, attack1: 0, release1: 0.3, ...HOLD } }, (r) => { r.engine.noteOn(57); r.render(0.3); r.engine.noteOff(57); return r.render(0.6); });
  const [r0, r1] = [cross((await rel(false)).out, false), cross((await rel(true)).out, false)];
  ok('RELEASE CV: +5 V held on it makes EG 1 fall to 0.5 V at least 10 times later (RELEASE 0.3 to 0.8)',
    r0 < 40 && r1 > 10 * r0, `${r0.toFixed(1)} ms without, ${r1 === Infinity ? 'not within 600 ms' : `${r1.toFixed(1)} ms`} with`);
}
{
  // A 20 ms burst into the delay, full wet, 150 ms; then 3 s of nothing going in.
  const run = (feedback) => take({ cables: [...P1.cables, { from: 'eg1out', to: 'vcacv1' }],
    knobs: { ...P1.knobs, vcaoffset: 0, vcacv1lvl: 1, attack1: 0, release1: 0.2, drywet: 1, time: 150, feedback } },
  (r) => { r.engine.noteOn(57); r.render(0.02); r.engine.noteOff(57); return [r.render(1), r.render(1), r.render(1)]; });
  const full = await run(1), half = await run(0.5);
  const lv = full.out.map(dbfs), pk = Math.max(...full.out.map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  ok('FEEDBACK full CW runs away and is held: still loud after 3 s, the last two seconds within 3 dB, the peak bounded by the loop\'s tanh',
    lv[2] > -30 && Math.abs(lv[2] - lv[1]) < 3 && pk < 1.25 && full.out.every(finite),
    `${lv.map((x) => x.toFixed(1)).join(' ')} dBFS by second, peak ${pk.toFixed(3)} (1.0 is 5 V)`);
  ok('NEGATIVE CONTROL: FEEDBACK at 12 o\'clock dies away, under -60 dBFS in the third second', dbfs(half.out[2]) < -60, `${dbfs(half.out[2]).toFixed(1)} dBFS`);
}

// ── the self oscillation ducked by the filter's input ──
{
  const fc = 20 * 2 ** (0.5 * 9.9658);
  const ringKnobs = { cutoff: 0.5, reso: 0.8, vcaoffset: 1, volume: 1 };
  const alone = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: ringKnobs }, (r) => { r.render(0.5); return r.render(1); });
  ok('with nothing in VCF AUDIO IN the ring is at the cutoff and at its level before ducking existed (-6.17 dBFS)',
    Math.abs(cents(zeroCrossHz(alone.out), fc)) < 10 && Math.abs(dbfs(alone.out) + 6.17) < 0.2, `${zeroCrossHz(alone.out).toFixed(2)} Hz, ${dbfs(alone.out).toFixed(2)} dBFS`);
  // The pulse at 146.8 Hz (note 50) has nothing near 632 Hz: odd harmonics 440 and 734 Hz.
  const fed = (opts) => take({ cables: P1.cables, knobs: { ...ringKnobs, sinelvl: 0, pulselvl: 1 } },
    (r) => { r.engine.noteOn(50); r.render(0.5); return r.render(1); }, opts);
  const at = (x) => db(magAt(x, fc));
  const ducked = at((await fed()).out), base = at(alone.out);
  const undone = (t, o) => compile(o.name === 'bf_vcf' ? t.replace('var duck = Clip.ar(1 - (level * 0.18), 0.1, 1);', 'var duck = 1;') : t, o);
  const plain = at((await fed({ compileFn: undone })).out);
  ok('the pulse patched in at full ducks the ring: the component at the cutoff drops 10 dB or more',
    base - ducked >= 10, `${(base - ducked).toFixed(1)} dB lower, ${base.toFixed(1)} to ${ducked.toFixed(1)} dB at ${fc.toFixed(1)} Hz`);
  ok('NEGATIVE CONTROL: with the ducking taken out of bf_vcf the same input drops it less than 6 dB (only the shared tanh)',
    base - plain < 6, `${(base - plain).toFixed(1)} dB lower`);
}

// ── the presets the page plays ──
{
  for (const pr of PRESETS) {
    const t = await take(parseAddress(pr.address), (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(2); });
    ok(`preset ${pr.page} "${pr.name}" sounds offline`, dbfs(t.out) > -40 && finite(t.out), `${dbfs(t.out).toFixed(1)} dBFS`);
  }
  const t = await take(parseAddress(PRESETS[0].address), (r) => {
    r.render(0.3);
    const from = r.sent.length;
    r.engine.apply(parseAddress(PRESETS.find((x) => x.id === 'singing').address));
    r.render(0.5);
    return { msgs: r.sent.slice(from), x: r.render(1) };
  });
  const kinds = [...new Set(t.out.msgs.map((m) => m[0]))];
  const fc = 20 * 2 ** (0.5 * 9.9658);
  ok('choosing a preset on the running voice sends n_set only, and the voice becomes that preset (the filter singing at 632 Hz)',
    kinds.join() === '/n_set' && Math.abs(cents(zeroCrossHz(t.out.x), fc)) < 10,
    `${t.out.msgs.length} messages, ${kinds.join(' ')}, ${zeroCrossHz(t.out.x).toFixed(2)} Hz`);
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
