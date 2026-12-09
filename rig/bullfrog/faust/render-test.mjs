// rig/bullfrog/faust/render-test.mjs: bullfrog.dsp compiled by the vendored libfaust and played offline in node,
// judged on its samples. The checks and tolerances are rig/bullfrog/engine/render-test.mjs's, plus the ladder's own.
//   node rig/bullfrog/faust/render-test.mjs        No speaker, no browser, no MIDI.

import { dbfs, finite, peak, magAt, zeroCrossHz, cents, SR } from '../engine/render.mjs';
import { compileDsp, bootBullfrog, bootCompiler } from './faust-node.mjs';
import { BULLFROG, partsOf, jacksOf } from '../../../demo/devices/bullfrog/bullfrog.mjs';
import { parseAddress, normalBus, INIT } from '../../../demo/devices/bullfrog/engine/engine.mjs';
import { PRESETS } from '../../../demo/devices/bullfrog/engine/presets.mjs';
import { SOURCES, NET, GUESSES, createBullfrogFaust, partsFromAot } from '../../../demo/devices/bullfrog/faust/bullfrog-faust.mjs';
import { AOT, sha } from './build-aot.mjs';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};
const db = (x) => 20 * Math.log10(Math.max(x, 1e-12));
const top = (x) => x.reduce((m, v) => (v > m ? v : m), -Infinity);

const C = await compileDsp();
const { version, bootMs } = await bootCompiler();
console.log(`Faust ${version}, compiler boot ${bootMs.toFixed(0)} ms, bullfrog.dsp compiled in ${C.ms.toFixed(0)} ms, wasm ${C.wasmBytes} B`);

/** One fresh instrument per take from `compiled` (default the .dsp on disk), so no take inherits another's state. */
async function take(patch, play, compiled = C) {
  const r = await bootBullfrog(compiled);
  r.engine.start(patch);
  r.render(0.1);
  return { ...r, out: await play(r) };
}

// ── the program against the description ──
{
  const items = [];
  const walk = (x) => { for (const i of x) { if (i.items) walk(i.items); else items.push(i); } };
  walk(C.json.ui);
  const byId = new Map(items.map((i) => [i.address.split('/').pop(), i]));
  const parts = partsOf(BULLFROG);
  const wrong = [];
  for (const p of parts.values()) {
    if (p.section === 'back' && p.is === 'button') continue;
    if (!['knob', 'switch', 'button'].includes(p.is) && !(p.is === 'jack' && p.dir === 'in')) continue;
    const c = byId.get(p.id);
    if (!c) { wrong.push(`${p.id} absent`); continue; }
    if (p.is === 'jack' && c.init !== normalBus(p, SOURCES)) wrong.push(`${p.id} defaults to ${c.init}, normal is ${normalBus(p, SOURCES)}`);
    if (p.is === 'jack' && c.max !== Object.keys(SOURCES).length - 1) wrong.push(`${p.id} reaches ${c.max}`);
    if (p.is === 'knob' && Math.abs(c.init - INIT[p.id]) > 1e-3) wrong.push(`${p.id} rests at ${c.init}, INIT ${INIT[p.id]}`);
    if (p.is === 'knob' && (c.min !== p.spec.min || c.max !== p.spec.max)) wrong.push(`${p.id} range ${c.min}..${c.max}`);
  }
  for (const m of ['note', 'gate', 'bend', 'wheel', 'manual']) if (!byId.has(m)) wrong.push(`${m} absent`);
  const counted = [...parts.values()].filter((p) => (['knob', 'switch', 'button'].includes(p.is) && p.section !== 'back') || (p.is === 'jack' && p.dir === 'in')).length;
  ok(`every knob, switch, button and input jack of the description (${counted}) is a control of bullfrog.dsp, inputs resting on their normal's index, knobs on INIT in the spec's range`,
    wrong.length === 0, wrong.join('; ') || `${byId.size} controls, ${C.json.outputs} outputs`);
  const order = (code) => /core\(([^)]*)\)/.exec(code)[1].split(',').map((x) => x.trim());
  const want = [...Object.keys(SOURCES).filter((k) => !NET.includes(k)), 'supply', ...NET];
  ok('the .dsp takes its sources in busMap\'s order from 0 (the indices the engine sends), then supply, then NET 1 to 8 as its eight inputs; the speaker pair out',
    order(C.code).join() === want.join() && C.json.inputs === NET.length && C.json.outputs === 2, `${order(C.code).length} sources, ${C.json.inputs} in, ${C.json.outputs} out`);
  ok('NEGATIVE CONTROL: two sources swapped in the .dsp are caught', order(C.code.replace('div2, div4,', 'div4, div2,')).join() !== want.join());
  const broken = await compileDsp(C.code.replace('nentry("reso"', 'nentry("resonance"').replace('hslider("reso"', 'hslider("resonance"'));
  const items2 = []; const walk2 = (x) => { for (const i of x) { if (i.items) walk2(i.items); else items2.push(i); } };
  walk2(broken.json.ui);
  ok('NEGATIVE CONTROL: a knob renamed in the .dsp is missed by that check', !items2.some((i) => i.address.endsWith('/reso')));
  let threw = false;
  try { (await bootBullfrog(broken)).engine.knob('reso', 0.5); } catch { threw = true; }
  ok('NEGATIVE CONTROL: and the engine refuses to set a control the program does not have', threw);
  ok(`every guess (${GUESSES.length}) names what the studio visit measures to replace it`, GUESSES.every((g) => g.what && g.measure && g.at));
}

const P1 = { cables: [{ from: 'mixout', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }],
  knobs: { sinelvl: 0, pulselvl: 1, noiselvl: 0, cutoff: 0.6, reso: 0.6, vcaoffset: 1, volume: 1, drywet: 0 } };
const A3 = 261.63 * 2 ** (-3 / 12);
let p1out = null;

{
  const t = await take(P1, (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  const p = peak(t.out, 50, 2000);
  ok('reference patch 1 sounds, and its strongest partial is the note: 220 Hz within 5 cents',
    finite(t.out) && dbfs(t.out) > -30 && Math.abs(cents(p.hz, A3)) < 5, `${dbfs(t.out).toFixed(1)} dBFS, peak ${p.hz.toFixed(2)} Hz, ${cents(p.hz, A3).toFixed(2)} cents`);
  const odd = db(magAt(t.out, 3 * A3)), even = db(magAt(t.out, 2 * A3));
  ok('SHAPE at 12 o\'clock is a square: the 2nd harmonic sits 40 dB or more under the 3rd', odd - even > 40, `3rd ${odd.toFixed(1)} dB, 2nd ${even.toFixed(1)} dB`);
  p1out = t.out;
}
{
  const flat = await take({ ...P1, knobs: { ...P1.knobs, reso: 0 } }, (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  const near = (x) => db(magAt(x, 5 * A3)) - db(magAt(x, A3));
  const lift = near(p1out) - near(flat.out);
  ok('RESONANCE at 1 PM lifts the 5th harmonic near the cutoff by 3 dB or more against the fundamental', lift > 3, `${lift.toFixed(1)} dB more than at RESONANCE 0`);
}
{
  const t = await take(P1, (r) => { r.engine.noteOn(69); r.render(0.5); return r.render(1); });
  const p = peak(t.out, 300, 600);
  const gone = db(magAt(t.out, A3)) - db(p.mag);
  ok('NEGATIVE CONTROL: note 69 moves the fundamental an octave up, to 440 Hz within 5 cents, and 220 Hz is 60 dB under it',
    Math.abs(cents(p.hz, 2 * A3)) < 5 && gone < -60, `${p.hz.toFixed(2)} Hz, 220 Hz at ${gone.toFixed(1)} dB`);
}
{
  const t = await take(P1, (r) => { r.engine.noteOn(57); r.render(0.3); r.engine.unplug('vcfin'); r.render(0.3); return r.render(0.5); });
  ok('NEGATIVE CONTROL: pulling the cable from VCF AUDIO IN silences it, since the voice card normal carries nothing', dbfs(t.out) < -100, `${dbfs(t.out).toFixed(1)} dBFS`);
  const none = await take({ knobs: P1.knobs }, (r) => { r.engine.noteOn(57); r.render(0.3); return r.render(0.5); });
  ok('NEGATIVE CONTROL: with no cables at all there is no sound (p.27: not on its own unless patched)', dbfs(none.out) < -100, `${dbfs(none.out).toFixed(1)} dBFS`);
}

// ── the ladder's own self oscillation and the input's pull on it (the reason for the port) ──
const fc = 20 * 2 ** (0.5 * 9.9658);
const ringKnobs = { cutoff: 0.5, reso: 0.8, vcaoffset: 1, volume: 1 };
let ringLevel = null;
{
  const ring = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: ringKnobs }, (r) => [r.render(1), r.render(1), r.render(1)]);
  const lv = ring.out.map(dbfs), hz = zeroCrossHz(ring.out[2]);
  ringLevel = lv[2];
  ok('past 3 PM the filter sings alone at its cutoff, within 10 cents, its level steady to 0.5 dB over 3 s, from nothing in',
    Math.abs(cents(hz, fc)) < 10 && Math.max(...lv) - Math.min(...lv) < 0.5 && lv[2] > -20,
    `${hz.toFixed(2)} Hz against ${fc.toFixed(2)}, ${lv.map((x) => x.toFixed(2)).join(' ')} dBFS`);
  const below = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: { ...ringKnobs, reso: 0.6 } }, (r) => r.render(1));
  ok('NEGATIVE CONTROL: at 1 PM with no input it is silent', dbfs(below.out) < -100, `${dbfs(below.out).toFixed(1)} dBFS`);
  // The level is the loop's own: after a loud input is pulled out, the ring comes back to the same level.
  const after = await take({ cables: [{ from: 'mixout', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }], knobs: { ...ringKnobs, pulselvl: 1, sinelvl: 0 } },
    (r) => { r.engine.noteOn(50); r.render(1); r.engine.unplug('vcfin'); r.render(1); return r.render(1); });
  ok('the ring finds its own level: after a loud pulse is pulled out of VCF AUDIO IN it returns to the silent start\'s level within 0.5 dB',
    Math.abs(dbfs(after.out) - ringLevel) < 0.5, `${dbfs(after.out).toFixed(2)} against ${ringLevel.toFixed(2)} dBFS`);
  const linear = await compileDsp(C.code.replace('u = ma.tanh((x - k * S) / (1.0 + k * G));', 'u = (x - k * S) / (1.0 + k * G);'));
  const lin = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: ringKnobs }, (r) => [r.render(1), r.render(1), r.render(1)], linear);
  const ll = lin.out.map(dbfs);
  ok('NEGATIVE CONTROL: with the tanh taken out of the ladder there is no level of its own (it grows, clips or blows up)',
    !lin.out.every(finite) || ll[2] - ll[0] > 3 || Math.abs(ll[2] - ringLevel) > 3, `${ll.map((x) => x.toFixed(1)).join(' ')} dBFS`);
}
{
  // The pulse at 146.8 Hz (note 50) has nothing near 632 Hz: odd harmonics 440 and 734 Hz.
  const fed = (pulselvl) => take({ cables: P1.cables, knobs: { ...ringKnobs, sinelvl: 0, pulselvl } },
    (r) => { r.engine.noteOn(50); r.render(0.5); return r.render(1); });
  const at = (x) => db(magAt(x, fc));
  const alone = await take({ cables: [{ from: 'vcfout', to: 'vcain' }], knobs: ringKnobs }, (r) => { r.render(0.5); return r.render(1); });
  const base = at(alone.out), full = at((await fed(1)).out), faint = at((await fed(0.003)).out);
  ok('the pulse patched in at full pulls the ring down: the component at the cutoff drops 10 dB or more, by the ladder\'s tanh alone',
    base - full >= 10, `${(base - full).toFixed(1)} dB lower, ${base.toFixed(1)} to ${full.toFixed(1)} dB at ${fc.toFixed(1)} Hz`);
  ok('NEGATIVE CONTROL: the same pulse 50 dB quieter leaves the ring within 1 dB', Math.abs(base - faint) < 1, `${(base - faint).toFixed(2)} dB`);
}

// ── envelopes, divider, delay, S&H ──
{
  const patch = { cables: [...P1.cables, { from: 'eg1out', to: 'vcacv1' }], knobs: { ...P1.knobs, vcaoffset: 0, vcacv1lvl: 1, attack1: 0.1, release1: 0.3 } };
  const t = await take(patch, (r) => {
    const before = r.render(0.3); r.engine.noteOn(57); r.render(0.2);
    const held = r.render(0.3); r.engine.noteOff(57); r.render(0.5);
    return { before, held, after: r.render(0.3) };
  });
  const [b, h, a] = [t.out.before, t.out.held, t.out.after].map(dbfs);
  ok('EG 1 into VCA CV1 opens the VCA while the MIDI gate is high and closes it after the release',
    h > -30 && b < -100 && a < -90, `before ${b.toFixed(1)}, held ${h.toFixed(1)}, after ${a.toFixed(1)} dBFS`);
  const egPatch = (sw) => ({ cables: [{ from: 'eg1out', to: 'vcain' }], switches: { loop1: sw }, knobs: { vcaoffset: 1, volume: 1, attack1: 0.6, release1: 0.6 } });
  const ups = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0.5 && x[i] >= 0.5) n++; return n; };
  const loop = await take(egPatch('LOOP'), (r) => r.render(3));
  const free = await take(egPatch('FREE'), (r) => r.render(3));
  const want = 3 / (0.426 * 2 * 0.001 * 20000 ** 0.6);
  ok(`LOOP cycles with no gate, about ${want.toFixed(1)} times in 3 s, between 0.25 V and 4.75 V`,
    Math.abs(ups(loop.out) - want) <= 1.5 && top(loop.out) < 0.96 && top(loop.out) > 0.9, `${ups(loop.out)} rises, top ${(top(loop.out) * 5).toFixed(2)} V`);
  ok('NEGATIVE CONTROL: the same envelope on FREE with no gate stays at 0 V', ups(free.out) === 0 && top(free.out) < 1e-6, `top ${top(free.out)}`);
}
{
  const t = await take({ cables: [{ from: 'pulseout', to: 'divin' }, { from: 'div2', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }],
    knobs: { ...P1.knobs, cutoff: 1, reso: 0 } }, (r) => { r.engine.noteOn(57); r.render(0.3); return r.render(1); });
  const p = peak(t.out, 50, 2000);
  ok('the divider\'s /2 of the 220 Hz pulse peaks at 110 Hz within 5 cents', Math.abs(cents(p.hz, A3 / 2)) < 5, `${p.hz.toFixed(2)} Hz`);
}
{
  const t = await take({ cables: [...P1.cables, { from: 'eg1out', to: 'vcacv1' }],
    knobs: { ...P1.knobs, vcaoffset: 0, vcacv1lvl: 1, attack1: 0, release1: 0.2, drywet: 1, time: 100, feedback: 0 } },
  (r) => { r.render(0.2); r.engine.noteOn(57); const x = r.render(0.02); r.engine.noteOff(57); return new Float32Array([...x, ...r.render(0.4)]); });
  const first = t.out.findIndex((v) => Math.abs(v) > 0.01);
  const ms = (first / SR) * 1000;
  ok('full wet, DELAY TIME 100 ms: the first sound is 100 ms after the gate, within 3 ms', Math.abs(ms - 100) < 3, `${ms.toFixed(2)} ms`);
}
{
  const t = await take({ cables: [{ from: 'noiseout', to: 'shcvin' }, { from: 'shout', to: 'vcain' }], knobs: { noiselvl: 1, rate: 0.5, vcaoffset: 1, volume: 1 } }, (r) => r.render(4));
  let steps = 0;
  for (let i = 1; i < t.out.length; i++) if (Math.abs(t.out[i] - t.out[i - 1]) > 1e-3) steps++;
  const want = 4 * 0.1 * 2 ** 4.5;
  ok(`S&H FREE takes about ${want.toFixed(1)} samples in 4 s at RATE 0.5 and holds between them`, Math.abs(steps - want) <= 2, `${steps} steps`);
}

// ── the CV inputs, each fed by EG 2 held at its top: a steady +5 V ──
const OPEN = { ...P1.knobs, cutoff: 1, reso: 0 };
const HOLD = { attack2: 0, release2: 1 };
const fundamental = (x) => peak(x, 100, 600).hz;
{
  const run = (fmamt) => take({ cables: [...P1.cables, { from: 'eg2out', to: 'fmin' }], knobs: { ...OPEN, ...HOLD, fmamt } }, (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  const [up, flat] = [await run(0.2), await run(0)];
  const fu = fundamental(up.out), ff = fundamental(flat.out);
  ok('FM IN: +5 V at FM 0.2 is one octave up, 440 Hz within 5 cents (GUESS law: 1 octave per volt at full FM)', Math.abs(cents(fu, 2 * A3)) < 5, `${fu.toFixed(2)} Hz`);
  ok('NEGATIVE CONTROL: the same CV at FM 0 leaves 220 Hz', Math.abs(cents(ff, A3)) < 5, `${ff.toFixed(2)} Hz`);
}
{
  const h2 = (x) => db(magAt(x, 2 * A3)) - db(magAt(x, A3));
  const run = (jack, lvl, shapecv) => take({ cables: [...P1.cables, { from: 'eg2out', to: jack }], knobs: { ...OPEN, ...HOLD, ...lvl, shapecv } }, (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(1); });
  const sine = { sinelvl: 1, pulselvl: 0 }, pulse = { sinelvl: 0, pulselvl: 1 };
  const [s1, s0, p1, p0] = [await run('shcv', sine, 1), await run('shcv', sine, 0), await run('pwmcv', pulse, 1), await run('pwmcv', pulse, 0)];
  ok('SINE SH CV: +5 V at full SHAPE CV bends the sine, its 2nd harmonic within 30 dB of the fundamental', h2(s1.out) > -30, `2nd at ${h2(s1.out).toFixed(1)} dB`);
  ok('NEGATIVE CONTROL: at SHAPE CV 0 the sine has no 2nd harmonic (under -60 dB)', h2(s0.out) < -60, `${h2(s0.out).toFixed(1)} dB`);
  ok('PWM CV: +5 V at full SHAPE CV pushes the pulse to 90 %, its 2nd harmonic within 20 dB of the fundamental', h2(p1.out) > -20, `2nd at ${h2(p1.out).toFixed(1)} dB`);
  ok('NEGATIVE CONTROL: at SHAPE CV 0 the pulse stays square (2nd under -60 dB)', h2(p0.out) < -60, `${h2(p0.out).toFixed(1)} dB`);
}
{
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
  const run = (feedback) => take({ cables: [...P1.cables, { from: 'eg1out', to: 'vcacv1' }],
    knobs: { ...P1.knobs, vcaoffset: 0, vcacv1lvl: 1, attack1: 0, release1: 0.2, drywet: 1, time: 150, feedback } },
  (r) => { r.engine.noteOn(57); r.render(0.02); r.engine.noteOff(57); return [r.render(1), r.render(1), r.render(1)]; });
  const full = await run(1), half = await run(0.5);
  const lv = full.out.map(dbfs), pk = Math.max(...full.out.map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  ok('FEEDBACK full CW runs away and is held: still loud after 3 s, the last two seconds within 3 dB, the peak bounded by the loop\'s tanh',
    lv[2] > -30 && Math.abs(lv[2] - lv[1]) < 3 && pk < 1.25 && full.out.every(finite), `${lv.map((x) => x.toFixed(1)).join(' ')} dBFS by second, peak ${pk.toFixed(3)} (1.0 is 5 V)`);
  ok('NEGATIVE CONTROL: FEEDBACK at 12 o\'clock dies away, under -60 dBFS in the third second', dbfs(half.out[2]) < -60, `${dbfs(half.out[2]).toFixed(1)} dBFS`);
}

// ── NET 1 to 8: voltages from the network on the program's inputs, read by whichever jack is patched to them ──
{
  // The singing filter's pitch is its cutoff, so a CV on VCF CV2 reads as a frequency: +1 V is one octave.
  const ramp = (secs, from, to) => { const n = Math.ceil((secs * SR) / 128) * 128, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = from + ((to - from) * i) / n; return x; };
  const held = (secs, v) => new Float32Array(Math.ceil((secs * SR) / 128) * 128).fill(v);
  const run = (cables, ch) => take({ cables: [{ from: 'vcfout', to: 'vcain' }, ...cables], knobs: ringKnobs }, (r) => {
    const on = (x) => { const a = []; a[ch] = x; return a; };
    const settle = r.render(1, on(held(1, 0)));
    const up = r.render(2, on(ramp(2, 0, 2)));
    return { settle, up, top: r.render(1, on(held(1, 2))) };
  });
  const hzOf = (t) => {
    const w = SR / 4, steps = [];
    for (let i = 0; i + w <= t.up.length; i += w) steps.push(zeroCrossHz(t.up.subarray(i, i + w)));
    return { start: zeroCrossHz(t.settle.subarray(SR / 2)), steps, top: zeroCrossHz(t.top.subarray(SR / 2)) };
  };
  const moved = hzOf((await run([{ from: 'net1', to: 'vcfcv2' }], 0)).out);
  const rises = moved.steps.every((h, i) => i === 0 || h > moved.steps[i - 1]);
  const oct = cents(moved.top, moved.start) / 1200;
  ok('NET 1 patched to VCF CV2: a ramp of 0 to 2 V over 2 s raises the singing cutoff step by step, two octaves at 2 V within 25 cents',
    rises && Math.abs(cents(moved.top, 4 * moved.start)) < 25,
    `${moved.start.toFixed(1)} Hz at 0 V, ${moved.steps.map((h) => h.toFixed(0)).join(' ')} Hz by quarter second, ${moved.top.toFixed(1)} Hz at 2 V, ${oct.toFixed(3)} octaves`);
  const still = hzOf((await run([], 0)).out);
  const spread = (h) => cents(Math.max(...h.steps, h.top), Math.min(...h.steps, h.start));
  ok('NEGATIVE CONTROL: the same ramp on NET 1 with VCF CV2 on its normal leaves the cutoff where it was, within 10 cents throughout',
    Math.abs(spread(still)) < 10 && Math.abs(cents(still.top, fc)) < 10, `${still.top.toFixed(1)} Hz at the end, spread ${spread(still).toFixed(1)} cents`);
  const other = hzOf((await run([{ from: 'net1', to: 'vcfcv2' }], 1)).out);
  ok('NEGATIVE CONTROL: the ramp on NET 2 while NET 1 is the one patched moves nothing (the inputs are not crossed)',
    Math.abs(spread(other)) < 10, `spread ${spread(other).toFixed(1)} cents`);
  const last = hzOf((await run([{ from: 'net8', to: 'vcfcv2' }], 7)).out);
  ok('NET 8, the last input, patched to VCF CV2 moves the cutoff the same two octaves',
    Math.abs(cents(last.top, 4 * last.start)) < 25, `${last.start.toFixed(1)} Hz to ${last.top.toFixed(1)} Hz`);
  let threw = false;
  try { createBullfrogFaust().plug('net9', 'vcfcv2'); } catch { threw = true; }
  ok('NEGATIVE CONTROL: the engine refuses a NET it does not have (net9), and takes net1 to net8 as sources 29 to 36',
    threw && NET.map((n) => SOURCES[n]).join() === '29,30,31,32,33,34,35,36', NET.map((n) => `${n} ${SOURCES[n]}`).join(', '));
}

// ── the presets the page plays ──
const presetLevels = {};
{
  for (const pr of PRESETS) {
    const t = await take(parseAddress(pr.address), (r) => { r.engine.noteOn(57); r.render(0.5); return r.render(2); });
    presetLevels[pr.id] = dbfs(t.out);
    ok(`preset ${pr.page} "${pr.name}" sounds offline`, dbfs(t.out) > -40 && finite(t.out), `${dbfs(t.out).toFixed(1)} dBFS`);
  }
  const t = await take(parseAddress(PRESETS[0].address), (r) => {
    r.render(0.3);
    const from = r.sent.length;
    r.engine.apply(parseAddress(PRESETS.find((x) => x.id === 'singing').address));
    r.render(0.5);
    return { msgs: r.sent.slice(from), x: r.render(1) };
  });
  ok('choosing a preset on the running voice sets parameters only (no recompile), and the voice becomes that preset (the filter singing at 632 Hz)',
    t.out.msgs.length > 0 && Math.abs(cents(zeroCrossHz(t.out.x), fc)) < 10, `${t.out.msgs.length} parameter sets, ${zeroCrossHz(t.out.x).toFixed(2)} Hz`);
}

// ── the ahead of time file the page loads ──
{
  const aot = JSON.parse(readFileSync(AOT, 'utf8'));
  ok('bullfrog-aot.json is built from the .dsp on disk by this compiler (rig/bullfrog/faust/build-aot.mjs)',
    aot.source === sha(C.code) && aot.faust === version, `source ${aot.source.slice(0, 12)}, .dsp ${sha(C.code).slice(0, 12)}, Faust ${aot.faust}`);
  ok('NEGATIVE CONTROL: one character changed in the .dsp makes it stale', aot.source !== sha(C.code.replace('NF = 29;', 'NF = 29; ')));
  const parts = await partsFromAot(aot);
  const { fw } = await bootCompiler();
  const play = async (proc) => {
    const dsp = proc.fDSPCode;
    const e = createBullfrogFaust({ paths: dsp.getParams(), send: (p, v) => dsp.setParamValue(p, v) });
    e.start(P1); e.noteOn(57);
    return proc.render([], SR)[0];
  };
  const a = await play(await new fw.FaustMonoDspGenerator().createOfflineProcessor(SR, 128, parts.factory));
  const b = await play(await C.gen.createOfflineProcessor(SR, 128));
  let diff = 0; for (let i = 0; i < a.length; i++) diff = Math.max(diff, Math.abs(a[i] - b[i]));
  ok('the ahead of time wasm plays reference patch 1 sample for sample as the live compile does', diff === 0 && dbfs(a) > -30, `max difference ${diff}, ${dbfs(a).toFixed(1)} dBFS`);
}

// ── cost: one voice is the whole instrument; reference patch 1 with the delay and both envelopes running ──
{
  const r = await bootBullfrog(C);
  r.engine.start({ ...P1, knobs: { ...P1.knobs, drywet: 0.5, feedback: 0.5 }, switches: { loop1: 'LOOP', loop2: 'LOOP' } });
  r.engine.noteOn(57);
  r.render(1);
  const times = [];
  for (let i = 0; i < 5; i++) { const t = performance.now(); r.render(2); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  const cpu = times[2] / 2000;
  console.log(`\ncost: wasm ${C.wasmBytes} B, compile ${C.ms.toFixed(0)} ms, render ${(cpu * 100).toFixed(2)} % of one core (median of 5 x 2 s, 128 frame blocks, 48 kHz)`);
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
