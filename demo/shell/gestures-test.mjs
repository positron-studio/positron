// node demo/shell/gestures-test.mjs: the three gestures from note times alone, no browser, no sound.
import { createGestures, LAYERS } from './gestures.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const run = (steps) => {
  const got = [], g = createGestures((e) => got.push(e));
  for (const [t, f, ...a] of steps) (f === 'tick' ? g.tick(t) : f === 'on' ? g.noteOn(a[0], a[1] ?? 100, t) : g.noteOff(a[0], t));
  return { got, g };
};
const types = (got) => got.map((e) => e.type).join(' ');

let r = run([[0, 'on', 60], [100, 'off', 60]]);
ok(types(r.got) === 'start release' && r.got[1].tap && r.got[1].ring === 0.6, 'a tap starts and rings 0.6 s');
r = run([[0, 'on', 60], [1000, 'tick'], [3000, 'tick'], [8000, 'tick'], [9000, 'off', 60]]);
ok(types(r.got) === 'start sink sink release', 'a hold sinks twice, at 2.5 s and 7 s');
ok(r.got.at(-1).ring > 0.6 && !r.got.at(-1).tap, 'a hold rings longer than a tap');
r = run([[0, 'on', 60], [100, 'off', 60], [300, 'on', 60]]);
ok(types(r.got) === 'start release lift', 'pressed again while ringing lifts the note first');
r = run([[0, 'on', 60], [100, 'off', 60], [300, 'on', 60], [400, 'off', 60], [500, 'on', 60]]);
ok(types(r.got) === 'start release lift release layer' && r.got[4].ratio === LAYERS[0], 'pressed again after the lift adds the first layer');
r = run([[0, 'on', 60], [100, 'off', 60], [2000, 'tick'], [2100, 'on', 60]]);
ok(types(r.got) === 'start release start', 'NEGATIVE CONTROL: after the ring has gone, the key starts afresh');
const many = [[0, 'on', 60]]; for (let i = 1; i <= 7; i++) many.push([i * 100, 'off', 60], [i * 100 + 50, 'on', 60]);
r = run(many);
ok(r.got.filter((e) => e.type === 'lift').length === 1 && r.got.filter((e) => e.type === 'layer').length === LAYERS.length && r.got.at(-1).type === 'hold', 'one lift, a layer a press up to the list, then a press only holds');
r = run([[0, 'on', 60], [0, 'on', 64], [100, 'off', 60], [3000, 'tick'], [3100, 'off', 64]]);
ok(types(r.got) === 'start start release sink release', 'two keys keep their own gestures');

r = run([[0, 'on', 48], [8000, 'tick'], [8000, 'off', 48], [8300, 'on', 48], [8400, 'off', 48]]);
ok(r.got.at(-1).type === 'release' && !r.got.at(-1).tap && r.got.at(-1).ring > 4, 'a quick press on a deep note adds a layer and keeps the long ring');

console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
