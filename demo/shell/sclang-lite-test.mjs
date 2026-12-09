// demo/shell/sclang-lite-test.mjs: the SuperCollider subset, read back through `readSynthDef`.
//   node demo/shell/sclang-lite-test.mjs   (SCL_MODULE=<path> runs it against another copy)
// Grades structure, not sound: scsynth's half is graded on /collide/. Controls proved by sabotage.
// why: lessons/kit-sclang-lite.md#test-header

import { readSynthDef, sameBytes } from './synthdef.mjs';
import { PRESETS } from '../collide/presets.mjs';

const M = await import(process.env.SCL_MODULE || './sclang-lite.mjs');
const { compile, WIRE_CEILING } = M;

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};

/** Compile, read the bytes back, and hand over the one definition. */
function def(src) {
  const r = compile(src);
  if (!r.ok) return { r, d: null };
  const d = readSynthDef(r.bytes).defs[0];
  return { r, d };
}
/** An input's value: a constant's number, or `block:out` for a wire. */
const inp = (d, i) => (i.from === -1 ? d.constants[i.out] : `${d.blocks[i.from].name}:${i.out}`);
const ins = (d, b) => b.inputs.map((i) => inp(d, i));
const byName = (d, n) => d.blocks.filter((b) => b.name === n);
const close = (a, b) => Math.abs(a - b) < 1e-5;
const f32 = (x) => Math.fround(x);

// ── the presets the page ships ────────────────────────────────────────────────

for (const p of PRESETS) {
  const { r, d } = def(p.code);
  ok(`the ${p.label} preset compiles, and reads back as version 2 to the byte`,
    r.ok && readSynthDef(r.bytes).version === 2 && d.name === 'collide',
    r.ok ? `${r.bytes.length} B, ${r.blocks} blocks, ${r.channels} channel${r.channels > 1 ? 's' : ''}` : r.message);
}
{
  const pad = def(PRESETS[0].code);
  ok('the Pad is two channels because its freq is multiplied by a two element array',
    pad.r.ok && byName(pad.d, 'Saw').length === 2 && byName(pad.d, 'LPF').length === 2 && pad.r.channels === 2,
    `${byName(pad.d, 'Saw').length} Saw, ${byName(pad.d, 'LPF').length} LPF`);
  // No preset pans, so Pan2 is graded on a program of its own.
  // why: lessons/kit-sclang-lite.md#test-pan2
  const pan = def('{ Pan2.ar(WhiteNoise.ar * 0.1, 0.3) }');
  const out = byName(pan.d, 'Out')[0];
  ok('Pan2 reaches the speakers as output 0 left and output 1 right',
    ins(pan.d, out).join(' ') === '0 Pan2:0 Pan2:1', ins(pan.d, out).join(' '));
}
for (const p of PRESETS) {
  const r = compile(p.code);
  ok(`the ${p.label} preset reads its gate and frees itself, so letting a key go releases it`,
    r.ok && r.gate && r.gateUsed && r.freesItself && r.warnings.length === 0,
    r.ok ? (JSON.stringify(r.warnings) === '[]' ? 'no warnings' : JSON.stringify(r.warnings)) : r.message);
}

// ── the language, against numbers read off SuperCollider's class files ────────

// .range and .exprange, against UGen.sc: bipolar by default, unipolar where the class says so.
// why: lessons/kit-sclang-lite.md#range
{
  const r = compile('{ SinOsc.ar(SinOsc.kr(2).range(200, 800)) }');
  const m = compile('{ SinOsc.ar(SinOsc.kr(2, mul: 300, add: 500)) }');
  ok('.range on a bipolar UGen is the MulAdd UGen.sc writes, mul (hi - lo) / 2 and add mul + lo, byte for byte',
    r.ok && m.ok && sameBytes(r.bytes, m.bytes), `${r.bytes?.length} B and ${m.bytes?.length} B`);
  const u = compile('{ SinOsc.ar(Impulse.kr(2).range(200, 800)) }');
  const um = compile('{ SinOsc.ar(Impulse.kr(2, mul: 600, add: 200)) }');
  ok('.range on Impulse, whose signalRange is unipolar, is mul hi - lo and add lo',
    u.ok && um.ok && sameBytes(u.bytes, um.bytes), u.ok ? `${u.bytes.length} B` : u.message);
  const du = compile('{ SinOsc.ar(Dust.kr(5).range(1, 3)) * 0.1 }');
  const dm = compile('{ SinOsc.ar(Dust.kr(5, mul: 2, add: 1)) * 0.1 }');
  ok('and on Dust, the other unipolar class in the subset', du.ok && dm.ok && sameBytes(du.bytes, dm.bytes));
  const a = compile('{ SinOsc.ar((Impulse.kr(2) * 2).range(200, 800)) }');
  const am = compile('{ SinOsc.ar((Impulse.kr(2) * 2) * 300 + 500) }');
  ok('NEGATIVE CONTROL: after arithmetic the signal is bipolar again, as a BinaryOpUGen is in sclang',
    a.ok && am.ok && sameBytes(a.bytes, am.bytes), a.ok ? '' : a.message);
  const d0 = compile('{ SinOsc.ar(SinOsc.kr(2).range * 100) }');
  const d0m = compile('{ SinOsc.ar(SinOsc.kr(2, mul: 0.5, add: 0.5) * 100) }');
  ok('.range with no arguments is 0 to 1, the defaults in UGen.sc', d0.ok && d0m.ok && sameBytes(d0.bytes, d0m.bytes));
}
{
  const { r, d } = def('{ SinOsc.ar(LFNoise1.kr(1).exprange(100, 1000)) * 0.1 }');
  const le = d ? byName(d, 'LinExp')[0] : null;
  ok('.exprange on a bipolar UGen is one LinExp from -1..1 to lo..hi, at the rate of what it maps',
    r.ok && le && ins(d, le).join(' ') === 'LFNoise1:0 -1 1 100 1000' && le.rate === 1, le ? `${ins(d, le).join(' ')} rate ${le.rate}` : r.message);
  const u = def('{ SinOsc.ar(Impulse.kr(1).exprange(100, 1000)) * 0.1 }');
  const ue = u.d ? byName(u.d, 'LinExp')[0] : null;
  ok('NEGATIVE CONTROL: on a unipolar UGen the LinExp reads 0..1', ue && ins(u.d, ue).join(' ') === 'Impulse:0 0 1 100 1000', ue ? ins(u.d, ue).join(' ') : u.r.message);
  const dflt = def('{ SinOsc.ar(LFTri.kr(1).exprange * 1000) * 0.1 }');
  const de = dflt.d ? byName(dflt.d, 'LinExp')[0] : null;
  ok('.exprange with no arguments is 0.01 to 1', de && close(inp(dflt.d, de.inputs[3]), 0.01) && inp(dflt.d, de.inputs[4]) === 1);
  const arr = def('{ SinOsc.ar(SinOsc.kr([1, 2]).range(1, 3) * 100) * 0.1 }');
  ok('an array is ranged item by item, as SequenceableCollection does', arr.r.ok && arr.r.channels === 2 && byName(arr.d, 'SinOsc').length === 4,
    arr.r.ok ? `${byName(arr.d, 'SinOsc').length} SinOsc` : arr.r.message);
  const sig = compile('{ |freq = 220| SinOsc.ar(SinOsc.kr(1).range(freq, freq * 2)) * 0.1 }');
  ok('lo and hi may be signals', sig.ok, sig.ok ? '' : sig.message);
}


{
  const { d } = def('{ SinOsc.ar(1 + 2 * 3) }');
  const s = byName(d, 'SinOsc')[0];
  ok('NEGATIVE CONTROL: operators run left to right with no precedence, so 1 + 2 * 3 is 9',
    s && inp(d, s.inputs[0]) === 9, s ? `freq ${inp(d, s.inputs[0])}` : 'no SinOsc');
}
{
  const { d } = def('{ |freq = 440, amp = 0.1| SinOsc.ar(freq, mul: amp) }');
  const s = byName(d, 'SinOsc')[0];
  const m = byName(d, 'BinaryOpUGen');
  ok('NEGATIVE CONTROL: a keyword argument lands on its name, so mul: multiplies and the phase keeps its default of 0',
    s && ins(d, s).join(' ') === 'Control:0 0' && m.length === 1 && m[0].special === 2
      && ins(d, m[0]).join(' ') === 'SinOsc:0 Control:1',
    `SinOsc(${s ? ins(d, s).join(', ') : ''}), ${m.map((b) => `op ${b.special}(${ins(d, b).join(', ')})`).join(' ')}`);
  const pos = compile('{ |freq = 440, amp = 0.1| SinOsc.ar(freq, 0, amp) }');
  const key = compile('{ |freq = 440, amp = 0.1| SinOsc.ar(freq, mul: amp) }');
  ok('and the same call written positionally is the same file, byte for byte',
    pos.ok && key.ok && sameBytes(pos.bytes, key.bytes), `${pos.bytes?.length} B and ${key.bytes?.length} B`);
}
{
  const { d } = def('{ SinOsc.ar(300, mul: 0.2, add: 0.1) }');
  const ops = byName(d, 'BinaryOpUGen').map((b) => `${b.special}:${ins(d, b).join(',')}`);
  ok('mul and add become a multiply then an add, the operator indices from BinaryOpUGens.cpp',
    ops.join(' ') === `2:SinOsc:0,${f32(0.2)} 0:BinaryOpUGen:0,${f32(0.1)}`, ops.join(' '));
}
{
  const a = def('{ SinOsc.ar * 1 }'), b = def('{ 0 + SinOsc.ar(200) }');
  ok('sclang folds x * 1 and 0 + x away, and so does this, from BinaryOpUGen.new1',
    byName(a.d, 'BinaryOpUGen').length === 0 && byName(b.d, 'BinaryOpUGen').length === 0);
  const n = def('{ 0 - SinOsc.ar }');
  ok('and 0 - x is x.neg, a UnaryOpUGen with index 0',
    byName(n.d, 'UnaryOpUGen').length === 1 && byName(n.d, 'UnaryOpUGen')[0].special === 0);
}
{
  const { d } = def('{ SinOsc.ar(69.midicps, 2pi) }');
  const s = byName(d, 'SinOsc')[0];
  ok('69.midicps is folded to 440 and 2pi to 6.283, the way sclang does arithmetic on numbers',
    close(inp(d, s.inputs[0]), 440) && close(inp(d, s.inputs[1]), f32(2 * Math.PI)), ins(d, s).join(', '));
}
{
  const { d } = def('{ |freq = 440| SinOsc.ar(freq.midicps.neg) }');
  const u = byName(d, 'UnaryOpUGen').map((b) => b.special);
  ok('.midicps and .neg on a signal are UnaryOpUGens 17 and 0, from UnaryOpUGens.cpp', u.join(' ') === '17 0', u.join(' '));
}
{
  // Env.adsr(0.02, 0.2, 0.6, 0.9), laid out by hand from Env.sc's `adsr` and `prAsArray`:
  // levels [0, 1, 0.6, 0], times [0.02, 0.2, 0.9], curve -4 (shape 5), release node 2.
  const { d } = def('{ |gate = 1| SinOsc.ar * EnvGen.kr(Env.adsr(0.02, 0.2, 0.6, 0.9), gate, doneAction: 2) }');
  const e = byName(d, 'EnvGen')[0];
  const want = ['Control:0', 1, 0, 1, 2, 0, 3, 2, -99, 1, f32(0.02), 5, -4, f32(0.6), f32(0.2), 5, -4, 0, f32(0.9), 5, -4];
  const got = ins(d, e);
  ok('NEGATIVE CONTROL: Env.adsr is the array Env.sc builds, release node 2 and all, after EnvGen\'s five inputs',
    got.length === want.length && got.every((x, i) => (typeof x === 'number' ? close(x, want[i]) : x === want[i])),
    got.map((x) => (typeof x === 'number' ? +x.toFixed(3) : x)).join(' '));
  ok('EnvGen runs at control rate when it is .kr', e.rate === 1);
}
{
  const { d } = def('{ SinOsc.ar * EnvGen.kr(Env.perc(0.01, 0.5), doneAction: 2) }');
  const got = ins(d, byName(d, 'EnvGen')[0]);
  ok('Env.perc has no release node, so -99, and its gate is the default 1',
    got[0] === 1 && got[7] === -99 && got[6] === 2, got.map((x) => (typeof x === 'number' ? +x.toFixed(3) : x)).join(' '));
}
{
  const { d } = def('{ SinOsc.ar * EnvGen.kr(Env([0, 1, 0.5, 0], [0.1, 0.2], \\exp)) }');
  const got = ins(d, byName(d, 'EnvGen')[0]);
  ok('Env(...) wraps three levels\' times from two, and \\exp is shape 2 with a curve value of 0',
    got[6] === 3 && got[11] === 2 && got[12] === 0 && close(got[10], 0.1) && close(got[14], 0.2) && close(got[18], 0.1),
    got.slice(5).map((x) => (typeof x === 'number' ? +x.toFixed(3) : x)).join(' '));
}
{
  const { d } = def('{ SinOsc.ar(300) }');
  ok('NEGATIVE CONTROL: one channel goes to both speakers, Out.ar(0, [x, x])',
    ins(d, byName(d, 'Out')[0]).join(' ') === '0 SinOsc:0 SinOsc:0', ins(d, byName(d, 'Out')[0]).join(' '));
  const st = def('{ [SinOsc.ar(300), Saw.ar(200)] }');
  ok('and a two element array is left and right', ins(st.d, byName(st.d, 'Out')[0]).join(' ') === '0 SinOsc:0 Saw:0');
}
{
  const { d } = def('{ LFTri.ar(LFSaw.kr(2, 0, 100, 300)) * 0.1 }');
  const kr = byName(d, 'LFSaw')[0], ar = byName(d, 'LFTri')[0];
  const ops = byName(d, 'BinaryOpUGen').map((b) => b.rate).join(' ');
  ok('.kr is control rate, .ar is audio rate, and an operator takes the faster of its two inputs',
    kr.rate === 1 && ar.rate === 2 && ops === '1 1 2', `LFSaw ${kr.rate}, LFTri ${ar.rate}, operators ${ops}`);
}
{
  const a = compile('{ |freq = 300, amp = 0.1| SinOsc.ar(freq, mul: amp) }');
  const b = compile('{ arg freq = 300, amp = 0.1; SinOsc.ar(freq, mul: amp) }');
  ok('arg lines and |bars| are the same arguments', a.ok && b.ok && sameBytes(a.bytes, b.bytes));
  const c = compile('/* a /* nested */ comment */ { SinOsc.ar(300) } // trailing');
  ok('block comments nest, the way sclang reads them', c.ok, c.message ?? '');
  const x = compile('{ Mix(Saw.ar([100, 150, 200])) * 0.1 }');
  ok('Mix sums three saws into one channel', x.ok && x.channels === 1, x.message ?? `${x.channels} channel`);
  const y = compile('{ SinOsc.ar(300) ! 2 }');
  const yy = y.ok && readSynthDef(y.bytes).defs[0];
  ok('! 2 is the same signal twice, one SinOsc in both channels',
    y.ok && y.channels === 2 && byName(yy, 'SinOsc').length === 1);
}
{
  const r = compile(PRESETS[0].code);
  ok('the report says the Pad reads its gate and frees itself, so a key up is a gate of 0',
    r.gate && r.gateUsed && r.freesItself && r.warnings.length === 0, JSON.stringify(r.warnings));
  const s = compile('{ |freq = 440, gate = 1| SinOsc.ar(freq) * 0.1 }');
  ok('and a synth that never frees itself is reported, so the page knows to cut it off',
    s.ok && !s.freesItself && s.warnings.some((w) => w.includes('doneAction')) && s.warnings.some((w) => w.includes('gate')),
    JSON.stringify(s.warnings));
}

// ── the wire buffers, the one ceiling that is not about bytes ─────────────────

{
  const freqs = (n) => `[${Array.from({ length: n }, (_, i) => 100 + i).join(', ')}]`;
  const at = compile(`{ Mix(SinOsc.ar(${freqs(WIRE_CEILING)})) * 0.01 }`);
  ok(`${WIRE_CEILING} oscillators alive at once compiles, which is the most the engine measured taking`,
    at.ok && at.wires === WIRE_CEILING, at.ok ? `${at.wires} wires, ${at.bytes.length} B` : at.message);
  const over = compile(`{ Mix(SinOsc.ar(${freqs(WIRE_CEILING + 1)})) * 0.01 }`);
  ok(`NEGATIVE CONTROL: ${WIRE_CEILING + 1} alive at once is refused before it is sent, because the engine says nothing`,
    !over.ok && /audio signals alive/.test(over.error), over.message ?? 'compiled');
}

{
  // An audio output nobody reads is allocated with a count of 0 and holds its buffer to the end
  // (SC_GraphDef.cpp DoBufferColoring, measured on the engine).
  // why: lessons/kit-sclang-lite.md#test-unread-output
  const unread = compile('{ var a = SinOsc.ar(300); SinOsc.ar(200) }');
  ok('NEGATIVE CONTROL: an oscillator nobody reads keeps its wire, so this is 2 and not 1',
    unread.ok && unread.wires === 2, unread.ok ? `${unread.wires} wires` : unread.message);
  const pan = compile('{ var a = Pan2.ar(SinOsc.ar(300)); SinOsc.ar(200) }');
  ok('and an unread Pan2 keeps both its outputs: its input goes back, its two outputs stay, and the heard one takes a third',
    pan.ok && pan.wires === 3, pan.ok ? `${pan.wires} wires` : pan.message);
  const chain = compile(`{ ${'SinOsc.ar('.repeat(40)}300${')'.repeat(40)} * 0.1 }`);
  ok('NEGATIVE CONTROL the other way: forty oscillators each read by the next reuse one wire, because inputs are given back first',
    chain.ok && chain.wires === 1, chain.ok ? `${chain.wires} wire, ${chain.blocks} blocks` : chain.message);
  const freqs = (n) => `[${Array.from({ length: n }, (_, i) => 100 + i).join(', ')}]`;
  const fits = compile(`{ var a = SinOsc.ar(${freqs(WIRE_CEILING - 1)}); SinOsc.ar(300, mul: 0.1) }`);
  const over = compile(`{ var a = SinOsc.ar(${freqs(WIRE_CEILING)}); SinOsc.ar(300, mul: 0.1) }`);
  ok(`${WIRE_CEILING - 1} unread oscillators and one heard compile and ${WIRE_CEILING} and one are refused, which is where the engine drew the line`,
    fits.ok && fits.wires === WIRE_CEILING && !over.ok && /audio signals alive/.test(over.error),
    `${fits.ok ? fits.wires : fits.message}, then ${over.ok ? `${over.wires} compiled` : 'refused'}`);
}

// ── named controls, the knobs under the text ──
// As sclang builds them (NamedControl.new, Control.init, LagControl.kr at 19954900): one Control
// per name, special index its slot, and a LagControl for a numeric lag.
// why: lessons/kit-sclang-lite.md#test-named-controls

const { KEYED } = M;
{
  const pad = def(PRESETS[0].code);
  const knobs = pad.r.knobs ?? [];
  // Every preset has knobs, so the Pad is read by name: rel, then cutoff and detune.
  // why: lessons/kit-sclang-lite.md#test-pad-knobs
  ok('the Pad has three knobs, rel, cutoff and detune, and rel runs 0.05 to 6 on an exponential warp from 1.5',
    knobs.map((k) => k.name).join(' ') === 'rel cutoff detune' && knobs[0].from === 'named' && knobs[0].value === 1.5
      && knobs[0].spec.min === 0.05 && knobs[0].spec.max === 6 && knobs[0].spec.warp === 'exp' && !knobs[0].spec.guessed,
    JSON.stringify(knobs));
  const slot = pad.d.paramNames.find((x) => x.name === 'rel')?.at;
  const ctl = pad.d.blocks.find((b) => b.name === 'Control' && b.special === slot);
  const env = byName(pad.d, 'EnvGen')[0];
  // EnvGen's inputs: gate, levelScale, levelBias, timeScale, doneAction, then
  // Env.adsr's array, whose third segment time is at 5 + 4 + 2 * 4 + 1 = 18.
  const relIn = env && env.inputs[18];
  ok('NEGATIVE CONTROL: rel is a Control of its own in the definition, 1.5 in the value array, and it is what the release reads',
    slot === 3 && close(pad.d.paramValues[slot], 1.5) && !!ctl && relIn?.from === pad.d.blocks.indexOf(ctl),
    `slot ${slot}, value ${pad.d.paramValues[slot]}, release input ${relIn ? inp(pad.d, relIn) : 'none'}`);
  const others = PRESETS.slice(1).map((p) => `${p.label} ${(compile(p.code).knobs ?? []).map((k) => k.name).join(' ')}`);
  // Every knob in every preset has a spec in the code; an argument's range is a guess.
  // why: lessons/kit-sclang-lite.md#test-knob-specs
  ok('and every other preset has one to four knobs, each with a spec written in the code',
    PRESETS.slice(1).every((p) => { const k = compile(p.code).knobs ?? []; return k.length >= 1 && k.length <= 4 && k.every((x) => !x.spec.guessed); }), others.join(', '));
}
{
  const { r, d } = def(String.raw`{ |a = 0.2, b = 3| SinOsc.ar(\x.kr(300) + \y.kr(0.5), mul: a * b * 0.01) }`);
  const cx = d.blocks.filter((q) => q.name === 'Control').map((q) => `${q.special}:${q.outputs.length}`);
  ok('NEGATIVE CONTROL: after two arguments, each named control is its own Control block whose special index is its slot, 2 then 3',
    r.ok && cx.join(' ') === '0:2 2:1 3:1' && d.paramNames.map((x) => `${x.name}${x.at}`).join(' ') === 'a0 b1 x2 y3',
    `${cx.join(' ')}, ${d.paramNames.map((x) => `${x.name}${x.at}`).join(' ')}`);
}
{
  const lag = def(String.raw`{ SinOsc.ar(\f.kr(300, 0.2)) * 0.1 }`);
  const lc = byName(lag.d, 'LagControl')[0];
  ok('NEGATIVE CONTROL: a lag that is a number is a LagControl whose input is the lag, and no Lag block, which is what sclang builds',
    !!lc && lc.rate === 1 && ins(lag.d, lc).length === 1 && close(ins(lag.d, lc)[0], 0.2)
      && byName(lag.d, 'Lag').length === 0 && byName(lag.d, 'Control').length === 0,
    lag.d.blocks.map((b) => b.name).join(' '));
  const none = compile(String.raw`{ SinOsc.ar(\f.kr(300, 0)) * 0.1 }`);
  const bare = compile(String.raw`{ SinOsc.ar(\f.kr(300)) * 0.1 }`);
  ok('and a lag of 0 is no lag at all, byte for byte the same as leaving it out, because sclang turns 0 into nil',
    none.ok && bare.ok && sameBytes(none.bytes, bare.bytes));
}
{
  const d0 = compile(String.raw`{ SinOsc.ar(\f.kr) * 0.1 }`).controls?.[0];
  const d1 = compile(String.raw`{ SinOsc.ar(\f.kr(spec: [200, 800])) * 0.1 }`).controls?.[0];
  const d2 = compile(String.raw`{ SinOsc.ar(\f.kr(spec: [200, 800, \lin, 1, 440])) * 0.1 }`).controls?.[0];
  const d3 = compile(String.raw`{ SinOsc.ar(\f.kr(spec: \freq)) * 0.1 }`).controls?.[0];
  ok('NEGATIVE CONTROL: with no value the spec gives it, ControlSpec\'s default ? minval: nothing is 0, [200, 800] is 200, a fifth element is the default, \\freq is 440',
    d0?.value === 0 && d1?.value === 200 && d2?.value === 440 && d2?.spec.step === 1
      && d3?.value === 440 && d3?.spec.min === 20 && d3?.spec.max === 20000 && d3?.spec.warp === 'exp',
    [d0, d1, d2, d3].map((c) => c && `${c.value} ${c.spec.min}..${c.spec.max} ${c.spec.warp}`).join(', '));
  const c = compile(String.raw`{ SinOsc.ar(\f.kr(300, spec: [20, 600, -3])) * 0.1 }`).controls?.[0];
  ok('a curve number is kept as the warp, and one under 0.001 is linear, which is CurveWarp.new',
    c?.spec.warp === -3 && compile(String.raw`{ SinOsc.ar(\f.kr(300, spec: [20, 600, 0.0001])) * 0.1 }`).controls?.[0].spec.warp === 'lin');
}
{
  const r = compile(String.raw`{ SinOsc.ar(\x.kr(300) + \x.kr) * 0.1 }`);
  const d = r.ok && readSynthDef(r.bytes).defs[0];
  ok('the same name twice is one control, and the second use without a value takes the first one\'s, as NamedControl does',
    r.ok && d.paramNames.length === 1 && byName(d, 'Control').length === 1 && r.controls.length === 1,
    r.ok ? `${d.paramNames.length} name, ${byName(d, 'Control').length} block` : r.message);
}
{
  const r = compile(String.raw`{ |freq = 440, amp = 0.1, gate = 1, cut = 1200, rate = 1| SinOsc.ar(freq * rate, mul: amp * \amp2.kr(0.5)) * EnvGen.kr(Env.perc, gate, doneAction: 2) * (cut / 1200) }`);
  const k = r.knobs ?? [];
  ok(`NEGATIVE CONTROL: every argument but ${KEYED.join(', ')} is a knob, in the order written, arguments then named`,
    k.map((x) => x.name).join(' ') === 'cut rate amp2', k.map((x) => x.name).join(' ') || r.message);
  const cut = k.find((x) => x.name === 'cut'), rate = k.find((x) => x.name === 'rate');
  ok('an argument named in Spec.specs takes that spec, and one that is not gets a guess that says it is one',
    rate?.spec.warp === 'exp' && rate.spec.min === 0.125 && rate.spec.max === 8 && !rate.spec.guessed
      && cut?.spec.guessed === true && cut.spec.min === 0 && cut.spec.max === 2400,
    `rate ${rate?.spec.min}..${rate?.spec.max} ${rate?.spec.warp}, cut ${cut?.spec.min}..${cut?.spec.max}${cut?.spec.guessed ? ' guessed' : ''}`);
}

// ── the grain ring's UGens ──
// For /granulator/grains/. Expected numbers read off supercollider develop 1995490's class files.
// why: lessons/kit-sclang-lite.md#test-grain-ugens

{
  const { PROGRAM } = await import('../granulator/grain-ring.mjs');
  const r = compile(PROGRAM, { name: 'gring' });
  ok('the grain ring program compiles', r.ok, r.ok ? `${r.bytes.length} B, ${r.blocks} blocks, ${r.wires} wires` : r.message);
  const d = r.ok ? readSynthDef(r.bytes).defs[0] : null;
  const gb = d && byName(d, 'GrainBuf')[0];
  ok('NEGATIVE CONTROL: GrainBuf\'s numChannels is its output count and not an input, so it has 2 outputs and 9 inputs',
    gb && gb.outputs.length === 2 && gb.inputs.length === 9 && inp(d, gb.inputs[5]) === 2 && inp(d, gb.inputs[7]) === -1 && inp(d, gb.inputs[8]) === 512,
    gb ? `${gb.outputs.length} outputs, inputs ${ins(d, gb).join(', ')}` : 'no GrainBuf');
  const sr = d && byName(d, 'SendReply')[0];
  const name = '/grain';
  const want = [-1, name.length, ...[...name].map((c) => c.charCodeAt(0))];
  ok('NEGATIVE CONTROL: SendReply is trig, replyID -1, the length of its cmdName, its characters, then the values, with no output',
    sr && sr.outputs.length === 0 && sr.inputs.length === 1 + want.length + 4 && ins(d, sr).slice(1, 1 + want.length).join() === want.join(),
    sr ? ins(d, sr).join(' ') : 'no SendReply');
  const bw = d && byName(d, 'BufWr')[0];
  ok('BufWr\'s inputs are bufnum, phase and loop, then what it writes',
    bw && bw.inputs.length === 4 && ins(d, bw)[1] === 'Phasor:0' && inp(d, bw.inputs[2]) === 1 && ins(d, bw)[3].startsWith('BinaryOpUGen'),
    bw ? ins(d, bw).join(' ') : 'no BufWr');
  const inn = d && byName(d, 'In')[0];
  ok('In.ar(bus, 2) is one block with two outputs reading the bus control',
    inn && inn.outputs.length === 2 && inn.inputs.length === 1 && ins(d, inn)[0].startsWith('Control'),
    inn ? `${inn.outputs.length} outputs, ${ins(d, inn).join(' ')}` : 'no In');
  ok('% is opMod 5 and .sqrt is opSqrt 14',
    d && byName(d, 'BinaryOpUGen').some((b) => b.special === 5) && byName(d, 'UnaryOpUGen').some((b) => b.special === 14));
  ok('size and density are named controls a knob can be drawn from',
    r.ok && ['size', 'density'].every((n) => r.knobs.some((k) => k.name === n && k.spec.warp === 'exp')),
    r.ok ? r.knobs.map((k) => k.name).join(' ') : '');
}
{
  // The probe's graph, built with synthdef.mjs (20.0 replies a second at dens 20 on scsynth),
  // against the same graph written as text. Byte for byte.
  // why: lessons/kit-sclang-lite.md#test-probe
  const { graph, RATE, OP } = await import('./synthdef.mjs');
  const FR = 8 * 48000;
  const g = graph('gbuf');
  const k = g.value;
  const [buf, dens, size, amp] = g.params([['buf', 900], ['dens', 20], ['size', 0.1], ['amp', 0.5]]);
  const inp1 = g.block('In', RATE.sample, [k(2)], 1);
  const ph = g.block('Phasor', RATE.sample, [k(0), k(1), k(0), k(FR), k(0)]);
  g.block('BufWr', RATE.sample, [buf, ph, k(1), inp1], 1);
  const trig = g.block('Impulse', RATE.sample, [dens, k(0)]);
  const frac = g.block('BinaryOpUGen', RATE.sample, [ph, k(1 / FR)], 1, OP.mul);
  const pos = g.block('BinaryOpUGen', RATE.sample, [frac, k(0.25)], 1, OP.sub);
  const gb = g.block('GrainBuf', RATE.sample, [trig, size, buf, k(1), pos, k(2), k(0), k(-1), k(512)], 2);
  const nm = '/gbuf';
  g.block('SendReply', RATE.sample, [trig, k(-1), k(nm.length), ...[...nm].map((c) => k(c.charCodeAt(0))), pos, size], 0);
  const l = g.block('BinaryOpUGen', RATE.sample, [{ from: gb.from, out: 0 }, amp], 1, OP.mul);
  const rr = g.block('BinaryOpUGen', RATE.sample, [{ from: gb.from, out: 1 }, amp], 1, OP.mul);
  g.out(l, rr);
  const byHand = g.bytes();
  const text = `{ |buf = 900, dens = 20, size = 0.1, amp = 0.5|
  var inp = In.ar(2, 1);
  var ph = Phasor.ar(0, 1, 0, ${FR}, 0);
  var trig, pos, g;
  BufWr.ar(inp, buf, ph, 1);
  trig = Impulse.ar(dens, 0);
  pos = ph * (1 / ${FR}) - 0.25;
  g = GrainBuf.ar(2, trig, size, buf, 1, pos, 2, 0, -1, 512);
  SendReply.ar(trig, '/gbuf', [pos, size]);
  g * amp
}`;
  const r = compile(text, { name: 'gbuf' });
  ok('NEGATIVE CONTROL: the probe\'s hand built GrainBuf graph and the same graph as text are the same file, byte for byte',
    r.ok && sameBytes(r.bytes, byHand), r.ok ? `${r.bytes.length} B against ${byHand.length} B` : r.message);
}
{
  const { d } = def("{ SinOsc.ar(300 * (-0.25 % 1)) * (-4).sqrt.neg * 0.01 }");
  const s0 = d && byName(d, 'SinOsc')[0];
  ok('a number % a number folds the way sc_mod does, so -0.25 % 1 is 0.75, and -4.sqrt is -2 as sc_sqrt has it',
    s0 && inp(d, s0.inputs[0]) === 225 && byName(d, 'BinaryOpUGen').some((b) => inp(d, b.inputs[1]) === 2),
    s0 ? `freq ${inp(d, s0.inputs[0])}, ${byName(d, 'BinaryOpUGen').map((b) => ins(d, b).join('*')).join(' ')}` : 'no SinOsc');
}
{
  // `UnaryOpUGens.cpp`'s enum counted from opNeg 0: opSin 28, opCos 29. A
  // number folds; a signal is a block with that special index.
  const { d } = def("{ |mix = 0.5| SinOsc.ar(300 * (0.5pi).sin) * (mix * 0.5pi).sin + (WhiteNoise.ar * (mix * 0.5pi).cos) * 0.1 }");
  const s0 = d && byName(d, 'SinOsc')[0];
  // Which unary multiplies which: the SinOsc is scaled by the .sin, the noise by the .cos.
  const scaleOf = (cls) => {
    const m = d && byName(d, 'BinaryOpUGen').find((b) => ins(d, b)[0] === `${cls}:0` && ins(d, b)[1].startsWith('UnaryOpUGen'));
    return m ? d.blocks[m.inputs[1].from].special : null;
  };
  const un = `${scaleOf('SinOsc')} ${scaleOf('WhiteNoise')}`;
  ok('NEGATIVE CONTROL: .sin is opSin 28 and .cos opCos 29, and a number folds, so (0.5pi).sin is 1',
    s0 && inp(d, s0.inputs[0]) === 300 && un === '28 29', `freq ${s0 ? inp(d, s0.inputs[0]) : '?'}, sin then cos ${un}`);
}
{
  const { r } = def("{ GrainBuf.ar(2, Impulse.ar(10), 0.1, 0, 1, 0.5) }");
  // One input and two outputs alive at the same moment is three, where an
  // ordinary block would give its input back first and peak at two.
  ok('NEGATIVE CONTROL: GrainBuf cannot alias its inputs to its outputs, so the wire count holds both at once',
    r.ok && r.wires === 3, r.ok ? `${r.wires} wires` : r.message);
}
{
  const { r, d } = def("{ SendReply.kr(Impulse.kr(4), '/tick', [1, 2]); SinOsc.ar * 0.1 }");
  const sr = d && byName(d, 'SendReply')[0];
  ok('SendReply.kr is a control rate block, and the line after it still plays',
    r.ok && sr && sr.rate === 1 && byName(d, 'SinOsc').length === 1, r.ok ? `rate ${sr?.rate}` : r.message);
}

{
  // The ring's echo (Delay.sc, InOut.sc at develop 1995490): LocalIn.ar(2) is one block, two
  // outputs, two zero inputs; LocalOut has no output; DelayC is in, maxdelaytime, delaytime.
  // why: lessons/kit-sclang-lite.md#test-echo
  const { r, d } = def("{ var x = SinOsc.ar([300, 400]) * 0.1; var fb = LocalIn.ar(2); var t = DelayC.ar(x + fb * 0.5, 1.5, 0.375); LocalOut.ar(t); x + t }");
  const li = d && byName(d, 'LocalIn'), lo = d && byName(d, 'LocalOut'), dc = d && byName(d, 'DelayC');
  ok('NEGATIVE CONTROL: LocalIn.ar(2) is one block with two outputs and one default per channel as its inputs',
    r.ok && li.length === 1 && li[0].outputs.length === 2 && li[0].inputs.length === 2 && ins(d, li[0]).join() === '0,0',
    r.ok ? `${li.length} LocalIn, ${li[0]?.outputs.length} outputs, inputs ${li[0] ? ins(d, li[0]).join(' ') : ''}` : r.message);
  ok('LocalOut.ar(two channels) is one block, no output, the two channels as its inputs',
    r.ok && lo.length === 1 && lo[0].outputs.length === 0 && lo[0].inputs.length === 2 && ins(d, lo[0]).every((x) => x.startsWith('DelayC')),
    r.ok ? `${lo.length} LocalOut, inputs ${lo[0] ? ins(d, lo[0]).join(' ') : ''}` : r.message);
  ok('DelayC expands over two channels, each in, maxdelaytime 1.5, delaytime 0.375',
    r.ok && dc.length === 2 && dc.every((b) => b.inputs.length === 3 && close(inp(d, b.inputs[1]), 1.5) && close(inp(d, b.inputs[2]), 0.375)),
    r.ok ? dc.map((b) => ins(d, b).join(' ')).join(' | ') : r.message);
  // Channels are at most 2 here, so wrapExtend is shown both ways: a default
  // shorter than the count repeats, one longer is cut.
  const { d: d2 } = def('{ var fb = LocalIn.ar(2, [0.25]); LocalOut.ar(fb); fb }');
  const { d: d1 } = def('{ var fb = LocalIn.ar(1, [0.25, 0.5]); LocalOut.ar(fb); fb }');
  const w = (dd) => { const b = dd && byName(dd, 'LocalIn')[0]; return b ? ins(dd, b).join(',') : 'did not compile'; };
  ok('NEGATIVE CONTROL: LocalIn wraps its default to its channel count, as wrapExtend does',
    w(d2) === '0.25,0.25' && w(d1) === '0.25', `2 channels of [0.25]: ${w(d2)}; 1 channel of [0.25, 0.5]: ${w(d1)}`);
}

// ── the Bullfrog's UGens and outs programs ──
// Signatures read off Version-3.13.0 (Trig.sc, Filter.sc, MoogFF.sc, InOut.sc, Osc.sc, Line.sc).
// why: lessons/kit-sclang-lite.md#test-bullfrog

{
  const outs = (src) => { const r = compile(src, { outs: true }); return { r, d: r.ok ? readSynthDef(r.bytes).defs[0] : null }; };
  const { r, d } = outs(String.raw`{ var x = InFeedback.ar(\vcfin.kr(20)); Out.ar(\vcfout.kr(21), x * 0.5); Out.ar(4, [x, x]) }`);
  const o = d && byName(d, 'Out');
  ok('an outs program writes its own buses: Out.ar(\\vcfout.kr(21), ...) is the bus control then the channel, no output, and no speaker line is added',
    r.ok && o.length === 2 && o[0].outputs.length === 0 && ins(d, o[0])[0].startsWith('Control') && ins(d, o[0])[1].startsWith('BinaryOpUGen')
      && ins(d, o[1]).length === 3 && inp(d, o[1].inputs[0]) === 4 && r.warnings.length === 0,
    r.ok ? o.map((b) => ins(d, b).join(' ')).join(' | ') : r.message);
  const inf = d && byName(d, 'InFeedback')[0];
  ok('InFeedback.ar(bus) is one audio block, one output, the bus control its only input',
    inf && inf.rate === 2 && inf.outputs.length === 1 && inf.inputs.length === 1 && ins(d, inf)[0].startsWith('Control'),
    inf ? `${inf.outputs.length} outputs, ${ins(d, inf).join(' ')}` : 'no InFeedback');
  ok('the bus controls carry their defaults, which is how a normal is honoured before any n_set',
    r.ok && r.controls.map((c) => `${c.name}=${c.value}`).join() === 'vcfin=20,vcfout=21', r.ok ? r.controls.map((c) => `${c.name}=${c.value}`).join() : '');
  const plain = compile(String.raw`{ Out.ar(4, SinOsc.ar) }`);
  ok('NEGATIVE CONTROL: the same Out without { outs: true } is still refused, so /collide/ programs are unchanged',
    !plain.ok && /leave Out out/.test(plain.error), plain.ok ? 'it compiled' : plain.error);
  const none = compile('{ SinOsc.ar(300) }', { outs: true });
  ok('NEGATIVE CONTROL: an outs program that writes nothing is refused', !none.ok && /needs at least one Out/.test(none.error), none.ok ? 'it compiled' : none.error);
  const kr = compile('{ Out.ar(4, LFNoise1.kr(1)) }', { outs: true });
  ok('Out.ar of a control rate signal is refused, AbstractOut.checkInputs, while its bus may be anything',
    !kr.ok && /every channel it writes has to be audio rate/.test(kr.error), kr.ok ? 'it compiled' : kr.error);
  const okr = outs(String.raw`{ Out.kr(\cv.kr(3), LFNoise1.kr(1)) }`);
  ok('Out.kr is a control rate block', okr.r.ok && byName(okr.d, 'Out')[0].rate === 1, okr.r.ok ? '' : okr.r.message);
  const listed = compile('{ Blip.ar }');
  ok('the default refusal does not offer Out among the UGens it knows', !listed.ok && !/\bOut\b/.test(listed.error), listed.error);
}
{
  const { r, d } = def('{ var p = LFPulse.ar(3); var t = Schmidt.ar(p, 0.2, 0.8); var h = Latch.ar(WhiteNoise.ar, t); var f = ToggleFF.ar(t); var c = Clip.ar(h, -0.5, 0.5); K2A.ar(LFNoise1.kr(2)) * c * f * 0.1 }');
  const one = (n) => d && byName(d, n)[0];
  const got = (n) => (one(n) ? `${n} ${ins(d, one(n)).join(' ')}` : `no ${n}`);
  ok('LFPulse is freq, iphase, width with sclang\'s defaults 0 and 0.5', one('LFPulse') && ins(d, one('LFPulse')).join() === '3,0,0.5', got('LFPulse'));
  ok('Schmidt is in, lo, hi', one('Schmidt') && ins(d, one('Schmidt')).join() === `LFPulse:0,${f32(0.2)},${f32(0.8)}`, got('Schmidt'));
  ok('Latch is in, then trig', one('Latch') && ins(d, one('Latch')).join() === 'WhiteNoise:0,Schmidt:0', got('Latch'));
  ok('ToggleFF is its trig alone', one('ToggleFF') && ins(d, one('ToggleFF')).join() === 'Schmidt:0', got('ToggleFF'));
  ok('Clip is in, lo, hi', one('Clip') && ins(d, one('Clip')).join() === 'Latch:0,-0.5,0.5', got('Clip'));
  ok('K2A.ar of a control signal is one audio rate block', one('K2A') && one('K2A').rate === 2 && ins(d, one('K2A')).join() === 'LFNoise1:0', got('K2A'));
  ok('none of the six takes mul or add, so each is exactly its own inputs', r.ok && ['Schmidt', 'Latch', 'ToggleFF', 'Clip', 'K2A'].every((n) => one(n).inputs.length === (n === 'ToggleFF' || n === 'K2A' ? 1 : n === 'Latch' ? 2 : 3)));
  const sd = def('{ Clip.ar(SinOsc.ar) }');
  ok('Schmidt and Clip default to lo 0 and hi 1, InRange\'s own', sd.d && ins(sd.d, byName(sd.d, 'Clip')[0]).join() === 'SinOsc:0,0,1');
  const u = compile('{ SinOsc.ar(LFPulse.kr(2).range(200, 800)) }');
  const um = compile('{ SinOsc.ar(LFPulse.kr(2, mul: 600, add: 200)) }');
  ok('LFPulse says unipolar, as Osc.sc\'s signalRange does, so .range is mul hi - lo and add lo',
    u.ok && um.ok && sameBytes(u.bytes, um.bytes), u.ok ? `${u.bytes.length} B` : u.message);
}
{
  const { d } = def('{ var x = Pulse.ar(110) * 0.1; MoogFF.ar(x) + MoogFF.ar(x, 900, 3.5) + LagUD.ar(x, 0.01, 0.2) }');
  const m = d && byName(d, 'MoogFF');
  ok('MoogFF is in, freq, gain, reset with defaults 100, 2 and 0',
    m && m.length === 2 && ins(d, m[0]).slice(1).join() === '100,2,0' && ins(d, m[1]).slice(1).join() === '900,3.5,0',
    m ? m.map((b) => ins(d, b).join(' ')).join(' | ') : 'no MoogFF');
  const l = d && byName(d, 'LagUD')[0];
  ok('LagUD is in, lagTimeU, lagTimeD', l && ins(d, l).slice(1).join() === `${f32(0.01)},${f32(0.2)}`, l ? ins(d, l).join(' ') : 'no LagUD');
  const z = def('{ LagUD.ar(Pulse.ar(110), 0, 0.2) * 0.1 }');
  const lz = def('{ Lag.ar(Pulse.ar(110), 0) * 0.1 }');
  ok('NEGATIVE CONTROL: LagUD with lagTimeU 0 is still a LagUD, its class tests only in.rate, while Lag with lagTime 0 passes its input',
    z.d && byName(z.d, 'LagUD').length === 1 && lz.d && byName(lz.d, 'Lag').length === 0);
  const s = def('{ SinOsc.ar(300 + LagUD.ar(0.5, 0.1, 0.1)) * 0.1 }');
  ok('LagUD of a number is that number, LagUD\'s scalar early return', s.d && byName(s.d, 'LagUD').length === 0 && inp(s.d, byName(s.d, 'SinOsc')[0].inputs[0]) === 300.5);
}

// ── refusals, each with a line and a column ───────────────────────────────────

const REFUSE = [
  ['a UGen outside the subset, named', '{ |freq = 440|\n  var x = Blip.ar(freq);\n  x }', 2, 11, /Blip is not in this subset/],
  ['NEGATIVE CONTROL: a misspelled keyword, which sclang only warns about', '{ SinOsc.ar(300, mull: 0.1) }', 1, 18, /no argument called mull/],
  ['a positional argument after a keyword one', '{ SinOsc.ar(freq: 300, 0.1) }', 1, 24, /positional argument after a keyword/],
  ['.play, because the page plays it', '{ SinOsc.ar(300) }.play', 1, 20, /leave off \.play/],
  ['Out, because the page adds it', '{ Out.ar(0, SinOsc.ar(300)) }', 1, 3, /leave Out out/],
  ['a variable nobody declared', '{ SinOsc.ar(fre) }', 1, 13, /fre is not declared/],
  ['a variable with no value yet', '{ var x; SinOsc.ar(x) }', 1, 20, /x has no value here yet/],
  ['a var line after a statement', '{ var a = 1; SinOsc.ar(a); var b = 2; SinOsc.ar(b) }', 1, 28, /var lines come first/],
  ['NEGATIVE CONTROL: an .ar filter on a control rate signal, sclang\'s checkSameRateAsFirstInput', '{ LPF.ar(LFNoise1.kr(3)) }', 1, 3, /first input is control rate/],
  ['an .ar filter with nothing in it, which is a scalar 0', '{ LPF.ar() }', 1, 3, /first input is scalar rate/],
  ['Pan2 with no input', '{ Pan2.ar() }', 1, 3, /needs its in argument/],
  ['a last line at control rate', '{ LFNoise1.kr(3) }', 1, 3, /control rate and Out\.ar needs audio rate/],
  ['a last line that is a number', '{ 0.5 }', 1, 3, /is a number/],
  ['three channels', '{ SinOsc.ar([100, 200, 300]) }', 1, 3, /3 channels/],
  ['an operator outside the five', '{ SinOsc.ar(300) ** 2 }', 1, 18, /operator \*\* is not in this subset/],
  ['a comparison', '{ SinOsc.ar(300) > 0 }', 1, 18, /operator > is not in this subset/],
  ['a string', '{ SinOsc.ar("300") }', 1, 13, /strings are not/],
  ['a function inside the function', '{ Mix.fill(3, { SinOsc.ar }) }', 1, 3, /Mix\.fill is not in this subset/],
  ['a default that is not a number', '{ |freq = x| SinOsc.ar(freq) }', 1, 11, /has to be a number/],
  ['a brace that never closes', '{ SinOsc.ar(300)\n', 1, 1, /never closed/],
  ['an Env shape that does not exist', '{ SinOsc.ar * EnvGen.kr(Env([0, 1, 0], [1, 1], \\wobble)) }', 1, 48, /wobble is not one of Env's shapes/],
  ['a method outside the subset', '{ SinOsc.ar(300).clip(1, 2) }', 1, 18, /\.clip is not in this subset; it knows .*\.range \.exprange/],
  ['NEGATIVE CONTROL: .range on a number, which has no signalRange', '{ 3.range(1, 2) }', 1, 5, /\.range maps a signal, and the number 3 is not one/],
  ['.exprange with an argument UGen.sc does not name', '{ SinOsc.ar(LFNoise1.kr(1).exprange(lo: 100, high: 900)) }', 1, 46, /\.exprange has no argument called high; it takes lo, hi/],
  ['.range with an array for lo', '{ SinOsc.ar(LFNoise1.kr(1).range([1, 2], 3)) }', 1, 28, /takes a number or a signal for lo and hi, not an array/],
  // Named controls. The values under `String.raw` are what a person types.
  ['NEGATIVE CONTROL: an audio rate named control', String.raw`{ SinOsc.ar(\x.ar(300)) }`, 1, 16, /\\x\.ar is an audio rate control/],
  ['a named control read once at the start', String.raw`{ SinOsc.ar(\x.ir(300)) }`, 1, 16, /\\x\.ir is a control read once/],
  ['a named control whose value is a symbol', String.raw`{ SinOsc.ar(\x.kr(\y)) }`, 1, 19, /has to be a number, not the symbol/],
  ['a named control whose value is an array, which is several controls', String.raw`{ SinOsc.ar(\x.kr([300, 400])) }`, 1, 19, /makes several controls/],
  ['NEGATIVE CONTROL: an exponential spec that touches zero', String.raw`{ SinOsc.ar(\x.kr(300, spec: [0, 600, \exp])) }`, 1, 24, /both ends on one side of zero/],
  ['a spec with no range', String.raw`{ SinOsc.ar(\x.kr(300, spec: [300, 300])) }`, 1, 24, /is no range/],
  ['a fader warp', String.raw`{ SinOsc.ar(\x.kr(0.5, spec: [0, 1, \amp])) }`, 1, 37, /fader warps/],
  ['a warp that does not exist', String.raw`{ SinOsc.ar(\x.kr(0.5, spec: [0, 1, \wobble])) }`, 1, 37, /\\wobble is not a warp/],
  ['a named spec this subset does not have', String.raw`{ SinOsc.ar(\x.kr(300, spec: \wat)) }`, 1, 30, /\\wat is not a spec/],
  ['NEGATIVE CONTROL: a default outside its own spec', String.raw`{ SinOsc.ar(\x.kr(900, spec: [20, 600])) }`, 1, 19, /starts at 900, outside/],
  ['fixedLag', String.raw`{ SinOsc.ar(\x.kr(300, 0.1, true)) }`, 1, 29, /fixedLag is not in this subset/],
  ['a lag below nothing', String.raw`{ SinOsc.ar(\x.kr(300, -1)) }`, 1, 24, /less than none/],
  ['a lag that is a signal', String.raw`{ SinOsc.ar(\x.kr(300, LFNoise1.kr(1))) }`, 1, 24, /lag of \\x has to be a number/],
  ['a named control with an argument\'s name', String.raw`{ |x = 1| SinOsc.ar(\x.kr(300)) }`, 1, 21, /already an argument/],
  ['NEGATIVE CONTROL: one name with two values, which is sclang\'s own error', String.raw`{ SinOsc.ar(\x.kr(300) + \x.kr(400)) }`, 1, 26, /more than one set of default values/],
  // the grain ring's UGens
  ['NEGATIVE CONTROL: GrainBuf at control rate, which SuperCollider does not have either', '{ GrainBuf.kr(1, 0, 0.1, 0) }', 1, 3, /GrainBuf\.kr does not exist/],
  ['GrainBuf with no buffer', '{ GrainBuf.ar(2, Impulse.ar(10)) }', 1, 3, /needs its sndbuf argument/],
  ['NEGATIVE CONTROL: a channel count that is a signal', '{ GrainBuf.ar(SinOsc.kr(1), Impulse.ar(10), 0.1, 0) }', 1, 3, /how many outputs it has/],
  ['three channels of In', '{ Mix(In.ar(2, 3)) }', 1, 7, /from 1 to 2/],
  ['a SendReply cmdName that is a number', '{ SendReply.ar(Impulse.ar(4), 3, [1]); SinOsc.ar }', 1, 3, /is a symbol like/],
  ['a SendReply with no values', "{ SendReply.ar(Impulse.ar(4), '/x'); SinOsc.ar }", 1, 3, /needs its values argument/],
  ['NEGATIVE CONTROL: a SendReply.ar on a control rate trigger, SendTrig\'s checkSameRateAsFirstInput', "{ SendReply.ar(Impulse.kr(4), '/x', [1]); SinOsc.ar }", 1, 3, /first input is control rate/],
  ['NEGATIVE CONTROL: BufWr.ar with a control rate phase, its own checkInputs', '{ BufWr.ar(SinOsc.ar, 0, LFSaw.kr(1)); SinOsc.ar }', 1, 3, /phase is control rate/],
  ['BufFrames at audio rate', '{ SinOsc.ar(BufFrames.ar(0)) }', 1, 13, /BufFrames\.ar does not exist/],
  ["a 'quoted symbol' left open", "{ SendReply.ar(Impulse.ar(4), '/x, [1]); SinOsc.ar }", 1, 31, /has to close on the same line/],
  // the ring's echo
  ['NEGATIVE CONTROL: LocalOut.ar of a number, which AbstractOut.checkInputs refuses at audio rate', '{ LocalOut.ar(0.5); SinOsc.ar }', 1, 3, /every channel it writes has to be audio rate/],
  ['LocalOut.ar of a control rate signal', '{ LocalOut.ar(LFNoise1.kr(1)); SinOsc.ar }', 1, 3, /every channel it writes has to be audio rate/],
  ['DelayC.ar of a control rate signal', '{ DelayC.ar(LFNoise1.kr(1), 0.2, 0.1) }', 1, 3, /first input is control rate/],
  ['a LocalIn channel count that is a signal', '{ Mix(LocalIn.ar(SinOsc.kr(1))) }', 1, 7, /how many outputs it has/],
  ['a keyword a named control does not take', String.raw`{ SinOsc.ar(\x.kr(300, 0.1, spec: [20, 600], mull: 2)) }`, 1, 46, /no argument called mull/],
  // the Bullfrog's UGens
  ['NEGATIVE CONTROL: InFeedback at control rate, which SuperCollider does not have either', '{ SinOsc.ar(InFeedback.kr(20)) }', 1, 13, /InFeedback\.kr does not exist/],
  ['K2A at control rate', '{ SinOsc.ar(K2A.kr(1)) }', 1, 13, /K2A\.kr does not exist/],
  ['MoogFF with no input, whose in has no default in MoogFF.sc', '{ MoogFF.ar() }', 1, 3, /needs its in argument/],
  ['NEGATIVE CONTROL: MoogFF.ar on a control rate signal, Filter\'s checkSameRateAsFirstInput', '{ MoogFF.ar(LFNoise1.kr(3)) }', 1, 3, /first input is control rate/],
  ['LagUD.ar on a control rate signal', '{ SinOsc.ar * LagUD.ar(LFNoise1.kr(3)) }', 1, 15, /first input is control rate/],
  ['Clip with a fourth argument', '{ Clip.ar(SinOsc.ar, 0, 1, 2) }', 1, 28, /Clip\.ar takes 3 arguments and this is argument 4/],
];
for (const [name, src, line, col, re] of REFUSE) {
  const r = compile(src);
  ok(`refused: ${name}, at line ${line} column ${col}`,
    !r.ok && r.line === line && r.col === col && re.test(r.error) && !('bytes' in r),
    r.ok ? 'it compiled' : r.message);
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
