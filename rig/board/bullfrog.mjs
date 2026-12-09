// The Bullfrog on the board: rig/bullfrog/faust/posbullfrog (bullfrog.dsp compiled here by
// rig/bullfrog/faust/build.sh) as a JACK source summed into the capture beside Plaits, so it reaches a
// listener the way every board instrument does: the capture's PCM frames on the relay room or the direct path.
// Verbs: audio.start/stop {source: 'bullfrog'}, note.on/off/panic {node: 'bullfrog'}, bullfrog.set,
// bullfrog.patch, bullfrog.stats. rig/bullfrog/faust/pi.md has the build and its measurements.

import { spawn, execFileSync } from 'node:child_process';
import { accessSync, constants as FS } from 'node:fs';
import { join } from 'node:path';
import { JACK_ENDS, jackRows } from '../../demo/shell/graph-registry.mjs';
import { ensureJackd, ensureCapture, releaseCapture, setStandingRows, wire } from './jacksynth.mjs';
import { lineReader, parseLine } from './plaits.mjs';

export const READY_MS = 5000;
export const QUIT_GRACE_MS = 1000;
/** A page that has said nothing for this long has its gate and manual let go. */
export const QUIET_MS = 15000;

/** Every control bullfrog.dsp has, by the label posbullfrog keys it on. A jack input takes a source index. */
export const CONTROLS = Object.freeze(['note', 'gate', 'manual', 'bend', 'wheel', 'cvin', 'gatein', 'tune', 'shape', 'shapecv',
  'fmamt', 'voct', 'fmin', 'shcv', 'pwmcv', 'in1', 'sinelvl', 'in2', 'pulselvl', 'in3', 'noiselvl', 'vcfcv1', 'cv1lvl', 'vcfcv2',
  'cutoff', 'reso', 'vcfin', 'vcaoffset', 'vcacv1', 'vcacv1lvl', 'vcacv2', 'vcain', 'time', 'feedback', 'drywet', 'gate1', 'loop1',
  'attack1', 'attackcv', 'release1', 'releasecv', 'gate2', 'loop2', 'attack2', 'release2', 'rate', 'gated', 'shcvin', 'divin', 'volume']);

/** Source indices for a cable (`SOURCES` in demo/devices/bullfrog/faust/bullfrog-faust.mjs, the ones used here). */
export const SRC = Object.freeze({ silent: 0, gatesum: 1, mixout: 15, vcfout: 14, eg1out: 21 });

// What a preset sets; everything else keeps the program's default. `keys` is a played voice: the mix
// through the VCF into the VCA, opened by EG 1 on the gate. `drone` is pi.md's measured patch, VCA held open.
const VOICE = { vcfin: SRC.mixout, vcain: SRC.vcfout, sinelvl: 0.7, pulselvl: 0.5, cutoff: 0.6, reso: 0.3, feedback: 0.4, drywet: 0.3 };
export const PRESETS = Object.freeze({
  keys: { ...VOICE, vcaoffset: 0, vcacv1: SRC.eg1out, vcacv1lvl: 1, attack1: 0.05, release1: 0.35, manual: 0 },
  drone: { ...VOICE, vcacv1: SRC.silent, vcacv1lvl: 0, vcaoffset: 1, manual: 1 },
});

const num = (v) => String(Number((+v).toFixed(6)));
export function encodeSet(id, v) {
  if (!CONTROLS.includes(id)) throw new Error(`${id} is not a control of bullfrog.dsp`);
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${id}: ${v} is not a finite number`);
  return `set ${id} ${num(v)}\n`;
}

// Notes, controls and presets with no process: every verb becomes `set` lines through `send`.
export function createBullfrogCore({ send, now = () => Date.now(), heardAt = null } = {}) {
  const values = new Map();
  const heard = new Map();
  const held = [];   // notes held, newest last: the Bullfrog is monophonic, the last note sounds
  let holder = null, preset = null;
  const stat = { on: 0, off: 0, sets: 0, presets: 0, panics: 0, quietReleased: 0, refused: 0, reasons: {} };
  const refuse = (reason) => { stat.refused++; stat.reasons[reason] = (stat.reasons[reason] || 0) + 1; return { ok: false, reason }; };
  const touch = (from) => { if (from) heard.set(from, now()); };
  const lastHeard = (from) => Math.max(heard.get(from) ?? -Infinity, heardAt?.(from) ?? -Infinity);
  const put = (id, v) => { values.set(id, v); send(encodeSet(id, v)); };

  function set(msg = {}, { from = null } = {}) {
    touch(from);
    const pairs = Array.isArray(msg.pairs) ? msg.pairs : [[msg.name ?? msg.id, msg.v ?? msg.value]];
    for (const [id, v] of pairs) {
      if (!CONTROLS.includes(id)) return refuse(`${JSON.stringify(id)} is not a control of bullfrog.dsp`);
      if (typeof v !== 'number' || !Number.isFinite(v)) return refuse(`${id} is not a finite number`);
    }
    for (const [id, v] of pairs) put(id, v);
    if (pairs.some(([id, v]) => (id === 'manual' || id === 'gate') && v)) holder = from ?? holder;
    stat.sets += pairs.length;
    return { ok: true, n: pairs.length };
  }
  function loadPreset(msg = {}, { from = null } = {}) {
    touch(from);
    const p = PRESETS[msg.name];
    if (!p) return refuse(`no preset ${JSON.stringify(msg.name)}; there are ${Object.keys(PRESETS).join(', ')}`);
    for (const [id, v] of Object.entries(p)) put(id, v);
    if (p.manual) holder = from ?? holder;
    preset = msg.name; stat.presets++;
    return { ok: true, name: msg.name };
  }
  function noteOn(msg = {}, { from = null } = {}) {
    touch(from);
    const note = msg.note;
    if (!Number.isInteger(note) || note < 0 || note > 127) return refuse('not a note');
    const i = held.indexOf(note); if (i >= 0) held.splice(i, 1);
    held.push(note);
    put('note', note); put('gate', 1);
    holder = from ?? holder; stat.on++;
    return { ok: true, note };
  }
  function noteOff(msg = {}, { from = null } = {}) {
    touch(from);
    const i = held.indexOf(msg.note);
    if (i < 0) return { ok: true, held: false };
    held.splice(i, 1); stat.off++;
    if (held.length) put('note', held[held.length - 1]); else put('gate', 0);
    return { ok: true, held: true };
  }
  function panic({ from = null } = {}) {
    touch(from);
    const n = held.length;
    held.length = 0; put('gate', 0); put('manual', 0);
    stat.panics++;
    return { ok: true, released: n };
  }
  /** Lets go of a gate whose page has gone quiet; a drone nobody is listening to is a drone nobody stops. */
  function sweep() {
    if (!holder || !(held.length || values.get('manual'))) return;
    if (now() - lastHeard(holder) > QUIET_MS) { stat.quietReleased++; panic(); holder = null; }
  }
  return { set, loadPreset, noteOn, noteOff, panic, sweep, touch,
    stats: () => ({ preset, held: [...held], holder, values: Object.fromEntries(values), ...stat, reasons: { ...stat.reasons } }) };
}

// ── the service ─────────────────────────────────────────────────────────────

const VERBS = new Set(['bullfrog.set', 'bullfrog.patch', 'bullfrog.stats']);
export function isForBullfrog(msg) {
  if (!msg) return false;
  if (VERBS.has(msg.type)) return true;
  if ((msg.type === 'audio.start' || msg.type === 'audio.stop') && msg.source === 'bullfrog') return true;
  return /^note\.(on|off|panic)$/.test(msg.type) && msg.node === 'bullfrog';
}

export function createBullfrogService({ start = startPosBullfrog, log = () => {}, onFrame = null, now = () => Date.now(),
  heardAt = null, sweepMs = 1000 } = {}) {
  let host = null, core = null, starting = null, timer = null, exits = 0, lastExit = null;

  function attach(h) {
    host = h;
    core = createBullfrogCore({ send: (line) => host?.send(line), now, heardAt });
    h.onExit?.((why) => {
      if (host !== h) return;
      exits++; lastExit = why;
      log(`posbullfrog exited (${why}), the Bullfrog is no longer sounding`, 'bad');
      detach();
    });
    timer = setInterval(() => core?.sweep(), sweepMs);
    timer.unref?.();
  }
  function detach() { clearInterval(timer); timer = null; const was = host; host = null; core = null; return was; }
  async function up() {
    if (host) return { ok: true, already: true };
    if (starting) return starting;
    starting = (async () => {
      const h = await start({ onLog: log, onFrame }).catch((e) => ({ ok: false, reason: e.message }));
      if (!h.ok) return h;
      attach(h);
      return { ok: true, already: false };
    })().finally(() => { starting = null; });
    return starting;
  }
  function down() {
    const was = detach();
    if (!was) return { ok: true, was: null };
    was.stop();
    return { ok: true, was: 'bullfrog' };
  }
  const status = () => ({ ok: !!host, source: 'bullfrog', up: !!host, exits, lastExit, jack: JACK_ENDS.bullfrog,
    available: bullfrogAvailable(), ...(host ? host.status() : {}) });
  const notUp = 'the Bullfrog is not running on this board, send audio.start {source: "bullfrog"} first';

  async function handle(msg, reply) {
    const from = msg.from ?? null;
    core?.touch(from);
    switch (msg.type) {
      case 'audio.start': {
        const r = await up();
        if (r.ok && msg.preset) core?.loadPreset({ name: msg.preset }, { from });
        return reply('audio.started', r.ok ? { ...status(), already: r.already } : { ok: false, source: 'bullfrog', reason: r.reason });
      }
      case 'audio.stop':
        return reply('audio.stopped', { ...down(), source: 'bullfrog' });
      case 'note.on':
        if (!core) return reply('note.ack', { node: 'bullfrog', note: msg.note, dropped: true, reason: notUp });
        return reply('note.ack', { node: 'bullfrog', ...core.noteOn(msg, { from }) });
      case 'note.off':
        return reply('note.ack', { node: 'bullfrog', note: msg.note, ...(core ? core.noteOff(msg, { from }) : {}) });
      case 'note.panic':
        return reply('note.ack', { node: 'bullfrog', panic: true, ...(core ? core.panic({ from }) : {}) });
      case 'bullfrog.set':
        return reply('bullfrog.set', core ? core.set(msg, { from }) : { ok: false, reason: notUp });
      case 'bullfrog.patch':
        return reply('bullfrog.patch', core ? core.loadPreset(msg, { from }) : { ok: false, reason: notUp });
      case 'bullfrog.stats':
        return reply('bullfrog.stats', { ...status(), ...(core ? core.stats() : {}), cpu: host ? host.cpu() : null });
      default:
        return undefined;
    }
  }
  return { handles: isForBullfrog, handle, status, stop: down, core: () => core };
}

// ── the process, on the board ───────────────────────────────────────────────

const HERE = new URL('.', import.meta.url).pathname;
export const BULLFROG_BIN = join(HERE, '..', 'bullfrog', 'faust', 'posbullfrog');
const sh = (cmd) => { try { return execFileSync('bash', ['-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch { return ''; } };
const isExec = (f) => { try { accessSync(f, FS.X_OK); return true; } catch { return false; } };
export const bullfrogAvailable = () => isExec(BULLFROG_BIN) && !!sh('command -v jackd').trim();

/** utime + stime of a pid in clock ticks, from /proc (100 a second on this kernel). */
const ticks = (pid) => { try { const f = sh(`cat /proc/${pid}/stat`).split(') ')[1].split(' '); return +f[11] + +f[12]; } catch { return null; } };

export async function startPosBullfrog({ onLog, onFrame, bin = BULLFROG_BIN } = {}) {
  const t0 = Date.now();
  if (!isExec(bin)) return { ok: false, reason: 'posbullfrog is not built on this board: run rig/bullfrog/faust/build.sh, which needs faust and libjack-jackd2-dev' };
  const j = await ensureJackd({ onLog });
  if (!j.ok) return { ok: false, reason: j.reason };
  sh('pkill -9 -x posbullfrog');
  const proc = spawn(bin, [], { stdio: ['pipe', 'pipe', 'pipe'] });
  proc.stdin.on('error', () => {});
  const out = lineReader();
  const exitFns = [];
  let stopping = false, exited = null, readyFn = null;
  proc.stdout.on('data', (d) => {
    for (const text of out.push(d)) {
      const m = parseLine(text);
      if (!m) { onLog?.(`posbullfrog: ${text}`); continue; }
      if (m.kind === 'ready' || m.kind === 'fail') { readyFn?.(m); readyFn = null; continue; }
      onLog?.(`posbullfrog ${m.kind}: ${m.body.reason ?? text}`);
    }
  });
  proc.stderr.on('data', (d) => {
    for (const l of String(d).split('\n').map((x) => x.trim()).filter(Boolean)) {
      if (!/^Cannot lock down \d+ byte memory area/.test(l)) onLog?.(`posbullfrog: ${l}`);
    }
  });
  proc.on('exit', (code, sig) => {
    exited = sig ?? code;
    readyFn?.(null); readyFn = null;
    if (!stopping) for (const fn of exitFns) fn(String(exited));
  });
  const first = await new Promise((resolve) => {
    const t = setTimeout(() => { readyFn = null; resolve(null); }, READY_MS);
    readyFn = (m) => { clearTimeout(t); resolve(m); };
  });
  if (first?.kind !== 'ready') {
    try { proc.kill('SIGKILL'); } catch { /* gone */ }
    return { ok: false, reason: first?.body?.reason ?? (exited != null ? `posbullfrog exited (${exited}) before it was ready` : `posbullfrog did not say ready within ${READY_MS / 1000} s`) };
  }
  const ready = first.body;

  await ensureCapture('bullfrog', { onFrame, onLog });
  // out_1 only: out_2 is the same signal (AUDIOOUT and PHONES), and both into the mono capture is +6 dB.
  const rows = jackRows(JACK_ENDS.bullfrog, JACK_ENDS.capture).rows;
  setStandingRows('bullfrog', rows);
  const wired = wire({ v: 1, links: rows }, { onLog, what: 'bullfrog into the capture' }).ok;
  onLog?.(`bullfrog up as ${ready.ports?.[0]}, ${ready.controls} controls at ${ready.rate} Hz, in ${Date.now() - t0} ms`);

  const send = (line) => { if (exited == null) { try { proc.stdin.write(line); } catch { /* gone */ } } };
  let cpuAt = { t: Date.now(), k: ticks(proc.pid) };
  return {
    ok: true, ready, send,
    onExit: (fn) => { exitFns.push(fn); },
    /** Per cent of one core since the last ask (or since start). */
    cpu() {
      const now = { t: Date.now(), k: ticks(proc.pid) };
      const pct = now.k == null || cpuAt.k == null || now.t === cpuAt.t ? null : Math.round(((now.k - cpuAt.k) / ((now.t - cpuAt.t) / 1000)) * 100) / 100;
      const span = (now.t - cpuAt.t) / 1000;
      cpuAt = now;
      return { pct, overS: Math.round(span * 10) / 10 };
    },
    stop() {
      stopping = true;
      setStandingRows('bullfrog', []);
      send('quit\n');
      try { proc.stdin.end(); } catch { /* closed */ }
      setTimeout(() => { if (proc.exitCode === null && proc.signalCode === null) { try { proc.kill('SIGKILL'); } catch { /* gone */ } } }, QUIT_GRACE_MS).unref?.();
      return releaseCapture('bullfrog');
    },
    status: () => ({ pid: proc.pid, client: ready.client, ports: ready.ports, rate: ready.rate, controls: ready.controls, wired, upMs: Date.now() - t0 }),
  };
}
