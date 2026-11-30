// CV from a page into VCV Rack's trowaSoft cvOSCcv over OSC on this machine, and cvOSCcv's echo back out.
// A page sends batches of samples `[t, v1 .. v8]` (a value, an array of up to 16 for a poly channel, or null) stamped on its own clock (ms); each sample is played out
// `delayMs` after its stamp, mapped onto this clock by the fastest transit seen lately, so no shared clock is needed.
// Values are volts: cvOSCcv's channels keep `convertVals` off, so an OSC float is the voltage on its output.
// why: plans/plan-cv-demo.md (option A)

/** cvOSCcv listens here (its Rx port) and sends its CV to OSC side here (its Tx port), set in rig/m1/vcv/cv-demo.vcv. */
export const RACK_RX = 7401;
export const RACK_TX = 7400;
export const CV_CHANNELS = 8;
/** A channel may carry one float per voice, a poly cable in Rack; at most 16, as Rack's cables. */
export const CV_VOICES = 16;
/** The playout delay. 60 ms (plans/plan-cv-app.md, a 0 to 30 ms jitter line) left 3 % of samples late over the relay
 * from the M2, 94 ms late on average (MEASURED 2026-11-30), so 150. */
export const CV_DELAY_MS = 150;
/** How long the fastest transit is remembered; a line that slows down lets the estimate rise after this. */
const OFFSET_WINDOW_MS = 3000;
/** A channel that has not changed is restated this often, so a Rack that started late still gets every value. */
const RESTATE_MS = 500;

const ostr = (s) => { const b = Buffer.from(s + '\0', 'utf8'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); };

/** One OSC message of float32 arguments. */
export function oscMessage(addr, floats) {
  const body = floats.map((v) => { const b = Buffer.alloc(4); b.writeFloatBE(v); return b; });
  return Buffer.concat([ostr(addr), ostr(',' + 'f'.repeat(floats.length)), ...body]);
}

/** An immediate bundle of messages, one UDP packet for every channel that moved in one sample. */
export function oscBundle(msgs) {
  const tt = Buffer.alloc(8); tt.writeUInt32BE(0, 0); tt.writeUInt32BE(1, 4);
  const parts = [ostr('#bundle'), tt];
  for (const m of msgs) { const n = Buffer.alloc(4); n.writeInt32BE(m.length); parts.push(n, m); }
  return Buffer.concat(parts);
}

/** Every message in a packet, bundles opened (cvOSCcv sends its echo as bundles). Never throws: junk is []. */
export function oscParse(buf) {
  const out = [];
  const walk = (b) => {
    if (b.length < 4) return;
    if (b.subarray(0, 8).toString('latin1') === '#bundle\0') {
      let o = 16;
      while (o + 4 <= b.length) { const n = b.readInt32BE(o); o += 4; if (n <= 0 || o + n > b.length) return; walk(b.subarray(o, o + n)); o += n; }
      return;
    }
    let o = 0;
    const rs = () => { const e = b.indexOf(0, o); if (e < 0) throw new Error('unterminated'); const s = b.toString('utf8', o, e); o = Math.ceil((e + 1) / 4) * 4; return s; };
    const addr = rs();
    if (!addr.startsWith('/')) return;
    const tags = o < b.length ? rs() : ',';
    const args = [];
    for (const t of tags.slice(1)) {
      if (t === 'f') { args.push(b.readFloatBE(o)); o += 4; } else if (t === 'i') { args.push(b.readInt32BE(o)); o += 4; }
      else if (t === 'd') { args.push(b.readDoubleBE(o)); o += 8; } else if (t === 's') args.push(rs());
      else if (t === 'T') args.push(1); else if (t === 'F') args.push(0); else return;
    }
    out.push({ addr, args });
  };
  try { walk(buf); } catch { /* a short or broken packet is no message */ }
  return out;
}

const clampV = (x) => Math.max(-10, Math.min(10, x));
/** A sample's channel: volts, an array of 1 to CV_VOICES volts (a poly channel), or null for no value. */
function volts(x) {
  if (Number.isFinite(x)) return clampV(x);
  if (Array.isArray(x) && x.length >= 1 && x.length <= CV_VOICES && x.every(Number.isFinite)) return x.map(clampV);
  return null;
}

/**
 * The playout. `take(from, rows)` queues a page's batch; `tick()` sends every sample whose time has come, as one
 * bundle of the channels that changed. `send(buf)` is the UDP write; `now()` this machine's clock in ms.
 */
export function createCvPlayout({ send, now = () => performance.now(), delayMs = CV_DELAY_MS, channels = CV_CHANNELS } = {}) {
  const transit = new Map();       // from -> [[at, now - t], ...] over the window
  const queue = [];                // { due, v: [..] } sorted by due
  const last = new Array(channels).fill(null), lastAt = new Array(channels).fill(-Infinity);
  const st = { taken: 0, played: 0, late: 0, packets: 0, dropped: 0, lateMs: 0 };

  function offsetFor(from, t) {
    const n = now();
    let list = transit.get(from);
    if (!list) transit.set(from, (list = []));
    list.push([n, n - t]);
    while (list.length && list[0][0] < n - OFFSET_WINDOW_MS) list.shift();
    let min = Infinity;
    for (const [, d] of list) if (d < min) min = d;
    return min;
  }

  function take(from, rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 50) { st.dropped++; return false; }
    const ok = rows.filter((r) => Array.isArray(r) && Number.isFinite(r[0]));
    if (!ok.length) { st.dropped++; return false; }
    // The newest sample left the page last, so its transit is the batch's; the window keeps the fastest.
    const off = offsetFor(String(from || ''), ok.at(-1)[0]);
    const n = now();
    for (const r of ok) {
      const due = r[0] + off + delayMs;
      const v = [];
      for (let c = 0; c < channels; c++) v.push(volts(r[c + 1]));
      if (due < n) { st.late++; st.lateMs = Math.max(st.lateMs, n - due); }
      let i = queue.length;
      while (i > 0 && queue[i - 1].due > due) i--;
      queue.splice(i, 0, { due, v });
      st.taken++;
    }
    while (queue.length > 2000) { queue.shift(); st.dropped++; }
    return true;
  }

  function tick() {
    const n = now();
    while (queue.length && queue[0].due <= n) {
      const { v } = queue.shift();
      const msgs = [];
      for (let c = 0; c < channels; c++) {
        if (v[c] == null) continue;
        const key = Array.isArray(v[c]) ? v[c].join(',') : v[c];
        if (key === last[c] && n - lastAt[c] < RESTATE_MS) continue;
        last[c] = key; lastAt[c] = n;
        msgs.push(oscMessage(`/ch/${c + 1}`, Array.isArray(v[c]) ? v[c] : [v[c]]));
      }
      st.played++;
      if (msgs.length) { send(msgs.length === 1 ? msgs[0] : oscBundle(msgs)); st.packets++; }
    }
    return queue.length;
  }

  return { take, tick, pending: () => queue.length, stats: () => ({ ...st, pending: queue.length }) };
}

/**
 * cvOSCcv's CV to OSC side, read back: `/echo/1` is the gate after Rack, `/echo/2` the pitch. An edge of the gate
 * across 5 V is reported at once (that is what the page times); the values otherwise at most every `everyMs`.
 */
export function createEchoReader({ report, now = () => performance.now(), everyMs = 50, threshold = 5 } = {}) {
  const vals = {};
  let high = null, lastSent = -Infinity, dirty = false, edges = 0;
  function onPacket(buf) {
    // The whole packet first, so an edge carries the other values of the same bundle.
    for (const { addr, args } of oscParse(buf)) {
      const m = /^\/echo\/(\d)$/.exec(addr);
      if (!m || !Number.isFinite(args[0])) continue;
      vals[m[1]] = args[0];
      dirty = true;
    }
    if (!dirty) return;
    const h = Number.isFinite(vals['1']) ? vals['1'] >= threshold : null;
    const edge = h !== null && high !== null && h !== high;
    if (h !== null) high = h;
    if (edge) { edges++; lastSent = now(); dirty = false; report({ edge: h ? 'up' : 'down', v: { ...vals } }); return; }
    if (now() - lastSent >= everyMs) { lastSent = now(); dirty = false; report({ v: { ...vals } }); }
  }
  return { onPacket, stats: () => ({ edges, vals: { ...vals } }) };
}
