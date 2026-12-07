// voltergeist's stream id clash rule (voltergeist PROTOCOL.md 2 and 5.1), only in rooms named `vg-*` and only for
// binary messages whose first 16 bytes read as a voltergeist version 1 head. Everything else passes untouched.
// why: lessons/workers-relay.md#vg-clash

export const VG_ROOM = /^vg-/;
const SAMPLES = 1, EVENTS = 2, MAP = 3, MIDI = 4, HELLO = 16, PONG = 18, REPORT = 20, ROLE_CLASH = 4;
const STALE_MS = 5000;     // an owner, or a refused source, silent this long on an id lets go of it
const TELL_MS = 1000;      // a refused source is told at most this often

/** `{ type, stream }` of a voltergeist head, or null. */
export function vgHead(msg) {
  if (typeof msg === 'string') return null;
  const u8 = msg instanceof Uint8Array ? msg : new Uint8Array(msg);
  if (u8.length < 16 || u8[0] >> 4 !== 1) return null;
  return { type: u8[1], stream: u8[2] | (u8[3] << 8) };
}

/** HELLO role 4 to the later source: head (version 1, no flags), role, 3 reserved bytes, the room's name. */
export function clashHello(stream, seq, room, clockUs = Date.now() * 1000) {
  const name = new TextEncoder().encode(room);
  const b = new Uint8Array(20 + name.length), v = new DataView(b.buffer);
  b[0] = 0x10; b[1] = HELLO;
  v.setUint16(2, stream, true); v.setUint32(4, seq >>> 0, true); v.setFloat64(8, clockUs, true);
  b[16] = ROLE_CLASH; b.set(name, 20);
  return b;
}

const claims = (t) => t === SAMPLES || t === EVENTS || t === MAP || t === MIDI;

/** One per room, in memory: a hibernated room has been silent, so every claim in it would be stale anyway. */
export function vgClash(now = Date.now) {
  const owners = new Map();   // id -> { ws, at }
  const refused = new Map();  // ws -> Map(id -> { at, told })
  let seq = 0;
  return {
    /** true: forward as usual. false: drop it; `tell` is the HELLO to send the socket, when one is due. */
    check(ws, head) {
      if (head.type === PONG || head.type === REPORT) return { pass: true };
      const t = now(), mine = refused.get(ws), r = mine?.get(head.stream);
      if (r && t - r.at <= STALE_MS) {
        r.at = t;
        if (t - r.told < TELL_MS) return { pass: false };
        r.told = t;
        return { pass: false, tell: seq++ };
      }
      if (r) mine.delete(head.stream);
      if (!claims(head.type)) return { pass: true };
      const o = owners.get(head.stream);
      if (!o || o.ws === ws || t - o.at > STALE_MS) { owners.set(head.stream, { ws, at: t }); return { pass: true }; }
      if (!mine) refused.set(ws, new Map([[head.stream, { at: t, told: t }]]));
      else mine.set(head.stream, { at: t, told: t });
      return { pass: false, tell: seq++ };
    },
    forget(ws) {
      refused.delete(ws);
      for (const [id, o] of owners) if (o.ws === ws) owners.delete(id);
    },
    get size() { return owners.size; },
  };
}
