// node demo/shell/band-model-test.mjs: the collage cuts, changes, glides and pushes, no browser.
import { createBandModel, MODES, TABLE_H } from './band-model.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const treated = (m) => m.bands.reduce((a, b) => a + b.cells.filter((c) => c.mode !== MODES.clean || c.vx).length, 0);
const m = createBandModel({ rows: 1024, seed: 7 });
const cover = m.bands.reduce((a, b) => a + b.h, 0);
ok(cover === 1024 && m.bands.every((b) => b.h >= 2 && b.h <= 0.08 * 1024 + 1), 'bands cover every row, 1 to 8 % of the height each');
ok(treated(m) === 0, 'a fresh cut is the clean picture');
for (let i = 0; i < 600; i++) m.step(1 / 60, { glitch: 0.8, drift: 0.5 });
const modes = new Set(m.bands.flatMap((b) => b.cells.map((c) => c.mode)));
ok(m.counts.changes > 10 && modes.size >= 4, `glitch builds a collage: ${m.counts.changes} changes, ${modes.size} kinds of cell in 10 s`);
ok(m.bands.reduce((a, b) => a + b.h, 0) === 1024, 'cutting and joining still covers every row');
const glider = m.bands.flatMap((b) => b.cells).find((c) => c.vx);
const was = glider?.dx; m.step(0.5, { glitch: 0, drift: 1 });
ok(glider && glider.dx !== was, 'a slice glides');
const t = m.tables();
ok(t.length === 1024 * TABLE_H && t.subarray(2 * 1024, 3 * 1024).every((v) => v >= 0 && v <= 5), 'the table carries splits and modes 0 to 5');
const calm = createBandModel({ rows: 1024, seed: 7 });
for (let i = 0; i < 600; i++) calm.step(1 / 60, { glitch: 0, drift: 0.5 });
ok(calm.counts.changes === 0 && treated(calm) === 0, 'NEGATIVE CONTROL: glitch 0 leaves the picture clean');
for (let i = 0; i < 6000; i++) m.step(1 / 60, { glitch: 0, drift: 0.5 });
ok(treated(m) < 3, `turned down to 0, the cells drift back to the picture (${treated(m)} left)`);
m.push(0.5, 0.5, 0.2);
ok(m.counts.pushes === 1, 'a push moves the cell under the hand');
m.scramble(1);
ok(treated(m) > 20, 'scramble cuts a busy collage');
const a = createBandModel({ seed: 3 }), b = createBandModel({ seed: 3 });
for (let i = 0; i < 120; i++) { a.step(1 / 60, { glitch: 0.7 }); b.step(1 / 60, { glitch: 0.7 }); }
ok(a.tables().join() === b.tables().join(), 'the same seed gives the same collage');
console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
