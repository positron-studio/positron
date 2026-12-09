// demo/devices/formant/faust/formant-faust.mjs: the Formant as one Faust program (formant.dsp), driven by parameters.
// The same API shape as the Bullfrog's (../../bullfrog/faust/bullfrog-faust.mjs): a cable sets the input's control to
// the index of the source it reads, so it is one parameter change and never a recompile. Browser code: no node imports.

import { FORMANT, partsOf, jacksOf } from '../formant.mjs';
import { faustCompile, faustNode, factoryFromParts } from '../../../shell/faust.mjs';

const PARTS = partsOf(FORMANT), JACKS = jacksOf(FORMANT);

/** Source index per output jack: 0 is silence, then every output jack in description order, as formant.dsp takes them. */
export const SOURCES = { silent: 0, ...Object.fromEntries([...JACKS.values()].filter((j) => j.dir === 'out').map((j, i) => [j.id, i + 1])) };
/** Every input jack, each a control of formant.dsp holding a source index; unpatched is 0 V (no jack here is normalled). */
export const INPUTS = [...JACKS.values()].filter((j) => j.dir === 'in').map((j) => j.id);
/** Front jacks the program does not model yet: none. RFM and COM are from ranges (GUESSES), not schematics. */
export const UNMODELLED = [];

// The keyboard: KOV is 0 V at its lowest key (p.27), here MIDI 36, so 1 V per octave up from C2.
export const LOWEST = 36;
const F0 = 15;  // Hz at 0 V into the VCO, set by P8 (p.33)

/** VCO COARSE rotation for `hz` at the lowest key: P1 is 0 to 15 V through R1 150k with its own 100k in series (p.37). */
export function coarseFor(hz) {
  const want = Math.log2(hz / F0);
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) {
    const t = (lo + hi) / 2, v = (15 * t * 150) / (150 + 100 * t * (1 - t)) * (100 / 150);
    if (v < want) lo = t; else hi = t;
  }
  return (lo + hi) / 2;
}
const C2 = coarseFor(440 * 2 ** ((LOWEST - 69) / 12));

/** Every knob's resting rotation (0 to 1, the panel's own), as formant.dsp declares it. */
export const INIT = {
  combass: 0.5, comtreble: 0.5, commid: 0.5, comvol: 0.85,
  adsr1a: 0.15, adsr1d: 0.4, adsr1s: 0.6, adsr1r: 0.3, adsr2a: 0.15, adsr2d: 0.4, adsr2s: 0.6, adsr2r: 0.3,
  vcaamamt: 0.5, vcaesamt: 0, vcagain: 0.5,
  lfo1rate: 0.17, lfo2rate: 0.17, lfo3rate: 0.17, noiserate: 0.5,
  ...Object.fromEntries([1, 2, 3].flatMap((n) => [[`vco${n}fmamt`, 0], [`vco${n}pwmamt`, 0], [`vco${n}fine`, 0], [`vco${n}pw`, 0.5],
    [`vco${n}coarse`, C2], [`vco${n}lvl`, n === 1 ? 1 : 0]])),
  vcftmamt: 0, vcfesamt: 0, vcfenv: 0.4, vcfq: 0.2, vcfoctaves: 0.5, vcflvl: 0,
  vcf24tmamt: 0, vcf24esamt: 0, vcf24env: 0.4, vcf24q: 0.3, vcf24octaves: 0.5, vcf24lvl: 1,
  rfmesamt: 0, ...Object.fromEntries([1, 2, 3].flatMap((n) => [[`rfmf${n}`, 0.5], [`rfmq${n}`, 0.5], [`rfma${n}`, 0.5]])),
};
/** Every switch's resting state: each VCO on its sawtooth from the keyboard, the 12 dB VCF on LP, the 24 dB on LP 24. */
export const SWITCHES = {
  adsr1mode: 'ADSR', adsr2mode: 'ADSR', vcaenvoff: 'ENV',
  ...Object.fromEntries([1, 2, 3].flatMap((n) => [[`vco${n}ecvkov`, 'KOV'], [`vco${n}saw`, 'ON'], [`vco${n}spaced`, 'OFF'],
    [`vco${n}square`, 'OFF'], [`vco${n}tri`, 'OFF'], [`vco${n}sine`, 'OFF']])),
  vcfecvkov: 'KOV', vcfhp: 'OFF', vcfbp: 'OFF', vcflp: 'ON',
  vcf24ecvkov: 'KOV', vcf24slope: '24', vcf24hplp: 'LP', vcf24vcoses: 'VCOs', rfmbypass: 'ON',
};

/**
 * Every number in formant.dsp the book does not give, with what would measure it on the instrument or read it
 * off a page not yet read. `at` is the module.
 */
export const GUESSES = [
  { at: 'vco', what: 'the spaced sawtooth is the last 1/22 of the ramp (IC5 x5.5 times IC7 x4, amplitude trimmed to the sawtooth\'s), AC coupled; P11 is "a matter of taste" (p.38)', measure: 'the spaced output on a scope, ramp width against period' },
  { at: 'vco', what: 'the sine is tanh(1.6 x triangle), the diode pair as a tanh at the setting of least distortion (P13, p.36)', measure: 'the sine output\'s 3rd harmonic against its fundamental' },
  { at: 'vco', what: 'PWM moves the duty 0.2 per volt at full depth (P4); P14 and P15 only say P5 covers 1 to 99 % (p.41)', measure: 'duty against a DC volt into PWM at full depth' },
  { at: 'vco', what: 'the square is centred on 0 V like the other waves; every wave exactly 2.5 V p-p at EOS (p.42 says about)', measure: 'each wave\'s DC and p-p at OUT' },
  { at: 'vco', what: 'no CCO reset time, no drift: P9 corrects tracking above 3 kHz (p.43) and the uA726 holds the temperature', measure: 'frequency at 1 V steps up to 10 kHz' },
  { at: 'vco', what: 'P8 sets exactly 15 Hz at 0 V (p.33 says around); COARSE is tuned so the lowest key (MIDI 36) is C2', measure: 'VCO frequency with every input at 0 V' },
  { at: 'pots', what: 'every log pot is (100^x - 1) / 99, 9 % at half way', measure: 'one log pot\'s resistance at its marks' },
  { at: 'vcf', what: 'both VCFs sit at 5 Hz with every input at 0 V and OCTAVES at 0 (P7); OCTAVES is P1 100k from 0 to +15 V into 100k, read off the 24 dB circuit (p.53) and assumed for the 12 dB', measure: 'turnover frequency at 0 V and at OCTAVES 3, 6, 9' },
  { at: 'vcf', what: 'ENV and TM weights (100k / (33k + P2), 100k / (47k + P3)) are read off the 24 dB circuit and assumed for the 12 dB VCF', measure: 'the 12 dB board\'s R5 and R3' },
  { at: 'vcf', what: 'the 12 dB VCF is a linear TPT state variable filter, Q 0.5 to 30 on a log scale, BP and LP gain Q at the turnover; its OTAs\' tanh is left out', measure: 'Q at 5 marks, and the BP output\'s peak against Q' },
  { at: 'vcf24', what: 'Rx (R49) is its 100k nominal, so Q at full is k = 2.6 and the filter never oscillates; the book says to adjust R49 until it just does not (p.56)', measure: 'peak height at Q full, and whether that unit rings' },
  { at: 'vcf24', what: 'the R37 12k and C3 680p low pass (19.5 kHz) in the Q loop is left out', measure: 'the resonance peak above 5 kHz' },
  { at: 'vcf24', what: 'each section\'s OTA is one tanh at 20.3 V on the loop\'s input (1/391 attenuator, 2 VT), the op amps\' rails a tanh at 13.5 V on the output', measure: 'a 10 V p-p input at Q 0, distortion' },
  { at: 'vcf24', what: 'S4 at ES is the cascade (the 12 dB VCF\'s IOS into the 24 dB, the VCOs inhibited), as the text has it (p.52); the ES jack is summed in either way', measure: 'S4 both ways, with and without a cord in ES' },
  { at: 'vcf24', what: 'ADSR 1 feeds the 24 dB VCF\'s ENV as it feeds the 12 dB\'s (p.86 figure 5 predates the 24 dB; p.50 says either)', measure: 'which ADSR moves the 24 dB filter' },
  { at: 'adsr', what: 'diodes are a fixed 0.6 V (D2) and 0.5 V (D1); D4 has no drop, its P5 trim taken as exact', measure: 'the envelope\'s floor and its sustain at S full' },
  { at: 'vca', what: 'exactly 12 dB per volt, 0 dB at 5 V of ENV (p.71 says roughly, p.75 says the 0.5 to 5 V range); S1 OFF is 0 dB', measure: 'VCA gain at ENV 0.5, 2.5 and 5 V, and with S1 OFF' },
  { at: 'vca', what: 'GAIN (P3, 1k lin) is linear 0 to 1, AM through P4 adds 0.2 per volt at full depth (the p.76 100 % depth note)', measure: 'gain at GAIN marks, and an LFO into AM at full depth' },
  { at: 'lfo', what: 'rate is exponential from 20 Hz (FAST, left) to one cycle in three minutes (SLOW); the saw of LFO 1 and 2 rises; phases as drawn are not modelled', measure: 'period at 5 marks, and the waves on a scope' },
  { at: 'noise', what: 'COLOURED is 0.3 of the shelf\'s output; RANDOM is a 12 dB low pass from 20 Hz (FAST) to 0.2 Hz (SLOW), gain 13', measure: 'COLOURED and RANDOM p-p at two rates' },
  { at: 'rfm', what: 'three peaking filters in series on the ES input, fo 100 Hz to 10 kHz, Q 0.5 to 20, A 0 to +24 dB, all from the panel, no schematic read; RFM is not in the hardwired chain (p.57 figure 12)', measure: 'the RFM circuit p.58 to p.62' },
  { at: 'com', what: 'COM: VOL a log pot, a 12 dB high pass at 20 Hz (p.85), bass and treble shelves at 100 Hz and 8 kHz and a middle peak at 1 kHz, +-15 and +-12 dB, A4 gain 3 of its 1.8 to 11 (p.87); the speaker is OUT x 0.25', measure: 'the COM circuit p.83 to p.86' },
];

/** The book's own patches, on the classic voice (VCO 1 into both VCFs, VCF 24 into the VCA, the VCA into COM). */
export const PRESETS = [
  { name: 'Tremolo', src: 'p.76', knobs: { lfo1rate: 0.17, vcaamamt: 1, vcagain: 0.5, vcf24octaves: 0.55, vcf24env: 0.3, adsr2s: 1 },
    switches: {}, cables: [{ from: 'lfo1tri', to: 'vcaam' }] },
  { name: 'Flute', src: 'p.101 figure 13', knobs: { vcf24octaves: 1, vcf24env: 0, vcf24q: 0, adsr2a: 0.3, adsr2s: 1, adsr2r: 0.3, lfo1rate: 0.17, vcaamamt: 0.3, vcagain: 0.7 },
    switches: { vco1saw: 'OFF', vco1tri: 'ON' }, cables: [{ from: 'lfo1tri', to: 'vcaam' }] },
  { name: 'Electric piano', src: 'p.101', knobs: { vcf24octaves: 1, vcf24env: 0, vcf24q: 0, adsr2a: 0, adsr2d: 0.55, adsr2s: 0, lfo1rate: 0.17, vcaamamt: 0.15, vcagain: 0.7 },
    switches: { vco1saw: 'OFF', vco1tri: 'ON', adsr2mode: 'AD' }, cables: [{ from: 'lfo1tri', to: 'vcaam' }] },
  { name: 'Brass', src: 'p.102 figure 14', knobs: { vcf24octaves: 0.07, vcf24env: 0.5, vcf24q: 0, adsr1a: 0.35, adsr1s: 1, adsr1r: 0.2, vcagain: 0.8 },
    switches: { vcaenvoff: 'OFF' }, cables: [] },
  { name: 'Vibrato', src: 'p.94', knobs: { lfo1rate: 0.17, vco1fmamt: 0.12, vcf24octaves: 0.6, vcf24env: 0.3, adsr2s: 1, vcagain: 0.7 },
    switches: {}, cables: [{ from: 'lfo1tri', to: 'vco1fm' }] },
];

/**
 * The engine for one Formant. `send(path, value)` sets one parameter: `node.setParamValue` in the tab, the offline
 * DSP's in node. `paths` are the node's parameter paths; each id maps to the path ending in `/<id>`. Every method
 * returns the `[path, value]` pairs it sent. Knobs are rotations 0 to 1, switches are state names.
 */
export function createFormantFaust({ send = () => {}, paths = null } = {}) {
  const at = new Map((paths ?? []).map((p) => [p.slice(p.lastIndexOf('/') + 1), p]));
  const pathOf = (id) => {
    if (!paths) return `/formant/${id}`;
    if (!at.has(id)) throw new Error(`formant.dsp has no control ${id}`);
    return at.get(id);
  };
  const state = { knobs: { ...INIT }, switches: { ...SWITCHES }, cables: new Map(), held: new Set(), lastNote: 60 };
  const out = (pairs) => { const m = pairs.map(([id, v]) => [pathOf(id), v]); for (const [p, v] of m) send(p, v); return m; };
  const index = (id, s) => {
    const i = PARTS.get(id)?.states?.indexOf(s);
    if (i === undefined || i < 0) throw new Error(`${id} has no state ${s}`);
    return i;
  };
  const sourceOf = (to) => SOURCES[state.cables.get(to)] ?? 0;
  // Low note priority: the keyboard's constant current divider sounds the lowest key held (p.13).
  const note = () => (state.held.size ? Math.min(...state.held) : state.lastNote);
  const everything = () => [
    ...Object.entries(state.knobs),
    ...Object.entries(state.switches).map(([id, s]) => [id, index(id, s)]),
    ...INPUTS.map((id) => [id, sourceOf(id)]),
  ];
  const api = {
    sources: SOURCES, state, pathOf,
    /** Every control from the patch: knobs over INIT, switches over SWITCHES, cables. */
    start(patch = {}) { api.load(patch); return out([...everything(), ['note', note()], ['gate', state.held.size ? 1 : 0]]); },
    /** Another patch on the running voice: what it names, every other control back to rest. */
    apply(patch = {}) { api.load(patch); return out(everything()); },
    load(patch) {
      for (const c of patch.cables ?? []) api.check(c);
      state.knobs = { ...INIT, ...(patch.knobs ?? {}) };
      state.switches = { ...SWITCHES, ...(patch.switches ?? {}) };
      for (const [id, s] of Object.entries(state.switches)) index(id, s);
      state.cables = new Map((patch.cables ?? []).map((c) => [c.to, c.from]));
    },
    /** A cable goes from an out jack to an in jack; an input holds one plug. */
    check({ from, to }) {
      if (JACKS.get(from)?.dir !== 'out') throw new Error(`${from} is not an output jack`);
      if (JACKS.get(to)?.dir !== 'in') throw new Error(`${to} is not an input jack`);
    },
    plug(from, to) { api.check({ from, to }); state.cables.set(to, from); return out([[to, SOURCES[from]]]); },
    unplug(to) { state.cables.delete(to); return out([[to, 0]]); },
    knob(id, v) {
      if (!(id in INIT)) throw new Error(`${id} is not a knob`);
      state.knobs[id] = Math.min(1, Math.max(0, v));
      return out([[id, state.knobs[id]]]);
    },
    switch(id, s) { const i = index(id, s); state.switches[id] = s; return out([[id, i]]); },
    noteOn(n) { state.held.add(n); state.lastNote = note(); return out([['note', note()], ['gate', 1]]); },
    noteOff(n) { state.held.delete(n); if (state.held.size) state.lastNote = note(); return out([['note', note()], ['gate', state.held.size ? 1 : 0]]); },
    /** Gate down and no note held; the node itself is disconnected by whoever made it. */
    stop() { state.held.clear(); return out([['gate', 0]]); },
  };
  return api;
}

/** The .dsp beside this module, and its ahead of time build (rig/formant/faust/build-aot.mjs): one .json. */
export const DSP_URL = new URL('./formant.dsp', import.meta.url).href;
export const AOT_URL = new URL('./formant-aot.json', import.meta.url).href;

/** The `parts` faustNode takes, from the ahead of time .json. */
export async function partsFromAot(aot) {
  const bytes = Uint8Array.from(atob(aot.wasm), (c) => c.charCodeAt(0));
  return factoryFromParts({ meta: { name: aot.name, mono: true, dsp: aot.dsp, dspSha: aot.dspSha }, dsp: bytes });
}

/**
 * A Faust node on `ctx` playing the Formant, and its engine. By default the precompiled .json; with `code`, that
 * Faust text compiled in the tab. Resolves `{ node, engine, ms }`.
 */
export async function bootFormantFaust(ctx, { code = null } = {}) {
  const t = performance.now();
  let parts;
  if (code) parts = await faustCompile(`formant_${Date.now()}`, code, { mono: true });
  else {
    const r = await fetch(AOT_URL);
    if (!r.ok) throw new Error(`formant-aot.json: ${r.status}`);
    parts = await partsFromAot(await r.json());
  }
  const node = await faustNode(ctx, parts);
  const engine = createFormantFaust({ paths: node.getParams(), send: (p, v) => node.setParamValue(p, v) });
  return { node, engine, ms: performance.now() - t };
}
