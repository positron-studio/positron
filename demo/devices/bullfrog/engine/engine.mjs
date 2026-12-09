// demo/devices/bullfrog/engine/engine.mjs: the description and a patch turned into scsynth messages. A cable is one
// n_set of the input's bus control, never a recompile (plans/plan-panel-abstraction.md §6.1). Pure: every method
// returns the OSC messages it made and hands each to `send`, so the tab, node and a test drive it the same way.

import { BULLFROG, partsOf, jacksOf } from '../bullfrog.mjs';
import { compile } from '../../../shell/sclang-lite.mjs';
import { mapSpec, unmapSpec } from '../../../shell/param-knobs.mjs';
import { PROGRAMS, ORDER, OWNER, BACK_OWNER } from './sections.mjs';

/** Engine buses that are neither a jack nor a signal of the description. */
export const EXTRA_BUSES = ['silent', 'gatesum'];
/** Parts the description places in one section and the engine runs in another. */
const PART_OWNER = { manual: 'bf_midi', ...BACK_OWNER };
/** MIDI state controls on bf_midi, not in the description (p.74: note, gate, pitch wheel, mod wheel). */
export const MIDI_CONTROLS = ['note', 'gate', 'bend', 'wheel'];
/** GUESS: pitch wheel range in semitones (plans/plan-bullfrog-sound.md block V). */
export const BEND_RANGE = 2;

/**
 * Where the knobs rest before anything is turned. Not in the description, which has no defaults; GUESS, chosen so
 * that a key press is heard once MIX OUT reaches the VCA (manual p.38 patch 1).
 */
export const INIT = {
  tune: 261.63, shape: 0.5, shapecv: 0, fmamt: 0, cutoff: 1, cv1lvl: 0, reso: 0,
  sinelvl: 0.7, pulselvl: 0, noiselvl: 0, vcaoffset: 0, vcacv1lvl: 0, drywet: 0, time: 150, feedback: 0,
  attack1: 0.1, release1: 0.3, attack2: 0.1, release2: 0.3, rate: 0.5, volume: 0.7,
};

/** Which SynthDef runs a part. */
export function ownerOf(part) {
  return PART_OWNER[part.id] ?? OWNER[part.section];
}

/**
 * A private audio bus for every signal, every out jack and the engine's own two, from `base` up. In the tab with two
 * outputs and two inputs the first free bus is 4; the Pi's page range is in rig/board/scollide.mjs.
 */
export function busMap(desc = BULLFROG, { base = 16 } = {}) {
  const names = [...EXTRA_BUSES, ...desc.signals.map((s) => s.id),
    ...[...jacksOf(desc).values()].filter((j) => j.dir === 'out').map((j) => j.id)];
  return Object.fromEntries(names.map((n, i) => [n, base + i]));
}

/** The bus an input reads with nothing plugged: its normal, a sum for a list, `silent` for null (not stated). */
export function normalBus(jack, b) {
  const n = jack.normal;
  if (n == null) return b.silent;
  if (Array.isArray(n)) {
    // bf_midi writes this one sum; another list would need its own summing stage.
    if ([...n].sort().join() !== 'gatein,manualgate,midigate') throw new Error(`${jack.id}: no stage sums ${n.join(' + ')}`);
    return b.gatesum;
  }
  if (!(n in b)) throw new Error(`${jack.id}: its normal ${n} has no bus`);
  return b[n];
}

/** Program text per SynthDef, the buses baked in as defaults. */
export function programs(b) {
  return ORDER.map((name) => ({ name, text: PROGRAMS[name](b) }));
}

/** Every program compiled; throws on the first that does not, with its line and column. */
export function compileAll(b, { compileFn = compile } = {}) {
  return programs(b).map(({ name, text }) => {
    const r = compileFn(text, { name, outs: true });
    if (!r.ok) throw new Error(`${name}: ${r.message}`);
    return { name, text, bytes: r.bytes, controls: r.controls, kinds: r.kinds, wires: r.wires };
  });
}

/**
 * The page's address read into a patch: `#patch=mixout-vcfin,vcfout-vcain&knobs=cutoff:0.5,reso:0.6&switches=loop1:LOOP`.
 * Knob values in the address are 0 to 1 of travel (plan-panel-abstraction §2.4) and come back in spec units.
 */
export function parseAddress(hash, desc = BULLFROG) {
  const parts = partsOf(desc);
  const field = (k) => new RegExp(`[#&]${k}=([^&]*)`).exec(hash ?? '')?.[1] ?? '';
  const cables = field('patch').split(',').filter(Boolean).map((c) => { const [from, to] = c.split('-'); return { from, to }; });
  const knobs = {};
  for (const kv of field('knobs').split(',').filter(Boolean)) {
    const [id, n] = kv.split(':');
    const p = parts.get(id);
    if (p?.is === 'knob' && Number.isFinite(Number(n))) knobs[id] = mapSpec(Number(n), p.spec);
  }
  const switches = {};
  for (const kv of field('switches').split(',').filter(Boolean)) {
    const [id, s] = kv.split(':');
    if (parts.get(id)?.states?.includes(s)) switches[id] = s;
  }
  return { cables, knobs, switches };
}

/** The other way: a patch to the address, knobs as 0 to 1 of travel to four places (three lose 3 Hz on TUNE). */
export function toAddress({ cables = [], knobs = {}, switches = {} }, desc = BULLFROG) {
  const parts = partsOf(desc);
  const out = [];
  if (cables.length) out.push(`patch=${cables.map((c) => `${c.from}-${c.to}`).join(',')}`);
  const k = Object.entries(knobs).map(([id, v]) => `${id}:${+unmapSpec(v, parts.get(id).spec).toFixed(4)}`);
  if (k.length) out.push(`knobs=${k.join(',')}`);
  const s = Object.entries(switches).map(([id, v]) => `${id}:${v}`);
  if (s.length) out.push(`switches=${s.join(',')}`);
  return out.length ? `#${out.join('&')}` : '';
}

/**
 * The engine for one Bullfrog. `send(address, ...args)` is scsynth's: `sc.send` in the tab, `bootWasm().send` in
 * node. Node ids are `group + 1` up, in ORDER; every synth is added to the group's tail, so writers run first.
 */
export function createBullfrogEngine({ send = () => {}, desc = BULLFROG, base = 16, group = 1900, speaker = 0, compileFn = compile } = {}) {
  const parts = partsOf(desc);
  const jacks = jacksOf(desc);
  const b = busMap(desc, { base });
  const defs = compileAll(b, { compileFn });
  const node = Object.fromEntries(ORDER.map((name, i) => [name, group + 1 + i]));
  const signals = new Set(desc.signals.map((s) => s.id));
  const state = { knobs: { ...INIT }, switches: {}, cables: new Map(), held: new Set(), bend: 0, wheel: 0, manual: 0 };
  for (const p of parts.values()) if (p.is === 'switch') state.switches[p.id] = p.states[p.states.length - 1];

  const out = (msgs) => { for (const m of msgs) send(...m); return msgs; };
  const switchValue = (id) => (state.switches[id] === parts.get(id).states[0] ? 1 : 0);
  const midiValue = (k) => ({
    note: state.held.size ? Math.max(...state.held) : (state.lastNote ?? 60),
    gate: state.held.size ? 1 : 0, bend: state.bend * BEND_RANGE, wheel: state.wheel, manual: state.manual,
  })[k];

  /** The value a control should hold now, by its name, which is an id of the description or one of the engine's. */
  function valueOf(name) {
    const p = parts.get(name);
    if (p?.is === 'knob') return state.knobs[name] ?? p.spec.min;
    if (p?.is === 'switch') return switchValue(name);
    if (p?.is === 'button') return state.manual;
    if (p?.is === 'jack' && p.dir === 'in') {
      const from = state.cables.get(name);
      return from ? b[from] : normalBus(p, b);
    }
    if (p?.is === 'jack' && p.dir === 'out') return b[name];
    if (signals.has(name) || EXTRA_BUSES.includes(name)) return b[name];
    if (name === 'speaker') return speaker;
    if (MIDI_CONTROLS.includes(name)) return midiValue(name);
    throw new Error(`no value for control ${name}`);
  }
  const ownerOfControl = (name) => {
    const p = parts.get(name);
    if (p) return ownerOf(p);
    return defs.find((d) => d.controls.some((c) => c.name === name))?.name;
  };
  const set = (name, v) => [['/n_set', node[ownerOfControl(name)], name, v]];

  const api = {
    buses: b, defs, node, state,
    /** `/d_recv` for every definition. In the tab wait for each `/done /d_recv` before `start`. */
    load: () => out(defs.map((d) => ['/d_recv', d.bytes])),
    /** The group and every section's synth with every control set from the patch: knobs, switches, cables, normals. */
    start(patch = {}) {
      Object.assign(state.knobs, patch.knobs ?? {});
      Object.assign(state.switches, patch.switches ?? {});
      state.cables.clear();
      for (const c of patch.cables ?? []) api.check(c), state.cables.set(c.to, c.from);
      return out([['/g_new', group, 1, 0], ...defs.map((d) => ['/s_new', d.name, node[d.name], 1, group,
        ...d.controls.flatMap((c) => [c.name, valueOf(c.name)])])]);
    },
    /**
     * Another patch on the running voice: every cable, knob and switch it names, every input it does not name back on
     * its normal, knobs it does not name back to INIT. One n_set per node, no /s_new, no /d_recv.
     */
    apply(patch = {}) {
      for (const c of patch.cables ?? []) api.check(c);
      state.knobs = { ...INIT, ...(patch.knobs ?? {}) };
      for (const p of parts.values()) if (p.is === 'switch') state.switches[p.id] = patch.switches?.[p.id] ?? p.states[p.states.length - 1];
      state.cables = new Map((patch.cables ?? []).map((c) => [c.to, c.from]));
      return out(defs.map((d) => ['/n_set', node[d.name], ...d.controls
        .filter((c) => { const p = parts.get(c.name); return p && (p.is === 'knob' || p.is === 'switch' || (p.is === 'jack' && p.dir === 'in')); })
        .flatMap((c) => [c.name, valueOf(c.name)])]).filter((m) => m.length > 2));
    },
    /** A cable is legal when it goes from an out jack to an in jack; an input holds one plug (bay's rule). */
    check({ from, to }) {
      if (jacks.get(from)?.dir !== 'out') throw new Error(`${from} is not an output jack`);
      if (jacks.get(to)?.dir !== 'in') throw new Error(`${to} is not an input jack`);
    },
    plug(from, to) { api.check({ from, to }); state.cables.set(to, from); return out(set(to, b[from])); },
    unplug(to) { state.cables.delete(to); return out(set(to, valueOf(to))); },
    knob(id, v) { state.knobs[id] = v; return out(set(id, v)); },
    switch(id, s) { state.switches[id] = s; return out(set(id, switchValue(id))); },
    /** One note, highest note priority (p.74); a lower note under a held higher one changes nothing (GUESS: no retrigger). */
    noteOn(n) { state.held.add(n); state.lastNote = Math.max(...state.held); return out([['/n_set', node.bf_midi, 'note', midiValue('note'), 'gate', 1]]); },
    noteOff(n) { state.held.delete(n); return out([['/n_set', node.bf_midi, 'note', midiValue('note'), 'gate', midiValue('gate')]]); },
    /** Pitch wheel -1 to 1, mod wheel 0 to 1, MANUAL GATE down or up. */
    bend(x) { state.bend = x; return out(set('bend', midiValue('bend'))); },
    wheel(x) { state.wheel = x; return out(set('wheel', x)); },
    manual(down) { state.manual = down ? 1 : 0; return out(set('manual', state.manual)); },
    stop: () => out([['/n_free', group]]),
  };
  return api;
}
