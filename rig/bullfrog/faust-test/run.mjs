// rig/bullfrog/faust-test/run.mjs: does a Faust ladder self oscillate, and does an input pull on it.
// Node only, no AudioContext, no sound. The vendored compiler is copied to a temp dir first, because
// faustwasm's Node loader writes a temporary .mjs next to libfaust-wasm.js and the repo copy stays untouched.
// Run: node rig/bullfrog/faust-test/run.mjs   (writes results.json beside this file)

import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const vendor = path.join(repo, 'demo/fau/vendor');
const SR = 48000;
const SECONDS = 3;
const N = SR * SECONDS;
const FC = 632.46;
const FLAGS = '-ftz 2';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'faust-test-'));
try {
  for (const f of ['libfaust-wasm.js', 'libfaust-wasm.data.txt', 'libfaust-wasm.wasm']) {
    await fs.copyFile(path.join(vendor, f), path.join(tmp, f));
  }
  const fw = await import(pathToFileURL(path.join(vendor, 'faustwasm.mjs')).href);
  const { instantiateFaustModuleFromFile, LibFaust, FaustCompiler, FaustMonoDspGenerator } = fw;

  let t = performance.now();
  const mod = await instantiateFaustModuleFromFile(
    path.join(tmp, 'libfaust-wasm.js'), path.join(tmp, 'libfaust-wasm.data.txt'), path.join(tmp, 'libfaust-wasm.wasm'));
  const compiler = new FaustCompiler(new LibFaust(mod));
  const bootMs = performance.now() - t;
  const version = compiler.version();

  // name, file, resonance settings [label, value], whether the cutoff slider is Hz (fc) or normFreq (nf)
  const FILTERS = [
    { name: 'moog_vcf', fcHz: true, zero: 0, at: [['max 1 (clamped 0.999999)', 1], ['below 0.95', 0.95]] },
    { name: 'moog_vcf_2bn', fcHz: true, zero: 0, at: [['max 1', 1], ['below 0.95', 0.95]] },
    { name: 'moogLadder', fcHz: false, zero: 0.707107, at: [['max Q 25 (k 4)', 25], ['below Q 24', 24], ['over Q 26 (k 4.17)', 26]] },
    { name: 'diodeLadder', fcHz: false, zero: 0.707107, at: [['max Q 25', 25], ['below Q 24', 24], ['over Q 26', 26]] },
    { name: 'korg35LPF', fcHz: false, zero: 0.707107, at: [['max Q 10 (K 2)', 10], ['below Q 9.5', 9.5], ['over Q 10.5', 10.5]] },
    { name: 'oberheimLPF', fcHz: false, zero: 0.5, at: [['max Q 10', 10], ['below Q 9.5', 9.5], ['over Q 1e6 (R 0)', 1e6]] },
    { name: 'nlLadder', fcHz: true, zero: 0, at: [['k 4.5', 4.5], ['k 4.05', 4.05], ['below k 3.9', 3.9]] },
  ];

  const results = { version, bootMs, sr: SR, fc: FC, flags: FLAGS, filters: [] };

  for (const F of FILTERS) {
    const code = await fs.readFile(path.join(here, 'dsp', `${F.name}.dsp`), 'utf8');
    const gen = new FaustMonoDspGenerator();
    t = performance.now();
    const ok = await gen.compile(compiler, `${F.name}_${Date.now()}`, code, FLAGS);
    const compileMs = performance.now() - t;
    if (!ok) { results.filters.push({ name: F.name, error: compiler.getErrorMessage() }); continue; }
    const wasmBytes = gen.factory.code.byteLength;

    const run = async (res, input) => {
      const proc = await gen.createOfflineProcessor(SR, 128);
      const dsp = proc.fDSPCode;
      for (const p of dsp.getParams()) {
        if (p.endsWith('/fc')) dsp.setParamValue(p, FC);
        if (p.endsWith('/nf')) dsp.setParamValue(p, 0.5);
        if (p.endsWith('/res')) dsp.setParamValue(p, res);
      }
      const t0 = performance.now();
      const [out] = proc.render([input], N);
      return { out, ms: performance.now() - t0 };
    };

    const entry = { name: F.name, compileMs, wasmBytes, params: null, runs: [] };
    {
      const proc = await gen.createOfflineProcessor(SR, 128);
      entry.params = proc.fDSPCode.getParams();
    }
    const settings = [['zero (control)', F.zero], ...F.at];
    let renderMs = [];
    for (const [label, res] of settings) {
      for (const seed of [1e-6, 0.1]) {
        const input = new Float32Array(N); input[0] = seed;
        const { out, ms } = await run(res, input);
        renderMs.push(ms);
        entry.runs.push({ label, res, seed, input: `silent, seed ${seed}`, ...measure(out, null) });
      }
    }
    // the input pull, at the first `at` setting (the maximum), and at zero for reference
    for (const [label, res] of [settings[1], settings[0]]) {
      const silent = entry.runs.find((r) => r.label === label && r.seed === 1e-6);
      const f0 = silent.level > -100 && Number.isFinite(silent.peakHz) ? silent.peakHz : FC;
      for (const db of [-40, -20, -6]) {
        const a = 10 ** (db / 20);
        const input = new Float32Array(N);
        for (let i = 0; i < N; i++) input[i] = ((i * 220 / SR) % 1) < 0.5 ? a : -a;
        input[0] += 1e-6;
        const { out, ms } = await run(res, input);
        renderMs.push(ms);
        entry.runs.push({ label, res, input: `220 Hz pulse ${db} dBFS`, f0, ...measure(out, f0) });
      }
    }
    entry.cpu = Math.max(...renderMs) / 1000 / SECONDS;
    entry.cpuMedian = renderMs.sort((x, y) => x - y)[renderMs.length >> 1] / 1000 / SECONDS;
    results.filters.push(entry);
  }

  await fs.writeFile(path.join(here, 'results.json'), JSON.stringify(results, null, 1));
  print(results);
} finally {
  await fs.rm(tmp, { recursive: true, force: true });
}

// Level, FFT peak and drift over the tail. With f0, also the component within 15 Hz of f0.
function measure(x, f0) {
  const finite = x.every(Number.isFinite);
  if (!finite) return { level: NaN, peakHz: NaN, cents: NaN, driftDb: NaN, note: 'NaN or inf (blew up)' };
  const rms = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  const last = x.subarray(N - SR);
  let peak = 0; for (const v of last) peak = Math.max(peak, Math.abs(v));
  const level = db(rms(N - SR, N));
  const win = SR / 10; const w = [];
  for (let a = N - 2 * SR; a < N; a += win) w.push(db(rms(a, a + win)));
  const driftDb = Math.max(...w) - Math.min(...w);
  const spec = spectrum(last);
  const top = peakIn(spec, 20, 5000);
  const r = { level, peakDb: db(peak), peakHz: top.hz, peakAmpDb: top.db, cents: 1200 * Math.log2(top.hz / FC), driftDb,
    lastMinusPrevDb: level - db(rms(N - 2 * SR, N - SR)) };
  if (f0) {
    const near = peakIn(spec, f0 - 15, f0 + 15);
    r.atF0 = { hz: near.hz, db: near.db, centsFromF0: 1200 * Math.log2(near.hz / f0) };
    r.at660 = peakIn(spec, 655, 665);
  }
  return r;
}

// Hann windowed magnitude spectrum of 48000 samples, zero padded to 65536; amplitude in dB of a sine's peak.
function spectrum(x) {
  const M = 65536; const re = new Float64Array(M); const im = new Float64Array(M);
  let wsum = 0;
  for (let i = 0; i < x.length; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (x.length - 1)); re[i] = x[i] * w; wsum += w; }
  fft(re, im);
  const mag = new Float64Array(M / 2);
  for (let k = 0; k < M / 2; k++) mag[k] = 2 * Math.hypot(re[k], im[k]) / wsum;
  return { mag, df: SR / M };
}
function peakIn({ mag, df }, lo, hi) {
  let best = -1; let bv = -1;
  for (let k = Math.ceil(lo / df); k <= Math.floor(hi / df); k++) if (mag[k] > bv) { bv = mag[k]; best = k; }
  const L = (k) => 20 * Math.log10(mag[k] + 1e-30);
  const a = L(best - 1); const b = L(best); const c = L(best + 1);
  const d = (a - 2 * b + c) === 0 ? 0 : 0.5 * (a - c) / (a - 2 * b + c);
  return { hz: (best + d) * df, db: b - 0.25 * (a - c) * d };
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len; const wr = Math.cos(ang); const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1; let ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ar = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
        const ai = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j + len / 2] = re[i + j] - ar; im[i + j + len / 2] = im[i + j] - ai;
        re[i + j] += ar; im[i + j] += ai;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

function print(r) {
  const f = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : String(v));
  console.log(`Faust ${r.version}, flags ${r.flags}, compiler boot ${f(r.bootMs, 0)} ms, ${r.sr} Hz, fc ${r.fc} Hz`);
  for (const e of r.filters) {
    if (e.error) { console.log(`\n${e.name}: COMPILE ERROR ${e.error}`); continue; }
    console.log(`\n${e.name}: compile ${f(e.compileMs, 0)} ms, wasm ${e.wasmBytes} B, render cpu median ${f(e.cpuMedian * 100, 3)} % max ${f(e.cpu * 100, 3)} %`);
    for (const x of e.runs) {
      let s = `  ${x.label.padEnd(26)} ${x.input.padEnd(22)} rms ${f(x.level).padStart(7)} dBFS  peak ${f(x.peakHz)} Hz (${f(x.cents, 0)} c, ${f(x.peakAmpDb)} dB)  drift ${f(x.driftDb, 2)} dB  last-prev ${f(x.lastMinusPrevDb, 2)} dB`;
      if (x.atF0) s += `  @f0 ${f(x.atF0.hz)} Hz ${f(x.atF0.db)} dB (${f(x.atF0.centsFromF0, 0)} c)  @660 ${f(x.at660.db)} dB`;
      if (x.note) s += `  ${x.note}`;
      console.log(s);
    }
  }
}
