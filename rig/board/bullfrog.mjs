// The Bullfrog on the board: rig/bullfrog/faust/posbullfrog (bullfrog.dsp compiled here by
// rig/bullfrog/faust/build.sh) as a JACK source summed into the capture beside Plaits, so it reaches a
// listener the way every board instrument does: the capture's PCM frames on the relay room or the direct path.
// Verbs: audio.start/stop {source: 'bullfrog'}, note.on/off/panic {node: 'bullfrog'}, bullfrog.set,
// bullfrog.patch, bullfrog.net, bullfrog.stats. rig/bullfrog/faust/pi.md has the build and its measurements.
// bullfrog.net {room, delayMs} joins a voltergeist relay room as the page's RX module does and plays its first samples
// stream's channels 1 to 8 into NET 1 to 8 (`net <n> <volts>` lines); {room: null} leaves.

import { spawn, execFileSync } from 'node:child_process';
import { accessSync, constants as FS } from 'node:fs';
import { join } from 'node:path';
import { JACK_ENDS, jackRows } from '../../demo/shell/graph-registry.mjs';
import { ensureJackd, ensureCapture, releaseCapture, setStandingRows, wire } from './jacksynth.mjs';
import { lineReader, parseLine } from './plaits.mjs';
import { DEFAULT_RELAY } from '../../demo/shell/wire.mjs';

export const READY_MS = 5000;
export const QUIT_GRACE_MS = 1000;
/** A page that has said nothing for this long has its gate and manual let go. */
export const QUIET_MS = 15000;
/** voltergeist's playout delay on the board unless the page says otherwise: the page's own default. */
export const NET_DELAY_MS = 150;
export const NET_DELAY_RANGE = Object.freeze([20, 2000]);
/** A NET value moves by at least this much before a line is written; voltergeist sends 16 bit samples. */
export const NET_STEP_V = 1e-4;
export const NET_VOLTS = Object.freeze([-10, 10]);
/** A followed stream silent this long hands NET 1 to 8 to the next live one, as net.mjs does on the page. */
export const NET_STALE_MS = 3000;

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
/** `net <n> <volts>`, n 1 to 8. */
export function encodeNet(n, v) {
  if (!Number.isInteger(n) || n < 1 || n > 8) throw new Error(`NET ${n} does not exist, they are 1 to 8`);
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`NET ${n}: ${v} is not a finite number`);
  return `net ${n} ${num(Math.min(NET_VOLTS[1], Math.max(NET_VOLTS[0], v)))}\n`;
}
/** A voltergeist room the board will join: a relay room name, never one of the board's own rooms. */
export function netRoomProblem(room) {
  if (typeof room !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(room)) return 'a room is 1 to 64 letters, digits, - or _';
  if (/^(studio|m1)-/.test(room)) return `${room} is a machine's own room, not a voltergeist room`;
  return '';
}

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
  const stat = { on: 0, off: 0, sets: 0, presets: 0, panics: 0, quietReleased: 0, refused: 0, reasons: {}, netLines: 0, netRefused: 0 };
  const refuse = (reason) => { stat.refused++; stat.reasons[reason] = (stat.reasons[reason] || 0) + 1; return { ok: false, reason }; };
  const touch = (from) => { if (from) heard.set(from, now()); };
  const lastHeard = (from) => Math.max(heard.get(from) ?? -Infinity, heardAt?.(from) ?? -Infinity);
  const put = (id, v) => { values.set(id, v); send(encodeSet(id, v)); };
  const netNow = [0, 0, 0, 0, 0, 0, 0, 0];
  /** NET n to v volts, written only when it moved by NET_STEP_V; answers whether a line went out. */
  function net(n, v) {
    if (!Number.isInteger(n) || n < 1 || n > 8 || typeof v !== 'number' || !Number.isFinite(v)) { stat.netRefused++; return false; }
    const c = Math.min(NET_VOLTS[1], Math.max(NET_VOLTS[0], v));
    if (Math.abs(c - netNow[n - 1]) < NET_STEP_V) return false;
    netNow[n - 1] = c; stat.netLines++;
    send(encodeNet(n, c));
    return true;
  }
  /** Every NET back to 0 V, as the RX module rests its outputs when a room is left. */
  function netRest() { for (let n = 1; n <= 8; n++) if (netNow[n - 1] !== 0) { netNow[n - 1] = 0; send(encodeNet(n, 0)); } }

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
  return { set, loadPreset, noteOn, noteOff, panic, sweep, touch, net, netRest, lastHeard,
    stats: () => ({ preset, held: [...held], holder, values: Object.fromEntries(values), netVolts: [...netNow], ...stat, reasons: { ...stat.reasons } }) };
}

// ── voltergeist into NET 1 to 8 ─────────────────────────────────────────────

/** voltergeist's own browser receiver (vendored verbatim beside the page), loaded only when a room is joined. */
export async function voltergeistListen(opts) {
  const { startListener } = await import('../../demo/devices/bullfrog/net/voltergeist/web/listener.mjs');
  return startListener(opts);
}

/**
 * One voltergeist room into `apply(n, volts)`, as the page's RX module plays it (demo/devices/bullfrog/net/net.mjs):
 * the first samples stream heard, its channels 1 to 8 on NET 1 to 8, each value applied when the receiver plays it,
 * a fixed delay after the sender's clock. A followed stream silent NET_STALE_MS hands over to the next live one.
 */
export async function createNetFeed({ relay = DEFAULT_RELAY, room, delayMs = NET_DELAY_MS, listen = voltergeistListen, apply,
  now = () => Date.now() }) {
  const url = `${relay.replace(/\/+$/, '')}/room/${encodeURIComponent(room)}/ws`;
  const st = { room, url, delayMs, followed: null, applied: 0, switched: 0, joinedAt: now() };
  const seen = new Map();   // stream id -> { received, at }
  const rx = await listen({ url, delayMs, cap: 500, onPlay(stream, values) {
    if (stream.map?.kind && stream.map.kind !== 'samples') return;
    if (st.followed === null) st.followed = stream.id;
    if (stream.id !== st.followed) return;
    for (let i = 0; i < 8 && i < values.length; i++) if (Number.isFinite(values[i])) apply(i + 1, values[i]);
    st.applied++;
  } });
  const samples = () => rx.streams().filter((x) => x.kind === 'samples');
  const live = () => samples().filter((x) => now() - (seen.get(x.id)?.at ?? -Infinity) < NET_STALE_MS);
  const watch = setInterval(() => {
    for (const x of samples()) {
      const w = seen.get(x.id);
      if (!w || w.received !== x.stats.received) seen.set(x.id, { received: x.stats.received, at: now() });
    }
    if (st.followed !== null && !live().some((x) => x.id === st.followed)) {
      const next = live()[0];
      if (next) { st.followed = next.id; st.switched++; }
    }
  }, 250);
  watch.unref?.();
  return {
    st,
    setDelay(ms) { st.delayMs = ms; rx.setDelay(ms); },
    leave() { clearInterval(watch); rx.stop(); },
    stats: () => ({ room, delayMs: st.delayMs, state: rx.conn.state, messages: rx.conn.messages, pings: rx.conn.pings,
      followed: st.followed, applied: st.applied, switched: st.switched,
      streams: samples().map((x) => ({ id: x.id, name: x.name, followed: x.id === st.followed, received: x.stats.received,
        lost: x.stats.lost, late: x.stats.late, offset: x.offset, ageMs: x.ageMs })) }),
  };
}

// ── the service ─────────────────────────────────────────────────────────────

const VERBS = new Set(['bullfrog.set', 'bullfrog.patch', 'bullfrog.net', 'bullfrog.stats']);
export function isForBullfrog(msg) {
  if (!msg) return false;
  if (VERBS.has(msg.type)) return true;
  if ((msg.type === 'audio.start' || msg.type === 'audio.stop') && msg.source === 'bullfrog') return true;
  return /^note\.(on|off|panic)$/.test(msg.type) && msg.node === 'bullfrog';
}

export function createBullfrogService({ start = startPosBullfrog, log = () => {}, onFrame = null, now = () => Date.now(),
  heardAt = null, sweepMs = 1000, relay = DEFAULT_RELAY, listen = voltergeistListen } = {}) {
  let host = null, core = null, starting = null, timer = null, exits = 0, lastExit = null;
  // The voltergeist room NET 1 to 8 play, and the page that asked for it: a room nobody is listening to is let go.
  let feed = null, feedBy = null;
  const netStat = { joined: 0, left: 0, quietLeft: 0 };
  function leaveNet(why) {
    if (!feed) return null;
    const was = feed.st.room;
    feed.leave(); feed = null; feedBy = null; netStat.left++;
    core?.netRest();
    log(`left voltergeist room ${was} (${why}); NET 1 to 8 rest at 0 V`);
    return was;
  }
  async function joinNet(room, delayMs, by) {
    leaveNet('another room was asked for');
    const c = core;
    const f = await createNetFeed({ relay, room, delayMs, listen, now, apply: (n, v) => c?.net(n, v) });
    if (core !== c) { f.leave(); return null; }  // the Bullfrog stopped while the room opened
    feed = f; feedBy = by; netStat.joined++;
    log(`joined voltergeist room ${room}, delay ${delayMs} ms: its first samples stream plays NET 1 to 8`);
    return f;
  }
  function sweepNet() {
    if (feed && core && now() - core.lastHeard(feedBy) > QUIET_MS) { netStat.quietLeft++; leaveNet(`${feedBy} has been quiet ${QUIET_MS / 1000} s`); }
  }

  function attach(h) {
    host = h;
    core = createBullfrogCore({ send: (line) => host?.send(line), now, heardAt });
    h.onExit?.((why) => {
      if (host !== h) return;
      exits++; lastExit = why;
      log(`posbullfrog exited (${why}), the Bullfrog is no longer sounding`, 'bad');
      detach();
    });
    timer = setInterval(() => { core?.sweep(); sweepNet(); }, sweepMs);
    timer.unref?.();
  }
  function detach() { leaveNet('the Bullfrog stopped'); clearInterval(timer); timer = null; const was = host; host = null; core = null; return was; }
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
    available: bullfrogAvailable(), net: feed ? { ...feed.stats(), by: feedBy } : null, netStat: { ...netStat }, ...(host ? host.status() : {}) });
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
      case 'bullfrog.net': {
        if (!core) return reply('bullfrog.net', { ok: false, reason: notUp });
        if (msg.room == null || msg.room === '' || msg.room === false) {
          const was = leaveNet(`${from ?? 'somebody'} asked`);
          return reply('bullfrog.net', { ok: true, left: was });
        }
        const bad = netRoomProblem(msg.room);
        if (bad) return reply('bullfrog.net', { ok: false, reason: bad });
        if (!from) return reply('bullfrog.net', { ok: false, reason: 'a bullfrog.net needs a from: the board lets go of a room once the page that asked has been quiet' });
        const d = msg.delayMs == null ? NET_DELAY_MS : Number(msg.delayMs);
        if (!Number.isFinite(d) || d < NET_DELAY_RANGE[0] || d > NET_DELAY_RANGE[1]) return reply('bullfrog.net', { ok: false, reason: `delayMs is ${NET_DELAY_RANGE[0]} to ${NET_DELAY_RANGE[1]}` });
        if (feed && feed.st.room === msg.room) {
          feed.setDelay(d); feedBy = from;
          return reply('bullfrog.net', { ok: true, room: msg.room, delayMs: d, already: true });
        }
        const f = await joinNet(msg.room, d, from).catch((e) => { log(`could not join voltergeist room ${msg.room}: ${e.message}`, 'bad'); return null; });
        return reply('bullfrog.net', f ? { ok: true, room: msg.room, delayMs: d, url: f.st.url } : { ok: false, reason: `could not join ${msg.room}` });
      }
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
