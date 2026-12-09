// demo/devices/bullfrog/engine/engine-test.mjs: the section programs against the description, no engine, no browser.
//   node demo/devices/bullfrog/engine/engine-test.mjs
// Every program compiles; every id the engine must play is a control of the def that owns it, wired the right way
// round; cables and knobs are n_sets; the address survives a round trip. Each check has a sabotage that fails it.

import { readSynthDef } from '../../../shell/synthdef.mjs';
import { compile as compileRaw } from '../../../shell/sclang-lite.mjs';
import { BULLFROG, partsOf } from '../bullfrog.mjs';
import { busMap, compileAll, createBullfrogEngine, normalBus, ownerOf, parseAddress, toAddress, MIDI_CONTROLS, EXTRA_BUSES } from './engine.mjs';
import { GUESSES, ORDER } from './sections.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};

const b = busMap();
const defs = compileAll(b);
ok(`all ${ORDER.length} section programs compile with { outs: true }`, defs.length === ORDER.length,
  defs.map((d) => `${d.name} ${d.bytes.length} B`).join(', '));

/** For each control of a def: does it feed an Out's bus, an InFeedback's bus, or something else (a value). */
function roles(def) {
  const d = readSynthDef(def.bytes).defs[0];
  const nameAt = new Map(d.paramNames.map((p) => [p.at, p.name]));
  const role = new Map();
  for (const blk of d.blocks) {
    blk.inputs.forEach((i, k) => {
      if (i.from < 0) return;
      const src = d.blocks[i.from];
      if (src.name !== 'Control' && src.name !== 'LagControl') return;
      const n = nameAt.get(src.special + i.out);
      const r = blk.name === 'Out' && k === 0 ? 'writes' : blk.name === 'InFeedback' ? 'reads' : 'value';
      role.set(n, [...new Set([...(role.get(n) ?? []), r])]);
    });
  }
  return role;
}

/** What the description says each def must have, and what is missing or wired the wrong way round. */
function coverage(defsIn) {
  const parts = partsOf(BULLFROG);
  const byName = new Map(defsIn.map((d) => [d.name, roles(d)]));
  const wrong = [];
  for (const p of parts.values()) {
    // CONFIG and BOOT set the MIDI channel and flash firmware (p.74, p.5); they make no sound.
    if (p.section === 'back' && p.is === 'button') continue;
    const want = p.is === 'knob' || p.is === 'switch' || p.is === 'button' ? 'value'
      : p.is === 'jack' && p.dir === 'in' ? 'reads' : p.is === 'jack' && p.dir === 'out' ? 'writes' : null;
    if (!want) continue;
    const got = byName.get(ownerOf(p))?.get(p.id);
    if (!got || !got.includes(want) || got.length !== 1) wrong.push(`${p.id} in ${ownerOf(p)}: ${got ?? 'absent'}, wants ${want}`);
  }
  for (const s of BULLFROG.signals) {
    const writers = [...byName].filter(([, r]) => r.get(s.id)?.includes('writes')).map(([n]) => n);
    if (writers.length !== (s.id === 'voicecard' ? 0 : 1)) wrong.push(`signal ${s.id} written by ${writers.join(', ') || 'nobody'}`);
  }
  const known = new Set([...parts.keys(), ...BULLFROG.signals.map((s) => s.id), ...EXTRA_BUSES, ...MIDI_CONTROLS, 'speaker']);
  for (const [n, r] of byName) for (const c of r.keys()) if (!known.has(c)) wrong.push(`${n} has ${c}, which is no id`);
  return wrong;
}

const wrong = coverage(defs);
const counted = [...partsOf(BULLFROG).values()].filter((p) => (['knob', 'switch', 'button'].includes(p.is) && p.section !== 'back') || (p.is === 'jack' && p.dir)).length;
ok(`every knob, switch, button and jack of the description (${counted}) is a control of the def that owns it: a value, an InFeedback bus or an Out bus`,
  wrong.length === 0, wrong.join('; ') || `${counted} ids`);
{
  // Sabotage: rename one control in one program, and swap one input to Out.
  const renamed = compileAll(b, { compileFn: (t, o) => (o.name === 'bf_vcf' ? compileRaw(t.replaceAll('\\reso.kr', '\\resonance.kr'), o) : compileRaw(t, o)) });
  const w1 = coverage(renamed);
  ok('NEGATIVE CONTROL: a knob renamed in its program is caught', w1.some((x) => x.startsWith('reso ')), w1.join('; '));
  const asValue = compileAll(b, { compileFn: (t, o) => (o.name === 'bf_mix' ? compileRaw(t.replace(`InFeedback.ar(\\in1.kr(${b.vcosine}))`, `K2A.ar(\\in1.kr(${b.vcosine}))`), o) : compileRaw(t, o)) });
  const w2 = coverage(asValue);
  ok('NEGATIVE CONTROL: an input used as a number instead of a bus it reads is caught', w2.some((x) => x.startsWith('in1 ')), w2.join('; '));
  const typed = compileAll(b, { compileFn: (t, o) => (o.name === 'bf_mix' ? compileRaw(t.replace(`Out.ar(\\pulseout.kr(${b.pulseout}), p)`, `Out.ar(${b.pulseout}, p)`), o) : compileRaw(t, o)) });
  const w3 = coverage(typed);
  ok('NEGATIVE CONTROL: an output bus typed as a number, which no cable could move, is caught', w3.some((x) => x.startsWith('pulseout ')), w3.join('; '));
}
// ── normals, cables, knobs ──

const sent = [];
const e = createBullfrogEngine({ send: (...m) => sent.push(m) });
const start = e.start();
const newOf = (name) => start.find((m) => m[0] === '/s_new' && m[1] === name);
const arg = (msg, k) => msg[msg.indexOf(k, 5) + 1];
ok('start makes the group, then one synth per section in ORDER, each at the group\'s tail',
  start[0][0] === '/g_new' && start.slice(1).map((m) => m[1]).join() === ORDER.join() && start.slice(1).every((m) => m[3] === 1 && m[4] === e.node.bf_midi - 1));
ok('with nothing plugged each input reads its normal: IN 1 the sine, IN 3 the noise, GATE 1 and 2 the gate sum',
  arg(newOf('bf_mix'), 'in1') === b.vcosine && arg(newOf('bf_mix'), 'in3') === b.noisegen
    && arg(newOf('bf_eg1'), 'gate1') === b.gatesum && arg(newOf('bf_eg2'), 'gate2') === b.gatesum,
  `in1 ${arg(newOf('bf_mix'), 'in1')}, gate1 ${arg(newOf('bf_eg1'), 'gate1')}`);
ok('VCF and VCA AUDIO IN read the voice card, which nothing writes without a card (p.27: no sound until patched)',
  arg(newOf('bf_vcf'), 'vcfin') === b.voicecard && arg(newOf('bf_vca'), 'vcain') === b.voicecard);
ok('an input whose normal the manual does not state reads the silent bus',
  ['shcv', 'pwmcv', 'fmin', 'vcfcv1', 'divin'].every((id) => arg(newOf(ownerOf(partsOf(BULLFROG).get(id))), id) === b.silent));
ok('NEGATIVE CONTROL: no two outputs or signals share a bus, and the silent bus is nobody\'s output',
  new Set(Object.values(b)).size === Object.keys(b).length);
sent.length = 0;
const plug = e.plug('mixout', 'vcfin');
ok('a cable is one n_set of the input\'s bus control, on the node that owns the input, and loads nothing',
  plug.length === 1 && plug[0].join() === ['/n_set', e.node.bf_vcf, 'vcfin', b.mixout].join() && !sent.some((m) => m[0] === '/d_recv'),
  plug.map((m) => m.join(' ')).join());
const un = e.unplug('vcfin');
ok('unplugging sets the input back to its normal', un[0].join() === ['/n_set', e.node.bf_vcf, 'vcfin', b.voicecard].join(), un[0].join(' '));
let threw = 0;
for (const [f, t] of [['vcfin', 'vcain'], ['mixout', 'vcfout'], ['nothing', 'vcain']]) { try { e.plug(f, t); } catch { threw++; } }
ok('NEGATIVE CONTROL: in to in, out to out and an unknown jack are refused', threw === 3, `${threw} of 3 refused`);
const k = e.knob('cutoff', 0.4);
ok('a knob is one n_set in its own units on its own section', k[0].join() === ['/n_set', e.node.bf_vcf, 'cutoff', 0.4].join(), k[0].join(' '));
const sw = e.switch('loop1', 'LOOP');
ok('a switch is 1 in its first state (LOOP, GATED) and 0 in the other', sw[0].join() === ['/n_set', e.node.bf_eg1, 'loop1', 1].join(), sw[0].join(' '));
e.noteOn(60); e.noteOn(67); const low = e.noteOn(55); const off = e.noteOff(67);
ok('highest note priority: 55 under a held 67 keeps 67, and letting 67 go falls back to 60 with the gate still high (p.74)',
  low[0][3] === 67 && off[0][3] === 60 && off[0][5] === 1,
  `${low[0].join(' ')} | ${off[0].join(' ')}`);

// ── the address ──

const patch = { cables: [{ from: 'mixout', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }], knobs: { cutoff: 0.6, reso: 0.6, tune: 440, time: 200 }, switches: { loop1: 'LOOP' } };
const addr = toAddress(patch);
const back = parseAddress(addr);
ok('the address round trips: cables, knobs as travel (tune 440 Hz on an exp spec), switches',
  JSON.stringify(back.cables) === JSON.stringify(patch.cables) && Math.abs(back.knobs.tune - 440) < 1 && Math.abs(back.knobs.time - 200) < 0.5
    && back.knobs.cutoff === 0.6 && back.switches.loop1 === 'LOOP', addr);
ok('the page\'s own address today (#patch= only) still reads', parseAddress('#patch=mixout-shcv').cables[0].to === 'shcv');
ok('NEGATIVE CONTROL: an unknown knob and a state a switch does not have are dropped',
  Object.keys(parseAddress('#knobs=wobble:0.5&switches=loop1:MAYBE').knobs).length === 0 && !parseAddress('#switches=loop1:MAYBE').switches.loop1);

ok(`every guess (${GUESSES.length}) names what the studio visit measures to replace it`,
  GUESSES.every((g) => g.what && g.measure && g.at), `${GUESSES.length} guesses`);
ok('normalBus refuses a list nothing sums', (() => { try { normalBus({ id: 'x', normal: ['a', 'b'] }, b); return false; } catch { return true; } })());

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
