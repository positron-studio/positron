// The studio Mac on the patchbay: site `m1` in room `m1-1`, its apps as nodes (macGraph). Speaks the board's
// wire, so a page opens it with createBoard: notes into Ableton Live over CoreMIDI (midisend), Live's sound back
// through a Core Audio process tap (audiotap) only while a page asks, transport and tempo over AbletonOSC. Opening
// an app or loading an instrument needs the owner's key. CV into VCV Rack over OSC for /remote/vcv/ (cv-rack.mjs), and
// Rack's window as JPEG frames while that page asks (screen-rack.mjs).
// node rig/m1/studio-agent.mjs [--relay wss://...] [--room m1-1] [--tap <audiotap>] [--midisend <midisend>]
// why: lessons/rig-m1.md#studio-agent

import { spawn, execFile } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync, appendFileSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import dgram from 'node:dgram';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { format, parse, randomId } from '../../demo/shell/wire.mjs';
import { macGraph, MAC_ROOM } from '../../demo/shell/graph-registry.mjs';
import { createMainDirect } from '../board/rtc.mjs';
import { ObsClient } from './obs-control.mjs';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCvPlayout, createEchoReader, RACK_RX, RACK_TX, CV_CHANNELS } from './cv-rack.mjs';
import { createScreen, rackCapture } from './screen-rack.mjs';
import { readRack, readLive } from './app-state.mjs';
import { peek, press, answerFor } from './dialogs.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const RELAY = arg('relay', 'wss://ws.positron.studio');
const ROOM = arg('room', MAC_ROOM);
// The tap's capture grant is keyed to its path and hash: it stays where it was granted, never moved or rebuilt casually.
const TAP = arg('tap', join(homedir(), 'positron-rack', 'bin', 'audiotap'));
// midisend stamps notes with host time (rig/m1/midisend.c), built on the Mac into ~/positron-studio/bin.
const MIDISEND = arg('midisend', join(homedir(), 'positron-studio', 'bin', 'midisend'));
const KEY_FILE = join(homedir(), '.positron', 'studio-key');
const RATE = 48000, FRAME = RATE / 50, FRAME_MS = 20, CH = 1;
// Sound stops when no page has said anything for this long: nobody listening costs 50 relay messages a second.
const QUIET_MS = 20_000;
// The patch Rack opens with is a file beside this one, never a path a page names: the Video Research Unit patch
// /remote/curves/ plays (the OSC patch cv-music went with /remote/vcv/ to the archive, 2026-12-04).
const RACK_PATCH = fileURLToPath(new URL('./vcv/vru/curves.vcv', import.meta.url));
const APPS = { live: { proc: 'Live', open: 'Ableton Live 11 Standard' }, obs: { proc: 'OBS', open: 'OBS' },
  rack: { proc: 'Rack', open: 'VCV Rack 2 Free', args: ['--args', RACK_PATCH] } };

const FROM = `m1-${randomId(6)}`, ID = randomId(8), SINCE = Date.now();
let ws = null, seq = 0, aseq = 0, sent = 0, lastHeard = Date.now(), backoff = 500;
let midi = null, tap = null, tapOf = null, running = { live: false, obs: false, rack: false };
// what each app is doing, not only whether its process exists: Rack stale while it waits on a dialog (app-state.mjs)
let appState = { rack: { state: 'closed' }, live: { state: 'closed' } };
const held = new Set();
let ranges = new Map();   // Live parameter index -> { min, max }, from the last live.params
const clientSeen = new Map();   // from -> last message time
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const send = (m) => { if (ws?.readyState === 1) { ws.send(format(m, { from: FROM, seq: seq++ })); return true; } return false; };

// ── the key ────────────────────────────────────────────────────────────────
// A command that starts something carries `sig` = HMAC-SHA256(key, `${type}\n${t}\n${what}`) in hex and `t` within
// 30 s. The key is a file on this Mac and in the owner's browser, never in page source.
const key = (() => { try { return readFileSync(KEY_FILE, 'utf8').trim(); } catch { return ''; } })();
function signedOk(m, what) {
  if (!key) return 'this Mac has no studio key';
  if (!m.sig) return 'not signed with the studio key';
  if (!Number.isFinite(m.t) || Math.abs(Date.now() - m.t) > 30_000) return 'the signature is too old';
  const want = createHmac('sha256', key).update(`${m.type}\n${m.t}\n${what}`).digest();
  let got; try { got = Buffer.from(String(m.sig || ''), 'hex'); } catch { got = Buffer.alloc(0); }
  return got.length === want.length && timingSafeEqual(got, want) ? '' : 'not signed with the studio key';
}

// ── the apps ───────────────────────────────────────────────────────────────
const isRunning = (proc) => new Promise((ok) => execFile('/usr/bin/pgrep', ['-x', proc], (e) => ok(!e)));
async function look() {
  const was = JSON.stringify(running);
  running = { live: await isRunning(APPS.live.proc), obs: await isRunning(APPS.obs.proc), rack: await isRunning(APPS.rack.proc) };
  // the states, read from the apps' own files; the autosave's age is left out of the comparison so it is not news
  const wasState = JSON.stringify(appState, (k, v) => (k === 'autosaveAgeS' ? undefined : v));
  appState = { rack: readRack({ running: running.rack }), live: readLive({ running: running.live }) };
  const nowState = JSON.stringify(appState, (k, v) => (k === 'autosaveAgeS' ? undefined : v));
  if (nowState !== wasState) log('state:', nowState);
  if (JSON.stringify(running) !== was || nowState !== wasState) { log('apps:', JSON.stringify(running)); send(alive()); }
  await dialogs();
}

// ── dialogs: a stale Rack is read through System Events (the Accessibility grant on this node), its dialog logged,
// and only a known question answered with the answer that keeps the work (dialogs.mjs ANSWERS) ──
const lastSeen = {}, lastPeek = {};
async function dialogs() {
  // a stale Rack, and OBS whenever it runs (its Safe Mode question comes before its windows or obs-websocket)
  const want = [...(appState.rack.state === 'stale' ? ['Rack'] : []), ...(running.obs ? ['OBS'] : [])];
  for (const proc of want) {
    if (Date.now() - (lastPeek[proc] || 0) < 30_000) continue;
    lastPeek[proc] = Date.now();
    const p = await peek(proc);
    const seen = JSON.stringify(p);
    if (seen !== lastSeen[proc]) { lastSeen[proc] = seen; log(`${proc} windows:`, seen.slice(0, 600)); }
    const a = !p.error && answerFor(proc, p.windows);
    if (a) { const r = await press(proc, a.button); log(`answered ${proc}: ${a.button} (${a.why}):`, JSON.stringify(r)); }
  }
}
const graph = () => macGraph({ room: ROOM, live: running.live, obs: running.obs, rack: running.rack, frameMs: FRAME_MS });

// ── notes into Live ────────────────────────────────────────────────────────
function startMidi() {
  if (midi) return midi;
  midi = spawn(MIDISEND, ['IAC'], { stdio: ['pipe', 'ignore', 'pipe'] });
  midi.stderr.on('data', (d) => log('midisend:', String(d).trim().split('\n')[0]));
  midi.on('exit', (c) => { log(`midisend exited (${c})`); midi = null; });
  return midi;
}
const midiLine = (line) => { try { startMidi().stdin.write(line + '\n'); return true; } catch { return false; } };
const byte = (v, lo = 0) => Math.max(lo, Math.min(127, Math.round(Number(v) || 0)));
// a MIDI channel 0 to 15 when a page names one (/remote/dance/ plays Rack on 15, Live keeps 0), else 0
const chan = (m) => (Number.isInteger(m.ch) && m.ch >= 0 && m.ch <= 15 ? m.ch : 0);

// ── an app's sound, only while asked: Live's, or Rack's for /remote/vcv/ ─────
// audiotap takes the first process whose name contains the word, so the word is the app's own process name.
function startTap(source = 'live') {
  if (tap && tapOf === source) return;
  if (tap) stopTap(`switching to ${source}`);
  tapOf = source;
  tap = spawn(TAP, [APPS[source].proc], { stdio: ['ignore', 'pipe', 'pipe'] });
  let carry = Buffer.alloc(0);
  tap.stdout.on('data', (chunk) => {
    carry = carry.length ? Buffer.concat([carry, chunk]) : chunk;
    const per = FRAME * 2 * 4;          // the tap hands interleaved stereo float32
    while (carry.length >= per) {
      const block = carry.subarray(0, per);
      carry = carry.subarray(per);
      const out = new Int16Array(FRAME * CH);
      for (let i = 0; i < FRAME; i++) {
        let v = block.readFloatLE(i * 2 * 4);
        v = v > 1 ? 1 : v < -1 ? -1 : v;   // clip before int16, or full scale wraps to noise
        out[i] = (v * 32767) | 0;
      }
      sendPcm(out);
    }
  });
  tap.stderr.on('data', (d) => {
    const t = String(d).trim();
    if (/refus|denied|not permitted/i.test(t)) log('tap refused: run it once in a terminal and click Allow');
  });
  const mine = tap;
  tap.on('exit', (c) => { log(`audiotap exited (${c})`); if (tap === mine) { tap = null; tapOf = null; } });
  log(`sound on: ${source}`);
}
function stopTap(why) {
  if (!tap) return;
  try { tap.kill('SIGTERM'); } catch { /* gone */ }
  tap = null; tapOf = null;
  log(`sound off: ${why}`);
}
function sendPcm(int16) {
  mainDirect?.frame(int16);
  if (ws?.readyState !== 1) return;
  const out = Buffer.allocUnsafe(12 + int16.byteLength);
  out.writeUInt32LE(aseq++ >>> 0, 0);
  out.writeDoubleLE(performance.now(), 4);
  Buffer.from(int16.buffer, int16.byteOffset, int16.byteLength).copy(out, 12);
  ws.send(out);
  sent++;
}

// ── Live's transport over AbletonOSC (UDP on this machine; every ask retries) ──
const osc = dgram.createSocket({ type: 'udp4', reuseAddr: true });
let oscUp = false;
osc.on('error', (e) => log('osc:', e.message));
osc.bind(11001, () => { oscUp = true; });
const ostr = (s) => { const b = Buffer.from(s + '\0', 'utf8'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); };
function oscEncode(addr, args = []) {
  let tags = ',', body = [];
  for (const a of args) {
    if (Number.isInteger(a)) { tags += 'i'; const b = Buffer.alloc(4); b.writeInt32BE(a); body.push(b); }
    else if (typeof a === 'number') { tags += 'f'; const b = Buffer.alloc(4); b.writeFloatBE(a); body.push(b); }
    else { tags += 's'; body.push(ostr(String(a))); }
  }
  return Buffer.concat([ostr(addr), ostr(tags), ...body]);
}
function oscDecode(buf) {
  let o = 0;
  const rs = () => { const e = buf.indexOf(0, o); const s = buf.toString('utf8', o, e); o = Math.ceil((e + 1) / 4) * 4; return s; };
  const addr = rs(), tags = rs(), out = [];
  for (const t of tags.slice(1)) {
    if (t === 'i') { out.push(buf.readInt32BE(o)); o += 4; } else if (t === 'f') { out.push(buf.readFloatBE(o)); o += 4; }
    else if (t === 's') out.push(rs()); else if (t === 'T') out.push(true); else if (t === 'F') out.push(false); else if (t === 'N') out.push(null);
  }
  return { addr, args: out };
}
function ask(addr, args = [], tries = 3) {
  return new Promise((resolve) => {
    if (!oscUp) return resolve(null);
    let done = false, n = 0;
    const on = (m) => { const d = oscDecode(m); if (!done && d.addr === addr) { done = true; osc.off('message', on); resolve(d.args); } };
    osc.on('message', on);
    const go = () => { if (done) return; if (n++ >= tries) { osc.off('message', on); return resolve(null); } osc.send(oscEncode(addr, args), 11000, '127.0.0.1'); setTimeout(go, 400); };
    go();
  });
}
const tell = (addr, args = []) => { if (oscUp) osc.send(oscEncode(addr, args), 11000, '127.0.0.1'); };
async function liveState() {
  if (!running.live) return { ok: false, why: 'Ableton Live is not open' };
  const [tempo, playing, metro, devices] = await Promise.all([ask('/live/song/get/tempo'), ask('/live/song/get/is_playing'),
    ask('/live/song/get/metronome'), ask('/live/track/get/devices/name', [0])]);
  if (!tempo) return { ok: false, why: 'Live does not answer on AbletonOSC' };
  // The instrument is track 1's first device, the one notes from IAC reach.
  return { ok: true, tempo: +Number(tempo.at(-1)).toFixed(2), playing: !!playing?.at(-1), metronome: !!metro?.at(-1),
    instrument: devices?.[1] ?? null };
}

// ── OBS: stream the owner's current scene into a room's stage over WHIP ─────
// Its own profile, `positron-whip`, holds the encoder settings (hardware H.264, CBR 3000, a keyframe every 2 s, no
// B-frames); the scene collection is the owner's. Stop puts the owner's profile back. One room at a time.
// why: lessons/rig-m1.md#studio-obs
const SFU = arg('sfu', 'https://sfu.positron.studio');
const OBS_PROFILE = 'positron-whip';
const OBS_DIR = join(homedir(), 'Library', 'Application Support', 'obs-studio');
let obsState = { state: 'idle', room: null, why: null, scene: null, scenes: [] }, obsPrev = null, obsBusy = false;
const ROOM_RE = /^[a-zA-Z0-9_-]{1,64}$/;
async function obsCall() {
  const pw = JSON.parse(readFileSync(join(OBS_DIR, 'plugin_config', 'obs-websocket', 'config.json'), 'utf8')).server_password;
  const c = new ObsClient({ password: pw });
  await c.connect({ timeoutMs: 4000 });
  return { call: async (t, d = {}) => (await c.call(t, d)).data, close: () => c.close() };
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
function obsSay(next) { obsState = { ...obsState, ...next }; log('obs:', JSON.stringify(obsState)); send({ type: 'obs.state', ...obsState }); }
async function obsStart(room) {
  obsSay({ state: 'starting', room, why: null });
  if (!running.obs) execFile('/usr/bin/open', ['-a', APPS.obs.open]);
  let o = null;
  for (let i = 0; i < 20 && !o; i++) { try { o = await obsCall(); } catch { await pause(1500); } }
  if (!o) throw new Error('OBS did not answer on its remote control: is it open, or waiting on a dialog?');
  try {
    const live = await fetch(`${SFU}/room/${room}/live`).then((r) => r.json());
    if (!live?.whip) throw new Error('the room has no WHIP URL');
    if ((await o.call('GetStreamStatus')).outputActive) { await o.call('StopStream'); await pause(2000); }
    const prof = await o.call('GetProfileList');
    if (prof.currentProfileName !== OBS_PROFILE) obsPrev = prof.currentProfileName;
    if (!prof.profiles.includes(OBS_PROFILE)) await o.call('CreateProfile', { profileName: OBS_PROFILE });
    else if (prof.currentProfileName !== OBS_PROFILE) await o.call('SetCurrentProfile', { profileName: OBS_PROFILE });
    await pause(1500);
    writeFileSync(join(OBS_DIR, 'basic', 'profiles', OBS_PROFILE.replace(/[^A-Za-z0-9]/g, ''), 'streamEncoder.json'),
      JSON.stringify({ rate_control: 'CBR', bitrate: 3000, keyint_sec: 2, bframes: false, profile: 'main' }));
    await o.call('SetProfileParameter', { parameterCategory: 'Output', parameterName: 'Mode', parameterValue: 'Advanced' });
    await o.call('SetProfileParameter', { parameterCategory: 'AdvOut', parameterName: 'Encoder', parameterValue: 'com.apple.videotoolbox.videoencoder.ave.avc' });
    // The encoder file is read when the profile loads, so it is loaded again.
    if (obsPrev) { await o.call('SetCurrentProfile', { profileName: obsPrev }); await pause(1500); await o.call('SetCurrentProfile', { profileName: OBS_PROFILE }); await pause(1500); }
    await o.call('SetStreamServiceSettings', { streamServiceType: 'whip_custom', streamServiceSettings: { server: `${live.whip}?site=m1`, bearer_token: '' } });
    await o.call('StartStream');
    for (let i = 0; i < 15; i++) { await pause(1000); if ((await o.call('GetStreamStatus')).outputActive) return obsSay({ state: 'live', room }); }
    throw new Error('OBS did not start streaming');
  } finally { o.close(); }
}
// The scene collection's scenes in OBS's own order (its list answers bottom up), and the one on air.
async function obsScenes(o) {
  const l = await o.call('GetSceneList');
  const scenes = [...l.scenes].sort((a, b) => b.sceneIndex - a.sceneIndex).map((x) => x.sceneName);
  obsSay({ scene: l.currentProgramSceneName, scenes });
}
async function obsScene(name) {
  const o = await obsCall();
  try {
    const l = await o.call('GetSceneList');
    if (!l.scenes.some((x) => x.sceneName === name)) throw new Error(`OBS has no scene called ${name}`);
    await o.call('SetCurrentProgramScene', { sceneName: name });
    await obsScenes(o);
  } finally { o.close(); }
}
async function obsStop(why = 'stopped') {
  let o = null;
  try { o = await obsCall(); } catch { return obsSay({ state: 'idle', room: null, why: 'OBS is not answering' }); }
  try {
    if ((await o.call('GetStreamStatus')).outputActive) { await o.call('StopStream'); await pause(1500); }
    if (obsPrev) { await o.call('SetCurrentProfile', { profileName: obsPrev }); obsPrev = null; }
  } finally { o.close(); }
  obsSay({ state: 'idle', room: null, why });
}

// OBS streaming into a room nobody is in stops itself: the tab that started it may have closed without Stop OBS.
// The relay counts the room's sockets (every tab in a video room holds one); empty for a minute ends the stream.
// why: lessons/rig-m1.md#obs-cleanup
const OBS_EMPTY_MS = 60_000, OBS_LOOK_MS = 15_000;
let obsEmptySince = 0;
setInterval(async () => {
  if (obsState.state !== 'live' || !obsState.room || obsBusy) { obsEmptySince = 0; return; }
  const n = await fetch(`${RELAY.replace(/^ws/, 'http')}/room/${obsState.room}/stats`).then((r) => r.json()).then((j) => j.sockets).catch(() => null);
  if (!Number.isInteger(n)) return;
  if (n > 0) { obsEmptySince = 0; return; }
  obsEmptySince ||= Date.now();
  if (Date.now() - obsEmptySince < OBS_EMPTY_MS) return;
  obsEmptySince = 0; obsBusy = true;
  try { await obsStop('nobody was in the room for a minute'); } catch (e) { log('obs cleanup:', e.message); } finally { obsBusy = false; }
}, OBS_LOOK_MS);

// ── CV into VCV Rack (trowaSoft cvOSCcv), and its echo back ───────────────────
// A page's `cv` batches are played out 60 ms after their stamps as OSC floats to cvOSCcv's Rx port; its CV to OSC side
// (the gate and pitch after Rack) comes back on its Tx port and goes to the room as `cv.echo`. why: plans/plan-cv-demo.md
const cvSock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
let cvUp = false, cvTimer = null, cvIdleSince = 0;
cvSock.on('error', (e) => log('cv osc:', e.message));
const cvPlay = createCvPlayout({ send: (b) => cvSock.send(b, RACK_RX, '127.0.0.1') });
const cvEcho = createEchoReader({ report: (r) => send({ type: 'cv.echo', ...r, late: cvPlay.stats().late }) });
cvSock.on('message', (b) => cvEcho.onPacket(b));
cvSock.bind(RACK_TX, '127.0.0.1', () => { cvUp = true; });
// The 1 ms clock runs only while samples are queued, and a second after.
function cvRun() {
  if (cvTimer) return;
  cvTimer = setInterval(() => {
    if (cvPlay.tick()) { cvIdleSince = 0; return; }
    cvIdleSince ||= Date.now();
    if (Date.now() - cvIdleSince > 1000) { clearInterval(cvTimer); cvTimer = null; cvIdleSince = 0; }
  }, 1);
}

// ── the Rack window as JPEG frames, only while a page asks (screen-rack.mjs) ──
// A relay page gets `screen.frame` in the room (one send however many relay pages watch, dropped while the socket
// is backed up); a direct page gets it on its own `ctl`. Never the whole screen, only Rack's window.
const RELAY_BACKLOG = 1_000_000;
const screen = createScreen({ capture: rackCapture({ log }), log });
function screenPath(m, reply) {
  if (m.viaPeer) {
    const peer = m.viaPeer, from = m.from;
    return { key: `direct:${peer}`, deliver: (f) => {
      if (!mainDirect?.has(peer)) { screen.leave(from, 'its direct link closed'); return false; }
      reply(f.type, f); return true;
    } };
  }
  return { key: 'relay', deliver: (f) => (ws?.readyState === 1 && ws.bufferedAmount < RELAY_BACKLOG ? send(f) : false) };
}

// ── Rack's patch, read from its own autosave, and a patch loaded by name (plans/plan-rack-agent.md section 4) ──
const RACK_DIR = join(homedir(), 'Library', 'Application Support', 'Rack2');
/** Only files beside the agent, by name: never a path a page sends. */
function patchFile(name) {
  if (!/^[a-z0-9-]{1,40}$/.test(String(name))) return null;
  for (const dir of ['./vcv/vru/', './vcv/']) { const p = fileURLToPath(new URL(`${dir}${name}.vcv`, import.meta.url)); if (existsSync(p)) return p; }
  return null;
}
function rackPatch() {
  let raw = '';
  try { raw = readFileSync(join(RACK_DIR, 'autosave', 'patch.json'), 'utf8'); } catch { return { ok: false, why: 'no autosave' }; }
  let p; try { p = JSON.parse(raw); } catch { return { ok: false, why: 'the autosave did not parse' }; }
  return { ok: true, state: appState.rack, hash: createHash('sha1').update(raw).digest('hex').slice(0, 12),
    modules: (p.modules || []).map((m) => ({ id: m.id, plugin: m.plugin, model: m.model })),
    cables: (p.cables || []).map((k) => ({ from: [k.outputModuleId, k.outputId], to: [k.inputModuleId, k.inputId] })) };
}
let rackBusy = false;
async function rackLoad(file) {
  if (appState.rack.state === 'stale') throw new Error('Rack is waiting on a dialog: a person answers that, not a quit');
  if (running.rack) {
    execFile('/usr/bin/osascript', ['-e', `tell application "${APPS.rack.open}" to quit`], () => {});
    for (let i = 0; i < 40 && await isRunning(APPS.rack.proc); i++) await pause(500);
    if (await isRunning(APPS.rack.proc)) throw new Error('Rack did not quit within 20 s');
  }
  // a quit that was not clean leaves Rack's crash question for the next start: keep the log, then mark it ended
  const logFile = join(RACK_DIR, 'log.txt');
  try {
    if (!readFileSync(logFile, 'utf8').trimEnd().endsWith('END')) {
      copyFileSync(logFile, join(homedir(), '.positron', `rack-crash-${Date.now()}.log`));
      appendFileSync(logFile, 'END');
      log('rack: log.txt did not end in END, kept a copy and marked it');
    }
  } catch { /* no log yet */ }
  execFile('/usr/bin/open', ['-n', '-a', APPS.rack.open, '--args', file], (e) => { if (e) log('open rack:', e.message); });
  for (let i = 0; i < 40 && !await isRunning(APPS.rack.proc); i++) await pause(500);
  await pause(6000);
  await look();
  return appState.rack;
}

// ── who has OBS: a lease file another session writes before borrowing it (holder, until), honoured until it runs out ──
const OBS_LEASE = join(homedir(), '.positron', 'obs-lease.json');
function obsLeasedTo() {
  try {
    const l = JSON.parse(readFileSync(OBS_LEASE, 'utf8'));
    if (l?.holder && Date.parse(l.until) > Date.now() && !/^positron/i.test(l.holder)) return l;
  } catch { /* no lease */ }
  return null;
}

// ── the wire ───────────────────────────────────────────────────────────────
// screen.stats() counts frames as `sent`, a wire envelope field: renamed so a screen.state reply is not refused
const screenStats = () => { const { sent: sentFrames, ...rest } = screen.stats(); return { ...rest, sentFrames }; };
const hello = () => ({ type: 'board.hello', name: 'studio Mac', id: ID, since: SINCE, audioChannels: CH, frameMs: FRAME_MS,
  instruments: { live: running.live }, direct: !!mainDirect?.direct, graph: graph() });
const alive = () => ({ type: 'board.alive', name: 'studio Mac', id: ID, upSec: Math.round((Date.now() - SINCE) / 1000),
  audio: tap ? tapOf : null, frames: sent, apps: running, state: appState, obs: { ...obsState, lease: obsLeasedTo() }, rackPatch: rackPatch().hash ?? null, cv: cvUp ? cvPlay.stats() : null, screen: screen.stats(), graph: graph() });

async function handle(m, reply) {
  switch (m.type) {
    case 'note.on':
      if (!Number.isInteger(m.note)) return;
      held.add(m.note); midiLine(`on ${byte(m.note)} ${byte(m.vel ?? 100, 1)} ${chan(m)}`); return;
    case 'note.off':
      held.delete(m.note); midiLine(`off ${byte(m.note)} 0 ${chan(m)}`); return;
    case 'note.panic':
      held.clear(); midiLine('panic 0'); return reply('note.panic', { ok: true });
    case 'cc':
      midiLine(`cc ${byte(m.ctrl)} ${byte(m.value)} ${chan(m)}`); return;
    case 'audio.start': {
      const source = m.source === 'rack' || m.node === 'rack' ? 'rack' : 'live';
      if (!running[source]) return reply('audio.started', { ok: false, source, reason: source === 'rack' ? 'VCV Rack is not open' : 'Ableton Live is not open' });
      startTap(source); return reply('audio.started', { ok: true, source });
    }
    case 'audio.stop':
      stopTap('a page asked'); return reply('audio.stopped', { ok: true });
    case 'audio.status':
      return reply('audio.started', tap ? { ok: true, source: tapOf } : { ok: false, reason: 'nothing playing' });
    // `cv: [[t, v1, v2, v3, v4], ...]`, t on the page's clock in ms, volts, null for a channel nobody linked.
    case 'cv':
      if (!cvUp) return;
      if (cvPlay.take(m.from, m.cv)) cvRun();
      return;
    // `screen.start` again every few seconds keeps the frames coming; silence for 20 s, `screen.stop` or leaving ends them.
    case 'screen.start': {
      if (!running.rack) return reply('screen.state', { ok: false, why: 'VCV Rack is not open' });
      const { key, deliver } = screenPath(m, reply);
      screen.ask(m.from, key, deliver);
      return reply('screen.state', { ok: true, ...screenStats() });
    }
    case 'screen.stop':
      screen.leave(m.from, 'it asked'); return reply('screen.state', { ok: true, ...screenStats() });
    case 'cv.get':
      return reply('cv.state', { ok: cvUp, rack: running.rack, rackState: readRack({ running: running.rack }), rx: RACK_RX, tx: RACK_TX, channels: CV_CHANNELS, ...cvPlay.stats(), echo: cvEcho.stats() });
    case 'live.get':
      return reply('live.state', { ...(await liveState()), app: readLive({ running: running.live }) });
    case 'live.set': {
      if (!running.live) return reply('live.state', { ok: false, why: 'Ableton Live is not open' });
      if (m.play === true) tell('/live/song/start_playing');
      if (m.play === false) tell('/live/song/stop_playing');
      if (Number.isFinite(m.tempo)) tell('/live/song/set/tempo', [Math.max(20, Math.min(999, Number(m.tempo)))]);
      if (typeof m.metronome === 'boolean') tell('/live/song/set/metronome', [m.metronome ? 1 : 0]);
      return reply('live.state', await liveState());
    }
    // The instrument's own parameters (track 1, device 1): names, ranges and values, and one set by index.
    case 'live.params': {
      if (!running.live) return reply('live.params', { ok: false, why: 'Ableton Live is not open' });
      const [names, mins, maxs, vals] = await Promise.all(['name', 'min', 'max', 'value']
        .map((k) => ask(`/live/device/get/parameters/${k}`, [0, 0])));
      if (!names) return reply('live.params', { ok: false, why: 'Live did not answer' });
      const list = names.slice(2).map((name, i) => ({ i, name, min: mins?.[i + 2], max: maxs?.[i + 2], value: vals?.[i + 2] }));
      ranges = new Map(list.map((x) => [x.i, x]));
      return reply('live.params', { ok: true, device: (await ask('/live/track/get/devices/name', [0]))?.[1] ?? null, params: list });
    }
    // `set: [[index, 0..127], ...]` from a page's send gate, mapped onto each parameter's range as live.params read it.
    case 'live.param': {
      if (!running.live || !Array.isArray(m.set)) return;
      for (const [i, v] of m.set.slice(0, 16)) {
        const r = ranges.get(i);
        if (!r || !Number.isFinite(v) || !Number.isFinite(r.min) || !Number.isFinite(r.max)) continue;
        tell('/live/device/set/parameter/value', [0, 0, i, r.min + (Math.max(0, Math.min(127, v)) / 127) * (r.max - r.min)]);
      }
      return;
    }
    case 'live.instrument': {
      const name = String(m.name || '').slice(0, 60);
      const no = signedOk(m, name);
      if (no) return reply('live.instrument', { ok: false, why: no });
      // An instrument on the track, then the track listening to IAC Bus 1, armed, monitoring In: a track with no
      // device or no input makes no sound however well the MIDI arrives. The setters do not reply, so read back.
      const track = Number.isInteger(m.track) ? m.track : 0;
      ranges = new Map();
      const r = await ask('/live/browser/load', [track, name], 2);
      if (!r) return reply('live.instrument', { ok: false, why: 'Live did not answer the load' });
      tell('/live/track/set/input_routing_type', [track, 'IAC Driver (Bus 1)']);
      tell('/live/track/set/arm', [track, 1]);
      tell('/live/track/set/current_monitoring_state', [track, 0]);
      await new Promise((ok) => setTimeout(ok, 300));
      const [input, armed, devices] = await Promise.all([ask('/live/track/get/input_routing_type', [track]),
        ask('/live/track/get/arm', [track]), ask('/live/track/get/devices/name', [track])]);
      return reply('live.instrument', { ok: true, name, track, input: input?.at(-1) ?? null, armed: !!armed?.at(-1), devices: devices?.slice(1) ?? [] });
    }
    // Stream the current OBS scene into a room's stage, or stop. Signed with the studio key over the room's name.
    case 'obs.start': case 'obs.stop': {
      const room = String(m.room || '');
      if (m.type === 'obs.start' && !ROOM_RE.test(room)) return reply('obs.state', { ...obsState, ok: false, why: 'not a room' });
      const lease = m.type === 'obs.start' && obsLeasedTo();
      if (lease) return reply('obs.state', { ...obsState, ok: false, why: `OBS is lent to ${lease.holder} until ${lease.until}` });
      const no = signedOk(m, m.type === 'obs.start' ? room : 'stop');
      if (no) return reply('obs.state', { ...obsState, ok: false, why: no });
      if (obsBusy) return reply('obs.state', { ...obsState, ok: false, why: 'OBS is busy with the last ask' });
      obsBusy = true;
      try {
        if (m.type === 'obs.start') await obsStart(room); else await obsStop();
        return reply('obs.state', { ...obsState, ok: true });
      } catch (e) {
        obsSay({ state: 'failed', why: e.message });
        return reply('obs.state', { ...obsState, ok: false });
      } finally { obsBusy = false; }
    }
    // OBS's scenes, read only; and a switch, signed over the scene's name.
    case 'obs.scenes': {
      if (!running.obs) return reply('obs.state', { ...obsState, scenes: [], scene: null, ok: false, why: 'OBS is not open' });
      try { const o = await obsCall(); try { await obsScenes(o); } finally { o.close(); } } catch (e) { return reply('obs.state', { ...obsState, ok: false, why: e.message }); }
      return reply('obs.state', { ...obsState, ok: true });
    }
    case 'obs.scene': {
      const name = String(m.name || '').slice(0, 120);
      const leased = obsLeasedTo();
      if (leased) return reply('obs.state', { ...obsState, ok: false, why: `OBS is lent to ${leased.holder} until ${leased.until}` });
      const no = signedOk(m, name);
      if (no) return reply('obs.state', { ...obsState, ok: false, why: no });
      try { await obsScene(name); } catch (e) { return reply('obs.state', { ...obsState, ok: false, why: e.message }); }
      return reply('obs.state', { ...obsState, ok: true });
    }
    case 'rack.patch':
      return reply('rack.patch', rackPatch());
    case 'rack.load': {
      const file = patchFile(m.name);
      if (!file) return reply('rack.state', { ok: false, why: `no patch called ${m.name} beside the agent` });
      const no = signedOk(m, String(m.name));
      if (no) return reply('rack.state', { ok: false, why: no });
      if (rackBusy) return reply('rack.state', { ok: false, why: 'Rack is busy with the last load' });
      rackBusy = true;
      try { const st = await rackLoad(file); log(`rack: loaded ${m.name}`, JSON.stringify(st)); return reply('rack.state', { ok: st.state === 'running', state: st, name: m.name }); }
      catch (e) { log('rack.load:', e.message); return reply('rack.state', { ok: false, why: e.message }); }
      finally { rackBusy = false; }
    }
    case 'app.open': {
      const app = APPS[m.app];
      if (!app) return reply('app.open', { ok: false, why: `no app called ${m.app}` });
      const no = signedOk(m, m.app);
      if (no) return reply('app.open', { ok: false, app: m.app, why: no });
      execFile('/usr/bin/open', ['-a', app.open, ...(app.args || [])], (e) => { if (e) log(`open ${app.open}:`, e.message); });
      return reply('app.open', { ok: true, app: m.app });
    }
  }
}

function connect() {
  ws = new WebSocket(`${RELAY}/room/${ROOM}/ws`);
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => { backoff = 500; lastHeard = Date.now(); log(`joined ${ROOM} as ${FROM}`); send(hello()); };
  ws.onmessage = (e) => {
    lastHeard = Date.now();
    const got = parse(e.data);
    if (got.kind !== 'json' || !got.msg) return;
    const m = got.msg;
    if (m.from === FROM) return;
    delete m.viaPeer;   // only the direct path's own wrapper may say which peer a message came over
    if (typeof m.from === 'string') clientSeen.set(m.from, Date.now());
    // The direct path's offers and candidates, answered or refused out loud (rig/board/rtc.mjs).
    if (mainDirect?.signalling(m)) return;
    const reply = (type, body) => send({ type, re: m.id, ...body });
    Promise.resolve().then(() => handle(m, reply)).catch((err) => { log('handler threw:', err.message); send({ type: 'board.error', re: m.id, error: err.message }); });
  };
  ws.onclose = (e) => { log(`closed ${e.code}, back in ${backoff} ms`); stopTap('the socket closed'); screen.stop('the socket closed'); setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 30_000); };
  ws.onerror = () => {};
}

// The heartbeat with the graph; the quiet sweep stops the sound nobody hears.
setInterval(() => {
  const last = Math.max(0, ...clientSeen.values());
  mainDirect?.sweep();
  screen.sweep();
  if (screen.watching && !running.rack) screen.stop('VCV Rack closed');
  // A direct peer's pings never reach handle(), so an open peer counts as somebody listening.
  if (tap && !mainDirect?.size && Date.now() - last > QUIET_MS) { stopTap('no page has spoken for 20 s'); if (held.size) { held.clear(); midiLine('panic 0'); } }
  send(alive());
}, 5000);
// The relay echoes every message: three missing heartbeats mean a dead socket, whatever readyState says.
setInterval(() => { if (ws?.readyState === 1 && Date.now() - lastHeard > 16_000) { log('no echo in 16 s, reconnecting'); try { ws.close(); } catch { /* gone */ } } }, 4000);
setInterval(look, 5000);

process.on('SIGTERM', () => { midiLine('panic 0'); stopTap('stopping'); screen.stop('stopping'); setTimeout(() => process.exit(0), 150); });
process.on('SIGINT', () => { midiLine('panic 0'); stopTap('stopping'); screen.stop('stopping'); setTimeout(() => process.exit(0), 150); });
// The direct path, as the Pi's: node-datachannel when it is installed, the relay only without it. Notes and asks over
// `ctl` go through the same handle(); Live's sound goes out on `pcm` in half-relay frames.
// why: lessons/rig-m1.md#studio-direct
let PeerConnection = null;
try { PeerConnection = (await import('node-datachannel')).default.PeerConnection; } catch (e) { log('no direct path:', e.code || e.message); }
const mainDirect = createMainDirect({
  PeerConnection, signal: send, frame: FRAME, rate: RATE, log: (...a) => log('direct:', ...a),
  handle: (m, reply, peer) => {
    const from = typeof m.from === 'string' ? m.from : `rtc-${peer}`;
    clientSeen.set(from, Date.now());
    return handle({ ...m, from, viaPeer: peer }, reply);
  },
});
log(`tap ${TAP}, midisend ${MIDISEND}, key ${key ? 'present' : 'missing'}, direct ${mainDirect.direct ? 'yes' : 'no'}`);
await look();
connect();
