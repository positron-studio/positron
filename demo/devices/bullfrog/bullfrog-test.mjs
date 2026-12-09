// node demo/devices/bullfrog/bullfrog-test.mjs: the Bullfrog's description holds together, with no browser.
import { BULLFROG, partsOf, jacksOf } from './bullfrog.mjs';
import { TRACED } from './traced.mjs';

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
  const named = new Set(ids);
  for (const p of partsOf(desc).values()) {
    const refs = [p.by, p.of, p.adds, p.gives, ...(p.scales || []), ...[p.normal].flat()].filter((r) => typeof r === 'string');
    for (const r of refs) if (!named.has(r)) out.push(`${p.id} names ${r}, which nothing is`);
    if (p.is === 'jack' && p.dir && !['audio', 'cv', 'gate'].includes(p.kind)) out.push(`${p.id} has no kind`);
    if (p.is === 'knob' && !(p.spec && p.spec.max > p.spec.min)) out.push(`${p.id} has no range`);
  }
  return out;
}

ok('the description has no problems', problems(BULLFROG).length === 0, problems(BULLFROG).join(' | '));
const front = [...jacksOf(BULLFROG).values()].filter((j) => j.section !== 'back');
ok('36 front jacks, as manuals.md counts them', front.length === 36, front.length);
ok('every jack has a source', [...jacksOf(BULLFROG).values()].every((j) => j.src), '');

// NEGATIVE CONTROLS: each kind of problem, planted, is found.
const broken = structuredClone(BULLFROG);
broken.sections[1].parts.push({ id: 'tune', is: 'knob', spec: { min: 0, max: 1 } });
broken.sections[2].parts.push({ id: 'fm-in', is: 'jack', dir: 'in', kind: 'cv' });
broken.sections[3].parts.push({ id: 'ghost', is: 'jack', dir: 'in', kind: 'cv', by: 'nothinghere' });
broken.sections[4].parts.push({ id: 'nokind', is: 'jack', dir: 'out' });
const found = problems(broken).join(' | ');
ok('NEGATIVE CONTROL: a doubled id, a dash, a reference to nothing and a jack with no kind are all found',
  /tune is used twice/.test(found) && /fm-in is not/.test(found) && /nothinghere/.test(found) && /nokind has no kind/.test(found), found);

// The traced skin places every part the page draws, and places nothing the description lacks.
const parts = partsOf(BULLFROG);
const drawn = [...parts.values()].filter((p) => p.section !== 'back' && ['knob', 'jack', 'switch', 'button', 'led'].includes(p.is));
const unplaced = drawn.filter((p) => !TRACED.at[p.id]).map((p) => p.id);
const stray = Object.keys(TRACED.at).filter((id) => !parts.has(id));
ok('every front part has a place in the traced skin', unplaced.length === 0, unplaced.join(' '));
ok('the traced skin places nothing the description lacks', stray.length === 0, stray.join(' '));
const sectionless = BULLFROG.sections.filter((s) => s.id !== 'top' && !TRACED.sections[s.id]).map((s) => s.id);
ok('every section but the top has a box in the traced skin', sectionless.length === 0, sectionless.join(' '));

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
