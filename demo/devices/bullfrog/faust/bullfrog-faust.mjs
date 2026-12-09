// demo/devices/bullfrog/faust/bullfrog-faust.mjs: the Bullfrog as one Faust program (bullfrog.dsp), driven by
// parameters. The same API and address as ../engine/engine.mjs; a cable sets the input's control to the index of
// the source it reads, so it is one parameter change and never a recompile. Browser code: no node imports.

import { BULLFROG, partsOf, jacksOf } from '../bullfrog.mjs';
import { busMap, normalBus, parseAddress, toAddress, INIT, BEND_RANGE, MIDI_CONTROLS } from '../engine/engine.mjs';
import { GUESSES as SC_GUESSES } from '../engine/sections.mjs';
import { faustCompile, faustNode, factoryFromParts } from '../../../shell/faust.mjs';

export { parseAddress, toAddress, INIT, BEND_RANGE };

/** The network inputs, voltages from voltergeist (an RX module's CV 1 to 8): the program's eight audio inputs, a source any input jack may read. */
export const NET = ['net1', 'net2', 'net3', 'net4', 'net5', 'net6', 'net7', 'net8'];

/** Source index per name: busMap from 0, the order bullfrog.dsp's `core` takes them in, then NET after them. */
const FED = busMap(BULLFROG, { base: 0 });
export const SOURCES = { ...FED, ...Object.fromEntries(NET.map((id, i) => [id, Object.keys(FED).length + i])) };

/**
 * The SuperCollider engine's GUESSES with the entries this port changes replaced, matched by the start of `what`.
 * One list: every other entry is the SC engine's own object.
 */
const CHANGED = {
  'self oscillation is a 4 V sine': { at: 'vcf', what: 'self oscillation is the ladder\'s own: k = RESONANCE x 4 / 0.7, so it starts at 2 PM (0.7); its level is set by the tanh on the ladder input (about 1.7 V peak at 3 PM), and an input pulls and ducks it by the same tanh', measure: 'block F, level and frequency per CC 1 step, and the p.39 patch 2 with MIX OUT patched in' },
  'the ring is ducked by the input': null,
  'RESONANCE reaches MoogFF gain 3.9': { at: 'vcf', what: 'RESONANCE 0 to 1 is ladder feedback k 0 to 5.71, linear, threshold k 4 at 0.7 (2 PM)', measure: 'block F, 4 resonance marks and self oscillation' },
  'input drive 5 tanh(in / 5)': { at: 'vcf', what: 'input enters the ladder at 1/5 V and shares its tanh with the resonance (drive inside the loop); output compensation 1 + k / 4; 1e-7 of noise at the ladder input starts the oscillation', measure: 'block F, passband loss against resonance and the sweep at two levels' },
  'the delay loop is one block': { at: 'vca', what: 'the delay loop is exactly DELAY TIME (the feedback\'s one sample is taken off the line), the first repeat one sample early', measure: 'block D, click onsets at 6 marks' },
  'drift 3 cents by LFNoise2': { at: 'vco', what: 'drift 3 cents by Faust\'s lfnoiseN(2, 0.2): held noise through a 2nd order low pass, not SC\'s quadratic interpolation', measure: 'block R repeated four times' },
  'SHAPE bends the sine as sin(skewed triangle)': { at: 'vco', what: 'SHAPE bends the sine as sin(skewed triangle), skew = SHAPE, not a captured sharkfin; one phase drives sine and pulse, the pulse is PolyBLEP', measure: 'block S, 11 marked SHAPE positions, to become tables' },
};
export const GUESSES = SC_GUESSES.flatMap((g) => {
  const key = Object.keys(CHANGED).find((k) => g.what.startsWith(k));
  if (!key) return [g];
  return CHANGED[key] ? [CHANGED[key]] : [];
});

/**
 * The engine for one Bullfrog. `send(path, value)` sets one parameter: `node.setParamValue` in the tab,
 * the offline DSP's in node. `paths` are the node's parameter paths (`getParams()`); each id maps to the path
 * ending in `/<id>`. Every method returns the `[path, value]` pairs it sent.
 */
export function createBullfrogFaust({ send = () => {}, paths = null, desc = BULLFROG } = {}) {
  const parts = partsOf(desc);
  const jacks = jacksOf(desc);
  const at = new Map((paths ?? []).map((p) => [p.slice(p.lastIndexOf('/') + 1), p]));
  const pathOf = (id) => {
    if (!paths) return `/bullfrog/${id}`;
    if (!at.has(id)) throw new Error(`bullfrog.dsp has no control ${id}`);
    return at.get(id);
  };
  const state = { knobs: { ...INIT }, switches: {}, cables: new Map(), held: new Set(), bend: 0, wheel: 0, manual: 0, lastNote: 60 };
  for (const p of parts.values()) if (p.is === 'switch') state.switches[p.id] = p.states[p.states.length - 1];
  const inputs = [...jacks.values()].filter((j) => j.dir === 'in');

  const out = (pairs) => { const m = pairs.map(([id, v]) => [pathOf(id), v]); for (const [p, v] of m) send(p, v); return m; };
  const switchValue = (id) => (state.switches[id] === parts.get(id).states[0] ? 1 : 0);
  const sourceOf = (to) => { const from = state.cables.get(to); return from ? SOURCES[from] : normalBus(jacks.get(to), SOURCES); };
  const midi = () => ({
    note: state.held.size ? Math.max(...state.held) : state.lastNote,
    gate: state.held.size ? 1 : 0, bend: state.bend * BEND_RANGE, wheel: state.wheel, manual: state.manual,
  });
  /** Every knob, switch, input and MIDI control as `[id, value]`. */
  const everything = () => [
    ...Object.entries(state.knobs),
    ...Object.keys(state.switches).map((id) => [id, switchValue(id)]),
    ...inputs.map((j) => [j.id, sourceOf(j.id)]),
    ...MIDI_CONTROLS.map((k) => [k, midi()[k]]), ['manual', state.manual],
  ];

  const api = {
    sources: SOURCES, state, pathOf,
    /** Every control from the patch: knobs (INIT under it), switches, cables, normals. */
    start(patch = {}) {
      for (const c of patch.cables ?? []) api.check(c);
      Object.assign(state.knobs, patch.knobs ?? {});
      Object.assign(state.switches, patch.switches ?? {});
      state.cables = new Map((patch.cables ?? []).map((c) => [c.to, c.from]));
      return out(everything());
    },
    /** Another patch on the running voice: what it names, every other input on its normal, other knobs to INIT. */
    apply(patch = {}) {
      for (const c of patch.cables ?? []) api.check(c);
      state.knobs = { ...INIT, ...(patch.knobs ?? {}) };
      for (const p of parts.values()) if (p.is === 'switch') state.switches[p.id] = patch.switches?.[p.id] ?? p.states[p.states.length - 1];
      state.cables = new Map((patch.cables ?? []).map((c) => [c.to, c.from]));
      return out(everything().filter(([id]) => !MIDI_CONTROLS.includes(id) && id !== 'manual'));
    },
    /** A cable goes from an out jack (or NET 1 to 8) to an in jack; an input holds one plug. */
    check({ from, to }) {
      if (jacks.get(from)?.dir !== 'out' && !NET.includes(from)) throw new Error(`${from} is not an output jack or a NET input`);
      if (jacks.get(to)?.dir !== 'in') throw new Error(`${to} is not an input jack`);
    },
    plug(from, to) { api.check({ from, to }); state.cables.set(to, from); return out([[to, SOURCES[from]]]); },
    unplug(to) { state.cables.delete(to); return out([[to, sourceOf(to)]]); },
    knob(id, v) { state.knobs[id] = v; return out([[id, v]]); },
    switch(id, s) { state.switches[id] = s; return out([[id, switchValue(id)]]); },
    /** One note, highest note priority (p.74); a lower note under a held higher one changes nothing. */
    noteOn(n) { state.held.add(n); state.lastNote = Math.max(...state.held); return out([['note', midi().note], ['gate', 1]]); },
    noteOff(n) { state.held.delete(n); if (state.held.size) state.lastNote = Math.max(...state.held); return out([['note', midi().note], ['gate', midi().gate]]); },
    /** Pitch wheel -1 to 1, mod wheel 0 to 1, MANUAL GATE down or up. */
    bend(x) { state.bend = x; return out([['bend', midi().bend]]); },
    wheel(x) { state.wheel = x; return out([['wheel', x]]); },
    manual(down) { state.manual = down ? 1 : 0; return out([['manual', state.manual]]); },
    /** Gates down and no note held; the node itself is disconnected by whoever made it. */
    stop() { state.held.clear(); state.manual = 0; return out([['gate', 0], ['manual', 0]]); },
  };
  return api;
}

/** The .dsp beside this module, and its ahead of time build (rig/bullfrog/faust/build-aot.mjs): one .json. */
export const DSP_URL = new URL('./bullfrog.dsp', import.meta.url).href;
export const AOT_URL = new URL('./bullfrog-aot.json', import.meta.url).href;

/** The `parts` faustNode takes, from the ahead of time .json: `{ name, mono, faust, source, dsp, wasm }`. */
export async function partsFromAot(aot) {
  const bytes = Uint8Array.from(atob(aot.wasm), (c) => c.charCodeAt(0));
  return factoryFromParts({ meta: { name: aot.name, mono: true, dsp: aot.dsp, dspSha: aot.dspSha }, dsp: bytes });
}

/**
 * NET 1 to 8 fed from the main thread: one ConstantSourceNode per input, merged into the node's one 8 channel input.
 * `set(i, volts, at)` schedules the value on the audio clock with setValueAtTime, so it lands on its own sample however
 * late the timer that read it ran. The node must always have this input: with none connected Faust's worklet skips compute.
 */
export function netInputs(ctx, node) {
  const merge = ctx.createChannelMerger(NET.length);
  const sources = NET.map((_, i) => {
    const c = ctx.createConstantSource();
    c.offset.value = 0;
    c.connect(merge, 0, i);
    c.start();
    return c;
  });
  merge.connect(node);
  const volts = NET.map(() => 0);
  return {
    merge, sources, volts,
    set(i, v, at = 0) { volts[i] = v; sources[i].offset.setValueAtTime(v, at); },
    /** Every input to 0 V now, as a DAC with nobody sending it would rest. */
    rest() { const t = ctx.currentTime; sources.forEach((c, i) => { volts[i] = 0; c.offset.cancelScheduledValues(t); c.offset.setValueAtTime(0, t); }); },
  };
}

/**
 * A Faust node on `ctx` playing the Bullfrog, and its engine. By default the precompiled .json (70 kB, no compiler);
 * with `code`, that Faust text compiled in the tab (the 6 MB compiler, for a .dsp being worked on).
 * Resolves `{ node, engine, net, ms }`, `ms` from the call to a node with every control set, `net` its NET inputs.
 */
export async function bootBullfrogFaust(ctx, { code = null } = {}) {
  const t = performance.now();
  let parts;
  if (code) parts = await faustCompile(`bullfrog_${Date.now()}`, code, { mono: true });
  else {
    const r = await fetch(AOT_URL);
    if (!r.ok) throw new Error(`bullfrog-aot.json: ${r.status}`);
    parts = await partsFromAot(await r.json());
  }
  const node = await faustNode(ctx, parts);
  const engine = createBullfrogFaust({ paths: node.getParams(), send: (p, v) => node.setParamValue(p, v) });
  const net = netInputs(ctx, node);
  return { node, engine, net, ms: performance.now() - t };
}
