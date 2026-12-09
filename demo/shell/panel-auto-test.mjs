// node demo/shell/panel-auto-test.mjs: the auto layout keeps sections whole, fits its width and never overlaps cells.
// Graded against the Bullfrog's own description. Negative controls: a layout that splits a section, spills past its
// width or stacks two parts on one point must fail the same checks (the `problems` function, run on broken copies).
// Not graded here: how names measure in a real font; that is the page's overlaps() assert, in a browser.
import { layoutPanel, columnsFor, AUTO } from './panel-auto.mjs';
import { BULLFROG } from '../devices/bullfrog/bullfrog.mjs';

let pass = 0, fail = 0;
const ok = (what, cond, got = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${got !== '' ? `: ${got}` : ''}`); };

const SECTIONS = [...BULLFROG.sections, { id: 'back', label: 'BACK', parts: BULLFROG.back.filter((p) => p.is === 'jack') }];
const PLACED = new Set(['knob', 'switch', 'button', 'jack', 'led']);

/** What is wrong with a geometry for these sections at this width. */
function problems(geom, sections, width) {
  const out = [];
  for (const s of sections) {
    const rects = geom.sections[s.id];
    if (!rects) { out.push(`${s.id} has no box`); continue; }
    const r = rects[0];
    if (r.x < -0.01 || r.x + r.w > width + 0.01) out.push(`${s.id} leaves the width`);
    for (const p of s.parts.filter((q) => PLACED.has(q.is))) {
      const a = geom.at[p.id];
      if (!a) { out.push(`${p.id} is not placed`); continue; }
      // A section is whole: every part inside its own card.
      if (!rects.some((b) => a.x > b.x && a.x < b.x + b.w && a.y > b.y && a.y < b.y + b.h)) out.push(`${p.id} is outside ${s.id}`);
    }
  }
  const pts = Object.entries(geom.at);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const [a, A] = pts[i], [b, B] = pts[j];
    if (Math.hypot(A.x - B.x, A.y - B.y) < 12) out.push(`${a} and ${b} sit on one point`);
  }
  const cards = geom.cards;
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j];
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(`cards ${a.id} and ${b.id} overlap`);
  }
  return out;
}

ok('one column under 560 px of container, two from 560', columnsFor(343) === 1 && columnsFor(559) === 1 && columnsFor(560) === 2 && columnsFor(1200) === 2);
for (const w of [320, 343, 559, 560, 760, 1200]) {
  const g = layoutPanel(SECTIONS, { width: w });
  const bad = problems(g, SECTIONS, w);
  ok(`at ${w} px: ${g.columns} column(s), every section whole and inside the width, no two parts on one point`, bad.length === 0, bad.slice(0, 4).join(' | '));
}
const one = layoutPanel(SECTIONS, { width: 343 }), two = layoutPanel(SECTIONS, { width: 760 });
ok('one column keeps the description\'s reading order down the page', one.cards.every((c, i, a) => i === 0 || c.y > a[i - 1].y), one.cards.map((c) => c.id).join(' '));
ok('two columns are shorter than one', two.height < one.height, `${two.height} < ${one.height}`);
ok('an unlabelled section (the FM pair) joins the card before it', one.sections.vcofm[0] === one.sections.vco[0]);
ok('outputs sit on rows of their own, under the inputs', (() => {
  const s = BULLFROG.sections.find((x) => x.id === 'vcf').parts.filter((p) => p.is === 'jack');
  const ins = s.filter((p) => p.dir === 'in').map((p) => one.at[p.id].y), outs = s.filter((p) => p.dir === 'out').map((p) => one.at[p.id].y);
  return Math.min(...outs) > Math.max(...ins);
})());
const lattice = (g) => SECTIONS.every((sec) => {
  const xs = sec.parts.filter((q) => ['knob', 'jack', 'switch', 'button'].includes(q.is)).map((q) => g.at[q.id].x);
  const r = g.sections[sec.id][0], per = Math.max(1, Math.floor((r.w - 2 * AUTO.pad) / AUTO.cell)), step = (r.w - 2 * AUTO.pad) / per;
  return xs.every((x) => Math.abs(((x - r.x - AUTO.pad - step / 2) / step) - Math.round((x - r.x - AUTO.pad - step / 2) / step)) < 1e-6);
});
ok('in every card, knobs, switches and jacks share one lattice of columns, so they line up', lattice(one) && lattice(two));
const off = structuredClone(one); off.at.voct = { ...off.at.voct, x: off.at.voct.x + 7 };
ok('NEGATIVE CONTROL: a jack moved off its column is caught', !lattice(off));
ok('a light sits by the jack it shows', Math.hypot(one.at.eg1led.x - one.at.eg1out.x, one.at.eg1led.y - one.at.eg1out.y) < 30);
ok('the shape is the traced one\'s: box, pill, sections, at, ink, sizes', ['box', 'pill', 'sections', 'at', 'ink', 'sizes'].every((k) => k in one));
let threw = false;
try { layoutPanel(SECTIONS, { width: 0 }); } catch { threw = true; }
ok('NEGATIVE CONTROL: no width is refused, not laid out at zero', threw);

// The checks can fail: three broken geometries, each one defect.
const split = structuredClone(one); split.at.cutoff = { x: split.sections.vco[0].x + 5, y: split.sections.div[0].y + 5 };
ok('NEGATIVE CONTROL: a part moved out of its section is caught', problems(split, SECTIONS, 343).some((p) => p.includes('cutoff')));
const spill = structuredClone(one); spill.sections.vcf = [{ ...spill.sections.vcf[0], w: 500 }];
ok('NEGATIVE CONTROL: a section wider than the container is caught', problems(spill, SECTIONS, 343).some((p) => p.includes('vcf leaves')));
const stacked = structuredClone(one); stacked.at.reso = { ...stacked.at.cv1lvl };
ok('NEGATIVE CONTROL: two parts on one point are caught', problems(stacked, SECTIONS, 343).some((p) => p.includes('one point')));
ok('NEGATIVE CONTROL: the constants are one set (AUTO), read by the layout', layoutPanel(SECTIONS, { width: 343, a: { ...AUTO, gap: 40 } }).height > one.height);

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
