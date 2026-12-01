// node rig/m1/vcv/make-erica-euro.mjs: writes cv-erica-euro.vcv, cv-erica-midi.vcv plus a Eurorack signature the browser
// organ has none of: a Random module's stepped voltage on a resonant filter (the sample-and-hold burble) and a little
// white noise, both through one VCA opened by CC 21 on channel 16 (the page's euro switch). With CC 21 at 0 it sounds as
// cv-erica-midi.vcv, and cv-erica-midi.vcv itself is unchanged, so loading it undoes this.
// Fundamental port numbers: VCA-2 inputs 0 EXP1, 1 LIN1, 2 IN1, 3 EXP2, 4 LIN2, 5 IN2, outputs 0 OUT1, 1 OUT2 (as
// make-music.mjs uses them); Random output 0 STEPPED, Noise output 0 WHITE, Mixer inputs 0.., output 0, read from
// Fundamental's sources, not probed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = JSON.parse(fs.readFileSync(path.join(HERE, 'cv-erica-midi.vcv'), 'utf8'));
const F = { plugin: 'Fundamental', version: p.modules.find((m) => m.plugin === 'Fundamental').version };
const P = (o) => Object.entries(o).map(([id, value]) => ({ id: Number(id), value }));
// the filter rings again: lower cutoff, resonance 0.6, the random steps on its cutoff CV
// the filter open and bright (cutoff 0.9, resonance 0.3): 0.45 with the notes two octaves down was muffled
p.modules.find((m) => m.id === 32).params = P({ 0: 0.9, 2: 0.3, 3: 0.4, 4: 0.3 });
// a held note: attack 10 ms, decay 300 ms to sustain 0.8, release 400 ms (ADSR params 0 to 3 as make-music.mjs)
const adsr = (ms) => Math.log(ms) / Math.log(1e4);
p.modules.find((m) => m.id === 31).params = P({ 0: adsr(10), 1: adsr(300), 2: 0.8, 3: adsr(400), 5: 0, 7: 0 });
p.modules.push(
  { id: 90, ...F, model: 'Random', pos: [108, 1] },
  { id: 91, ...F, model: 'VCA', pos: [117, 1], params: P({ 0: 1, 1: 0.08 }) },     // OUT2 is the noise, low
  { id: 92, ...F, model: 'Noise', pos: [122, 1] },
  { id: 93, ...F, model: 'Mixer', pos: [125, 1], params: P({ 0: 1 }) },
);
p.cables = p.cables.filter((c) => !(c.outputModuleId === 34 && c.inputModuleId === 63));   // Sum -> Fusion goes via the Mixer
let cid = 900;
const C = (from, out, to, inp, color) => p.cables.push({ id: cid++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
C(90, 0, 91, 2, '#a76ef0');            // Random STEPPED -> VCA IN1
C(3, 1, 91, 1, '#3695ef');             // CC 21 (the euro switch) -> VCA LIN1
C(91, 0, 32, 0, '#a76ef0');            // -> VCF cutoff CV
C(92, 0, 91, 5, '#f3374b');            // Noise WHITE -> VCA IN2
C(3, 1, 91, 4, '#3695ef');             // CC 21 -> VCA LIN2
C(34, 0, 93, 0, '#f3374b');            // Sum -> Mixer
C(91, 1, 93, 1, '#f3374b');            // noise -> Mixer
C(93, 0, 63, 1, '#f3374b');            // Mixer -> Fusion Delay INPUT
fs.writeFileSync(path.join(HERE, 'cv-erica-euro.vcv'), JSON.stringify(p, null, 1));
console.log(`cv-erica-euro.vcv: ${p.modules.length} modules, ${p.cables.length} cables`);

// ── cv-erica-massive.vcv: the same, as a massive drone. Under the nine Erica voices, three of Fundamental's polyphonic
// VCOs on MIDI-CV's pitch: two saws an octave down detuned against each other (FREQ -12 and -11.85 semitones) and a sine
// two octaves down, mixed with the Erica voices into the filter; a slow full envelope (400 ms in, sustain 1, 3 s out),
// the filter open and driven. Fundamental VCO: input 0 1V/OCT, outputs 0 SIN, 2 SAW; param 2 the offset in semitones
// (as make-music.mjs uses it). Mixer: inputs 0.., output 0, param 0 level.
{
  const m = JSON.parse(JSON.stringify(p));
  m.modules.find((x) => x.id === 31).params = P({ 0: adsr(25), 1: adsr(600), 2: 0.9, 3: adsr(1200), 5: 0, 7: 0 })   /* in fast (25 ms), out in 1.2 s */;
  // the filter is played: finger height (CC 22 with 54) on cutoff, gathering (CC 20 with 52) on resonance and drive.
  // VCF inputs 0 FREQ, 1 RES, 2 DRIVE; params 0 FREQ, 2 RES, 3 FREQ CV, 4 DRIVE, 5 RES CV, 6 DRIVE CV
  m.modules.find((x) => x.id === 32).params = P({ 0: 0.3, 2: 0.15, 3: 1, 4: 0.25, 5: 0.75, 6: 1 });
  m.modules.push(
    { id: 94, ...F, model: 'VCO', pos: [0, 2], params: P({ 2: -12, 5: 0.5 }) },
    { id: 95, ...F, model: 'VCO', pos: [9, 2], params: P({ 2: -11.85, 5: 0.5 }) },
    { id: 96, ...F, model: 'VCO', pos: [18, 2], params: P({ 2: -24, 5: 0.5 }) },
    { id: 97, ...F, model: 'Mixer', pos: [27, 2], params: P({ 0: 0.6 }) },
  );
  m.cables = m.cables.filter((c) => !(c.outputModuleId === 61 && c.inputModuleId === 32)      // Merge -> VCF goes via the Mixer
    && !(c.inputModuleId === 32 && c.inputId === 0));                                         // the random burble off the cutoff
  let mid = 1000;
  const M = (from, out, to, inp, color) => m.cables.push({ id: mid++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
  for (const v of [94, 95, 96]) M(2, 0, v, 0, '#3695ef');                   // MIDI-CV PITCH -> each VCO 1V/OCT
  M(94, 2, 97, 0, '#f3374b'); M(95, 2, 97, 1, '#f3374b'); M(96, 0, 97, 2, '#f3374b');   // saw, saw, sine -> Mixer
  M(61, 0, 97, 3, '#f3374b');                                               // the Erica voices -> Mixer
  M(97, 0, 32, 3, '#f3374b');                                               // -> VCF in
  M(3, 2, 32, 0, '#3695ef');                                                 // CC 22 height -> cutoff
  M(3, 0, 32, 1, '#3695ef'); M(3, 0, 32, 2, '#3695ef');                    // CC 20 gathering -> resonance, drive
  fs.writeFileSync(path.join(HERE, 'cv-erica-massive.vcv'), JSON.stringify(m, null, 1));
  console.log(`cv-erica-massive.vcv: ${m.modules.length} modules, ${m.cables.length} cables`);
}
