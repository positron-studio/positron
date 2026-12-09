// node demo/shell/panel-state-test.mjs: one panel state, its cable rules and its address, with no browser. Graded
// against the Bullfrog's description, and the address against the engine's own parseAddress (a second reader).
// Most of these are NEGATIVE CONTROLS: a state that plugged anything would pass a suite of valid cables.
import { createPanelState } from './panel-state.mjs';
import { BULLFROG } from '../devices/bullfrog/bullfrog.mjs';
import { parseAddress } from '../devices/bullfrog/engine/engine.mjs';
import { mapSpec } from './param-knobs.mjs';

let pass = 0, fail = 0;
const ok = (what, cond, got = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${got !== '' ? `: ${got}` : ''}`); };

const st = createPanelState(BULLFROG);
let told = 0;
st.on(() => { told++; });
ok('a first press arms the jack', st.press('mixout').armed === 'mixout' && st.armed === 'mixout');
ok('a second press plugs out to in', JSON.stringify(st.press('vcfin').plugged) === '{"from":"mixout","to":"vcfin"}' && st.cables.length === 1);
ok('pressed in to out, the cable still runs out to in', (st.press('vcain'), st.press('vcfout')).plugged && st.cables.some((c) => c.from === 'vcfout' && c.to === 'vcain'));
ok('views are told', told >= 4, told);
st.press('sineout'); const r1 = st.press('vcfin');
ok('an input holds one plug: a new cable takes the old one\'s place', st.cables.filter((c) => c.to === 'vcfin').length === 1 && st.cables.some((c) => c.from === 'sineout' && c.to === 'vcfin'), JSON.stringify(r1));
st.press('mixout'); const r2 = st.press('vcfout');
ok('NEGATIVE CONTROL: two outputs are refused, in words', /both are outputs/.test(r2.refused ?? ''), r2.refused);
st.press('vcfin'); const r3 = st.press('vcain');
ok('NEGATIVE CONTROL: two inputs are refused, in words', /both are inputs/.test(r3.refused ?? ''), r3.refused);
ok('NEGATIVE CONTROL: a refusal leaves nothing armed', st.armed === null);
ok('NEGATIVE CONTROL: a part that is not a jack cannot be pressed', !!st.press('tune').refused && st.armed === null);
st.press('mixout');
ok('pressing the armed jack again disarms it', JSON.stringify(st.press('mixout')) === '{}' && st.armed === null);

const like = createPanelState({ ...BULLFROG, patching: 'like' });
like.press('mixout');
ok('NEGATIVE CONTROL: on a like-to-like panel, audio into a cv input is refused', /cannot go into/.test(like.press('voct').refused ?? ''));
const picky = createPanelState(BULLFROG, { refuse: (from) => (from === 'noiseout' ? 'the page says no' : null) });
picky.press('noiseout');
ok('NEGATIVE CONTROL: a page\'s own refusal is kept, with its words', picky.press('vcfin').refused === 'the page says no');
const extra = createPanelState(BULLFROG, { jacks: new Map([['rxcv1', { id: 'rxcv1', dir: 'out', kind: 'cv' }]]) });
extra.press('rxcv1');
ok('a jack of another module beside the panel can be cabled', !!extra.press('cvin').plugged);

const dropped = st.setCables([{ from: 'mixout', to: 'vcfin' }, { from: 'vcfin', to: 'mixout' }, { from: 'nothing', to: 'vcain' }, { from: 'sineout', to: 'vcfin' }]);
ok('setCables keeps the valid ones and answers the rest', st.cables.length === 1 && dropped.length === 3, JSON.stringify(dropped));

st.load({ knobs: { tune: 0.3, cutoff: 0.6 }, switches: { loop1: 'LOOP' }, cables: [{ from: 'vcfout', to: 'vcain' }] });
ok('a load sets knobs as travel, switches by name, and clears what the hand changed', st.knob('tune') === 0.3 && st.switch('loop1') === 'LOOP' && st.touched().knobs.length === 0);
ok('a switch nobody set reads its last state', st.switch('loop2') === 'FREE');
st.turn('cutoff', 0.75); st.flip('loop1');
ok('a turn and a flip are the hand\'s, and flip steps to the next state', st.knob('cutoff') === 0.75 && st.switch('loop1') === 'FREE' && st.touched().knobs.join() === 'cutoff');
st.turn('reso', 7);
ok('NEGATIVE CONTROL: travel is held to 0 to 1', st.knob('reso') === 1);
let threw = false; try { st.turn('vcfin', 0.5); } catch { threw = true; }
ok('NEGATIVE CONTROL: turning a jack throws', threw);

const addr = st.toAddress();
ok('the address carries the cables and only what the hand changed', addr === '#patch=vcfout-vcain&knobs=cutoff:0.75,reso:1&switches=loop1:FREE', addr);
const eng = parseAddress(addr);
ok('the engine\'s own reader reads it back: cutoff at 0.75 of its travel', Math.abs(eng.knobs.cutoff - mapSpec(0.75, BULLFROG.sections.find((s) => s.id === 'vcf').parts.find((p) => p.id === 'cutoff').spec)) < 1e-9 && eng.switches.loop1 === 'FREE' && eng.cables[0].to === 'vcain');
const back = createPanelState(BULLFROG);
back.load({ knobs: { cutoff: 0.2 } });
const hadPatch = back.fromAddress(addr);
ok('fromAddress lays the hand\'s changes over a load, and says it held a patch', hadPatch && back.knob('cutoff') === 0.75 && back.cables.length === 1 && back.toAddress() === addr);
ok('NEGATIVE CONTROL: an address with no patch says so and keeps the cables', createPanelState(BULLFROG).fromAddress('#knobs=tune:0.5') === false);
const junk = createPanelState(BULLFROG);
junk.fromAddress('#patch=tune-vcfin,mixout-vcfin&knobs=vcfin:0.5,tune:x&switches=loop1:MAYBE');
ok('NEGATIVE CONTROL: junk in the address is left out, not laundered into the state', junk.cables.length === 1 && junk.touched().knobs.length === 0 && junk.touched().switches.length === 0, junk.toAddress());

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
