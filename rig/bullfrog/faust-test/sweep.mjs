// rig/bullfrog/faust-test/sweep.mjs: two follow ups to run.mjs. Does ve.diodeLadder ever ring with Q far above
// its documented 25, and does the nlLadder's self oscillation track the cutoff (level and cents) from 100 Hz to 5 kHz.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const vendor = path.resolve(here, '../../../demo/fau/vendor');
const SR = 48000, N = SR * 3;
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'faust-sweep-'));
try {
  for (const f of ['libfaust-wasm.js', 'libfaust-wasm.data.txt', 'libfaust-wasm.wasm']) await fs.copyFile(path.join(vendor, f), path.join(tmp, f));
  const { instantiateFaustModuleFromFile, LibFaust, FaustCompiler, FaustMonoDspGenerator } = await import(pathToFileURL(path.join(vendor, 'faustwasm.mjs')).href);
  const compiler = new FaustCompiler(new LibFaust(await instantiateFaustModuleFromFile(path.join(tmp, 'libfaust-wasm.js'), path.join(tmp, 'libfaust-wasm.data.txt'), path.join(tmp, 'libfaust-wasm.wasm'))));
  const gen = async (n) => { const g = new FaustMonoDspGenerator(); await g.compile(compiler, n + Date.now(), await fs.readFile(path.join(here, 'dsp', n + '.dsp'), 'utf8'), '-ftz 2'); return g; };
  const go = async (g, set) => {
    const p = await g.createOfflineProcessor(SR, 128);
    for (const k of p.fDSPCode.getParams()) for (const [s, v] of Object.entries(set)) if (k.endsWith('/' + s)) p.fDSPCode.setParamValue(k, v);
    const x = new Float32Array(N); x[0] = 1e-6;
    const [y] = p.render([x], N);
    if (!y.every(Number.isFinite)) return { db: 'NaN' };
    let s = 0, z = [], prev = y[N - SR];
    for (let i = N - SR; i < N; i++) { s += y[i] * y[i]; if (prev <= 0 && y[i] > 0) z.push(i - 1 + (-prev) / (y[i] - prev)); prev = y[i]; }
    const hz = z.length > 2 ? (z.length - 1) * SR / (z[z.length - 1] - z[0]) : NaN;
    return { db: (10 * Math.log10(s / SR)).toFixed(1), hz };
  };
  const d = await gen('diodeLadder');
  for (const q of [25, 30, 40, 60, 100]) console.log('diodeLadder Q', q, JSON.stringify(await go(d, { nf: 0.5, res: q })));
  const n = await gen('nlLadder');
  for (const fc of [100, 250, 632.46, 1000, 2000, 5000]) {
    const r = await go(n, { fc, res: 4.5 });
    console.log('nlLadder k 4.5 fc', fc, 'rms', r.db, 'dBFS, zero crossing f', r.hz.toFixed(2), 'Hz,', (1200 * Math.log2(r.hz / fc)).toFixed(1), 'cents');
  }
  for (const k of [3.95, 4.0, 4.02, 4.1, 4.5, 5, 6]) { const r = await go(n, { fc: 632.46, res: k }); console.log('nlLadder fc 632.46 k', k, 'rms', r.db, 'dBFS', Number.isFinite(r.hz) ? r.hz.toFixed(2) + ' Hz' : ''); }
} finally { await fs.rm(tmp, { recursive: true, force: true }); }
