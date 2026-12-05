// node demo/shell/band-model-test.mjs: bands cut, jump, settle and push, no browser.
import { createBandModel, MODES } from './band-model.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const m = createBandModel({ rows: 1024, seed: 7 });
const cover = m.bands.reduce((a, b) => a + b.h, 0);
ok(cover === 1024 && m.bands.every((b) => b.h >= 2 && b.h <= 0.08 * 1024 + 1), 'bands cover every row, 1 to 8 %% of the height each'.replace('%%', '%'));
ok(m.bands.every((b) => b.dx === 0 && !b.live), 'a fresh cut is clean');
for (let i = 0; i < 600; i++) m.step(1 / 60, { glitch: 0.8, drift: 0.5 });
ok(m.counts.jumps > 5 && m.bands.some((b) => b.live), 'glitch moves bands: some jumped in 10 s');
const t = m.tables();
ok(t.dx.some((v) => v !== 0) && t.md.every((v) => v >= 0 && v <= 3), 'the tables carry offsets and modes 0 to 3');
const calm = createBandModel({ rows: 1024, seed: 7 });
for (let i = 0; i < 600; i++) calm.step(1 / 60, { glitch: 0, drift: 0.5 });
ok(calm.counts.jumps === 0 && calm.bands.every((b) => !b.live), 'NEGATIVE CONTROL: glitch 0 leaves the picture clean');
for (let i = 0; i < 300; i++) m.step(1 / 60, { glitch: 0, drift: 0.5 });
ok(m.bands.filter((b) => b.live).length === 0, 'turned down to 0, the moved bands settle home');
m.push(0.5, 0.2);
const mid = m.bands.find((b) => 512 >= b.y0 && 512 < b.y0 + b.h);
ok(mid.dx === 0.2 && mid.live, 'a push moves the band under the hand');
m.scramble(1);
ok(m.bands.filter((b) => b.live).length > 3, 'scramble cuts again and throws a few');
const a = createBandModel({ seed: 3 }), b = createBandModel({ seed: 3 });
for (let i = 0; i < 120; i++) { a.step(1 / 60, { glitch: 0.7 }); b.step(1 / 60, { glitch: 0.7 }); }
ok(a.tables().dx.join() === b.tables().dx.join(), 'the same seed gives the same bands');
console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
