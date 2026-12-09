// rig/formant/faust/render-test.mjs: formant.dsp compiled by the vendored libfaust and played offline in node,
// judged on its samples, each check with a negative control that proves it can fail.
//   node rig/formant/faust/render-test.mjs        No speaker, no browser, no MIDI.

import { readFileSync } from 'node:fs';
import { compileDsp, bootFormant, bootCompiler, SR } from './faust-node.mjs';
import { FORMANT, partsOf } from '../../../demo/devices/formant/formant.mjs';
import { SOURCES, INPUTS, INIT, SWITCHES, GUESSES, PRESETS, UNMODELLED } from '../../../demo/devices/formant/faust/formant-faust.mjs';
import { AOT, sha } from './build-aot.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const dbfs = (x) => 20 * Math.log10(Math.max(rms(x), 1e-12));
const db = (x) => 20 * Math.log10(Math.max(x, 1e-12));
const finite = (x) => x.every(Number.isFinite);
/** Magnitude of `x` at `f` Hz, Hann windowed, as a sine's amplitude. */
function magAt(x, f) {
  let re = 0, im = 0, w = 0;
  const k = (2 * Math.PI * f) / SR, n = x.length;
  for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); re += x[i] * h * Math.cos(k * i); im -= x[i] * h * Math.sin(k * i); w += h; }
  return (2 * Math.hypot(re, im)) / w;
}
function zeroCrossHz(x) {
  const t = [];
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) t.push(i - 1 + -x[i - 1] / (x[i] - x[i - 1]));
  return t.length > 2 ? (SR * (t.length - 1)) / (t[t.length - 1] - t[0]) : 0;
}
const cents = (a, b) => 1200 * Math.log2(a / b);
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

const C = await compileDsp();
const { version, bootMs } = await bootCompiler();
console.log(`Faust ${version}, compiler boot ${bootMs.toFixed(0)} ms, formant.dsp compiled in ${C.ms.toFixed(0)} ms, wasm ${C.wasmBytes} B`);

/** One fresh instrument per take, so no take inherits another's state. */
async function fresh(patch = {}, compiled = C) {
  const r = await bootFormant(compiled);
  r.engine.start(patch);
  r.render(0.05);
  return r;
}

// ── the program against the description ──
{
  const items = [];
  const walk = (x) => { for (const i of x) { if (i.items) walk(i.items); else items.push(i); } };
  walk(C.json.ui);
  const byId = new Map(items.map((i) => [i.address.split('/').pop(), i]));
  const wrong = [];
  let counted = 0;
  for (const p of partsOf(FORMANT).values()) {
    if (!['knob', 'switch'].includes(p.is) && !(p.is === 'jack' && p.dir === 'in')) continue;
    counted++;
    const c = byId.get(p.id);
    if (!c) { wrong.push(`${p.id} absent`); continue; }
    if (p.is === 'jack' && (c.init !== 0 || c.max !== Object.keys(SOURCES).length - 1)) wrong.push(`${p.id} rests on ${c.init}, reaches ${c.max}`);
    if (p.is === 'knob' && Math.abs(c.init - INIT[p.id]) > 1e-3) wrong.push(`${p.id} rests at ${c.init}, INIT ${INIT[p.id]}`);
    if (p.is === 'switch' && (c.init !== p.states.indexOf(SWITCHES[p.id]) || c.max !== p.states.length - 1)) wrong.push(`${p.id} rests at ${c.init}, SWITCHES ${SWITCHES[p.id]}`);
  }
  for (const m of ['note', 'gate', 'probe']) if (!byId.has(m)) wrong.push(`${m} absent`);
  ok(`every knob, switch and input jack of formant.mjs (${counted}) is a control of formant.dsp, resting where INIT and SWITCHES say`,
    wrong.length === 0, wrong.join('; ') || `${byId.size} controls, ${C.json.outputs} outputs`);
  const order = (code) => /\/\/ SOURCES: (.*)/.exec(code)[1].trim().split(/\s+/);
  const args = (code) => /^core\(([^)]*)\)/m.exec(code)[1].split(',').map((x) => x.trim());
  const want = Object.keys(SOURCES);
  ok('the .dsp takes its sources in SOURCES\' order (silent, then every output jack as formant.mjs lists them)',
    order(C.code).join() === want.join() && args(C.code).join() === want.join(), `${want.length} sources`);
  ok('NEGATIVE CONTROL: two sources swapped in the .dsp are caught', args(C.code.replace('vco1out, vco2out', 'vco2out, vco1out')).join() !== want.join());
  ok(`every output jack is a source and every input jack a control; unmodelled jacks: ${UNMODELLED.length ? UNMODELLED.join(' ') : 'none'}`,
    INPUTS.length === 18 && want.length === 24 && UNMODELLED.length === 0);
  const broken = await compileDsp(C.code.replace('hslider("vcf24q"', 'hslider("vcf24res"'));
  let threw = false;
  try { (await bootFormant(broken)).engine.knob('vcf24q', 0.5); } catch { threw = true; }
  ok('NEGATIVE CONTROL: the engine refuses to set a control the program does not have', threw);
  // A definition from core's scope used inside a `~` once carried core's 24 inputs into the program: 672 of them, and
  // Chrome hung making the node while node rendered it happily.
  ok('the program has no inputs and two outputs (the speaker pair), as the page\'s node needs', C.json.inputs === 0 && C.json.outputs === 2, `${C.json.inputs} in, ${C.json.outputs} out`);
  const leaky = await compileDsp(C.code.replace('process = core ~ si.bus(NS)', 'process = core ~ si.bus(NS - 1)'));
  ok('NEGATIVE CONTROL: a program left with an open input is caught', leaky.json.inputs !== 0, `${leaky.json.inputs} in`);
  ok(`every guess (${GUESSES.length}) names what would measure it`, GUESSES.every((g) => g.what && g.measure && g.at));
  const aot = JSON.parse(readFileSync(AOT, 'utf8'));
  ok('formant-aot.json is built from the .dsp on disk', aot.source === sha(C.code), aot.source.slice(0, 12));
}

// ── VCO: 1 V per octave across three octaves, from the keyboard, read at its OUT jack ──
async function pitch(note, compiled = C) {
  const r = await fresh({}, compiled);
  r.engine.noteOn(note);
  r.probe('vco1out');
  return zeroCrossHz(r.render(0.5));
}
{
  const notes = [45, 57, 69, 81];
  const f = [];
  for (const n of notes) f.push(await pitch(n));
  const err = f.map((x, i) => cents(x, hz(notes[i])));
  ok('VCO 1 at A1, A2, A3 and A4 is 55, 110, 220 and 440 Hz within 2 cents: 1 V per octave over three octaves',
    err.every((e) => Math.abs(e) < 2), f.map((x, i) => `${x.toFixed(2)} Hz ${err[i].toFixed(2)} c`).join(', '));
  const bad = await compileDsp(C.code.replace('KOV = (note - 36) / 12;', 'KOV = (note - 36) / 11.8;'));
  const fb = [await pitch(45, bad), await pitch(81, bad)];
  const span = cents(fb[1], fb[0]);
  ok('NEGATIVE CONTROL: a keyboard at 1.017 V per octave is caught (three octaves off by more than 2 cents)', Math.abs(span - 3600) > 2, `${span.toFixed(1)} cents over three octaves`);
}

// ── VCO: each waveform switch gives its own harmonics, read at VCO 1's OUT ──
async function wave(sw) {
  const off = { vco1saw: 'OFF', vco1spaced: 'OFF', vco1square: 'OFF', vco1tri: 'OFF', vco1sine: 'OFF' };
  const r = await fresh({ switches: { ...off, ...sw } });
  r.engine.noteOn(57);
  r.probe('vco1out');
  r.render(0.1);
  const x = r.render(1);
  const f0 = hz(57), h = [1, 2, 3, 4, 5, 9].map((k) => db(magAt(x, k * f0)));
  return { x, h, rel: h.map((v) => v - h[0]), pp: Math.max(...x) - Math.min(...x) };
}
{
  const saw = await wave({ vco1saw: 'ON' }), sq = await wave({ vco1square: 'ON' }), tri = await wave({ vco1tri: 'ON' });
  const sine = await wave({ vco1sine: 'ON' }), sp = await wave({ vco1spaced: 'ON' }), none = await wave({});
  const f = (w) => w.rel.slice(1).map((v) => v.toFixed(1)).join('/');
  ok('SAW: 2nd and 3rd harmonics at 1/2 and 1/3 (-6 and -9.5 dB), 2.5 V p-p (p.42)',
    Math.abs(saw.rel[1] + 6) < 1 && Math.abs(saw.rel[2] + 9.5) < 1 && Math.abs(saw.pp - 2.5) < 0.2, `h2..h9 ${f(saw)} dB, ${saw.pp.toFixed(2)} V p-p`);
  ok('SQR at 50 %: odd harmonics only, the 2nd 40 dB under the 3rd', sq.rel[2] - sq.rel[1] > 40 && Math.abs(sq.rel[2] + 9.5) < 1, f(sq));
  ok('TRI: no 2nd, the 3rd at 1/9 (-19 dB)', tri.rel[2] - tri.rel[1] > 40 && Math.abs(tri.rel[2] + 19.1) < 1, f(tri));
  ok('SIN: the triangle rounded, its 3rd 25 dB or more under the fundamental and under the triangle\'s', sine.rel[2] < -25 && sine.rel[2] < tri.rel[2] - 5, f(sine));
  ok('SPACED: brighter than the sawtooth, its 9th within 3 dB of its fundamental', sp.rel[5] > -3 && sp.rel[5] > saw.rel[5] + 10, `${f(sp)}; saw h9 ${saw.rel[5].toFixed(1)}`);
  ok('NEGATIVE CONTROL: every wave switch OFF, the OUT jack is silent', dbfs(none.x) < -120, `${dbfs(none.x).toFixed(1)} dBV`);
  const both = await wave({ vco1saw: 'ON', vco1square: 'ON' });
  ok('two switches ON add their waves (the output adder, p.36): SAW + SQR has a 2nd, unlike SQR alone', both.rel[1] - sq.rel[1] > 30, `${both.rel[1].toFixed(1)} against ${sq.rel[1].toFixed(1)} dB`);
}

// ── VCF 24 dB: slope per S3 position, HP against LP, and its Q ──
// The filter held at 320 Hz (ENV 0, ECV with nothing in, OCTAVES 0.5: 6 V into 100k through 25k of pot, 5 Hz x 2^6),
// fed VCO 1's sine; its gain at a note is the VCF OUT over the VCO OUT at that note's frequency.
const FC = 5 * 2 ** (7.5 * 100 / 125);
async function gain(note, knobs = {}, switches = {}) {
  const r = await fresh({ knobs: { vcf24env: 0, vcf24octaves: 0.5, vcf24q: 0, ...knobs },
    switches: { vcf24ecvkov: 'ECV', vco1saw: 'OFF', vco1sine: 'ON', ...switches } });
  r.engine.noteOn(note);
  r.render(0.3);
  r.probe('vco1out');
  const vin = r.render(0.5);
  r.probe('vcf24out');
  const vout = r.render(0.5);
  return db(magAt(vout, hz(note))) - db(magAt(vin, hz(note)));
}
{
  // C7 and C8 are 6.5 and 13 times the turnover: an octave apart, far enough above it to read the asymptote.
  const slopes = [];
  for (const s of ['6', '12', '18', '24']) slopes.push((await gain(108, {}, { vcf24slope: s })) - (await gain(96, {}, { vcf24slope: s })));
  ok('VCF 24 dB LP: S3 at 6, 12, 18, 24 falls 6, 12, 18, 24 dB per octave above the turnover, within 1.5 dB (p.56 test 4)',
    slopes.every((v, i) => Math.abs(v + 6 * (i + 1)) < 1.5), slopes.map((v) => v.toFixed(1)).join(', '));
  ok('NEGATIVE CONTROL: the 6 dB position does not pass for 24 dB', Math.abs(slopes[0] + 24) > 10, slopes[0].toFixed(1));
  const pass = await gain(96, {}, { vcf24hplp: 'HP' }), lo = await gain(40, {}, { vcf24hplp: 'HP' }), lo2 = await gain(28, {}, { vcf24hplp: 'HP' });
  ok('VCF 24 dB HP: passes C7 within 1.5 dB and falls about 24 dB per octave below the turnover (E2 against E1)', Math.abs(pass) < 1.5 && Math.abs(lo - lo2 - 24) < 3,
    `${pass.toFixed(1)} dB at C7, ${(lo - lo2).toFixed(1)} dB per octave below`);
  const lp = await gain(40);
  ok('NEGATIVE CONTROL: in LP the same E2 passes, so HP is not LP', lp > -3 && lo < -30, `E2 ${lp.toFixed(1)} dB in LP, ${lo.toFixed(1)} dB in HP`);
  // Q: the turnover (E4, 330 Hz) against the passband (E1, 41 Hz), at Q 0 and Q full.
  const lift0 = (await gain(64)) - (await gain(28)), lift1 = (await gain(64, { vcf24q: 1 })) - (await gain(28, { vcf24q: 1 }));
  ok('VCF 24 dB Q: at full it lifts the turnover 6 dB or more over the passband, against Q 0',
    lift1 - lift0 > 6 && lift1 > 0, `turnover over passband ${lift0.toFixed(1)} dB at Q 0, ${lift1.toFixed(1)} dB at Q full`);
}
// Self oscillation: the book sets R49 so that Q at full "should show no sign of oscillation" (p.56).
async function ring(compiled = C) {
  const r = await fresh({ knobs: { vcf24q: 1, vco1lvl: 0, vcf24octaves: 0.5 } }, compiled);
  r.engine.noteOn(57);
  r.probe('vcf24out');
  r.render(1);
  return dbfs(r.render(1));
}
{
  const quiet = await ring();
  ok('VCF 24 dB at Q full with nothing in does not oscillate (p.56: R49 is chosen so it does not)', quiet < -100, `${quiet.toFixed(1)} dBV`);
  // A unit whose R49 was made small enough to ring: k doubled, past the loop's threshold of 4.
  const hot = await compileDsp(C.code.replace('k24 = 0.5 *', 'k24 = 0.8 *'));
  const rings = await ring(hot);
  ok('NEGATIVE CONTROL: the same check hears a unit with Rx small enough (k 4.2) ring by itself', rings > -40, `${rings.toFixed(1)} dBV`);
}

// ── ADSR 1 at its OUT jack: times against the 10 ms to 20 s range (p.66), the sustain, AD mode ──
async function env(knobs, switches, holdS, releaseS = 0) {
  const r = await fresh({ knobs, switches });
  r.probe('adsr1out');
  r.engine.noteOn(60);
  const a = r.render(holdS);
  r.engine.noteOff(60);
  const b = releaseS ? r.render(releaseS) : new Float32Array();
  return { a, b };
}
const firstAt = (x, cond) => { for (let i = 0; i < x.length; i++) if (cond(x[i])) return i / SR; return Infinity; };
{
  const fast = await env({ adsr1a: 0, adsr1s: 1 }, {}, 0.2);
  const slow = await env({ adsr1a: 1, adsr1s: 1 }, {}, 22);
  const tf = firstAt(fast.a, (v) => v >= 4.6), ts = firstAt(slow.a, (v) => v >= 4.6);
  ok('ATTACK at FAST reaches the top in under 10 ms, at SLOW in 15 to 22 s (p.66: 10 ms to 20 s)', tf < 0.01 && ts > 15 && ts < 22, `${(tf * 1000).toFixed(1)} ms, ${ts.toFixed(2)} s`);
  const top = Math.max(...fast.a);
  ok('the attack stops at IC3\'s 4.7 V (p.66), the rest at 0.5 V where D1 stops', Math.abs(top - 4.7) < 0.05 && Math.abs(fast.a[0] - 0.5) < 0.05, `top ${top.toFixed(3)} V, rest ${fast.a[0].toFixed(3)} V`);
  const dec = await env({ adsr1a: 0, adsr1d: 1, adsr1s: 0 }, {}, 12);
  const td = firstAt(dec.a.subarray(Math.round(0.02 * SR)), (v) => v <= 0.5 + 4.2 / Math.E);
  ok('DECAY at SLOW falls to 1/e of the way to the sustain in 10 s (1M + 1k into 10 uF)', Math.abs(td - 10) < 0.6, `${td.toFixed(2)} s`);
  const sus = await env({ adsr1a: 0, adsr1d: 0, adsr1s: 0.5 }, {}, 0.5);
  const sv = sus.a[sus.a.length - 1];
  ok('SUSTAIN at half is 2.75 V (0.5 to 5 V, p.66)', Math.abs(sv - 2.75) < 0.05, `${sv.toFixed(3)} V`);
  const rel = await env({ adsr1a: 0, adsr1s: 1, adsr1r: 0.5 }, {}, 0.1, 1);
  const tr = firstAt(rel.b, (v) => v <= 0.5 + 4.2 / Math.E);
  ok('RELEASE at half falls to 1/e in the log pot\'s 91k + 1k times 10 uF, 0.92 s', Math.abs(tr - 0.92) < 0.05, `${tr.toFixed(3)} s`);
  const ad = await env({ adsr1a: 0.3, adsr1d: 0.3, adsr1s: 0 }, { adsr1mode: 'AD' }, 0.02, 1);
  const adtop = Math.max(...ad.b);
  ok('AD mode runs through on a short key: it still reaches the top after the key is up (p.67)', adtop > 4.6, `${adtop.toFixed(2)} V after a 20 ms key`);
  const adsr = await env({ adsr1a: 0.3, adsr1d: 0.3, adsr1s: 0 }, {}, 0.02, 1);
  const adsrtop = Math.max(...adsr.b);
  ok('NEGATIVE CONTROL: in ADSR mode the same short key releases before the top', adsrtop < 4, `${adsrtop.toFixed(2)} V`);
}

// ── DUAL VCA: closed is silent, the hardwired voice sounds with no cables, a cable pulled changes it ──
{
  const shut = await fresh({ knobs: { vcagain: 0 } });
  shut.engine.noteOn(57);
  shut.render(0.3);
  const sx = shut.render(1);
  shut.probe('vcf24out');
  const into = shut.render(0.5);
  ok('VCA with GAIN at 0 and nothing in AM is silent while the 24 dB VCF feeds it', dbfs(sx) < -120 && dbfs(into) > -20, `${dbfs(sx).toFixed(1)} dBFS out, ${dbfs(into).toFixed(1)} dBV in`);
  const rest = await fresh({});
  rest.render(0.5);
  rest.probe('vcf24out');
  const restIn = rest.render(0.5);
  rest.probe(null);
  const restOut = rest.render(0.5);
  ok('with no key held the VCA rests 54 dB down (ENV 0.5 V at 12 dB per volt): the speaker under -70 dBFS', dbfs(restOut) < -70, `${dbfs(restOut).toFixed(1)} dBFS, ${dbfs(restIn).toFixed(1)} dBV into it`);
  const off = await fresh({ switches: { vcaenvoff: 'OFF' } });
  off.render(0.5);
  const offOut = off.render(0.5);
  ok('NEGATIVE CONTROL: with S1 OFF the same resting voice is heard (p.74)', dbfs(offOut) > -40, `${dbfs(offOut).toFixed(1)} dBFS`);
  const play = await fresh({});
  play.engine.noteOn(57);
  play.render(0.3);
  const px = play.render(1);
  const f = zeroCrossHz(px);
  ok('the hardwired voice with no cable at all: a key sounds at the speaker, VCO 1 into the VCFs, the VCA and COM',
    finite(px) && dbfs(px) > -40 && Math.abs(cents(f, hz(57))) < 5, `${dbfs(px).toFixed(1)} dBFS at ${f.toFixed(2)} Hz`);
}
{
  // Tremolo: LFO 1's triangle into AM. The level's swing over 50 ms windows, with the cable and after it is pulled.
  const swing = (x) => { const w = 480, l = []; for (let i = 0; i + w <= x.length; i += w) l.push(dbfs(x.subarray(i, i + w))); return Math.max(...l) - Math.min(...l); };
  const r = await fresh(PRESETS[0]);
  r.engine.noteOn(57);
  r.render(0.5);
  const withCable = swing(r.render(2));
  r.engine.unplug('vcaam');
  r.render(0.1);
  const pulled = swing(r.render(2));
  ok('Tremolo (p.76): the cable from LFO 1 TRI to AM swings the level; pulled, the swing is gone', withCable > 12 && pulled < 1, `${withCable.toFixed(1)} dB with it, ${pulled.toFixed(1)} dB pulled`);
  r.engine.plug('lfo1tri', 'vco1fm');
  r.engine.knob('vco1fmamt', 0.12);
  r.probe('vco1out');
  r.render(0.2);
  const fm = [];
  for (let i = 0; i < 6; i++) fm.push(zeroCrossHz(r.render(0.05)));
  const spread = cents(Math.max(...fm), Math.min(...fm));
  ok('a cable plugged from LFO 1 TRI into VCO 1 FM bends the pitch (vibrato, p.94)', spread > 5, `${spread.toFixed(1)} cents across 300 ms`);
}

// ── every preset sounds, is finite and stays under full scale ──
for (const p of PRESETS) {
  const r = await fresh(p);
  r.engine.noteOn(60);
  const x = r.render(1.5);
  r.engine.noteOff(60);
  const tail = r.render(2);
  const top = Math.max(...x.map(Math.abs));
  ok(`preset ${p.name} (${p.src}) sounds and is quiet after the key`, finite(x) && dbfs(x) > -40 && top < 1 && dbfs(tail.subarray(-4800)) < -55,
    `${dbfs(x).toFixed(1)} dBFS, peak ${top.toFixed(2)}, tail ${dbfs(tail.subarray(-4800)).toFixed(1)} dBFS`);
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
