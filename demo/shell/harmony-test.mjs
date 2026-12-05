// node demo/shell/harmony-test.mjs: keys snap to the chord, the chord moves on, no browser.
import { createHarmony, POOL } from './harmony.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const h = createHarmony({ every: 20, seed: 3 });
ok(h.at(0).name === 'Am9', 'the first chord is the first of the first progression');
const am = new Set(h.at(0).classes);
ok([...Array(37)].every((_, i) => am.has((h.snap(36 + i, 0) % 12 + 12) % 12)), 'every key of three octaves lands on a tone of the chord');
ok([...Array(37)].every((_, i) => Math.abs(h.snap(36 + i, 0) - (36 + i)) <= 2), 'a key stays within two semitones of itself');
ok(h.snap(57, 0) === 57, 'a key that is already a chord tone (A3 on Am9) is left alone');
ok(h.at(20000).name === 'Fmaj7' && h.at(60000).name === 'Em7', 'the chord moves every 20 s through the progression');
const fifth = h.at(80000).name;
ok(!POOL[0].some(([nm]) => nm === fifth) || fifth !== 'Am9', 'after a progression another one is picked');
const g = createHarmony({ every: 20, seed: 3 });
g.at(0); ok(g.at(80000).name === fifth, 'the same seed picks the same next progression');
console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
