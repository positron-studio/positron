// demo/shell/glow-engine.mjs: Glow's sound logic with no DOM, no Web Audio and no WebGL, so the page and node on the
// board run the same engine (plans/plan-glow-pi.md section 3). Keys arrive as gestures, the pitch wheel throws, the mod
// wheel pulses; everything said to the synth leaves through send(...osc), and the node lines through onLabel.
import { createGestures } from './gestures.mjs';
import { airOf, roomOf, ECHO_ID, SPACE_ID } from './layer-programs.mjs';

// each layer pulses at its own slow rate, a ratio of one base, so they drift in and out of phase with no shared beat
export const POLY = [1, 4 / 3, 3 / 2, 5 / 3, 7 / 4, 5 / 4, 9 / 8, 7 / 5];
// Half of every throw is the same (the echoes close dark down and open bright up, octaves join every layer), the other
// half is new on every push: up two of these, down three
export const EXTRAS = { up: ['shim', 'noise', 'trem'], down: ['sag', 'sub', 'smear', 'drop'] };
export const NAMES = { noise: 'air', shim: 'shimmer', trem: 'flutter', sag: 'dark', sub: 'sub', smear: 'smear', drop: 'stutter' };
const SCALE = { noise: 0.6 };
export const ECHO_S = 4.3, ECHO = 60, ROOM = 45;
// the mod wheel's kind is known when it stops (no change for MOVE_GAP ms); a spring wheel flipped out and back inside
// FLIP_MS is a stab, let go so it snaps home inside SNAP_MS a spill; a steady move eases at RISE_MS up and FALL_MS down
const MOVE_GAP = 150, FLIP_MS = 300, SNAP_MS = 120, RISE_MS = 600, FALL_MS = 300;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

/**
 * @param {{ send: (...osc: any[]) => void, now?: () => number, harmony: { at: (t: number) => { name: string, classes: number[] } },
 *   onLabel?: (node: string, text: string) => void, random?: () => number, live?: () => boolean, mod?: number,
 *   timers?: { setInterval: Function, clearInterval: Function, setTimeout: Function, clearTimeout: Function } }} o
 *   live: whether a synth is listening (notes before it are dropped); timers: injectable so a test runs on a fake clock
 */
export function createGlowEngine({ send, now = () => performance.now(), harmony, onLabel = () => {}, random = Math.random,
  live = () => true, mod = 30, timers = globalThis }) {
  const T = timers;
  const knob = { mod };
  let polyAt = 0;
  // slow over most of the wheel: a breath every ten seconds at 0, one every two seconds halfway, 4.3 a second at three
  // quarters (depth 0.75), to blips eight times a second at the top
  const m75 = () => Math.min(1, knob.mod / 75);
  const pulseNow = () => (knob.mod <= 75 ? 0.75 * m75() ** 2 : knob.mod / 100);
  const baseHz = () => (knob.mod <= 75 ? 0.1 * 43 ** (m75() ** 2) : 4.3 * (8 / 4.3) ** ((knob.mod - 75) / 25));
  let wheel = 0, subId = null, extras = [];
  const stage = (a, k) => Math.min(1, Math.max(0, a * 3 - k));   // 0 to 1 over the k-th third of the travel
  const pick = (dir) => [...EXTRAS[dir]].sort(() => random() - 0.5).slice(0, dir === 'up' ? 2 : 3);
  // two extras join over the second and last thirds; three start earlier and overlap
  const amountOf = (name) => { const i = extras.indexOf(name); return i < 0 ? 0 : stage(Math.abs(wheel), extras.length === 2 ? i + 1 : 0.5 + i * 0.8) * (SCALE[name] ?? 1); };
  const voices = new Map();   // note -> [{ id, ringK, ratio, amp, f }]
  const each = (fn) => { for (const list of voices.values()) for (const v of list) fn(v); };
  // air does not follow the wheel: a bright throw lays noise into a store (at most 0.6), the layers ease towards it over
  // about 2 s, and the store drains over about 20 s
  let airBank = 0, airNow = 0, airAt = now();
  const airTimer = T.setInterval(() => {
    const t = now(), dt = (t - airAt) / 1000; airAt = t;
    airBank = Math.min(0.6, airBank * Math.exp(-dt / 20) + amountOf('noise') * dt * 0.25);
    const next = airNow + (airBank - airNow) * (1 - Math.exp(-dt / 2));
    if (Math.abs(next - airNow) > 0.004) each((x) => send('/n_set', x.id, 'noise', next));
    airNow = next;
  }, 100);
  const throwArgs = () => ['shim', 'hop', 'trem', 'sag', 'smear', 'drop', 'fold'].flatMap((k) => [k, amountOf(k)]);
  // the octave layers added to every voice: the first third of the travel brings one octave, the second the next
  const octaves = () => { const a = Math.abs(wheel), up = wheel > 0; return ['up1', up ? stage(a, 0) : 0, 'up2', up ? stage(a, 1) : 0, 'dn1', up ? 0 : stage(a, 0), 'dn2', up ? 0 : stage(a, 1)]; };

  let nextId = 3000;
  function voice(note, f, amp, att, pan, ringK = 1) {
    const id = nextId++, ratio = POLY[polyAt++ % POLY.length];
    send('/s_new', 'lsine', id, 0, 0, 'freq', f, 'amp', amp, 'att', att, 'pan', pan, 'air', airOf(f),
      'pulse', pulseNow(), 'prate', baseHz() * ratio * throwMul(), 'pphase', random(), 'noise', airNow, ...octaves(), ...throwArgs());
    if (rush.from !== 1) sendPulse();
    (voices.get(note) || voices.set(note, []).get(note)).push({ id, ringK, ratio, amp, f });
  }

  // The mod wheel stays where it is left, and how it got there matters too. A slow move sets the pulse. A medium sweep
  // (a fifth of a second to under a second) surges: the pulses race at up to twice their rate and glide back over 2.5 s.
  // A quick flick of a third or more of the travel is a flurry: every layer pulses fully and fast, settling over 1.2 s
  let rush = { mul: 1, depth: 0, at: 0, tau: 1, from: 1, fromDepth: 0 }, rushTimer = 0, move = null, moveTimer = 0;
  // the throw moves the pulse: bright speeds it up to two and a half times, dark slows it to half
  const throwMul = () => (wheel > 0 ? 1 + 1.5 * Math.abs(wheel) : 1 - 0.5 * Math.abs(wheel));
  const sendPulse = () => {
    const k = Math.exp(-(now() - rush.at) / rush.tau);
    const mul = (1 + (rush.from - 1) * k) * throwMul(), depth = Math.max(pulseNow(), rush.fromDepth * k);
    each((x) => send('/n_set', x.id, 'pulse', depth, 'prate', baseHz() * x.ratio * mul));
    if (subId) send('/n_set', subId, 'pulse', depth, 'prate', baseHz() * 0.5 * mul);
    send('/n_set', ECHO_ID, 'pulse', Math.max(0, depth - 0.6) * 2, 'prate', baseHz() * 0.5 * mul);
    return k;
  };
  const modSays = (v, kind) => (v ? `${v} %, ${v <= 75 ? 'slow' : 'fast'} pulse` : 'still') + (kind ? `, ${kind}` : '');
  function surge(kind) {
    rush = kind === 'flurry' ? { at: now(), tau: 900, from: 2.5, fromDepth: 0.8 } : { at: now(), tau: 1500, from: 1.5, fromDepth: 0 };
    onLabel('mod', modSays(knob.mod, kind));
    T.clearInterval(rushTimer);
    rushTimer = T.setInterval(() => { if (sendPulse() < 0.02) { T.clearInterval(rushTimer); rush = { at: 0, tau: 1, from: 1, fromDepth: 0 }; sendPulse(); onLabel('mod', modSays(knob.mod)); } }, 40);
  }
  /** The mod wheel, 0 to 100. */
  function setPulse(v) {
    const t = now();
    if (!move) move = { at: t, from: knob.mod };
    knob.mod = v;
    sendPulse();
    if (!rushTimer || rush.from === 1) onLabel('mod', modSays(v));
    T.clearTimeout(moveTimer);
    moveTimer = T.setTimeout(() => {
      const took = now() - move.at - MOVE_GAP, by = Math.abs(knob.mod - move.from);
      move = null;
      if (took < 200 && by >= 33) surge('flurry');
      else if (took < 900 && by >= 15) surge('surge');
    }, MOVE_GAP);
  }

  /** The throw at a wheel value: what every layer, the echoes and the sub are set to. */
  function applyThrow(v) {
    const a = Math.abs(v);
    wheel = v;
    const args = throwArgs();
    const oct = octaves();
    each((x) => send('/n_set', x.id, ...args, ...oct));
    sendPulse();
    // the echoes take the throw in both directions, open and bright up, closed and dark down
    send('/n_set', ECHO_ID, 'feedback', (v >= 0 ? 1.8 : 2.6) * stage(a, 0), 'tone', v >= 0 ? 3000 + 7000 * a : 3000 * (1 - 0.94 * a));
    if (amountOf('sub') > 0) {
      // two octaves under the chord's root, as loud as its stage of the throw
      if (!subId) { subId = nextId++; const root = 36 + harmony.at(now()).classes[0]; send('/s_new', 'lsine', subId, 0, 0, 'freq', hz(root - 12), 'amp', 0, 'att', 0.05, 'noise', 0.15, 'air', airOf(hz(root - 12))); }
      send('/n_set', subId, 'amp', 0.3 * amountOf('sub'));
    } else if (subId) { send('/n_set', subId, 'rel', 3, 'gate', 0); subId = null; }
    onLabel('pitch', a < 0.04 ? 'in the middle' : `${v > 0 ? 'up' : 'down'} ${Math.round(a * 100)} %, octaves ${v > 0 ? 'above' : 'below'}${extras.length ? `, ${extras.map((x) => NAMES[x]).join(' ')}` : ''}${tail ? `, ${tail.kind}` : ''}`);
  }
  let raw = 0, pushAt = 0, highAt = 0, peak = 0, tail = null, tailTimer = 0;
  let eased = 0, target = 0, easeTimer = 0, easeAt = 0;
  function easeTo(v) {
    target = v;
    if (easeTimer) return;
    easeAt = now();
    easeTimer = T.setInterval(() => {
      const t = now(), dt = t - easeAt; easeAt = t;
      const tau = Math.abs(target) > Math.abs(eased) ? RISE_MS : FALL_MS;
      eased += (target - eased) * (1 - Math.exp(-dt / tau));
      if (Math.abs(target - eased) < 0.005) { eased = target; T.clearInterval(easeTimer); easeTimer = 0; }
      if (!tail) applyThrow(eased);
    }, 30);
  }
  function startTail(kind, from, tau) {
    T.clearInterval(easeTimer); easeTimer = 0; eased = target = 0;
    tail = { kind, from, at: now(), tau };
    T.clearInterval(tailTimer);
    tailTimer = T.setInterval(() => {
      const g = tail.from * Math.exp(-(now() - tail.at) / tail.tau);
      if (Math.abs(raw) > Math.abs(g) || Math.abs(g) < 0.03) { T.clearInterval(tailTimer); tail = null; if (Math.abs(raw) < 0.04) { extras = []; applyThrow(0); } return; }
      applyThrow(g);
    }, 30);
  }
  /** The pitch wheel, -1 to 1: followed when moved steadily, a stab when flipped, a spill when let go. */
  function setWheel(v) {
    const t = now(), a = Math.abs(v), was = Math.abs(raw);
    raw = v;
    if (was < 0.12 && a >= 0.12) {
      // a new push: this throw's extras, unless a tail of the same side is still sounding
      if (!tail || Math.sign(tail.from) !== Math.sign(v)) extras = pick(v > 0 ? 'up' : 'down');
      pushAt = t; peak = 0; T.clearInterval(tailTimer); tail = null;
    }
    if (a > peak) peak = a;
    if (a > 0.3) highAt = t;
    if (a < 0.05 && was >= 0.05 && peak >= 0.12) {
      const d = wheel >= 0 ? 1 : -1;
      if (t - pushAt < FLIP_MS) return startTail('stab', d * 1, 500);
      if (t - highAt < SNAP_MS) return startTail('spill', d * peak, 1100);
    }
    if (tail && Math.abs(v) <= Math.abs(tail.from * Math.exp(-(t - tail.at) / tail.tau))) return;   // the tail is louder
    if (a < 0.04 && Math.abs(eased) < 0.04) extras = [];
    easeTo(v);
  }

  // what each gesture does to the synths
  const gestures = createGestures((e) => {
    if (!live()) return;
    const f = hz(e.note), list = voices.get(e.note) || [];
    if (e.type === 'start') { voices.set(e.note, []); voice(e.note, f, 0.04 + 0.14 * e.vel / 127, 0.005, 0); }
    // pressed again: the note lifts (about 3 dB), then same-pitch copies fade in over 0.8 s, then chord tones over 2.5 s
    else if (e.type === 'lift') for (const v of list) { v.amp = Math.min(0.3, v.amp * 1.4); send('/n_set', v.id, 'gate', 1, 'amp', v.amp); }
    else if (e.type === 'layer') {
      for (const v of list) send('/n_set', v.id, 'gate', 1);
      voice(e.note, f * e.ratio, (0.03 + 0.1 * e.vel / 127), Math.abs(e.ratio - 1) < 0.01 ? 0.8 : 2.5, e.k % 2 ? 0.45 : -0.45, 1 + 0.3 * e.k);
    } else if (e.type === 'hold') for (const v of list) send('/n_set', v.id, 'gate', 1);
    else if (e.type === 'sink') voice(e.note, f / 2 ** e.depth, 0.12, 3, 0, 1.2);
    // each layer lets go at its own rate, so a chord thins out unevenly
    else if (e.type === 'release') for (const v of list) send('/n_set', v.id, 'rel', e.ring * v.ringK, 'gate', 0);
  });

  return {
    knob,
    /** The echoes and the room as Glow sets them, once, after the synth boots. */
    init() {
      const r = roomOf(ROOM);
      send('/n_set', ECHO_ID, 'time', ECHO_S, 'decay', 2 + 0.38 * ECHO, 'feedback', 0);
      send('/n_set', SPACE_ID, 'mix', r.mix, 'room', r.room);
    },
    noteOn: (note, vel, t = now()) => gestures.noteOn(note, vel, t),
    noteOff: (note, t = now()) => gestures.noteOff(note, t),
    bend: setWheel,
    mod: setPulse,
    /** The gestures' clock; the caller ticks it about every 50 ms. */
    tick: (t = now()) => gestures.tick(t),
    /** Every layer let go over 1.5 s. */
    releaseAll() { each((v) => send('/n_set', v.id, 'rel', 1.5, 'gate', 0)); },
    /** The harmony node's line, the chord sounding now. */
    labelChord(t = now()) { onLabel('harmony', `chord ${harmony.at(t).name}`); },
    octaves,
    /** The throw as it is now, -1 to 1, for a picture that follows it every frame. */
    wheelNow: () => wheel,
    state: () => ({ mod: knob.mod, wheel, air: airNow, extras: extras.map((x) => NAMES[x]), tail: tail?.kind ?? null, rush: rush.from,
      voices: [...voices.values()].reduce((a, l) => a + l.length, 0), gestures: gestures.state() }),
    destroy() { for (const id of [airTimer, rushTimer, easeTimer, tailTimer]) T.clearInterval(id); T.clearTimeout(moveTimer); },
  };
}
