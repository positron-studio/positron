// node rig/m1/live-check.mjs [--json]: every link of the Live rig on its own line, with its value.
// The last check is the one that matters: a held chord captured through the tap against a silence baseline.
// why: lessons/rig-m1.md#live-check-header

import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
// `M1_SSH=local` when already on the studio machine: never ssh to itself.
// why: lessons/rig-m1.md#live-check-local
const SSH = process.env.M1_SSH || 'mbp';
const LOCAL = SSH === 'local' || SSH === 'localhost';
const TRACK = Number(process.env.LIVE_TRACK || 0);
const JSON_OUT = process.argv.includes('--json');
// The installed binaries the studio agent uses. Never compiled here: the tap's capture grant is keyed to its path.
const TAP = process.env.M1_TAP || '$HOME/positron-rack/bin/audiotap';
const MIDISEND = process.env.M1_MIDISEND || '$HOME/positron-studio/bin/midisend';

const results = [];
const ok = (name, detail = '') => results.push({ name, ok: true, detail });
const bad = (name, detail = '', fix = '') => results.push({ name, ok: false, detail, fix });

const sh = async (cmd, timeout = 15000) => {
  try {
    const { stdout } = LOCAL
      ? await run('/bin/zsh', ['-lc', cmd], { timeout })
      : await run('ssh', ['-o', 'ConnectTimeout=8', '-o', 'BatchMode=yes', SSH, cmd], { timeout });
    return stdout.trim();
  } catch { return null; }
};
const spawnSh = (cmd) => (LOCAL
  ? spawn('/bin/zsh', ['-lc', cmd], { stdio: ['ignore', 'pipe', 'pipe'] })
  : spawn('ssh', ['-o', 'ConnectTimeout=8', '-o', 'BatchMode=yes', SSH, cmd], { stdio: ['ignore', 'pipe', 'pipe'] }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dBFS = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const fmt = (db) => (db === -Infinity ? 'silent (0.00000)' : `${db.toFixed(1)} dBFS`);

// Tap Live for `secs` (works over ssh, and at system volume 0: the tap is before the volume). Calls `onReady` once the
// tap says ready, so a chord is never played into a capture that does not exist yet. Stereo float32 on stdout.
// why: lessons/rig-m1.md#live-check-tap
function tapLive(secs, onReady = () => {}) {
  return new Promise((resolve) => {
    const p = spawnSh(`"${TAP}" Live & p=$!; sleep ${secs}; kill $p 2>/dev/null; wait $p`);
    let carry = Buffer.alloc(0), peak = 0, sum = 0, n = 0, err = '', ready = false;
    p.stdout.on('data', (chunk) => {
      carry = carry.length ? Buffer.concat([carry, chunk]) : chunk;
      const whole = carry.length - (carry.length % 4);
      for (let o = 0; o < whole; o += 4) { const v = Math.abs(carry.readFloatLE(o)); if (v > peak) peak = v; sum += v * v; n++; }
      carry = carry.subarray(whole);
    });
    p.stderr.on('data', (d) => {
      err += d;
      if (!ready && /\bready\b/.test(err)) { ready = true; onReady(); }
    });
    p.on('close', (code) => resolve({ code, ready, frames: n / 2, peak: dBFS(peak), rms: dBFS(n ? Math.sqrt(sum / n) : 0), err: err.trim() }));
  });
}

// ── 1. the machine ────────────────────────────────────────────────────────
const host = await sh('hostname -s');
if (host) ok('the studio machine answers', host);
else { bad('the studio machine answers', `no ssh to ${SSH}`, `check the Mac is awake and on the network`);
       report(); }

// From another machine, ask Live at the studio Mac's own LAN address unless LIVE_HOST says otherwise.
if (!LOCAL && !process.env.LIVE_HOST) {
  const ip = await sh('ipconfig getifaddr en0 || ipconfig getifaddr en1');
  if (ip) process.env.LIVE_HOST = ip;
}
const { ask, whyNoAnswer, HOST } = await import('./live-osc.mjs');

// 2. Live: `pgrep -f` on the path, since the binary is "Live" inside an .app.
// why: lessons/rig-m1.md#live-check-live
const livePid = await sh(`pgrep -f 'Ableton Live.*MacOS/Live' | head -1`);
if (livePid) ok('Ableton Live is running', `pid ${livePid}`);
else bad('Ableton Live is running', 'no process', 'open Ableton Live on the studio Mac');

// ── 3. the remote-control surface, which is not the same as installed ─────
const names = await ask('/live/song/get/track_names');
if (names) ok('Live answers remote control', `${names.length} tracks at ${HOST}: ${names.join(', ')}`);
else bad('Live answers remote control', await whyNoAnswer(),
         'Live > Preferences > Link/Tempo/MIDI > Control Surface = AbletonOSC (installing the folder is not enough)');

// ── 4..7. the track, only if Live is talking ──────────────────────────────
if (names) {
  const one = async (addr) => (await ask(addr, [TRACK]))?.[1];
  const devices = await ask('/live/track/get/devices/name', [TRACK]);
  const instruments = (devices || []).slice(1).filter(Boolean);
  if (instruments.length) ok('the track carries an instrument', instruments.join(', '));
  else bad('the track carries an instrument', 'none',
           `node rig/m1/live-setup.mjs Drift ${TRACK}`);

  // "All Ins" passes: it is a superset of IAC and what a fresh track has.
  // why: lessons/rig-m1.md#live-check-input
  const inType = await one('/live/track/get/input_routing_type');
  if (inType === 'All Ins') ok('the track will hear the IAC bus', `input "All Ins", a superset, so IAC reaches it`);
  else if (/IAC/i.test(String(inType))) ok('the track will hear the IAC bus', `input "${inType}"`);
  else bad('the track will hear the IAC bus', `input "${inType}"`,
           `set the track input to IAC Driver (Bus 1) or All Ins`);

  const armed = await one('/live/track/get/arm');
  const mon = await one('/live/track/get/current_monitoring_state');   // 0 In, 1 Auto, 2 Off
  const monName = ['In', 'Auto', 'Off'][mon] ?? String(mon);
  if (armed && mon !== 2) ok('armed, and monitoring passes input through', `armed, monitoring ${monName}`);
  else bad('armed, and monitoring passes input through', `armed ${armed}, monitoring ${monName}`,
           'arm the track; monitoring In or Auto, never Off');

  const muted = await one('/live/track/get/mute');
  const vol = await one('/live/track/get/volume');
  if (!muted && vol > 0.05) ok('not muted, and the fader is up', `volume ${vol.toFixed(2)}`);
  else bad('not muted, and the fader is up', `muted ${muted}, volume ${vol}`, 'unmute and raise the track fader');
}

// ── 8. the installed tools, never built here ─────────────────────────────
const missing = [];
for (const [what, path] of [['audiotap', TAP], ['midisend', MIDISEND]]) {
  if (!(await sh(`test -x "${path}" && echo yes`))) missing.push(`${what} at ${path.replace('$HOME', '~')}`);
}
if (missing.length) bad('the tap and midisend are installed', `missing: ${missing.join(', ')}`,
  'install the signed binaries as the studio agent expects them (rig/m1/README.md); this check does not compile');
else ok('the tap and midisend are installed', `${TAP}, ${MIDISEND}`.replaceAll('$HOME', '~'));

// ── 9. the silence baseline, through the same tap seconds before the chord ──
// why: lessons/rig-m1.md#live-check-baseline
let silence = null;
if (!missing.length && livePid) {
  silence = await tapLive(2);
  if (silence.ready && silence.frames > 0) {
    ok('the tap opens on Live', `${silence.frames} frames, baseline ${fmt(silence.peak)} peak`);
  } else {
    const why = silence.err.split('\n').filter((l) => /permission|nothing making|refused|could not|not found|No such/i.test(l)).join(' / ');
    bad('the tap opens on Live', why || `exit ${silence.code}, ${silence.frames} frames`,
        silence.code === 7 ? 'run the tap once in a terminal on the studio Mac and click Allow'
          : silence.code === 1 ? 'Live has no audio engine running: check Preferences > Audio has an output device'
            : 'run the tap by hand on the studio Mac and read its stderr');
    silence = null;
  }
}

// ── 10. the whole chain: a chord over IAC, back through the tap ───────────
if (silence) {
  const chord = `( sleep 0.2; printf "on 60 110\\non 64 100\\non 67 100\\n"; sleep 2.2; printf "off 60\\noff 64\\noff 67\\n"; sleep 0.3 ) | "${MIDISEND}" IAC >/dev/null 2>&1`;
  let played = null;
  const note = await tapLive(4, () => { played = sh(chord, 10000); });
  await played;
  if (note.ready && note.peak > -60 && note.peak - silence.peak > 20) {
    ok('a note reaches Live and comes back as sound',
       `silence ${fmt(silence.peak)} -> a held chord ${fmt(note.peak)} peak, ${fmt(note.rms)} rms`);
    // Worth saying even when it passes: a peak at 0.0 is clipping, and a demo
    // that streams this would ship the distortion with it.
    if (note.peak > -0.5) bad('there is headroom to stream it', `peak ${fmt(note.peak)}, at full scale, so it is clipping`,
                              'lower the track fader or the instrument output before streaming');
    else ok('there is headroom to stream it', `peak ${fmt(note.peak)}`);
  } else {
    bad('a note reaches Live and comes back as sound',
        `silence ${fmt(silence.peak)}, with a chord held ${fmt(note.peak)}: no separation`,
        'Live heard nothing or played nothing: the lines above, then the IAC port ticked for Track in Live\'s MIDI Preferences and a control surface eating notes (lessons/rig-m1.md#studio-agent)');
  }
}

report();

function report() {
  if (JSON_OUT) { console.log(JSON.stringify({ at: new Date().toISOString(), results }, null, 1)); process.exit(0); }
  console.log('\n== the Ableton Live rig, checked end to end ==\n');
  for (const r of results) {
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? '  ' + r.detail : ''}`);
    if (!r.ok && r.fix) console.log(`       -> ${r.fix}`);
  }
  const good = results.filter((r) => r.ok).length;
  console.log(`\n${good}/${results.length}${good === results.length ? ': the rig is set up' : ': see the arrows'}\n`);
  process.exit(good === results.length ? 0 : 1);
}
