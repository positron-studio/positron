// node workers/relay/vg-clash-test.mjs
// voltergeist's stream id clash rule on a stub DO state, through the real fetch and webSocketMessage. No network.
// A `vg-*` room refuses the later sender on an id and tells it; any other room, and anything that is not a voltergeist
// head, goes out exactly as before.
globalThis.WebSocketRequestResponsePair = class {};
class FakeSocket {
  constructor() { this.sent = []; this.att = null; this.closed = null; }
  send(m) { this.sent.push(m); }
  serializeAttachment(a) { this.att = structuredClone(a); }
  deserializeAttachment() { return structuredClone(this.att); }
  close(code, why) { this.closed = [code, why]; }
}
globalThis.WebSocketPair = class { constructor() { return [new FakeSocket(), new FakeSocket()]; } };
// The runtime's Response takes 101 with a webSocket; Node's refuses any status under 200.
const NodeResponse = globalThis.Response;
globalThis.Response = class extends NodeResponse {
  constructor(body, init) {
    if (init?.status === 101) { super(null, { status: 200 }); Object.defineProperty(this, 'status', { value: 101 }); return; }
    super(body, init);
  }
};
const { Relay } = await import('./src/index.js');
const { clashHello } = await import('./src/vg-clash.js');

let pass = 0, fail = 0;
const ok = (c, what) => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); };
const hex = (b) => Buffer.from(b instanceof ArrayBuffer ? new Uint8Array(b) : b).toString('hex');

function room() {
  const sockets = [];
  const state = {
    setWebSocketAutoResponse() {}, getWebSocketAutoResponseTimestamp: () => null,
    getWebSockets: () => sockets, acceptWebSocket: (ws) => sockets.push(ws),
    storage: { get: async () => undefined, put: async () => {} },
  };
  return { sockets, relay: new Relay(state, {}), state };
}
const join = async (r, name) => {
  const res = await r.relay.fetch(new Request(`https://x/room/${name}/ws`, { headers: { Upgrade: 'websocket' } }));
  if (res.status !== 101) throw new Error(`join ${res.status}`);
  return r.sockets.at(-1);
};
// A voltergeist head (16 bytes) plus a body; the relay reads only the head.
const frame = (type, stream, seq = 0, body = 8) => {
  const b = new Uint8Array(16 + body), v = new DataView(b.buffer);
  b[0] = 0x10; b[1] = type; v.setUint16(2, stream, true); v.setUint32(4, seq, true); v.setFloat64(8, 1e15, true);
  return b.buffer;
};
const SAMPLES = 1, MAP = 3, HELLO = 16, PONG = 18, REPORT = 20;
const hellos = (ws) => ws.sent.filter((m) => typeof m !== 'string' && new Uint8Array(m)[1] === HELLO);
const decodeHello = (m) => {
  const u = new Uint8Array(m), v = new DataView(u.buffer, u.byteOffset);
  return { version: u[0] >> 4, type: u[1], stream: v.getUint16(2, true), seq: v.getUint32(4, true), role: u[16], name: new TextDecoder().decode(u.subarray(20)) };
};

// The HELLO is byte for byte voltergeist's vector `hello-clash` (vectors/valid.json).
ok(hex(clashHello(4660, 1, 'studio', 1733480000123456.5)) === '101034120100000002c9870e5da218430400000073747564696f',
  'clashHello is the hello-clash vector');

{
  const r = room(), name = 'vg-test';
  const a = await join(r, name), b = await join(r, name), rx = await join(r, name);
  ok(a.att?.vg === name, 'a vg- room writes its name into the socket attachment');
  await r.relay.webSocketMessage(a, frame(MAP, 7));
  await r.relay.webSocketMessage(a, frame(SAMPLES, 7, 0));
  ok(rx.sent.length === 2 && a.sent.length === 2, 'the first sender on id 7 is forwarded to everyone, itself included');
  await r.relay.webSocketMessage(b, frame(SAMPLES, 7, 0));
  ok(rx.sent.length === 2, 'the later sender on id 7 is not forwarded');
  const h = b.sent.filter((m) => typeof m !== 'string' && new Uint8Array(m)[1] === HELLO).map(decodeHello);
  ok(h.length === 1 && h[0].role === 4 && h[0].stream === 7 && h[0].name === name && h[0].version === 1,
    `the later sender gets HELLO role 4 for id 7 naming the room (${JSON.stringify(h[0])})`);
  ok(a.sent.length === 2, 'the first sender is not told anything');
  for (let i = 1; i <= 5; i++) await r.relay.webSocketMessage(b, frame(SAMPLES, 7, i * 10));
  ok(hellos(b).length === 1, 'told once, not once per frame');
  await r.relay.webSocketMessage(b, frame(SAMPLES, 8));
  ok(rx.sent.length === 3, 'its own new id goes through');
  await r.relay.webSocketMessage(rx, frame(PONG, 7));
  await r.relay.webSocketMessage(rx, frame(REPORT, 7));
  ok(rx.sent.length === 5, 'a receiver\'s PONG and REPORT about id 7 pass');
  await r.relay.webSocketMessage(b, '{"type":"presence"}');
  await r.relay.webSocketMessage(b, new Uint8Array([0x00, 0x01, 0x07, 0x00]).buffer);
  await r.relay.webSocketMessage(b, new Uint8Array(32).fill(0x20).buffer);
  ok(rx.sent.length === 8, 'JSON, a short binary and a non-version-1 binary pass untouched');
  const stats = await (await r.relay.fetch(new Request(`https://x/room/${name}/stats`))).json();
  ok(stats.vgClash?.refusedSinceWake === 6 && stats.vgClash.ids === 2, `stats count the refusals (${JSON.stringify(stats.vgClash)})`);
  await r.relay.webSocketClose(a);
  r.sockets.splice(r.sockets.indexOf(a), 1);
  const c = await join(r, name);
  await r.relay.webSocketMessage(c, frame(SAMPLES, 7));
  ok(rx.sent.length === 9 && c.sent.length === 1 && !c.sent.some((m) => new Uint8Array(m)[1] === HELLO), 'when the owner leaves, a new sender on id 7 is let through');

  // After hibernation the object is new and its cache empty: the attachment still says vg.
  const r2 = { sockets: r.sockets, relay: new Relay({ ...r.state }, {}) };
  const d = await join(r2, name);
  await r2.relay.webSocketMessage(c, frame(SAMPLES, 9));
  await r2.relay.webSocketMessage(d, frame(SAMPLES, 9));
  ok(hellos(d).length === 1 && decodeHello(hellos(d)[0]).role === 4, 'a woken object reads the room from the attachment and keeps the rule');
}

for (const name of ['studio-1', 'voltergeist', 'xvg-a']) {
  const r = room();
  const a = await join(r, name), b = await join(r, name), rx = await join(r, name);
  ok(!('vg' in (a.att || {})), `${name}: no vg in the attachment`);
  await r.relay.webSocketMessage(a, frame(SAMPLES, 7));
  await r.relay.webSocketMessage(b, frame(SAMPLES, 7));
  ok(rx.sent.length === 2 && b.sent.length === 2 && a.sent.length === 2, `${name}: two senders on id 7 both go to everyone, as before`);
  const stats = await (await r.relay.fetch(new Request(`https://x/room/${name}/stats`))).json();
  ok(!('vgClash' in stats), `${name}: stats unchanged`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
