// Talk to Live over AbletonOSC: node live-osc.mjs status | get <addr> [args]. LIVE_HOST=<ip> from another machine.
// OSC is UDP, so every ask retries. Never in the timing path.
// why: lessons/rig-m1.md#live-osc-header
import dgram from 'node:dgram';
import os from 'node:os';
import { execFile } from 'node:child_process';

const SEND = 11000, RECV = 11001;

// AbletonOSC replies to the asker's IP on port 11001, and the studio agent holds *:11001 on the M1. On Live's own
// machine this binds the LAN address (more specific than the agent's wildcard) and asks Live on it, so both get replies.
// why: lessons/rig-m1.md#live-osc-route
const ipv4 = () => Object.entries(os.networkInterfaces())
  .flatMap(([ifc, list]) => (list || []).filter((a) => a.family === 'IPv4').map((a) => ({ ifc, ...a })));
function route() {
  const env = process.env.LIVE_HOST;
  const mine = ipv4();
  if (env === '127.0.0.1' || env === 'localhost') return { host: '127.0.0.1', bind: '127.0.0.1', local: true };
  if (env) {
    const self = mine.some((a) => a.address === env);
    return { host: env, bind: self ? env : null, local: self };
  }
  const lan = mine.filter((a) => !a.internal && !a.address.startsWith('169.254.'))
    .sort((a, b) => Number(!a.ifc.startsWith('en')) - Number(!b.ifc.startsWith('en')))[0];
  return lan ? { host: lan.address, bind: lan.address, local: true } : { host: '127.0.0.1', bind: '127.0.0.1', local: true };
}
export const { host: HOST, bind: BIND, local: LOCAL } = route();

const ostr = (s) => { const b = Buffer.from(s + '\0', 'ascii'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); };

function encode(addr, args = []) {
  let tags = ',', body = Buffer.alloc(0);
  for (const a of args) {
    if (typeof a === 'number' && Number.isInteger(a)) { tags += 'i'; const b = Buffer.alloc(4); b.writeInt32BE(a); body = Buffer.concat([body, b]); }
    else if (typeof a === 'number') { tags += 'f'; const b = Buffer.alloc(4); b.writeFloatBE(a); body = Buffer.concat([body, b]); }
    else { tags += 's'; body = Buffer.concat([body, ostr(String(a))]); }
  }
  return Buffer.concat([ostr(addr), ostr(tags), body]);
}

function decode(buf) {
  let o = 0;
  const rs = () => { const e = buf.indexOf(0, o); const s = buf.toString('ascii', o, e); o = Math.ceil((e + 1) / 4) * 4; return s; };
  const addr = rs(), tags = rs(), out = [];
  for (const t of tags.slice(1)) {
    if (t === 'i') { out.push(buf.readInt32BE(o)); o += 4; }
    else if (t === 'f') { out.push(buf.readFloatBE(o)); o += 4; }
    else if (t === 's') out.push(rs());
    // T/F/N carry NO payload -- the tag IS the value. Skipping them silently is
    // how `arm` read back as an empty answer while being perfectly set.
    else if (t === 'T') out.push(true);
    else if (t === 'F') out.push(false);
    else if (t === 'N') out.push(null);
  }
  return { addr, args: out };
}

// Who holds UDP 11000 (Live, if AbletonOSC is on) and 11001 (the studio agent, and us), on this machine only.
const holders = (port) => new Promise((resolve) => execFile('/usr/sbin/lsof', ['-nP', `-iUDP:${port}`], (e, out) =>
  resolve(String(out || '').split('\n').slice(1).filter(Boolean)
    .map((l) => { const c = l.trim().split(/\s+/); return { cmd: c[0], pid: Number(c[1]), name: c[c.length - 1] }; }))))
  .then((list) => Promise.all(list.map((h) => new Promise((ok) => execFile('/bin/ps', ['-o', 'command=', '-p', String(h.pid)], (e, out) =>
    ok(/studio-agent/.test(String(out)) ? { ...h, cmd: 'the studio agent, node' } : h))))));

// A plain wildcard bind when Live is on another machine: nothing there should hold 11001, and if it does, say who.
const sock = dgram.createSocket({ type: 'udp4', reuseAddr: !!BIND });
try {
  await new Promise((resolve, reject) => { sock.once('error', reject); sock.bind(RECV, BIND || undefined, resolve); });
} catch (e) {
  const who = (await holders(RECV)).filter((h) => h.pid !== process.pid).map((h) => `${h.cmd} pid ${h.pid} (${h.name})`);
  console.log(`cannot listen for Live's replies on ${BIND || '*'}:${RECV}: ${e.code || e.message}` +
    (who.length ? `, held by ${who.join(', ')}` : ''));
  process.exit(1);
}

export function ask(addr, args = [], tries = 4) {
  return new Promise((resolve) => {
    let done = false;
    const on = (m) => { const d = decode(m); if (!done && d.addr === addr) { done = true; sock.off('message', on); resolve(d.args); } };
    sock.on('message', on);
    let n = 0;
    const go = () => {
      if (done) return;
      if (n++ >= tries) { sock.off('message', on); return resolve(null); }
      sock.send(encode(addr, args), SEND, HOST);
      setTimeout(go, 600);
    };
    go();
  });
}

// What a silent Live means, measured rather than guessed: on Live's machine, who holds the two ports.
export async function whyNoAnswer() {
  const head = `Live did not answer at ${HOST}:${SEND} (replies expected on ${BIND || '*'}:${RECV})`;
  if (!LOCAL) return `${head}. From another machine AbletonOSC off, Live closed and a firewall look the same: run node rig/m1/live-osc.mjs status on the studio Mac to tell them apart`;
  const live = (await holders(SEND)).filter((h) => h.pid !== process.pid);
  const others = (await holders(RECV)).filter((h) => h.pid !== process.pid);
  const agent = others.length ? ` ${others.map((h) => `${h.cmd} pid ${h.pid} holds ${h.name}`).join(', ')}` +
    (BIND === '127.0.0.1' ? ', and this run listens on 127.0.0.1 too, so the two share loopback replies' : ', which this run does not depend on') + '.' : '';
  if (!live.length) return `${head}. Nothing listens on UDP ${SEND}: Live is not running, or AbletonOSC is not selected in Preferences > Link/Tempo/MIDI > Control Surface.${agent}`;
  return `${head}. ${live[0].cmd} pid ${live[0].pid} holds UDP ${SEND}, so AbletonOSC is loaded and did not reply: a modal dialog in Live, or Live still loading a set.${agent}`;
}

// Act as a CLI only when run, not when imported (live-setup.mjs imports ask()).
// why: lessons/rig-m1.md#live-osc-main
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (!isMain) { /* imported: expose ask() and do nothing else */ }
else {

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'get') {
  const r = await ask(rest[0], rest.slice(1).map((x) => (/^-?\d+$/.test(x) ? +x : x)));
  if (r === null) { console.log(await whyNoAnswer()); process.exit(1); }
  console.log(JSON.stringify(r));
  process.exit(0);
}

// default: status
const names = await ask('/live/song/get/track_names');
if (!names) { console.log(await whyNoAnswer()); process.exit(1); }
console.log('asking            :', `${HOST}:${SEND}, replies on ${BIND || '*'}:${RECV}`);
console.log('tracks            :', names.join(', '));
const n = (await ask('/live/song/get/num_tracks'))?.[0] ?? 0;
for (let i = 0; i < n; i++) {
  const devs = await ask('/live/track/get/devices/name', [i]);
  // the first arg echoes the track index; anything after it is the answer
  const list = (devs || []).slice(1);
  console.log(`  track ${i} "${names[i]}" instruments: ${list.length ? list.join(', ') : 'NONE'}`);
}
const types = (await ask('/live/track/get/available_input_routing_types', [0])) || [];
console.log('input routing on track 0:', types.slice(1).join(' | ') || '(none)');
console.log(types.some((t) => String(t).includes('IAC'))
  ? 'IAC IS visible to Live'
  : 'IAC is NOT visible to Live. Enable it in Preferences > Link/Tempo/MIDI > MIDI Ports (Track = On)');
process.exit(0);
}
