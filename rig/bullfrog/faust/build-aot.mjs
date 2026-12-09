// rig/bullfrog/faust/build-aot.mjs: bullfrog.dsp compiled ahead of time into one .json beside it (the wasm in
// base64), so the page plays it with faustwasm.mjs alone and never downloads the 6 MB compiler. One .json because
// the site build deploys a concept folder's .json and .mjs but not .wasm or .dsp.
//   node rig/bullfrog/faust/build-aot.mjs            write demo/devices/bullfrog/faust/bullfrog-aot.json
//   node rig/bullfrog/faust/build-aot.mjs --check    exit 1 when the file is stale against the .dsp or the compiler

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { compileDsp, bootCompiler, DSP, REPO, FLAGS } from './faust-node.mjs';

export const AOT = path.join(REPO, 'demo/devices/bullfrog/faust/bullfrog-aot.json');
export const sha = (s) => createHash('sha256').update(s).digest('hex');

/** The file's content for the .dsp on disk, compiled now. */
export async function buildAot() {
  const code = readFileSync(DSP, 'utf8');
  const c = await compileDsp(code, 'bullfrog');
  const { version } = await bootCompiler();
  return {
    name: 'bullfrog', mono: true, faust: version, flags: FLAGS, source: sha(code), dspSha: c.gen.factory.shaKey,
    bytes: c.wasmBytes, dsp: c.gen.factory.json, wasm: Buffer.from(c.gen.factory.code).toString('base64'),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fresh = await buildAot();
  if (process.argv.includes('--check')) {
    const now = existsSync(AOT) ? JSON.parse(readFileSync(AOT, 'utf8')) : null;
    const same = now && now.source === fresh.source && now.faust === fresh.faust && now.wasm === fresh.wasm;
    console.log(same ? `fresh: ${fresh.bytes} B wasm, source ${fresh.source.slice(0, 12)}` : 'STALE: run node rig/bullfrog/faust/build-aot.mjs');
    process.exit(same ? 0 : 1);
  }
  writeFileSync(AOT, `${JSON.stringify(fresh)}\n`);
  console.log(`wrote ${path.relative(REPO, AOT)}: ${fresh.bytes} B wasm, ${readFileSync(AOT).length} B file, Faust ${fresh.faust}`);
}
