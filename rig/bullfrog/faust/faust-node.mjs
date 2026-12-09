// rig/bullfrog/faust/faust-node.mjs: the vendored Faust compiler in node, and the Bullfrog rendered offline with it.
// The vendored files are copied to a temp folder first: faustwasm's node loader writes a .mjs beside them.
// Nothing reaches a speaker. The engine is ../../../demo/devices/bullfrog/faust/bullfrog-faust.mjs, the page's own.

import { promises as fs, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBullfrogFaust } from '../../../demo/devices/bullfrog/faust/bullfrog-faust.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, '../../..');
export const VENDOR = path.join(REPO, 'demo/fau/vendor');
export const DSP = path.join(REPO, 'demo/devices/bullfrog/faust/bullfrog.dsp');
export const FLAGS = '-ftz 2';
export const SR = 48000;
export const BLOCK = 128;

let booted = null;
/** `{ fw, compiler, version, bootMs, cleanup }`, booted once per process. */
export function bootCompiler() {
  booted ??= (async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bullfrog-faust-'));
    for (const f of ['libfaust-wasm.js', 'libfaust-wasm.data.txt', 'libfaust-wasm.wasm']) await fs.copyFile(path.join(VENDOR, f), path.join(tmp, f));
    const fw = await import(pathToFileURL(path.join(VENDOR, 'faustwasm.mjs')).href);
    const t = performance.now();
    const mod = await fw.instantiateFaustModuleFromFile(path.join(tmp, 'libfaust-wasm.js'), path.join(tmp, 'libfaust-wasm.data.txt'), path.join(tmp, 'libfaust-wasm.wasm'));
    const compiler = new fw.FaustCompiler(new fw.LibFaust(mod));
    const bootMs = performance.now() - t;
    process.on('exit', () => { try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
    return { fw, compiler, version: compiler.version(), bootMs, cleanup: () => fs.rm(tmp, { recursive: true, force: true }) };
  })();
  return booted;
}

let n = 0;
/** Compile `code` (default: the .dsp on disk) as a mono program. Resolves `{ gen, code, ms, wasmBytes, json }`. */
export async function compileDsp(code = null, name = null) {
  const { fw, compiler } = await bootCompiler();
  code ??= await fs.readFile(DSP, 'utf8');
  const gen = new fw.FaustMonoDspGenerator();
  const t = performance.now();
  const ok = await gen.compile(compiler, name ?? `bullfrog_${process.pid}_${n++}`, code, FLAGS);
  const ms = performance.now() - t;
  if (!ok) throw new Error(compiler.getErrorMessage());
  return { gen, code, ms, wasmBytes: gen.factory.code.byteLength, json: JSON.parse(gen.factory.json) };
}

/**
 * One fresh instrument from a compiled `gen`: `{ engine, dsp, render(seconds, net), sent }`. `render` returns the left
 * speaker channel; `net` is up to four Float32Arrays, the volts on NET 1 to 4 per sample (silence where absent). The engine sets parameters on the offline DSP exactly as the page sets them on the node.
 */
export async function bootBullfrog(compiled) {
  const proc = await compiled.gen.createOfflineProcessor(SR, BLOCK);
  const dsp = proc.fDSPCode;
  const paths = dsp.getParams();
  const sent = [];
  const engine = createBullfrogFaust({ paths, send: (p, v) => { sent.push([p, v]); dsp.setParamValue(p, v); } });
  const render = (seconds, net = []) => proc.render(net, Math.ceil((seconds * SR) / BLOCK) * BLOCK)[0];
  return { engine, dsp, proc, paths, render, sent };
}
