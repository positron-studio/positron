// /kiwi/<receiver>/<ts>/<SND|W/F>: a public KiwiSDR receiver for an https page. The receivers answer plain
// ws:// on port 8073 only, which an https page may not open, and a Worker's fetch() cannot reach port 8073,
// so this opens a raw TCP socket (connect(), any port) and speaks the WebSocket client side by hand.
// Only the kiwisdr.com proxy's numbered receivers are reachable, so this is never an open proxy.
import { connect } from 'cloudflare:sockets';

const ROUTE = /^\/kiwi\/(\d{3,6})\/(\d{1,16})\/(SND|W\/F)$/;
const enc = new TextEncoder();

export function isKiwi(url) { return ROUTE.test(url.pathname); }

export async function kiwi(request, url, ctx) {
  const [, id, ts, kind] = ROUTE.exec(url.pathname);
  if (request.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
  const host = `${id}.proxy2.kiwisdr.com`;
  let sock;
  try { sock = connect({ hostname: host, port: 8073 }); await sock.opened; } catch (e) { return new Response(`receiver unreachable: ${e.message}`, { status: 502 }); }
  const writer = sock.writable.getWriter(), reader = sock.readable.getReader();
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  await writer.write(enc.encode(`GET /kiwi/${ts}/${kind} HTTP/1.1\r\nHost: ${host}:8073\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n`
    + `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\nUser-Agent: positron.studio relay\r\n\r\n`));
  // the handshake: read to the blank line, keep whatever came after it as the start of the frames
  let buf = new Uint8Array(0);
  const more = async () => { const { value, done } = await reader.read(); if (done) return false; buf = join(buf, value); return true; };
  let head = -1;
  while ((head = find(buf)) < 0) if (buf.length > 8192 || !(await more())) { sock.close(); return new Response('receiver closed during the handshake', { status: 502 }); }
  const status = new TextDecoder().decode(buf.subarray(0, head)).split('\r\n')[0];
  if (!/ 101 /.test(status)) { sock.close(); return new Response(`receiver said: ${status}`, { status: 502 }); }
  buf = buf.subarray(head + 4);

  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  let open = true;
  const shut = () => { if (!open) return; open = false; try { writer.write(frame(8, new Uint8Array(0))).catch(() => {}); } catch { /* gone */ } try { sock.close(); } catch { /* gone */ } try { server.close(1000, 'closed'); } catch { /* gone */ } };
  server.addEventListener('message', (e) => {
    if (!open) return;
    const text = typeof e.data === 'string';
    writer.write(frame(text ? 1 : 2, text ? enc.encode(e.data) : new Uint8Array(e.data))).catch(shut);
  });
  server.addEventListener('close', shut);
  server.addEventListener('error', shut);

  // receiver to page: unmasked frames off the socket, a fragmented message joined before it is passed on
  ctx.waitUntil((async () => {
    let parts = [], partOp = 0;
    try {
      for (;;) {
        const f = parse(buf);
        if (!f) { if (!(await more())) break; continue; }
        buf = buf.subarray(f.used);
        if (f.op === 8) break;
        if (f.op === 9) { writer.write(frame(10, f.data)).catch(shut); continue; }
        if (f.op === 10) continue;
        if (f.op !== 0) { partOp = f.op; parts = []; }
        parts.push(f.data);
        if (!f.fin) continue;
        const whole = parts.length === 1 ? parts[0] : parts.reduce(join, new Uint8Array(0));
        parts = [];
        if (!open) break;
        if (partOp === 1) server.send(new TextDecoder().decode(whole)); else server.send(whole.slice().buffer);
      }
    } catch { /* the socket or the page went away */ }
    shut();
  })());
  return new Response(null, { status: 101, webSocket: client });
}

function join(a, b) { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; }
function find(b) { for (let i = 0; i + 3 < b.length; i++) if (b[i] === 13 && b[i + 1] === 10 && b[i + 2] === 13 && b[i + 3] === 10) return i; return -1; }

// one frame from the receiver, or null if it has not all arrived; a server's frames are never masked
function parse(b) {
  if (b.length < 2) return null;
  const fin = !!(b[0] & 0x80), op = b[0] & 0x0f, masked = !!(b[1] & 0x80);
  let len = b[1] & 0x7f, at = 2;
  if (len === 126) { if (b.length < 4) return null; len = (b[2] << 8) | b[3]; at = 4; }
  else if (len === 127) { if (b.length < 10) return null; len = Number(new DataView(b.buffer, b.byteOffset + 2, 8).getBigUint64(0)); at = 10; }
  let mask = null;
  if (masked) { if (b.length < at + 4) return null; mask = b.subarray(at, at + 4); at += 4; }
  if (b.length < at + len) return null;
  const data = b.slice(at, at + len);
  if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
  return { fin, op, data, used: at + len };
}

// one frame to the receiver: a client's frames are always masked
function frame(op, data) {
  const n = data.length, head = n < 126 ? 2 : n < 65536 ? 4 : 10, out = new Uint8Array(head + 4 + n);
  out[0] = 0x80 | op;
  if (n < 126) out[1] = 0x80 | n;
  else if (n < 65536) { out[1] = 0x80 | 126; out[2] = n >> 8; out[3] = n & 255; }
  else { out[1] = 0x80 | 127; new DataView(out.buffer).setBigUint64(2, BigInt(n)); }
  const mask = crypto.getRandomValues(new Uint8Array(4));
  out.set(mask, head);
  for (let i = 0; i < n; i++) out[head + 4 + i] = data[i] ^ mask[i & 3];
  return out;
}
