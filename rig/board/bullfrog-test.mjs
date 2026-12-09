// node rig/board/bullfrog-test.mjs [--live [--delay ms]]: the Bullfrog on the board (bullfrog.mjs, posbullfrog). With no flag: no Pi,
// no jackd and no compiler. The lines, the core, the service over a fake host, voltergeist into NET 1 to 8 through a
// loopback relay with voltergeist's own sender and receiver, the board's graph, and posbullfrog-arch.cpp read as text
// against bullfrog.dsp. With --live: the posbullfrog process on pi-1, asked over relay room studio-1, and voltergeist
// into it from a room of this run's own (vg-bftest-*), with the value to sound latency; everything started is stopped.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as BF from './bullfrog.mjs';
import { JACK_ENDS, boardGraph, graphProblem } from '../../demo/shell/graph-registry.mjs';
import { createBay } from '../../demo/shell/bay.mjs';
import { graphOf } from './beat.mjs';
import { startRelay } from '../../demo/fake-relay.mjs';
import { startSender } from '../../demo/devices/bullfrog/net/voltergeist/web/sender.mjs';
import { NET, SOURCES } from '../../demo/devices/bullfrog/faust/bullfrog-faust.mjs';

const LIVE = process.argv.includes('--live');
let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `\n         ${detail}` : ''}`); }
};
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('\n== command lines ==');
{
  ok('a control is `set <id> <value>`, newline ended', BF.encodeSet('cutoff', 0.6) === 'set cutoff 0.6\n');
  ok('a NET is `net <n> <volts>`, clamped to +-10 V, never in exponent form',
    BF.encodeNet(2, 5) === 'net 2 5\n' && BF.encodeNet(1, 12) === 'net 1 10\n' && BF.encodeNet(3, 1e-9) === 'net 3 0\n');
  ok('NEGATIVE CONTROL: NET 0, NET 9, a fraction of a NET, NaN and a string are refused before the pipe',
    throws(() => BF.encodeNet(0, 1)) && throws(() => BF.encodeNet(9, 1)) && throws(() => BF.encodeNet(1.5, 1))
    && throws(() => BF.encodeNet(1, NaN)) && throws(() => BF.encodeNet(1, '1')));
  ok('NEGATIVE CONTROL: a control the program does not have is refused', throws(() => BF.encodeSet('volume2', 1)));
  ok('a voltergeist room is a plain relay room name', BF.netRoomProblem('vg-a1b2c3') === '' && BF.netRoomProblem('my_room-2') === '');
  ok('NEGATIVE CONTROL: the board\'s own rooms, the studio Mac\'s, a path and an empty name are not voltergeist rooms',
    !!BF.netRoomProblem('studio-1') && !!BF.netRoomProblem('studio-1-circuit') && !!BF.netRoomProblem('m1-1')
    && !!BF.netRoomProblem('vg/../x') && !!BF.netRoomProblem('') && !!BF.netRoomProblem(null));
}

console.log('\n== the core: verbs to lines ==');
{
  const lines = [];
  let t = 0, seen = null;
  const c = BF.createBullfrogCore({ send: (l) => lines.push(l.trim()), now: () => t, heardAt: () => seen });
  c.noteOn({ note: 60 }, { from: 'tab-a' });
  ok('a note on is the note and the gate', lines.join(' | ') === 'set note 60 | set gate 1', lines.join(' | '));
  c.noteOn({ note: 64 }, { from: 'tab-a' });
  c.noteOff({ note: 64 });
  ok('monophonic: letting go of the newest key falls back to the one still held, gate kept', lines.at(-1) === 'set note 60');
  c.noteOff({ note: 60 });
  ok('the last key up shuts the gate', lines.at(-1) === 'set gate 0');
  ok('NEGATIVE CONTROL: a key nobody holds sends nothing', c.noteOff({ note: 61 }).held === false && lines.at(-1) === 'set gate 0');
  lines.length = 0;
  c.loadPreset({ name: 'keys' });
  ok('a preset is its set lines, a cable as a source index', lines.includes(`set vcfin ${BF.SRC.mixout}`) && lines.includes('set vcaoffset 0'));
  ok('NEGATIVE CONTROL: a preset that does not exist is refused and names the ones that do',
    !c.loadPreset({ name: 'nope' }).ok && /keys, drone/.test(c.loadPreset({ name: 'nope' }).reason));
  lines.length = 0;
  ok('a NET value goes out once and not again while it has not moved',
    c.net(2, 5) && !c.net(2, 5) && !c.net(2, 5 + BF.NET_STEP_V / 2) && lines.join(' | ') === 'net 2 5', lines.join(' | '));
  ok('NEGATIVE CONTROL: NET 9 and a NaN are counted as refused and write nothing',
    !c.net(9, 1) && !c.net(1, NaN) && c.stats().netRefused === 2 && lines.length === 1);
  c.net(1, 1.25);
  c.netRest();
  ok('resting puts every moved NET back to 0 V and only those', lines.slice(-2).join(' | ') === 'net 1 0 | net 2 0' && c.stats().netVolts.every((v) => v === 0), lines.join(' | '));
  c.loadPreset({ name: 'drone' }, { from: 'tab-b' });
  t = BF.QUIET_MS + 1; seen = BF.QUIET_MS - 10;
  c.sweep();
  ok('NEGATIVE CONTROL: a drone whose page was heard recently keeps sounding', c.stats().quietReleased === 0);
  t = 2 * BF.QUIET_MS + 1;
  c.sweep();
  ok('a drone whose page went quiet is let go', c.stats().quietReleased === 1 && lines.at(-1) === 'set manual 0');
}

// A fake host, and a fake voltergeist receiver the test drives by hand.
function fakes() {
  const sent = [], rxs = [];
  let exitFn = null, stopped = 0;
  const host = { ok: true, ready: {}, send: (l) => sent.push(l.trim()), onExit: (fn) => { exitFn = fn; }, cpu: () => ({ pct: 5, overS: 1 }),
    stop: () => { stopped++; return false; }, status: () => ({ pid: 4242, client: 'posbullfrog', rate: 48000, controls: 50 }) };
  const listen = async (o) => {
    const streams = new Map();
    const rx = { o, stopped: false, delay: o.delayMs, conn: { state: 'open', messages: 0, pings: 0 },
      streams: () => [...streams.values()], setDelay(ms) { rx.delay = ms; }, stop() { rx.stopped = true; },
      play(id, values) {
        const s = streams.get(id) ?? { id, name: `s${id}`, kind: 'samples', map: { kind: 'samples' }, stats: { received: 0, lost: 0, late: 0 } };
        s.stats.received++; streams.set(id, s);
        o.onPlay(s, values, 0);
      } };
    rxs.push(rx);
    return rx;
  };
  return { sent, rxs, host, listen, exit: (w) => exitFn(w), stopped: () => stopped };
}

console.log('\n== the service over a fake host and a fake receiver ==');
{
  const f = fakes();
  let t = 1000;
  const heard = new Map();
  const svc = BF.createBullfrogService({ start: async () => f.host, listen: f.listen, relay: 'ws://127.0.0.1:1', now: () => t,
    heardAt: (w) => heard.get(w), sweepMs: 1e9 });
  const said = [];
  const rep = (type, body) => said.push({ type, ...body });
  ok('only the Bullfrog\'s messages are the Bullfrog\'s, bullfrog.net among them',
    svc.handles({ type: 'bullfrog.net' }) && svc.handles({ type: 'note.on', node: 'bullfrog' }) && svc.handles({ type: 'audio.start', source: 'bullfrog' })
    && !svc.handles({ type: 'note.on', node: 'plaits' }) && !svc.handles({ type: 'plaits.set' }));
  await svc.handle({ type: 'bullfrog.net', room: 'vg-test01', from: 'tab-a' }, rep);
  ok('NEGATIVE CONTROL: a room before audio.start is refused, saying how to start it, and nothing is joined',
    said.at(-1).ok === false && /audio\.start/.test(said.at(-1).reason) && f.rxs.length === 0);
  await svc.handle({ type: 'audio.start', source: 'bullfrog', preset: 'keys', from: 'tab-a' }, rep);
  ok('audio.start raises the host and loads the preset asked for', said.at(-1).type === 'audio.started' && said.at(-1).ok && f.sent.includes('set vcaoffset 0'));
  for (const [m, why] of [[{ room: 'studio-1', from: 'tab-a' }, /machine's own room/], [{ room: 'vg-x', from: 'tab-a', delayMs: 5 }, /delayMs/],
    [{ room: 'vg-x' }, /needs a from/]]) {
    await svc.handle({ type: 'bullfrog.net', ...m }, rep);
    ok(`NEGATIVE CONTROL: ${JSON.stringify(m)} is refused in words and joins nothing`, said.at(-1).ok === false && why.test(said.at(-1).reason) && f.rxs.length === 0, said.at(-1).reason);
  }
  await svc.handle({ type: 'bullfrog.net', room: 'vg-test01', delayMs: 120, from: 'tab-a' }, rep);
  const rx = f.rxs[0];
  ok('bullfrog.net joins the room on the relay asked for, at the delay asked for', said.at(-1).ok && rx?.o.url === 'ws://127.0.0.1:1/room/vg-test01/ws'
    && rx.o.delayMs === 120 && svc.status().net.room === 'vg-test01', JSON.stringify(said.at(-1)));
  f.sent.length = 0;
  rx.play(7, [1, 5, 0.5]);
  ok('the first stream heard plays NET 1 to 3', f.sent.join(' | ') === 'net 1 1 | net 2 5 | net 3 0.5', f.sent.join(' | '));
  rx.play(9, [2, 0, 0]);
  ok('NEGATIVE CONTROL: a second stream in the room does not touch the NETs while the first is live', f.sent.length === 3);
  rx.play(7, [1, 5, 0.75]);
  ok('only a value that moved is written', f.sent.at(-1) === 'net 3 0.75' && f.sent.length === 4);
  await svc.handle({ type: 'bullfrog.net', room: 'vg-test01', delayMs: 300, from: 'tab-a' }, rep);
  ok('the same room again changes the delay and opens no second socket', said.at(-1).already && rx.delay === 300 && f.rxs.length === 1);
  t += BF.QUIET_MS + 1; heard.set('tab-a', t - 10);
  await svc.handle({ type: 'bullfrog.stats' }, rep);
  ok('bullfrog.stats carries the room, the followed stream and its counts',
    said.at(-1).net?.followed === 7 && said.at(-1).net.streams.length === 2 && said.at(-1).cpu.pct === 5 && said.at(-1).net.by === 'tab-a');
  await svc.handle({ type: 'bullfrog.net', room: null, from: 'tab-a' }, rep);
  ok('{room: null} leaves, stops the receiver and rests the NETs', said.at(-1).left === 'vg-test01' && rx.stopped
    && f.sent.slice(-3).join(' | ') === 'net 1 0 | net 2 0 | net 3 0' && svc.status().net === null, f.sent.slice(-3).join(' | '));
  await svc.handle({ type: 'bullfrog.net', room: 'vg-test02', from: 'tab-a' }, rep);
  ok('a room with no delay asked gets the page\'s default', f.rxs[1].o.delayMs === BF.NET_DELAY_MS);
  await svc.handle({ type: 'audio.stop', source: 'bullfrog' }, rep);
  ok('audio.stop leaves the room too', f.rxs[1].stopped && said.at(-1).was === 'bullfrog' && f.stopped() === 1);
}

console.log('\n== a quiet page, a dead host, a silent stream ==');
{
  const f = fakes();
  let t = 0;
  const svc = BF.createBullfrogService({ start: async () => f.host, listen: f.listen, now: () => t, heardAt: () => null, sweepMs: 20 });
  const rep = () => {};
  await svc.handle({ type: 'audio.start', source: 'bullfrog', from: 'tab-q' }, rep);
  await svc.handle({ type: 'bullfrog.net', room: 'vg-quiet', from: 'tab-q' }, rep);
  t = BF.QUIET_MS - 100;
  await sleep(60);
  ok('NEGATIVE CONTROL: a page heard within QUIET_MS keeps its room', !f.rxs[0].stopped && svc.status().net?.room === 'vg-quiet');
  t = BF.QUIET_MS + 10;
  await sleep(60);
  ok('a page quiet past QUIET_MS has its room let go', f.rxs[0].stopped && svc.status().netStat.quietLeft === 1);
  await svc.handle({ type: 'bullfrog.net', room: 'vg-dead', from: 'tab-q' }, rep);
  f.exit('SIGSEGV');
  ok('a host that dies takes its room with it', f.rxs[1].stopped && svc.status().up === false && svc.status().net === null);
  svc.stop();

  // the follow rule alone, on createNetFeed, with a clock the test moves
  let now = 0;
  const got = [];
  const g = fakes();
  const feed = await BF.createNetFeed({ relay: 'ws://x', room: 'vg-f', listen: g.listen, now: () => now, apply: (n, v) => got.push(`${n}=${v}`) });
  const r = g.rxs[0];
  r.play(1, [1]); r.play(2, [2]);
  await sleep(300);
  now = BF.NET_STALE_MS + 500; r.play(2, [3]);
  await sleep(300);
  r.play(2, [4]);
  ok('a followed stream silent NET_STALE_MS hands NET 1 to 8 to the next live one', feed.st.followed === 2 && feed.st.switched === 1 && got.at(-1) === '1=4', got.join(' '));
  feed.leave();
}

console.log('\n== voltergeist\'s own sender and receiver into NET, through a loopback relay ==');
{
  const relay = startRelay({ port: 0, quiet: true });
  await new Promise((r) => relay.once('listening', r));
  const base = `ws://127.0.0.1:${relay.address().port}`;
  const lines = [];
  const svc = BF.createBullfrogService({ start: async () => ({ ...fakes().host, send: (l) => lines.push({ l: l.trim(), at: performance.now() }) }),
    relay: base, sweepMs: 1e9 });
  const said = [];
  const rep = (type, body) => said.push({ type, ...body });
  await svc.handle({ type: 'audio.start', source: 'bullfrog', from: 'tab-l' }, rep);
  await svc.handle({ type: 'bullfrog.net', room: 'vg-loop', delayMs: 60, from: 'tab-l' }, rep);
  const pushed = [];
  const tx = startSender({ url: `${base}/room/vg-loop/ws`, onPush: (v, t) => pushed.push(v),
    p: { source: 'test', rate: 200, channels: 3, ranges: '0:2,0:5,0:1', batch: 4, redundant: 0, signals: 'notes,gate,sine', name: 'bullfrog-test', stream: 4321 } });
  await sleep(2500);
  tx.stop();
  await sleep(300);
  const st = svc.status().net;
  const net2 = lines.filter((x) => x.l.startsWith('net 2 ')).map((x) => +x.l.split(' ')[2]);
  const rises = net2.filter((v, i) => v === 5 && net2[i - 1] === 0).length;
  ok('the real receiver follows the real sender\'s stream, clocked by its CLOCK frames', st?.followed === 4321 && st.streams[0]?.offset?.how === 'clock', JSON.stringify(st?.streams));
  ok('NET 2 carries the gate as 0 and 5 V and nothing between, since a gate holds (4 Hz for 2.5 s)', net2.every((v) => v === 0 || v === 5) && rises >= 6, net2.join(','));
  ok('NET 1 carries the note phrase within 0 to 2 V and NET 3 the sine within 0 to 1 V',
    lines.some((x) => x.l.startsWith('net 1 ')) && lines.filter((x) => x.l.startsWith('net 1 ')).every((x) => +x.l.split(' ')[2] <= 2)
    && lines.filter((x) => x.l.startsWith('net 3 ')).length > 50);
  ok('nothing was lost on the loopback relay', st.streams[0].lost === 0, JSON.stringify(st.streams[0]));
  await svc.handle({ type: 'audio.stop', source: 'bullfrog' }, rep);
  ok('audio.stop closes the receiver\'s socket: the relay room is empty after it', await (async () => { await sleep(200); return !relay.stats().rooms['vg-loop']; })(), JSON.stringify(relay.stats().rooms));
  relay.close();
}

console.log('\n== the board announces it ==');
{
  const facts = { room: 'studio-1', instruments: { synth: true, bullfrog: true }, inputs: [], ports: [], jack: true, frameMs: 20, gpu: false };
  const g = graphOf(facts);
  const ids = g.ports.filter((p) => p.id.startsWith('pi-1:bullfrog:')).map((p) => p.id.split(':')[2]).join();
  ok('pi-1:bullfrog is an engine with midi-in, value-in, voltage-in and audio-out, and the graph is legal',
    g.nodes.some((n) => n.id === 'pi-1:bullfrog' && n.kind === 'engine') && ids === 'midi-in,value-in,voltage-in,audio-out' && graphProblem(g) === '', `${ids} ${graphProblem(g)}`);
  const port = (p) => g.ports.find((x) => x.id === `pi-1:bullfrog:${p}`);
  ok('its audio-out is mono at 48 kHz on the room, relay, data channel or JACK at posbullfrog:out_1',
    port('audio-out').shape.channels === 1 && port('audio-out').address === 'studio-1' && port('audio-out').jack.join() === JACK_ENDS.bullfrog.join()
    && port('audio-out').transports.join() === 'relay,datachannel,jack');
  ok('its voltage-in is eight channels by voltergeist, with no fixed room', port('voltage-in').shape.channels === 8 && port('voltage-in').transports.join() === 'voltergeist' && !port('voltage-in').address);
  const bay = createBay();
  const added = (() => { try { for (const n of g.nodes) bay.addNode?.(n); for (const p of g.ports.filter((x) => x.id.startsWith('pi-1:bullfrog:'))) bay.addPort(p); return true; } catch (e) { return e.message; } })();
  ok('a bay takes all four ports as declared', added === true, String(added));
  const none = boardGraph({ room: 'studio-1', instruments: { synth: true, bullfrog: false }, jack: true });
  ok('NEGATIVE CONTROL: a board without posbullfrog announces no bullfrog node, and no generic engine for it',
    !none.nodes.some((n) => /bullfrog/.test(n.id)) && !graphOf({ ...facts, instruments: { bullfrog: true }, jack: false }).ports.find((p) => p.id === 'pi-1:bullfrog:audio-out').jack);
  const board = read('./board.mjs');
  ok('board.mjs routes the Bullfrog\'s verbs, announces it, counts it as JACK, and stops and sweeps posbullfrog',
    /bullfrog\.handles\(msg\)/.test(board) && /bullfrog: bullfrogAvailable\(\)/.test(board) && /instruments\.bullfrog \|\|/.test(board)
    && /'posplaits', 'posbullfrog'/.test(board) && /bullfrog\.stop\(\)/.test(board));
}

console.log('\n== posbullfrog-arch.cpp and build.sh against bullfrog.dsp, as text ==');
{
  const arch = read('../bullfrog/faust/posbullfrog-arch.cpp');
  const dsp = read('../../demo/devices/bullfrog/faust/bullfrog.dsp');
  const labels = new Set([...dsp.matchAll(/(?:nentry|hslider|vslider|button|checkbox)\("([a-z0-9]+)"/g)].map((m) => m[1]));
  const missing = BF.CONTROLS.filter((id) => !labels.has(id));
  ok(`every one of the ${BF.CONTROLS.length} controls the board sets is a label in bullfrog.dsp`, missing.length === 0 && BF.CONTROLS.length === 50, missing.join(' '));
  ok('NEGATIVE CONTROL: the label reader finds no control that is not one (it is not just matching everything)', !labels.has('net1') && labels.size >= 50, [...labels].length);
  ok('every word the board writes is one the host reads', ['"set"', '"net"', '"quit"'].every((w) => arch.includes(`strcmp(word, ${w})`)));
  ok('the host feeds eight NET inputs, held per period, and refuses a ninth', /FAUSTFLOAT net_volts\[8\]/.test(arch) && /for \(int i = 0; i < 8; i\+\+\) \{ std::fill\(net_buf\[i\]/.test(arch)
    && /i < 1 \|\| i > 8/.test(arch) && NET.length === 8 && SOURCES.net1 === 29 && SOURCES.net8 === 36);
  ok('NET n is the source the page cables it as (net2 is 30)', SOURCES.net2 === 30 && /gatein=30/.test(read('../bullfrog/faust/build.sh')));
  ok('the host\'s client is the JACK end the graph names', arch.includes('kClient = "posbullfrog"') && arch.includes('%s:out_1') && JACK_ENDS.bullfrog[0] === 'posbullfrog:out_1');
  const sh = read('../bullfrog/faust/build.sh');
  ok('build.sh refuses a binary whose NET 2 does not gate the voice', /net2=5/.test(sh) && /net2=0/.test(sh) && /does not gate the voice/.test(sh));
  let out = '', code = 0;
  try { out = execFileSync('bash', [new URL('../bullfrog/faust/build.sh', import.meta.url).pathname], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); }
  catch (e) { code = e.status; out = String(e.stderr); }
  ok('NEGATIVE CONTROL: on this laptop build.sh refuses before it compiles anything', code === 2 && /built on the board/.test(out), `${code} ${out}`);
  const push = read('./push.sh');
  ok('push.sh ships the .dsp, the architecture, voltergeist\'s src and web, and runs the build',
    /rig\/bullfrog\/faust\/posbullfrog-arch\.cpp demo\/devices\/bullfrog\/faust\/bullfrog\.dsp/.test(push)
    && /demo\/devices\/bullfrog\/net\/voltergeist\/src demo\/devices\/bullfrog\/net\/voltergeist\/web/.test(push) && /bullfrog\/faust\/build\.sh/.test(push));
}

if (LIVE) await live();
console.log(`\n${pass}/${pass + fail} green`);
process.exit(fail ? 1 : 0);

// ── --live: pi-1 over relay room studio-1 ───────────────────────────────────
async function live() {
  const { format, parse, randomId, RELAY_BASE } = await import('../../demo/shell/wire.mjs');
  console.log('\n== live: the posbullfrog process on pi-1 ==');
  const FROM = `bftest-${randomId(6)}`;
  const ws = new WebSocket(`${RELAY_BASE}/room/studio-1/ws`);
  ws.binaryType = 'arraybuffer';
  const waiting = new Map();
  const frames = [];   // { at, rms } of every PCM frame the board sends while this runs
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string') {
      const b = new DataView(e.data), n = (e.data.byteLength - 12) / 2;
      let s = 0;
      for (let i = 0; i < n; i++) { const v = b.getInt16(12 + 2 * i, true) / 32768; s += v * v; }
      frames.push({ at: performance.timeOrigin + performance.now(), rms: Math.sqrt(s / Math.max(1, n)), n });
      return;
    }
    const { kind, msg } = parse(e.data);
    if (kind !== 'json' || msg.from === FROM) return;
    const w = waiting.get(msg.type);
    if (w) { waiting.delete(msg.type); w(msg); }
  };
  await new Promise((r, no) => { ws.onopen = r; ws.onerror = () => no(new Error('the relay did not open studio-1')); });
  let seq = 0;
  const ask = (type, body, answer = type, ms = 8000) => new Promise((r) => {
    const t = setTimeout(() => { waiting.delete(answer); r(null); }, ms);
    waiting.set(answer, (m) => { clearTimeout(t); r(m); });
    ws.send(format({ type, ...body }, { from: FROM, seq: seq++, by: 'tool' }));
  });
  let started = false, tx = null;
  try {
    let s = await ask('bullfrog.stats', {});
    ok('the board answers bullfrog.stats', !!s, 'no answer in 8 s: is the board in studio-1?');
    if (!s) return;
    ok('posbullfrog is built on the board', s.available === true, JSON.stringify(s).slice(0, 200));
    if (!s.up) {
      const r = await ask('audio.start', { source: 'bullfrog', preset: 'keys' }, 'audio.started', 20000);
      started = !!r?.ok;
      ok('audio.start {source: "bullfrog"} raises it (it was not running, so this run stops it again)', started, JSON.stringify(r)?.slice(0, 200));
      if (!started) return;
    } else console.log('  (posbullfrog was already up for somebody else; this run leaves it up)');
    s = await ask('bullfrog.stats', {});
    ok('the process is up: a pid, client posbullfrog, 48 kHz, 50 controls, wired into the capture',
      s.up && s.pid > 0 && s.client === 'posbullfrog' && s.rate === 48000 && s.controls === 50 && s.wired === true, JSON.stringify({ pid: s.pid, client: s.client, rate: s.rate, controls: s.controls, wired: s.wired }));
    await sleep(3000);
    s = await ask('bullfrog.stats', {});
    ok(`it costs under 15 % of one core (${s.cpu?.pct} % over ${s.cpu?.overS} s)`, s.cpu?.pct != null && s.cpu.pct < 15, JSON.stringify(s.cpu));
    if (!started) return;

    console.log('\n== live: voltergeist into pi-1\'s NET 1 to 8 ==');
    // The preset the page's voltergeist picks, by hand: EG 1 opens the VCA, GATE IN from NET 2 gates it, short envelope.
    await ask('bullfrog.set', { pairs: [['cvin', SOURCES.net1], ['gatein', SOURCES.net2], ['vcfcv2', SOURCES.net3], ['attack1', 0], ['release1', 0.02], ['drywet', 0], ['feedback', 0]] });
    const room = `vg-bftest-${randomId(6).toLowerCase()}`;
    const di = process.argv.indexOf('--delay'), DELAY = di > 0 ? Number(process.argv[di + 1]) : BF.NET_DELAY_MS;
    const j = await ask('bullfrog.net', { room, delayMs: DELAY });
    ok(`bullfrog.net joins ${room} on the Pi`, j?.ok === true, JSON.stringify(j));
    const rises = [];
    let last = 0;
    tx = startSender({ url: `${RELAY_BASE}/room/${room}/ws`, onPush: (v, t) => { if (v[1] >= 2.5 && last < 2.5) rises.push(t / 1000); last = v[1]; },
      p: { source: 'test', rate: 200, channels: 3, ranges: '0:2,0:5,0:1', batch: 4, redundant: 0, signals: 'notes,square,sine', name: 'bullfrog-test', stream: 4000 + Math.floor(Math.random() * 1000) } });
    const t0 = performance.timeOrigin + performance.now();
    await sleep(12000);
    s = await ask('bullfrog.stats', {});
    const n = s?.net, str = n?.streams?.find((x) => x.followed);
    ok('the Pi follows this run\'s stream with its clock set, nothing lost', !!str && str.offset?.how === 'clock' && str.lost === 0, JSON.stringify(n)?.slice(0, 400));
    if (str) console.log(`  on the Pi: received ${str.received}, late ${str.late}, lost ${str.lost}, frame age p50 ${str.ageMs?.p50?.toFixed(1)} p95 ${str.ageMs?.p95?.toFixed(1)} ms`);
    ok('the Pi wrote NET lines (applied > 1000 in 12 s at 200 Hz)', n?.applied > 1000 && s.netLines > 20, `applied ${n?.applied} lines ${s.netLines}`);
    // Each rising edge of the square (0 to 5 V on NET 2) against the first loud frame after it, both on this laptop's
    // clock: out to the relay, the Pi's playout delay, posbullfrog's period, the capture's frame, back down the relay.
    const after = frames.filter((f) => f.at > t0);
    const quiet = after.length ? Math.min(...after.map((f) => f.rms)) : 0, loud = after.length ? Math.max(...after.map((f) => f.rms)) : 0;
    const thr = quiet + (loud - quiet) * 0.3;
    // The onset is a frame that crosses the threshold upwards, so the tail of the previous gate is not taken for it.
    const lat = rises.filter((r) => r > t0 + 1500).map((r) => { const i = after.findIndex((x, k) => x.at > r && x.rms > thr && k > 0 && after[k - 1].rms <= thr); return i >= 0 ? after[i].at - r : null; })
      .filter((x) => x != null && x < 1000);
    lat.sort((a, b) => a - b);
    const q = (p) => lat[Math.min(lat.length - 1, Math.floor(p * lat.length))];
    ok(`the gate on NET 2 is heard: ${lat.length} of ${rises.filter((r) => r > t0 + 1500).length} edges have sound after them (quiet ${quiet.toFixed(4)}, loud ${loud.toFixed(4)} rms)`,
      lat.length >= 10 && loud > quiet * 10);
    if (lat.length) console.log(`  value to sound heard here, at delay ${DELAY} ms: min ${lat[0].toFixed(0)}, p50 ${q(0.5).toFixed(0)}, p90 ${q(0.9).toFixed(0)}, max ${lat.at(-1).toFixed(0)} ms over ${lat.length} edges; ${after.length} frames`);
    tx.stop(); tx = null;
    const l = await ask('bullfrog.net', { room: null });
    ok('{room: null} leaves the room on the Pi', l?.ok && l.left === room, JSON.stringify(l));
  } finally {
    tx?.stop();
    if (started) { const r = await ask('audio.stop', { source: 'bullfrog' }, 'audio.stopped', 8000); console.log(`  stopped posbullfrog again: ${JSON.stringify(r)?.slice(0, 120)}`); }
    ws.close();
  }
}
