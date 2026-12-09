// The stand-in for the studio: what the person at the panel sets per take, and the L-12 that records it.
// The Faust Bullfrog plays each take as if it were the unit; every number below that describes the room
// (gains, the input's AC coupling, the noise floor, the latencies, the hand-set TUNE) is a GUESS chosen to
// exercise the analysis, not a measurement.

import { PRESETS } from '../../../demo/devices/bullfrog/engine/presets.mjs';
import { parseAddress } from '../../../demo/devices/bullfrog/engine/engine.mjs';
import { rng, SR } from './player.mjs';

// L-12 inputs (plan 6.3) and the jack each one hears. 'audio' is the take's own patch at AUDIO OUT.
export const TRACKS = { 1: 'audio', 2: 'sineout', 3: 'pulseout', 4: 'noiseout', 5: 'vcfout', 6: 'click' };

const SHAPE = { ccw: 0.1, 12: 0.5, cw: 0.9 };      // the .dsp's SHAPE runs 0.1 to 0.9
const CUT = { 1: 0.3, 2: 0.5, 3: 0.7 }, RES = { 1: 0.2, 2: 0.6 };
const PATCH_PRESET = { p1: 'filter', p2: 'singing', p3: 'loudness', p4: 'clocked' };
const ONLY_NOISE = { sinelvl: 0, pulselvl: 0, noiselvl: 1, vcaoffset: 1, volume: 0.7 };

/** The knob marks and cables for one take, and which L-12 tracks it records (the analysis reads these). */
export function takePatch(score) {
  const { block: b, variant: v } = score;
  if (b === 'R') return { patch: { knobs: { shape: 0.5, sinelvl: 1, noiselvl: 1 } }, tracks: [2, 4, 6] };
  if (b === 'V') return { patch: { knobs: { shape: 0.5, sinelvl: 1 } }, tracks: [2, 6] };
  if (b === 'S') return { patch: { knobs: { shape: SHAPE[v.replace('shape-', '')], sinelvl: 1, pulselvl: 1 } }, tracks: [2, 3, 6] };
  if (b === 'N') return { patch: { knobs: { noiselvl: 1 } }, tracks: [4, 6] };
  if (b === 'F' && v === 'bypass') return { patch: { cables: [{ from: 'noiseout', to: 'vcain' }], knobs: ONLY_NOISE }, tracks: [1, 6] };
  if (b === 'F') {
    const [, c, r] = /^cut(\d)-res(\d)$/.exec(v);
    return { patch: { cables: [{ from: 'mixout', to: 'vcfin' }, { from: 'vcfout', to: 'vcain' }], knobs: { ...ONLY_NOISE, cutoff: CUT[c], reso: RES[r] } }, tracks: [1, 6] };
  }
  if (b === 'P') return { patch: parseAddress(PRESETS.find((p) => p.id === PATCH_PRESET[v]).address), tracks: [1, 6] };
  throw new Error(`no stand-in patch for ${b}-${v}`);
}

/** The take's patch with one jack sent to the speaker at unity: VCA open, dry, VOLUME full. */
export function probePatch(patch, jack) {
  if (jack === 'audio') return patch;
  const cables = (patch.cables ?? []).filter((c) => c.to !== 'vcain').concat([{ from: jack, to: 'vcain' }]);
  return { ...patch, cables, knobs: { ...patch.knobs, vcaoffset: 1, vcacv1lvl: 0, drywet: 0, volume: 1 } };
}

// The program's speaker is AUDIO OUT x 0.2: 1.0 is 5 V.
export const VOLTS_PER_UNIT = 5;

/** The room: L-12 gain per track in dB (volts / 5 to full scale), its AC coupling, the floor, the latencies. */
export const ROOM = {
  gainDb: { 1: -4, 2: -9, 3: -9, 4: -3, 5: -6, 6: 0 },
  hpfHz: 5,               // the line input's coupling (INFERRED, not stated)
  floorDbfs: -110,        // white noise added at the input
  clickLatencyMs: 6,      // laptop audio out, through the L-12 and back into input 6
  midiLagMs: 2, midiJitterMs: 0.5,
  tune: 259.0,            // TUNE set by hand, 18 cents under the model's 261.63
  prerollMs: [400, 2500], // record pressed before the player starts
};

/** One recorded track: volts in, the L-12's full scale out (gain, AC coupling, floor). */
export function l12Track(volts, gainDb, { hpfHz = ROOM.hpfHz, floorDbfs = ROOM.floorDbfs, seed = 1, scale = 1 / VOLTS_PER_UNIT } = {}) {
  const g = 10 ** (gainDb / 20) * scale, a = 1 / (1 + (2 * Math.PI * hpfHz) / SR), r = rng(seed);
  const sd = 10 ** (floorDbfs / 20), y = new Float64Array(volts.length);
  let px = 0, py = 0;
  for (let i = 0; i < volts.length; i++) {
    const x = volts[i] * g;
    py = a * (py + x - px); px = x;
    y[i] = py + sd * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  }
  return y;
}

/** What the voltmeter step of plan 6.2 yields per track: dBFS for 1 V RMS. */
export const calibration = (gainDb) => Object.fromEntries(Object.entries(gainDb).map(([t, g]) => [t, g + 20 * Math.log10(1 / VOLTS_PER_UNIT)]));
