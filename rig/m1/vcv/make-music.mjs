// node rig/m1/vcv/make-music.mjs: writes cv-music.vcv, the musical patch for /remote/vcv/, beside cv-demo.vcv.
// Fundamental and Core only. Port and param ids from VCVRack/Fundamental v2 sources (enums read 2026-11-30).
// The page's four CVs: /ch/1 pitch transposes the melody, /ch/2 sets how many of SEQ-3's eight steps play (0 V one,
// 7 V all eight), /ch/3 ramp feeds the delay, /ch/4 gate clocks the sequencer. cvOSCcv's value outputs are 1, 3, 5, 7
// (channels 1 to 4), its echo inputs 1 and 3. /devices/ballet/ plays a polyphonic voice of its own on /ch/5 to /ch/7
// (outputs 9, 11, 13): one float per voice is one channel of a poly cable (oscCV.cpp setChannels(numVals)).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const demo = JSON.parse(fs.readFileSync(path.join(HERE, 'cv-demo.vcv'), 'utf8'));
const osc = demo.modules.find((m) => m.model === 'cvOSCcv');
const audio = demo.modules.find((m) => m.model === 'AudioInterface2');

const P = (o) => Object.entries(o).map(([id, value]) => ({ id: Number(id), value }));
const FUND = { plugin: 'Fundamental', version: '2.6.4' };
const PENTA = [0, 3, 5, 7, 10];                                   // C minor pentatonic
const MELODY = [0, 3, 7, 10, 12, 7, 3, 5].map((s) => s / 12);     // eight steps, volts above C4
const adsr = (ms) => Math.log(ms / 1) / Math.log(1e4);            // ADSR: time = 1 ms * 10^4^v

const mods = [
  { ...osc, id: 1, pos: [0, 0] },
  // SEQ-3: clocked by the gate, row 1 is the melody, all gates on, running. Steps = TRIG_PARAM (3) + STEPS_INPUT
  // volts * STEPS_CV_PARAM (37, after the eight GATE_PARAMS 28 to 35), clamped 1 to 8: 0 V one step, 7 V all eight.
  { id: 10, ...FUND, model: 'SEQ3', pos: [12, 0], data: { running: true, gates: Array(8).fill(1), clockPassthrough: false },
    params: P({ 3: 1, ...Object.fromEntries(MELODY.map((v, i) => [4 + i, v])), ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [28 + i, 1])), 37: 1 }) },
  // Mixer A: the melody plus the pitch slider, before the quantizer, so a transposition stays on the scale.
  { id: 11, ...FUND, model: 'Mixer', pos: [34, 0], params: P({ 0: 1 }) },
  { id: 12, ...FUND, model: 'Quantizer', pos: [38, 0], params: P({ 0: 0 }),
    data: { enabledNotes: Array.from({ length: 12 }, (_, i) => PENTA.includes(i)) } },
  // Two VCOs: one at the note, one an octave down and a little flat.
  { id: 13, ...FUND, model: 'VCO', pos: [42, 0], params: P({ 2: 0, 7: 0, 5: 0.5 }) },
  { id: 14, ...FUND, model: 'VCO', pos: [52, 0], params: P({ 2: -11.9, 7: 0, 5: 0.5 }) },
  // Mixer B: saw and square at half level each.
  { id: 15, ...FUND, model: 'Mixer', pos: [62, 0], params: P({ 0: 0.5 }) },
  // VCF: cutoff fixed at about 1 kHz (8.18 Hz * 1024^0.7), no CV since ch2 moved to SEQ-3, some resonance.
  { id: 16, ...FUND, model: 'VCF', pos: [66, 0], params: P({ 0: 0.7, 2: 0.35, 3: 0.5, 4: 0 }) },
  // ADSR: a pluck, attack 2 ms, decay 300 ms, no sustain, release 300 ms.
  { id: 17, ...FUND, model: 'ADSR', pos: [0, 1], params: P({ 0: adsr(2), 1: adsr(300), 2: 0, 3: adsr(300) }) },
  { id: 18, ...FUND, model: 'VCA', pos: [9, 1], params: P({ 0: 1, 1: 1 }) },
  // Delay: 375 ms, feedback 35 % plus the ramp, mix 30 %.
  { id: 19, ...FUND, model: 'Delay', pos: [17, 1], params: P({ 0: Math.log10(375) / 4, 1: 0.35, 2: 0.5, 3: 0.3, 5: 1 }) },
  // Scope: the audio on trace 1, the gate on trace 2.
  { id: 20, ...FUND, model: 'Scope', pos: [29, 1], params: P({ 0: 2, 2: 1, 3: -5 }) },
  { ...audio, id: 21, pos: [55, 1] },
  // The ballet's voice: /ch/5 a pitch per chord tone, /ch/6 a gate per chord tone, /ch/7 how much of the line is dark.
  // A square as the DIMI-O's with a sine an octave down and a little flat under it (a square alone read as thin and glassy,
  // a saw sub and a low cutoff as muddy and dark, 2026-11-30), the cutoff fairly open with a little resonance, opened further by the density,
  // and a plucked envelope: the ballet arpeggiates the body's chord, one voice struck a step.
  { id: 30, ...FUND, model: 'VCO', pos: [0, 2], params: P({ 2: 0, 5: 0.5 }) },
  { id: 36, ...FUND, model: 'VCO', pos: [0, 3], params: P({ 2: -12.08, 5: 0.5 }) },
  { id: 37, ...FUND, model: 'Mixer', pos: [10, 3], params: P({ 0: 0.8 }) },
  { id: 31, ...FUND, model: 'ADSR', pos: [10, 2], params: P({ 0: adsr(3), 1: adsr(320), 2: 0.12, 3: adsr(280) }) },
  { id: 32, ...FUND, model: 'VCF', pos: [19, 2], params: P({ 0: 0.62, 2: 0.18, 3: 0.4, 4: 0.2 }) },
  { id: 33, ...FUND, model: 'VCA', pos: [27, 2], params: P({ 0: 1, 1: 1 }) },
  // One voice struck at a time (the arpeggio), so the sum at full level; 0.35 was set for a held chord and read as quiet.
  { id: 34, ...FUND, model: 'Sum', pos: [35, 2], params: P({ 0: 1 }) },
  // Mixer C: the sequence and the ballet's voice into the delay, so both pages play through one patch.
  { id: 35, ...FUND, model: 'Mixer', pos: [39, 2], params: P({ 0: 1 }) },
];

let cid = 200;
const C = (from, out, to, inp, color = '#ffb437') => ({ id: cid++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
const cables = [
  C(1, 7, 10, 1, '#00b56e'),     // gate -> SEQ-3 clock
  C(10, 1, 11, 0),               // melody -> mixer A
  C(1, 1, 11, 1),                // pitch slider -> mixer A
  C(11, 0, 12, 0),               // -> quantizer
  C(12, 0, 13, 0), C(12, 0, 14, 0),   // -> both VCOs' 1V/oct
  C(13, 2, 15, 0, '#f3374b'), C(14, 3, 15, 1, '#f3374b'),   // saw, square -> mixer B
  C(15, 0, 16, 3, '#f3374b'),    // -> VCF in
  C(1, 3, 10, 3, '#3695ef'),     // ch2 -> SEQ-3 steps
  C(10, 0, 17, 4, '#00b56e'),    // SEQ-3 trig -> ADSR gate
  C(16, 0, 18, 2, '#f3374b'),    // VCF low-pass -> VCA in 1
  C(17, 0, 18, 1, '#00b56e'),    // envelope -> VCA linear CV 1
  C(18, 0, 35, 0, '#f3374b'),    // -> mixer C
  C(35, 0, 19, 4, '#f3374b'),    // mixer C -> delay in
  C(1, 5, 19, 1, '#3695ef'),     // ramp -> delay feedback CV
  C(19, 0, 21, 0, '#f3374b'), C(19, 0, 21, 1, '#f3374b'),   // -> speakers, both sides
  C(19, 0, 20, 0, '#f3374b'),    // -> scope trace 1
  C(1, 7, 20, 1, '#00b56e'),     // gate -> scope trace 2
  C(1, 7, 1, 1, '#a76ef0'), C(1, 1, 1, 3, '#a76ef0'),       // echo: gate and pitch back to the page
  // the ballet's poly voice
  C(1, 9, 30, 0, '#3695ef'),     // ch5 pitches -> VCO 1V/oct
  C(1, 9, 36, 0, '#3695ef'),     // and to the sub VCO
  C(30, 3, 37, 0, '#f3374b'),    // square -> mixer D
  C(36, 0, 37, 1, '#f3374b'),    // sub sine -> mixer D (the saw read as muddy)
  C(37, 0, 32, 3, '#f3374b'),    // -> VCF in
  C(1, 13, 32, 0, '#3695ef'),    // ch7 density -> cutoff
  C(1, 11, 31, 4, '#00b56e'),    // ch6 gates -> ADSR gate
  C(32, 0, 33, 2, '#f3374b'),    // low-pass -> VCA in 1
  C(31, 0, 33, 1, '#00b56e'),    // envelopes -> VCA linear CV 1
  C(33, 0, 34, 0, '#f3374b'),    // every voice -> Sum
  C(34, 0, 35, 1, '#f3374b'),    // -> mixer C
];

const patch = { version: '2.6.4', zoom: 1, gridOffset: [0, 0], modules: mods, cables };
fs.writeFileSync(path.join(HERE, 'cv-music.vcv'), JSON.stringify(patch, null, 1));
console.log(`cv-music.vcv: ${mods.length} modules, ${cables.length} cables`);
