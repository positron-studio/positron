// node demo/shell/cables-test.mjs: the rope settles, holds its length, and hangs below its jacks. No browser.
import { createRope, stepRope, settleRope, ropePath } from './cables.mjs';

let pass = 0, fail = 0;
const ok = (what, cond, got = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${got !== '' ? `: ${got}` : ''}`); };
const length = (r) => r.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - r.pts[i].x, p.y - r.pts[i].y), 0);

const A = { x: 100, y: 100 }, B = { x: 300, y: 120 };
const r = createRope(A, B);
let steps = 0, moved = Infinity;
while (moved > 0.02 && steps < 2000) { moved = stepRope(r); steps++; }
ok('a rope pinned at both ends comes to rest', moved <= 0.02, `${steps} steps`);
ok('and within 300 steps, about 5 s at 60 frames a second', steps <= 300, steps);
const rest = r.seg * (r.pts.length - 1);
ok('at rest it is within 1 % of its length', Math.abs(length(r) - rest) / rest < 0.01, `${length(r).toFixed(1)} of ${rest.toFixed(1)}`);
const lowest = Math.max(...r.pts.map((p) => p.y));
ok('it hangs below both jacks', lowest > Math.max(A.y, B.y) + 20, `lowest ${lowest.toFixed(1)}`);
ok('its ends stay on the jacks', r.pts[0].x === A.x && r.pts[0].y === A.y && r.pts.at(-1).x === B.x && r.pts.at(-1).y === B.y);

// NEGATIVE CONTROL: a rope that has not been stepped is a straight line, so "hangs" must read false for it.
const straight = createRope(A, B);
ok('NEGATIVE CONTROL: an unstepped rope does not hang', Math.max(...straight.pts.map((p) => p.y)) <= Math.max(A.y, B.y), '');

// settleRope ends still: one more step moves nothing visible.
const s = createRope(A, B);
settleRope(s);
ok('a settled rope stays still on the next step', stepRope(s) <= 0.02);

ok('the path starts at one jack and ends at the other', /^M100 100 Q/.test(ropePath(r.pts)) && ropePath(r.pts).endsWith('L300 120'));

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
