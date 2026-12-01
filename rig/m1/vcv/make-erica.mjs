// node rig/m1/vcv/make-erica.mjs: writes cv-erica.vcv, the /remote/dance/ harp on Erica Synths modules (the free
// EricaCopies plugin, 2.1.0) and nothing else: cvOSCcv's ch5 pitches split to nine Black WaveTable VCOs (one per string,
// the VCO reads one channel), their wave swept by a slow Black Octasource, merged into cv-music.vcv's poly ADSR, VCF and
// VCA, summed, through a Fusion Delay to the speakers. Two rows, one desktop.
// Jack numbers read off a probe patch on the M1 2026-12-01 (the plugin names none): BlackWaveTableVCO in 0 CV IN,
// 1 WAVE CV, 2 1V/OCT; out 0 OUT, 1 SUB OUT. BlackOctasource out 0 to 7. FusionDelay in 0 CV IN, 1 INPUT; out 0 R OUT, 1 L OUT.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const music = JSON.parse(fs.readFileSync(path.join(HERE, 'cv-music.vcv'), 'utf8'));
const E = { plugin: 'EricaCopies', version: '2.1.0' }, F = { plugin: 'Fundamental', version: '2.6.4' };
const keep = (id, pos, params) => ({ ...music.modules.find((m) => m.id === id), pos, ...(params ? { params: Object.entries(params).map(([id, value]) => ({ id: Number(id), value })) } : {}) });
const adsr = (ms) => Math.log(ms / 1) / Math.log(1e4);   // as make-music.mjs
// widths in HP: cvOSCcv 26 as drawn, Split 5, Merge 5, Octasource 12, Fusion Delay 20, Audio 10; VCO 12, ADSR 9, VCF 7, VCA 5, Sum 3
// the top row in signal order: what feeds the VCOs below (CV in, Split, Octasource), then what takes them back
// (Merge, ADSR, VCF, VCA, Sum) and out (Fusion Delay, Audio)
// the top row in signal order: what feeds the VCOs below (CV in, Split, Octasource), then what takes them back
// (Merge, ADSR, VCF, VCA, Sum) and out (Fusion Delay, Audio)
const mods = [
  keep(1, [0, 0]),
  { id: 60, ...F, model: 'Split', pos: [26, 0] },
  { id: 62, ...E, model: 'BlackOctasource', pos: [31, 0] },
  { id: 61, ...F, model: 'Merge', pos: [43, 0] },
  // ADSR: sustain 0.3 so a held (low) gate drones; ch8 (how low) on decay and release, CV amounts 1 (params 5, 7)
  keep(31, [48, 0], { 0: adsr(3), 1: adsr(250), 2: 0.3, 3: adsr(250), 5: 1, 7: 1 }),
  // VCF: closed lower, ch7 brightness opens it fully (FREQ_CV 3), more resonance (2) and drive (4)
  // unlike the browser organ's soft voice: a resonant, driven filter (Polivoks-like squelch) that ch7 sweeps
  keep(32, [57, 0], { 0: 0.3, 2: 0.62, 3: 0.9, 4: 0.7 }), keep(33, [64, 0]),
  // Sum at 0.25: nine held voices at 1 overloaded the Fusion Delay and the output (clipping, 2026-12-01)
  keep(34, [69, 0], { 0: 0.25 }),
  { id: 63, ...E, model: 'FusionDelay', pos: [72, 0] },
  keep(21, [92, 0]),
];
let cid = 400;
const cables = [];
const C = (from, out, to, inp, color = '#ffb437') => cables.push({ id: cid++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
C(1, 9, 60, 0, '#3695ef');                                // ch5 pitches -> Split
for (let s = 0; s < 9; s++) {
  const id = 70 + s;
  mods.push({ id, ...E, model: 'BlackWaveTableVCO', pos: [s * 12, 1] });
  C(60, s, id, 2, '#3695ef');                             // string s pitch -> 1V/OCT
  C(62, s % 8, id, 1, '#a76ef0');                         // an Octasource phase -> WAVE CV, each string a little apart
  C(id, 0, 61, s, '#f3374b');                             // OUT -> Merge
}
C(61, 0, 32, 3, '#f3374b');                               // nine voices -> VCF in
C(1, 13, 32, 0, '#3695ef');                               // ch7 brightness, per string -> cutoff
C(1, 15, 31, 1, '#3695ef'); C(1, 15, 31, 3, '#3695ef');   // ch8 how low, per string -> decay and release
C(1, 11, 31, 4, '#00b56e');                               // ch6 gates -> ADSR gate
C(32, 0, 33, 2, '#f3374b');                               // low-pass -> VCA in
C(31, 0, 33, 1, '#00b56e');                               // envelopes -> VCA CV
C(33, 0, 34, 0, '#f3374b');                               // every voice -> Sum
C(34, 0, 63, 1, '#f3374b');                               // -> Fusion Delay INPUT (its 0 is CV IN)
C(63, 0, 21, 0, '#f3374b'); C(63, 0, 21, 1, '#f3374b');   // -> speakers, both sides
C(1, 7, 1, 1, '#a76ef0'); C(1, 1, 1, 3, '#a76ef0');       // echo back to the page, as cv-music.vcv

fs.writeFileSync(path.join(HERE, 'cv-erica.vcv'), JSON.stringify({ ...music, zoom: 0.74, gridOffset: [0, 0], modules: mods, cables }, null, 1));
console.log(`cv-erica.vcv: ${mods.length} modules, ${cables.length} cables`);

// ── cv-erica-drone.vcv: Rack as the drone under the organ (plans/plan-rack-distinct.md), the page's 'held' mode. ch5 is
// the strings an octave down, ch6 held while a finger rests, ch7 per string to each VCO's WAVE CV (finger height scans
// the wavetable), ch8 per string to each VCO's CV IN set to Crush (gathering crushes it). The Octasource moves to the
// Fusion Delay's CV IN. The filter opens and the envelope becomes a drone, so the colour is the wavetable's and the crush's.
// CV_mode 0 = "CV to Crush" is read off the menu order in the plugin binary, not measured: check it in a VCO's menu.
{
  const D = JSON.parse(JSON.stringify({ mods, cables }));
  const shift = new Map([[62, 10], [61, 10], [31, 10], [32, 10], [33, 10], [34, 10], [63, 10], [21, 10]]);
  for (const m of D.mods) if (shift.has(m.id)) m.pos = [m.pos[0] + shift.get(m.id), m.pos[1]];
  D.mods.push({ id: 64, ...F, model: 'Split', pos: [31, 0] }, { id: 65, ...F, model: 'Split', pos: [36, 0] });
  const set = (id, params) => { D.mods.find((m) => m.id === id).params = Object.entries(params).map(([k, value]) => ({ id: Number(k), value })); };
  set(31, { 0: adsr(300), 1: adsr(500), 2: 0.8, 3: adsr(2000), 5: 0, 7: 0 });     // a drone envelope, no CV on it
  set(32, { 0: 0.9, 2: 0.1, 3: 0, 4: 0.1 });                                     // the filter open and clean
  for (let s = 0; s < 9; s++) D.mods.find((m) => m.id === 70 + s).data = { CV_mode: 0 };
  const drop = (c) => (c.outputModuleId === 62 && c.inputId === 1)              // Octasource -> WAVE CV
    || (c.outputModuleId === 1 && c.outputId === 13 && c.inputModuleId === 32)  // ch7 -> cutoff
    || (c.outputModuleId === 1 && c.outputId === 15 && c.inputModuleId === 31); // ch8 -> decay, release
  D.cables = D.cables.filter((c) => !drop(c));
  let did = 600;
  const DC = (from, out, to, inp, color) => D.cables.push({ id: did++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
  DC(1, 13, 64, 0, '#3695ef'); DC(1, 15, 65, 0, '#3695ef');                      // ch7, ch8 -> their Splits
  for (let s = 0; s < 9; s++) { DC(64, s, 70 + s, 1, '#a76ef0'); DC(65, s, 70 + s, 0, '#3695ef'); }   // -> WAVE CV, CV IN
  DC(62, 0, 63, 0, '#a76ef0');                                                  // Octasource -> Fusion Delay CV IN
  fs.writeFileSync(path.join(HERE, 'cv-erica-drone.vcv'), JSON.stringify({ ...music, zoom: 0.74, gridOffset: [0, 0], modules: D.mods, cables: D.cables }, null, 1));
  console.log(`cv-erica-drone.vcv: ${D.mods.length} modules, ${D.cables.length} cables`);
}
