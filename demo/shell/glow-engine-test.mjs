// node demo/shell/glow-engine-test.mjs: Glow's engine on a fake clock with a fake send and a seeded random, no browser.
// 6 of these are NEGATIVE CONTROLS: a dropped note, a slow wheel that must not surge, two seeds that must differ, a held
// push that must not stab or spill, a pull back that must leave no octave on, a destroyed engine that must stay quiet.
import { createGlowEngine, EXTRAS, NAMES } from './glow-engine.mjs';
import { createHarmony } from './harmony.mjs';
import { ECHO_ID, SPACE_ID } from './layer-programs.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };

function clock() {
  let t = 1000, seq = 0;
  const timers = new Map();
  const add = (fn, ms, rep) => { const id = ++seq, d = Math.max(rep ? 1 : 0, ms); timers.set(id, { id, fn, d, at: t + d, rep, seq: id }); return id; };
  return {
    now: () => t,
    timers: { setInterval: (fn, ms) => add(fn, ms, true), setTimeout: (fn, ms) => add(fn, ms, false), clearInterval: (id) => timers.delete(id), clearTimeout: (id) => timers.delete(id) },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        let b = null;
        for (const x of timers.values()) if (x.at <= end && (!b || x.at < b.at || (x.at === b.at && x.seq < b.seq))) b = x;
        if (!b) break;
        t = b.at;
        if (b.rep) { b.at += b.d; b.seq = ++seq; } else timers.delete(b.id);
        b.fn();
      }
      t = end;
    },
    pending: () => timers.size,
  };
}
const seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

function rig({ seed = 7, live = true } = {}) {
  const c = clock(), sent = [], labels = [];
  const e = createGlowEngine({ send: (...a) => sent.push(a), now: c.now, timers: c.timers, random: seeded(seed), live: () => live,
    harmony: createHarmony({ every: 20, seed: 5 }), onLabel: (node, text) => labels.push([node, text]) });
  // the page ticks the gestures every 50 ms
  c.timers.setInterval(() => e.tick(c.now()), 50);
  const run = (ms) => c.advance(ms);
  const wheel = (from, to, steps, every) => { for (let i = 1; i <= steps; i++) { e.bend(from + (to - from) * i / steps); run(every); } };
  return { c, e, sent, labels, run, wheel, news: () => sent.filter((m) => m[0] === '/s_new') };
}
const arg = (m, k) => m[m.indexOf(k) + 1];

// init: the echoes and the room
let r = rig();
r.e.init();
ok(r.sent[0][1] === ECHO_ID && arg(r.sent[0], 'time') === 4.3 && arg(r.sent[0], 'feedback') === 0, 'init sets the echoes to 4.3 s with no feedback');
ok(r.sent[1][1] === SPACE_ID && arg(r.sent[1], 'mix') > 0, 'init opens the room');

// a tap
r = rig();
r.e.noteOn(60, 100); r.run(200); r.e.noteOff(60); r.run(100);
ok(r.news().length === 1 && Math.abs(arg(r.news()[0], 'freq') - 261.6256) < 0.001 && r.news()[0][2] === 3000, 'a key starts one layer at its pitch, node 3000');
ok(r.sent.some((m) => m[0] === '/n_set' && m[1] === 3000 && arg(m, 'rel') === 0.6 && arg(m, 'gate') === 0), 'a tap lets go with a 0.6 s ring');
const pphase = arg(r.news()[0], 'pphase');

// NEGATIVE CONTROL: no synth listening, no layer
let q = rig({ live: false });
q.e.noteOn(60, 100); q.run(200); q.e.noteOff(60); q.run(100);
ok(q.news().length === 0, 'NEGATIVE CONTROL: with no synth live a key sends nothing');

// seeds
q = rig({ seed: 7 }); q.e.noteOn(60, 100); q.run(100);
ok(arg(q.news()[0], 'pphase') === pphase, 'the same seed gives the same pulse phase');
q = rig({ seed: 8 }); q.e.noteOn(60, 100); q.run(100);
ok(arg(q.news()[0], 'pphase') !== pphase, 'NEGATIVE CONTROL: another seed gives another pulse phase');

// a hold sinks an octave at 2.5 s; pressed again lifts
r = rig();
r.e.noteOn(64, 100); r.run(3000);
ok(r.news().length === 2 && Math.abs(arg(r.news()[1], 'freq') * 2 - arg(r.news()[0], 'freq')) < 1e-9, 'a hold past 2.5 s adds a layer an octave down');
r.e.noteOff(64); r.run(300); r.e.noteOn(64, 100); r.run(50);
ok(r.sent.slice(-4).some((m) => m[0] === '/n_set' && arg(m, 'gate') === 1 && arg(m, 'amp') > 0), 'pressed again while ringing lifts the note (gate 1, louder)');

// the pitch wheel, a slow push up and back
r = rig();
r.e.noteOn(67, 100); r.run(100);
r.wheel(0, 1, 20, 50); r.run(500);
let s = r.e.state();
ok(s.extras.length === 2 && s.extras.every((x) => EXTRAS.up.map((k) => NAMES[k]).includes(x)), 'a push up picks two extras from the bright list');
ok(r.e.octaves()[1] === 1 && r.e.octaves()[3] === 1, 'a full push up brings both octaves above');
const echo = r.sent.filter((m) => m[1] === ECHO_ID && m.includes('feedback')).at(-1);
ok(arg(echo, 'feedback') === 1.8 && arg(echo, 'tone') > 8000, 'the echoes open bright and feed back going up (the throw eases, 0.8 after 1.5 s)');
ok(/^up \d+ %, octaves above/.test(r.labels.filter((l) => l[0] === 'pitch').at(-1)[1]), 'the pitch line says up and octaves above');
ok(s.tail === null, 'NEGATIVE CONTROL: a slow push held out is neither a stab nor a spill');
r.wheel(1, 0, 20, 50); r.run(1500);
s = r.e.state();
ok(s.wheel === 0 && r.e.octaves().every((x) => typeof x === 'string' || x === 0) && r.labels.filter((l) => l[0] === 'pitch').at(-1)[1] === 'in the middle', 'NEGATIVE CONTROL: brought home slowly, no octave is left on and the line says in the middle');

// a flick is a stab, a let go is a spill
r = rig();
r.e.noteOn(67, 100); r.run(100);
for (const v of [0.5, 1, 0.5, 0]) { r.e.bend(v); r.run(30); }
ok(r.e.state().tail === 'stab', 'out and back inside 300 ms is a stab');
r.run(3000);
ok(r.e.state().tail === null, 'the stab dies away by itself');
r.wheel(0, 0.8, 8, 40); r.run(400); r.e.bend(0.8); r.run(30); r.e.bend(0); r.run(30);
ok(r.e.state().tail === 'spill', 'held out and let go is a spill');

// a push down picks three dark extras; with sub among them a sub sounds two octaves under the root
let subSeen = false, tried = 0;
for (let seed = 1; seed < 40 && !subSeen; seed++) {
  r = rig({ seed }); tried++;
  r.e.noteOn(67, 100); r.run(100);
  r.wheel(0, -0.7, 10, 50); r.run(1500);
  const ex = r.e.state().extras;
  if (seed === 1) ok(ex.length === 3 && ex.every((x) => EXTRAS.down.map((k) => NAMES[k]).includes(x)), 'a push down picks three extras from the dark list');
  if (ex.includes('sub')) { subSeen = true; ok(r.news().some((m) => m[2] >= 3001 && arg(m, 'freq') === 55), 'the sub sounds at 55 Hz, A1, under the Am9 root'); }
}
ok(subSeen, `a sub turns up within ${tried} seeds`);

// the mod wheel: slow, a surge, a flurry
r = rig();
r.e.noteOn(60, 100); r.run(100);
for (let v = 31; v <= 60; v++) { r.e.mod(v); r.run(70); }
r.run(300);
ok(r.e.state().rush === 1, 'NEGATIVE CONTROL: a slow move over two seconds does not surge');
ok(r.labels.filter((l) => l[0] === 'mod').at(-1)[1] === '60 %, slow pulse', 'the mod line says the slow pulse');
for (let v = 64; v <= 80; v += 4) { r.e.mod(v); r.run(50); }
r.run(150);
ok(r.e.state().rush === 1.5, 'a medium sweep surges');
r.run(6500);
ok(r.e.state().rush === 1 && r.labels.filter((l) => l[0] === 'mod').at(-1)[1] === '80 %, fast pulse', 'the surge settles over about 6 s and the line drops its kind');
r.e.mod(50); r.run(50); r.e.mod(20); r.run(200);
ok(r.e.state().rush === 2.5 && r.labels.some((l) => l[1].endsWith('flurry')), 'a quick flick is a flurry');

// release and destroy
r = rig();
r.e.noteOn(60, 100); r.e.noteOn(64, 100); r.run(100);
r.e.releaseAll();
ok(r.sent.filter((m) => arg(m, 'rel') === 1.5).length === 2, 'release lets every layer go over 1.5 s');
r.e.noteOff(60); r.e.noteOff(64); r.e.bend(0.5); r.run(100);
r.e.destroy();
const before = r.sent.length;
r.run(2000);
ok(r.sent.length === before, 'NEGATIVE CONTROL: a destroyed engine says nothing more');

console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
