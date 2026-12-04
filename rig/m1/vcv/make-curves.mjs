// node rig/m1/vcv/make-curves.mjs: writes vru/curves.vcv, the Video Research Unit patch /remote/curves/ plays, from the
// plugin's own demo 1 (two VCOs a fifth apart on Scope Trace) and demo 3's Feedback and Deflection Yoke settings, both
// kept beside it as they were published (GPL-3.0, github.com/kvarnelis/VideoResearchUnit, patches/).
// Notes arrive on IAC Driver Bus 1, any channel (the studio agent's midisend): pitch to both VCOs, velocity to Scope
// Trace INTENSITY, the gate to its Z (the beam is on while a key is held; Feedback keeps the trail). CC 20 to 23 from the
// page's knobs: Feedback ZOOM and ROTATE, Scope Trace HUE, Deflection Yoke DEPTH. Rack's own sound drives the Yoke's
// H coil, so what you hear bends the picture. Syphon Out `curves` is what OBS captures, so no window crop is needed.
// Port and param ids from VRU's src/*.cpp enums (2.5.0) and VCV Rack v2's Core MIDI_CV / MIDI_CC, read not measured.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(fs.readFileSync(path.join(HERE, 'vru', f), 'utf8'));
const p = read('vru-1-scope-trace-lissajous.vcv');
const tunnel = read('vru-3-feedback-tunnel.vcv');
const byModel = (q, model) => JSON.parse(JSON.stringify(q.modules.find((m) => m.model === model)));
const ID = { scope: 1, display: 2, notes: 3, vcoA: 4, vcoB: 5, vca: 9, audio: 10, midi: 20, cc: 21, feedback: 22, yoke: 23, syphon: 24 };
// VRU 2.5.0 enums (src/ScopeTrace.cpp, Feedback.cpp, DeflectionYoke.cpp, SyphonOut.cpp, Display.cpp)
const SCOPE_IN = { z: 2, hue: 11, intensity: 13 }, SCOPE_OUT = { bus: 0 };
const FEEDBACK_IN = { bus: 0, zoom: 1, rotate: 2 }, FEEDBACK_OUT = { bus: 0 };
const YOKE_IN = { bus: 0, xBend: 1, depth: 3 }, YOKE_OUT = { bus: 0 };
const DISPLAY_IN = { a: 0 }, SYPHON_IN = { bus: 0 };
// Core MIDI_CV outputs: 0 pitch, 1 gate, 2 velocity; MIDI_CC outputs follow the `ccs` list
const MIDI_OUT = { pitch: 0, gate: 1, velocity: 2 }, VCO_IN = { pitch: 0 }, VCA_OUT = { l: 0 };
export const CURVES_CCS = { zoom: 20, rotate: 21, hue: 22, bend: 23 };

const core = { plugin: 'Core', version: p.modules.find((m) => m.model === 'AudioInterface2').version };
const vru = { plugin: 'VideoResearchUnit', version: p.modules.find((m) => m.plugin === 'VideoResearchUnit').version };
const midi = { driver: 1, deviceName: 'IAC Driver Bus 1', channel: -1 };
p.modules.find((m) => m.id === ID.audio).data = { audio: { driver: 5, deviceName: 'MacBook Pro Speakers', sampleRate: 48000, blockSize: 256, inputOffset: 0, outputOffset: 0 }, dcFilter: true };
p.modules.find((m) => m.id === ID.notes).data = { text: 'Curves (positron.studio/remote/curves/), written by rig/m1/vcv/make-curves.mjs.\nKeys: pitch to both VCOs a fifth apart, velocity to INTENSITY, the gate to Z.\nKnobs: CC 20 zoom, 21 rotate, 22 hue, 23 bend.\nRack\'s sound drives the Deflection Yoke. Syphon Out "curves" is what OBS streams.' };
p.modules.push(
  { id: ID.midi, ...core, model: 'MIDIToCVInterface', pos: [0, 2], params: [], data: { pwRange: 2, smooth: false, channels: 1, polyMode: 0, clockDivision: 24, lastPitch: 8192, lastMod: 0, midi } },
  { id: ID.cc, ...core, model: 'MIDICCToCVInterface', pos: [9, 2], params: [], data: { ccs: Array.from({ length: 16 }, (_, i) => 20 + i), smooth: true, mpeMode: false, lsbMode: false, midi } },
  { ...byModel(tunnel, 'Feedback'), id: ID.feedback, pos: [18, 2] },
  { ...byModel(tunnel, 'DeflectionYoke'), id: ID.yoke, pos: [30, 2] },
  { id: ID.syphon, ...vru, model: 'SyphonOut', pos: [48, 2], params: [{ id: 0, value: 1 }], data: { serverLabel: 'curves' } },
);
for (const m of p.modules) { m.leftModuleId = null; m.rightModuleId = null; }
// the chain: Scope Trace, Feedback, Deflection Yoke, then Display and Syphon Out (not straight into the Display)
p.cables = p.cables.filter((c) => !(c.outputModuleId === ID.scope && c.inputModuleId === ID.display));
let cid = 900;
const C = (from, out, to, inp, color) => p.cables.push({ id: cid++, outputModuleId: from, outputId: out, inputModuleId: to, inputId: inp, color });
const VIDEO = '#a76ef0', NOTE = '#f3374b', CC = '#3695ef', SOUND = '#ffb437';
C(ID.scope, SCOPE_OUT.bus, ID.feedback, FEEDBACK_IN.bus, VIDEO);
C(ID.feedback, FEEDBACK_OUT.bus, ID.yoke, YOKE_IN.bus, VIDEO);
C(ID.yoke, YOKE_OUT.bus, ID.display, DISPLAY_IN.a, VIDEO);
C(ID.yoke, YOKE_OUT.bus, ID.syphon, SYPHON_IN.bus, VIDEO);
C(ID.midi, MIDI_OUT.pitch, ID.vcoA, VCO_IN.pitch, NOTE);
C(ID.midi, MIDI_OUT.pitch, ID.vcoB, VCO_IN.pitch, NOTE);
C(ID.midi, MIDI_OUT.velocity, ID.scope, SCOPE_IN.intensity, NOTE);
C(ID.midi, MIDI_OUT.gate, ID.scope, SCOPE_IN.z, NOTE);
C(ID.cc, 0, ID.feedback, FEEDBACK_IN.zoom, CC);                    // CC 20
C(ID.cc, 1, ID.feedback, FEEDBACK_IN.rotate, CC);                  // CC 21
C(ID.cc, 2, ID.scope, SCOPE_IN.hue, CC);                           // CC 22
C(ID.cc, 3, ID.yoke, YOKE_IN.depth, CC);                           // CC 23
C(ID.vca, VCA_OUT.l, ID.yoke, YOKE_IN.xBend, SOUND);               // the sound bends the raster
fs.writeFileSync(path.join(HERE, 'vru', 'curves.vcv'), JSON.stringify(p, null, 1));
console.log(`vru/curves.vcv: ${p.modules.length} modules, ${p.cables.length} cables`);
