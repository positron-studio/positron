// The VCV Rack window as JPEG frames for /remote/vcv/: a few a second, only while a page asks, on the path the page
// asked on (the relay room, or that page's direct `ctl` channel). One capture in flight at most: a tick that finds
// one running is a dropped frame, never a queued one. createScreen is pure (injected capture, clock and timer) so
// screen-rack-test.mjs grades it; captureRack is the macOS half (JXA window list, screencapture, sips).
import { execFile } from 'node:child_process';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const SCREEN = {
  fps: 4,                 // frames a second asked for; the capture's own time can make it fewer, never more
  width: 960,             // px, the picture's width after sips
  quality: 55, minQuality: 25, maxQuality: 70,
  maxJpeg: 160_000,       // bytes; over this the next frame is taken at a lower quality
  maxB64: 240_000,        // characters of base64; over this a frame is dropped (the direct channel takes 256 KiB)
  bytesPerSec: 1_000_000, // base64 bytes a second across every path, an eighth of the relay's 8 MiB/s
  idleMs: 20_000,         // a page that has not asked again for this long has left
  sayEveryMs: 5_000,      // how often a refusal (no permission, no window) is repeated to the pages
};

/**
 * @param {object} o
 * @param {(opts: {width: number, quality: number}) => Promise<{ok: true, jpg: Buffer, w?: number, h?: number}|{ok: false, why: string}>} o.capture
 * @param {() => number} [o.now]
 * @param {(fn: () => void, ms: number) => any} [o.every] starts the tick; [o.stopEvery] stops it
 */
export function createScreen({ capture, now = () => Date.now(), every = setInterval, stopEvery = clearInterval, log = () => {}, ...opts }) {
  const C = { ...SCREEN, ...opts };
  const watchers = new Map();   // from -> { key, deliver, seen }
  let timer = null, busy = false, quality = C.quality, n = 0;
  let sent = 0, dropped = 0, refused = 0, lastBytes = 0, lastSaid = { why: null, t: 0 }, state = 'off';
  let bucket = C.bytesPerSec, bucketAt = now();
  const times = [];

  /** A page asks (again): `key` is the path ('relay' or 'direct:<peer>'), `deliver(msg)` returns false when it cannot take one. */
  function ask(from, key, deliver) {
    const was = watchers.size;
    watchers.set(from, { key, deliver, seen: now() });
    if (!was) { state = 'on'; log(`screen on for ${from}`); }
    if (!timer) timer = every(tick, Math.round(1000 / C.fps));
  }
  function leave(from, why = 'it asked') {
    if (!watchers.delete(from)) return;
    if (!watchers.size) stop(`${from} left: ${why}`);
  }
  function stop(why) {
    watchers.clear();
    if (timer) { stopEvery(timer); timer = null; }
    if (state !== 'off') log(`screen off: ${why}`);
    state = 'off';
  }
  /** Drop the pages that stopped asking; the agent calls it with its heartbeat. */
  function sweep() {
    const t = now();
    for (const [from, w] of watchers) if (t - w.seen > C.idleMs) leave(from, `silent for ${Math.round((t - w.seen) / 1000)} s`);
  }
  /** One message to every path once, however many pages share it. Returns how many paths took it. */
  function fanOut(msg) {
    const keys = new Map();
    for (const w of watchers.values()) if (!keys.has(w.key)) keys.set(w.key, w.deliver);
    let took = 0;
    for (const deliver of keys.values()) { try { if (deliver(msg) !== false) took++; } catch { /* a closing path */ } }
    return { took, paths: keys.size };
  }
  function tell(why) {
    const t = now();
    if (lastSaid.why === why && t - lastSaid.t < C.sayEveryMs) return;
    lastSaid = { why, t };
    fanOut({ type: 'screen.state', ok: false, why });
  }

  function tick() {
    if (!watchers.size) return stop('nobody is watching');
    if (busy) { dropped++; return; }
    const t = now();
    bucket = Math.min(C.bytesPerSec, bucket + ((t - bucketAt) / 1000) * C.bytesPerSec);
    bucketAt = t;
    if (bucket < 0) { dropped++; return; }
    busy = true;
    const t0 = now();
    return Promise.resolve().then(() => capture({ width: C.width, quality })).catch((e) => ({ ok: false, why: e.message }))
      .then((r) => {
        busy = false;
        if (!watchers.size) return;
        if (!r || !r.ok) { refused++; state = r?.why || 'failed'; return tell(r?.why || 'the capture failed'); }
        state = 'on';
        lastSaid = { why: null, t: 0 };
        const b64 = r.jpg.toString('base64');
        lastBytes = r.jpg.length;
        if (r.jpg.length > C.maxJpeg) quality = Math.max(C.minQuality, quality - 10);
        else if (r.jpg.length < C.maxJpeg / 2) quality = Math.min(C.maxQuality, quality + 5);
        if (b64.length > C.maxB64) { dropped++; log(`screen: a ${r.jpg.length} byte frame is over the cap, dropped`); return; }
        const { took, paths } = fanOut({ type: 'screen.frame', n: ++n, w: r.w ?? null, h: r.h ?? null, bytes: r.jpg.length,
          q: quality, took: now() - t0, jpg: b64 });
        bucket -= b64.length * paths;
        if (took) { sent++; times.push(now()); while (times.length > 8) times.shift(); } else dropped++;
      });
  }

  return {
    ask, leave, sweep, stop, tick,
    get watching() { return watchers.size; },
    stats: () => ({ state, watching: watchers.size, sent, dropped, refused, bytes: lastBytes, q: quality,
      fps: times.length > 1 ? Math.round(((times.length - 1) * 10000) / (times.at(-1) - times[0])) / 10 : null }),
  };
}

// ── the macOS half ──────────────────────────────────────────────────────────
// The largest on-screen layer 0 window owned by VCV Rack. Its owner is `VCV Rack 2 Free` while the process is `Rack`.
// Without Screen Recording the window list still lists it but with no name, which is how a refusal is told apart.
const FIND_RACK = `ObjC.import('CoreGraphics');
const l = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0))) || [];
const w = l.filter((x) => /Rack/.test(x.kCGWindowOwnerName || '') && x.kCGWindowLayer === 0 && x.kCGWindowBounds)
  .sort((a, b) => b.kCGWindowBounds.Width * b.kCGWindowBounds.Height - a.kCGWindowBounds.Width * a.kCGWindowBounds.Height)[0];
JSON.stringify(w ? { id: w.kCGWindowNumber, name: w.kCGWindowName || '', w: w.kCGWindowBounds.Width, h: w.kCGWindowBounds.Height } : null);`;

const run = (cmd, args) => new Promise((ok) => execFile(cmd, args, { timeout: 4000 }, (e, out, err) => ok({ e, out: String(out), err: String(err) })));

export const NO_PERMISSION = 'no permission';
export function rackCapture({ log = () => {}, findEveryMs = 3000 } = {}) {
  let win = null, foundAt = 0, k = 0;
  return async function capture({ width, quality }) {
    if (!win || Date.now() - foundAt > findEveryMs) {
      const r = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', FIND_RACK]);
      foundAt = Date.now();
      try { win = JSON.parse(r.out.trim()); } catch { win = null; }
      if (!win) return { ok: false, why: 'no Rack window on screen' };
      if (!win.name) { win = null; return { ok: false, why: NO_PERMISSION }; }
    }
    const i = k++ % 4, raw = join(tmpdir(), `pos-rack-${process.pid}-${i}.jpg`), out = join(tmpdir(), `pos-rack-${process.pid}-${i}-s.jpg`);
    try {
      const c = await run('/usr/sbin/screencapture', ['-l', String(win.id), '-x', '-o', '-t', 'jpg', raw]);
      if (c.e) { const why = /could not create image/i.test(c.err) ? NO_PERMISSION : c.err.trim() || 'screencapture failed'; win = null; return { ok: false, why }; }
      const s = await run('/usr/bin/sips', ['--resampleWidth', String(width), '-s', 'formatOptions', String(quality), raw, '--out', out]);
      if (s.e) return { ok: false, why: `sips: ${s.err.trim().split('\n')[0]}` };
      const jpg = await readFile(out);
      return { ok: true, jpg, w: width, h: Math.round((width * win.h) / win.w) };
    } finally {
      unlink(raw).catch(() => {}); unlink(out).catch(() => {});
    }
  };
}
