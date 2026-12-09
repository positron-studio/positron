// rig/formant/faust/faust-node.mjs: formant.dsp compiled by the vendored Faust compiler in node and rendered offline.
// The compiler boot is the Bullfrog's (rig/bullfrog/faust/faust-node.mjs), imported. Nothing reaches a speaker.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { bootCompiler, compileDsp as compileAny, REPO, FLAGS } from '../../bullfrog/faust/faust-node.mjs';
import { createFormantFaust } from '../../../demo/devices/formant/faust/formant-faust.mjs';

export { bootCompiler, REPO, FLAGS };
export const DSP = path.join(REPO, 'demo/devices/formant/faust/formant.dsp');
export const SR = 48000;
export const BLOCK = 128;

let n = 0;
/** Compile `code` (default: formant.dsp on disk). Resolves `{ gen, code, ms, wasmBytes, json }`. */
export const compileDsp = (code = null, name = null) => compileAny(code ?? readFileSync(DSP, 'utf8'), name ?? `formant_${process.pid}_${n++}`);

/**
 * One fresh instrument from a compiled `gen`: `{ engine, dsp, render(seconds), probe(id), sent }`. `render` returns
 * the left speaker channel, or the volts of the output jack `probe(id)` names (`probe(null)` is the speaker again).
 */
export async function bootFormant(compiled) {
  const proc = await compiled.gen.createOfflineProcessor(SR, BLOCK);
  const dsp = proc.fDSPCode;
  const paths = dsp.getParams();
  const sent = [];
  const engine = createFormantFaust({ paths, send: (p, v) => { sent.push([p, v]); dsp.setParamValue(p, v); } });
  const render = (seconds) => proc.render([], Math.ceil((seconds * SR) / BLOCK) * BLOCK)[0];
  const probeAt = paths.find((p) => p.endsWith('/probe'));
  const probe = (id) => dsp.setParamValue(probeAt, id ? engine.sources[id] : 0);
  return { engine, dsp, proc, paths, render, probe, sent };
}
