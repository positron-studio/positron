// node demo/shell/slow-signals-test.mjs: the slow LFO and the random walk stay in range, move slowly, and repeat by seed.
import { createLfo, createWalk, span } from './slow-signals.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const times = [...Array(3001)].map((_, i) => i * 200);   // ten minutes, every 200 ms

const lfo = createLfo({ period: 40 });
ok(Math.abs(lfo.at(0)) < 1e-9, 'the LFO starts at the bottom');
ok(Math.abs(lfo.at(20000) - 1) < 1e-9, 'and is at the top half a period later');
ok(Math.abs(lfo.at(40000) - lfo.at(0)) < 1e-9 && Math.abs(lfo.at(53000) - lfo.at(13000)) < 1e-9, 'one period is 40 s');
ok(times.every((t) => lfo.at(t) >= 0 && lfo.at(t) <= 1), 'the LFO stays between 0 and 1');
ok(Math.abs(createLfo({ period: 40, phase: 0 }).at(0) - 0.5) < 1e-9, 'phase moves the start');

const w = createWalk({ seed: 7 }), vals = times.map((t) => w.at(t));
ok(vals.every((v) => v >= 0 && v <= 1), 'the walk stays between 0 and 1');
ok(Math.max(...vals.slice(1).map((v, i) => Math.abs(v - vals[i]))) < 0.03, 'it never jumps: under 0.03 in 200 ms');
ok(Math.max(...vals) - Math.min(...vals) > 0.5, 'in ten minutes it wanders over more than half its range');
ok(Math.abs(w.at(2000) - w.at(2000)) === 0 && w.at(0) === 0.5, 'it starts where it was told, and answers a time the same twice');
const again = createWalk({ seed: 7 });
ok(again.at(300000) === w.at(300000) && again.at(1000) === w.at(1000), 'the same seed walks the same path, asked in any order');
ok(createWalk({ seed: 8 }).at(60000) !== w.at(60000), 'NEGATIVE CONTROL: another seed walks another path');
const still = createWalk({ seed: 7, step: 0 });
ok(times.every((t) => still.at(t) === 0.5), 'NEGATIVE CONTROL: a walk with no step stays put');
ok(span(0, 3, 5) === 3 && span(1, 3, 5) === 5 && span(0.5, 3, 5) === 4, 'span puts 0 to 1 onto a range');

console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
