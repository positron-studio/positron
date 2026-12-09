// demo/devices/bullfrog/net/net.mjs: a voltergeist relay room into NET 1 to 8, as voltergeist's VCV RX module plays a
// room onto its CV 1 to 8: one samples stream, its channels 0 to 7 on outputs 1 to 8, each value played a fixed delay
// after its clock. voltergeist's own receiver (./voltergeist/, vendored verbatim) does the clock and the playout.

import { startListener } from './voltergeist/web/listener.mjs';
import { perfMs } from './voltergeist/web/common.mjs';
import { NET } from '../faust/bullfrog-faust.mjs';

export const SENDER_PAGE = 'https://voltergeist.positron.studio/try';
export const senderLink = (room) => `${SENDER_PAGE}?half=send&room=${encodeURIComponent(room)}`;
/** A room of its own, as /try makes one. */
export const freshRoom = () => `vg-${Math.random().toString(36).slice(2, 8)}`;
/** A room name the relay and an address both take as it is. */
export const cleanRoom = (s) => String(s ?? '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

// The RX module's numbers: STREAM steps through what was heard in the last 5 s, LINK looks back 2 s. A followed stream
// silent for 3 s hands the outputs to the next live one, since a /try sender that reloads comes back on a new id.
const HEARD_MS = 5000, LINK_MS = 2000, STALE_MS = 3000;
// Past the audio output's own lead, room for the 4 ms timer that reads values out.
const SLACK_MS = 10;

/**
 * Join `room` on `relay` and drive NET 1 to 8 through `apply(i, volts, at)`, `at` on the audio clock of `ctx()`.
 * `follow` names the stream to take first (map name or id), else the first heard. Returns the handle the page reads.
 */
export function joinNet({ relay, room, delayMs = 150, follow = '', ctx = () => null, apply = () => {} }) {
  const url = `${relay.replace(/\/+$/, '')}/room/${encodeURIComponent(room)}/ws`;
  const st = { room, url, delayMs, lookMs: null, followed: null, values: NET.map(() => null), late: 0, applied: 0 };
  const seen = new Map(); // stream id -> { received, at, lost, late, lostAt, lateAt }
  const wanted = (s) => !follow || follow === s.map.name || follow === String(s.id);

  // The lead of the audio output over what the page hears: values are scheduled that far ahead plus SLACK_MS.
  const lead = (c) => { const ts = c.getOutputTimestamp?.(); return ts?.contextTime ? Math.max(0, (c.currentTime - ts.contextTime) * 1000) : 0; };

  const rx = startListener({ url, delayMs, cap: 500, onPlay(s, values, t) {
    if (st.followed === null && wanted(s)) st.followed = s.id;
    if (s.id !== st.followed) return;
    const c = ctx();
    let at = 0;
    if (c && c.state === 'running') {
      st.lookMs ??= Math.ceil(lead(c) + SLACK_MS);
      const ts = c.getOutputTimestamp();
      at = ts.contextTime + (perfMs(t) + st.lookMs - ts.performanceTime) / 1000;
      if (at < c.currentTime) st.late++;
    }
    for (let i = 0; i < NET.length && i < values.length; i++) {
      const v = values[i];
      if (!Number.isFinite(v)) continue;
      st.values[i] = { v, stream: s.map.name, id: s.id, channel: s.map.channels[i]?.name ?? String(i + 1) };
      if (c) apply(i, v, at);
      st.applied++;
    }
  } });

  // Liveness by the received count, not by onPlay: a stale stream is still read out, holding its last value.
  const live = (ms) => { const now = performance.now(); return rx.streams().filter((s) => s.kind === 'samples' && now - (seen.get(s.id)?.at ?? -Infinity) < ms); };
  const watch = setInterval(() => {
    const now = performance.now();
    for (const s of rx.streams()) {
      if (s.kind !== 'samples') continue;
      const w = seen.get(s.id) ?? { received: -1, lost: 0, late: 0, lostAt: -Infinity, lateAt: -Infinity };
      if (w.received !== s.stats.received) w.at = now;
      if (s.stats.lost > w.lost) w.lostAt = now;
      if (s.stats.late > w.late) w.lateAt = now;
      Object.assign(w, { received: s.stats.received, lost: s.stats.lost, late: s.stats.late });
      seen.set(s.id, w);
    }
    if (st.followed !== null && !live(STALE_MS).some((s) => s.id === st.followed)) {
      const next = live(STALE_MS).find(wanted);
      if (next) st.followed = next.id;
    }
  }, 250);

  const api = {
    st,
    rx,
    /** 'connecting', 'open', 'closed, retrying' or 'stopped'. */
    get state() { return rx.conn.state; },
    get receiving() { return live(STALE_MS).some((s) => s.id === st.followed); },
    /** The LINK light: 'ok', 'late' or 'lost' in the last 2 s, or null with nothing followed and live. */
    get link() {
      const w = seen.get(st.followed), now = performance.now();
      if (!w || !api.receiving) return null;
      return now - w.lostAt < LINK_MS ? 'lost' : now - w.lateAt < LINK_MS ? 'late' : 'ok';
    },
    /** The CLOCK light: the sender has set the clock (CLOCK frames), not guessed from transit. */
    get clock() { return rx.streams().find((s) => s.id === st.followed)?.offset?.how ?? null; },
    /** Every samples stream heard, the followed one marked; `heard` the ones in the last 5 s, as STREAM steps them. */
    streams() { return rx.streams().filter((s) => s.kind === 'samples').map((s) => ({ ...s, followed: s.id === st.followed })); },
    heard() { return live(HEARD_MS); },
    /** STREAM: the next stream heard in the last 5 s takes the outputs. */
    next() {
      const h = live(HEARD_MS);
      if (!h.length) return null;
      const i = h.findIndex((s) => s.id === st.followed);
      st.followed = h[(i + 1) % h.length].id;
      return st.followed;
    },
    /** DELAY: the playout delay in ms, for every stream. */
    setDelay(ms) { st.delayMs = ms; rx.setDelay(ms); },
    leave() { clearInterval(watch); rx.stop(); },
  };
  return api;
}
