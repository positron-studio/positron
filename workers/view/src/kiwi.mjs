// /kiwi/<receiver>/<ts>/<SND|W/F>: a public KiwiSDR receiver for an https page. The receivers answer plain
// ws:// on their own port, which an https page may not open, and a Worker's fetch() cannot reach those ports
// (positron-kiwi tried and passed 0 frames), so this opens a raw TCP socket and speaks WebSocket by hand.
// <receiver> is a kiwisdr.com proxy number (/seaside/) or a host:port listed for /radio/world/, so this
// is never an open proxy. /kiwi/mic?u= hands a listed plain-http microphone to an https page the same way.
import { connect } from 'cloudflare:sockets';
import sources from '../../../demo/radio/world/sources.json';

const ROUTE = /^\/kiwi\/([\w.-]+(?::\d{2,5})?)\/(\d{1,16})\/(SND|W\/F)$/;
const LISTED = new Set(sources.kiwis.map((k) => new URL(k.url).host));
const MICS = new Set(sources.mics.map((m) => m.url).filter((u) => u.startsWith('http:')));
const enc = new TextEncoder();

export function isKiwi(url) { return url.pathname === '/kiwi/mic' || ROUTE.test(url.pathname); }

// a kiwisdr.com proxy receiver by number or name (`21762`, `northernfrontier`) on proxy2, which mostly answers ws
// itself; some answer 307 back to proxy., which dial() follows once
function receiver(rx) {
  if (/^\d{3,6}$/.test(rx) || /^[a-z][a-z0-9-]{2,31}$/.test(rx)) return { hostname: `${rx}.proxy2.kiwisdr.com`, port: 8073 };
  if (!LISTED.has(rx)) return null;
  const [h, p] = rx.split(':');
  return { hostname: h.replace(/\.proxy\.kiwisdr\.com$/, '.proxy2.kiwisdr.com'), port: +p || 80 };
}

async function mic(url) {
  const u = url.searchParams.get('u') || '';
  if (!MICS.has(u)) return new Response('not a listed microphone\n', { status: 403 });
  let up;
  try { up = await fetch(u, { headers: { 'User-Agent': 'positron.studio mic pass-through' } }); } catch (e) { return new Response(`microphone did not answer: ${e.message}\n`, { status: 502 }); }
  if (up.status >= 300 || !up.body) return new Response(`microphone answered ${up.status}\n`, { status: 502 });
  const h = new Headers({ 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  const type = up.headers.get('content-type');
  if (type) h.set('content-type', type);
  return new Response(up.body, { headers: h });
}

export async function kiwi(request, url, ctx) {
  if (url.pathname === '/kiwi/mic') return mic(url);
  const [, rx, ts, kind] = ROUTE.exec(url.pathname);
  if (request.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
  const to = receiver(rx);
  if (!to) return new Response('not a listed receiver', { status: 403 });
  let d = await dial(to, ts, kind);
  // a 307 to another kiwisdr.com address is followed once; anywhere else is refused, so this stays a kiwisdr.com relay
  const loc = d.location && /^(?:https?|wss?):\/\/([\w.-]+\.kiwisdr\.com)(?::(\d+))?\//.exec(d.location);
  if (loc) d = await dial({ hostname: loc[1], port: +loc[2] || 8073 }, ts, kind);
  if (d.error) return new Response(d.error, { status: 502 });
  const { sock, writer, reader } = d;
  let { buf } = d;
  const more = async () => { const { value, done } = await reader.read(); if (done) return false; buf = join(buf, value); return true; };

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

// one WebSocket client handshake over a raw socket: the frames that came after it in buf, or what went wrong
async function dial(to, ts, kind) {
  let sock;
  try { sock = connect(to); await sock.opened; } catch (e) { return { error: `receiver unreachable: ${e.message}` }; }
  const writer = sock.writable.getWriter(), reader = sock.readable.getReader();
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  await writer.write(enc.encode(`GET /kiwi/${ts}/${kind} HTTP/1.1\r\nHost: ${to.hostname}:${to.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n`
    + `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\nUser-Agent: positron.studio relay\r\n\r\n`));
  let buf = new Uint8Array(0), head = -1;
  while ((head = find(buf)) < 0) {
    const { value, done } = buf.length > 8192 ? { done: true } : await reader.read();
    if (done) { sock.close(); return { error: 'receiver closed during the handshake' }; }
    buf = join(buf, value);
  }
  const lines = new TextDecoder().decode(buf.subarray(0, head)).split('\r\n');
  if (!/ 101 /.test(lines[0])) {
    sock.close();
    return { error: `receiver said: ${lines[0]}`, location: /^3/.test(lines[0].split(' ')[1]) ? lines.find((l) => /^location:/i.test(l))?.slice(9).trim() : null };
  }
  return { sock, writer, reader, buf: buf.subarray(head + 4) };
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
