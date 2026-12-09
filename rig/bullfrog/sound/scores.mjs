// The visit's MIDI driven takes, cut to the minimum (plans/plan-bullfrog-sound.md 6.4). Knob
// settings are text for the person at the panel: MIDI cannot turn them (6.5). The level knobs are named because
// in the emulation SINE, PULSE and NOISE OUT come after them (bullfrog.dsp); whether the unit's do is checked there.

import { SCORE_FORMAT } from './score.mjs';

// Three clicks at 0, 200, 400 ms for alignment; the first stimulus at 1 s; 1 s of tail.
function build(block, variant, title, knobs, fill) {
  const events = [{ t: 0, marker: `${block}-${variant}`, click: true }, { t: 200, click: true }, { t: 400, click: true }];
  let t = 1000;
  const s = {
    note: (note, gate, gap = 500, extra = {}) => { events.push({ t, note, gate, ...extra }); t += gate + gap; },
    rest: (ms) => { t += ms; },
    push: (e) => events.push({ t, ...e }),
  };
  fill(s);
  events.sort((a, b) => a.t - b.t);
  const end = Math.max(t, ...events.map((e) => e.t + (e.gate ?? 0)));
  return { format: SCORE_FORMAT, block, variant, title, knobs, durationMs: end + 1000, events };
}

const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

// 9 notes an octave apart; MIDI 24 to 120 is a guess at where the 8 octaves sit.
export const TUNING_NOTES = range(24, 120, 12);
export const OCTAVE_NOTES = range(24, 108, 12);
export const PATCH_NOTES = [36, 48, 60, 72, 84];
export const SHAPE_MARKS = ['ccw', '12', 'cw'];
export const PATCHES = ['manual p.38', 'manual p.39 VCF patch 2', 'manual p.43', 'manual p.53'];

const repeat = (n, when) => {
  const s = build('R', `repeat${n}`, `the unit against itself, ${when}: the tuning notes and 10 s of noise`,
    'SHAPE at 12, SINE LVL and NOISE LVL full; SINE OUT on ch 2, NOISE OUT on ch 4; never changed between the two repeat takes',
    (s) => { for (const n of TUNING_NOTES) s.note(n, 2000); s.push({ marker: 'noise', click: true }); s.rest(10000); });
  s.before = when;
  return s;
};

const tuning = () => build('V', 'tuning', 'VCO tuning: 9 notes an octave apart, 2 s each', 'SHAPE at 12, SINE LVL full; SINE OUT on ch 2',
  (s) => { for (const n of TUNING_NOTES) s.note(n, 2000); });

const shape = (mark) => build('S', `shape-${mark}`, `SHAPE at ${mark}: one note per octave`,
  `SHAPE at the ${mark} mark, photographed with the take number; SINE LVL and PULSE LVL full; SINE OUT ch 2, PULSE OUT ch 3`,
  (s) => { for (const n of OCTAVE_NOTES) s.note(n, 2000); });

const noise = () => build('N', 'noise', '60 s of noise', 'NOISE LVL full; NOISE OUT on ch 4', (s) => s.note(48, 60000));

const filter = (c, r) => build('F', c ? `cut${c}-res${r}` : 'bypass',
  c ? `noise through the VCF, cutoff mark ${c} of 3, resonance mark ${r} of 2` : 'the same noise with the VCF bypassed, the reference',
  c ? `NOISE LVL only into the VCF; CUTOFF at mark ${c}, RESONANCE at mark ${r}, both photographed; AUDIO OUT ch 1`
    : 'NOISE OUT straight into the VCA input, same NOISE LVL; AUDIO OUT ch 1',
  (s) => s.note(48, 60000));

// The phrase: lengths from 80 ms to 2 s, leaps and one legato pair (highest note priority, p.74).
export const PHRASE = [
  [0, 36, 200], [250, 36, 200], [500, 48, 200], [750, 36, 400], [1250, 43, 200], [1500, 46, 200], [2000, 48, 900],
  [3000, 60, 120], [3250, 58, 120], [3500, 55, 120], [3750, 51, 120], [4000, 48, 1800], [6000, 41, 400], [6500, 43, 400],
  [7000, 44, 900], [8000, 48, 700], [8500, 51, 900, { legato: true }], [9500, 36, 80], [9750, 36, 80], [10000, 60, 2000],
];

const patch = (p) => build('P', `p${p}`, `reference patch ${p} (${PATCHES[p - 1]}): the phrase, then 5 notes short and long`,
  `patch ${p}: ${PATCHES[p - 1]}, every knob and cable photographed with the take number`, (s) => {
    const t0 = 1000;
    for (const [dt, note, gate, extra] of PHRASE) s.push({ t: t0 + dt, note, gate, ...(extra ?? {}) });
    s.rest(13000);
    for (const g of [250, 3000]) for (const n of PATCH_NOTES) s.note(n, g, 7000 - g);
  });

export function visitScores() {
  return [repeat(1, 'at the start, after 30 minutes of warm up'), tuning(), ...SHAPE_MARKS.map(shape), noise(), filter(0),
    ...[1, 2, 3].flatMap((c) => [1, 2].map((r) => filter(c, r))), ...[1, 2, 3, 4].map(patch), repeat(2, 'at the end')];
}
