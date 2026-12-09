// node demo/devices/formant/formant-test.mjs: the Formant's description holds together, with no browser.
import { FORMANT, partsOf, jacksOf } from './formant.mjs';
import { TRACED, SHEETS, RACK, START } from './traced.mjs';

let pass = 0, fail = 0;
const ok = (what, cond, got = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${got !== '' ? `: ${got}` : ''}`); };

// The same checks as a function, so a broken copy can prove each one fails.
function problems(desc) {
  const out = [];
  const ids = [...desc.sections.map((s) => s.id), ...desc.sections.flatMap((s) => s.parts.map((p) => p.id)),
    ...desc.back.map((p) => p.id), ...desc.signals.map((s) => s.id)];
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) out.push(`${id} is used twice`);
    seen.add(id);
    if (!/^[a-z0-9]+$/.test(id)) out.push(`${id} is not lowercase letters and digits`);
  }
  const named = new Set(ids), signals = new Set(desc.signals.map((s) => s.id));
  for (const p of partsOf(desc).values()) {
    const refs = [p.by, p.of, p.adds, p.gives, ...(p.scales || []), ...[p.normal].flat()].filter((r) => typeof r === 'string');
    for (const r of refs) if (!named.has(r)) out.push(`${p.id} names ${r}, which nothing is`);
    if (p.is === 'jack' && !['in', 'out'].includes(p.dir)) out.push(`${p.id} has no dir`);
    if (p.is === 'jack' && !['audio', 'cv', 'gate'].includes(p.kind)) out.push(`${p.id} has no kind`);
    if (p.is === 'knob' && !(p.spec && p.spec.max > p.spec.min)) out.push(`${p.id} has no range`);
    if (!p.src) out.push(`${p.id} has no source`);
  }
  // What the housing wires must be a signal, not a jack: nothing hardwired is on a panel.
  for (const s of desc.sections) for (const w of [...(s.wired || []), ...(s.gives || [])]) if (!signals.has(w)) out.push(`${s.id} wires ${w}, which is no signal`);
  return out;
}

ok('the description has no problems', problems(FORMANT).length === 0, problems(FORMANT).join(' | '));
const jacks = [...jacksOf(FORMANT).values()];
ok('41 front jacks, counted off the nine panel drawings', jacks.length === 41, jacks.length);
ok('12 modules, the book\'s basic system (p.29)', FORMANT.sections.length === 12, FORMANT.sections.length);
ok('every switch has its states', [...partsOf(FORMANT).values()].filter((p) => p.is === 'switch').every((p) => p.states?.length >= 2), '');

// NEGATIVE CONTROLS: each kind of problem, planted, is found.
const broken = structuredClone(FORMANT);
broken.sections[0].parts.push({ id: 'combass', is: 'knob', spec: { min: 0, max: 1 }, src: 'x' });
broken.sections[1].parts.push({ id: 'adsr-out', is: 'jack', dir: 'out', kind: 'cv', src: 'x' });
broken.sections[2].parts.push({ id: 'ghost', is: 'jack', dir: 'in', kind: 'cv', by: 'nothinghere', src: 'x' });
broken.sections[3].parts.push({ id: 'nokind', is: 'jack', dir: 'out', src: 'x' });
broken.sections[4].parts.push({ id: 'nodir', is: 'jack', kind: 'cv', src: 'x' });
broken.sections[5].wired = ['vco1fm'];
const found = problems(broken).join(' | ');
ok('NEGATIVE CONTROL: a doubled id, a dash, a reference to nothing, a jack with no kind or dir, a jack wired as a signal are all found',
  /combass is used twice/.test(found) && /adsr-out is not/.test(found) && /nothinghere/.test(found) && /nokind has no kind/.test(found)
  && /nodir has no dir/.test(found) && /wires vco1fm/.test(found), found);

// The traced skin places exactly the drawn parts: every one, and nothing the description lacks.
const parts = partsOf(FORMANT);
const drawn = [...parts.values()].filter((p) => ['knob', 'jack', 'switch', 'button', 'led'].includes(p.is));
const unplaced = drawn.filter((p) => !TRACED.at[p.id]).map((p) => p.id);
const stray = Object.keys(TRACED.at).filter((id) => !parts.has(id));
ok('every part has a place in the traced skin', unplaced.length === 0, unplaced.join(' '));
ok('the traced skin places nothing the description lacks', stray.length === 0, stray.join(' '));
const sectionless = FORMANT.sections.filter((s) => !TRACED.sections[s.id]).map((s) => s.id);
ok('every module has a panel in the rack', sectionless.length === 0, sectionless.join(' '));
const racked = RACK.rows.flat().map(([, kind]) => kind).filter((k) => !SHEETS[k]);
ok('every racked panel has a sheet', racked.length === 0, racked.join(' '));
const outside = Object.entries(TRACED.at).filter(([id, p]) => {
  const b = TRACED.sections[parts.get(id)?.section]?.[0];
  return !b || p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h;
}).map(([id]) => id);
ok('every part sits inside its own module\'s panel', outside.length === 0, outside.join(' '));
const jk = jacksOf(FORMANT);
ok('the start patch goes from an output to an input', START.cables.every((c) => jk.get(c.from)?.dir === 'out' && jk.get(c.to)?.dir === 'in'), '');

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
