// node rig/m1/vcv/make-erica-midi.mjs: writes cv-erica-midi.vcv, cv-erica-drone.vcv with its input over MIDI instead of
// OSC. trowaSoft cvOSCcv crashed Rack four times on 2026-12-01 (its receive thread, under load and on packets arriving
// at start); VCV's own MIDI-CV reads IAC Driver Bus 1, channel 16 (15 counted from 0), 9 voices, reusing a voice per
// note: pitch to the nine VCOs, velocity (finger height) to their WAVE CV, gate to the ADSR, and CC 20 with 52 (gathering, 14 bit, lsbMode) from
// MIDI-CC to every VCO's CV IN (crush). Data keys from VCV Rack v2's src/core/MIDI_CV.cpp and MIDI_CC.cpp, read not
// measured: if a module shows no device, pick IAC Driver Bus 1, channel 16 on its display.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = JSON.parse(fs.readFileSync(path.join(HERE, 'cv-erica-drone.vcv'), 'utf8'));
const core = { plugin: 'Core', version: p.modules.find((m) => m.model === 'AudioInterface2').version };
const midi = { driver: 1, deviceName: 'IAC Driver Bus 1', channel: 15 };
const GONE = new Set([1, 65]);                                      // cvOSCcv, and the Split for ch8
p.modules = p.modules.filter((m) => !GONE.has(m.id));
p.cables = p.cables.filter((c) => !GONE.has(c.outputModuleId) && !GONE.has(c.inputModuleId));
p.modules.push(
  { id: 2, ...core, model: 'MIDIToCVInterface', pos: [0, 0], data: { pwRange: 2, smooth: false, channels: 9, polyMode: 1, clockDivision: 24, lastPitch: 8192, lastMod: 0, midi } },
  { id: 3, ...core, model: 'MIDICCToCVInterface', pos: [9, 0], data: { ccs: Array.from({ length: 16 }, (_, i) => 20 + i), smooth: true, mpeMode: false, lsbMode: true, midi } },
);
let cid = 800;
const C = (from, out, to, inp, color) => p.cables.push({ id: cid++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
C(2, 0, 60, 0, '#3695ef');                                          // PITCH -> Split -> each VCO 1V/OCT
C(2, 2, 64, 0, '#a76ef0');                                          // VELOCITY -> Split -> each VCO WAVE CV
C(2, 1, 31, 4, '#00b56e');                                          // GATE -> ADSR
for (let s = 0; s < 9; s++) C(3, 0, 70 + s, 0, '#3695ef');          // CC 20 -> every VCO CV IN (crush)
fs.writeFileSync(path.join(HERE, 'cv-erica-midi.vcv'), JSON.stringify(p, null, 1));
console.log(`cv-erica-midi.vcv: ${p.modules.length} modules, ${p.cables.length} cables`);
