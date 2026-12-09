// The score player: a take's .mid read back as timed instrument events and click times, and the
// offline sink that plays them into the Faust Bullfrog in node. Nothing here opens a MIDI port or
// an audio device; the live sink for the visit (MIDI out plus the click as audio) is not built.

import { DEFAULTS } from './score.mjs';

export const SR = 48000;
// Events land on a 16 frame grid (0.33 ms). faustwasm's render(length) computes a whole buffer even
// when asked for less and keeps only the start, so a length off the grid silently loses samples.
export const BLOCK = 16;

// The click the laptop sends to the L-12 for input 6: a 10 ms rectangle at half scale.
export function clickWave(fs = SR, ms = DEFAULTS.clickMs, amp = 0.5) {
  return new Float32Array(Math.round((fs * ms) / 1000)).fill(amp);
}

/** Split parseSmf()'s messages into instrument events (channel `channel`) and click times (note ons on `clickChannel`). */
export function midiEvents(parsed, { channel = DEFAULTS.channel, clickChannel = DEFAULTS.clickChannel, clickNote = DEFAULTS.clickNote } = {}) {
  const events = [], clicks = [], ignored = [];
  for (const m of parsed.messages) {
    if (!m.bytes) continue;
    const [st, a, b] = m.bytes, type = st & 0xF0, ch = (st & 0x0F) + 1;
    if (ch === clickChannel) { if (type === 0x90 && b > 0 && a === clickNote) clicks.push(m.t); continue; }
    if (ch !== channel) { ignored.push(m); continue; }
    if (type === 0x90 && b > 0) events.push({ t: m.t, kind: 'on', note: a });
    else if (type === 0x80 || type === 0x90) events.push({ t: m.t, kind: 'off', note: a });
    else if (type === 0xE0) events.push({ t: m.t, kind: 'bend', value: ((b << 7) | a) - 8192 });
    else if (type === 0xB0 && a === 1) events.push({ t: m.t, kind: 'wheel', value: b });
    else ignored.push(m);
  }
  return { events, clicks, ignored };
}

/** One instrument event into the engine. `stretchCents` widens the note law (a sabotage for the tests). */
export function applyEvent(engine, e, { stretchCents = 0 } = {}) {
  if (e.kind === 'on') { engine.noteOn(e.note); if (stretchCents) engine.bend(((e.note - 60) * stretchCents) / 100 / 2); }
  else if (e.kind === 'off') engine.noteOff(e.note);
  else if (e.kind === 'bend') engine.bend(e.value / 8192);
  else if (e.kind === 'wheel') engine.wheel(e.value / 127);
}

export function renderBlocks(proc, n) {
  if (n % BLOCK) throw new Error(`render of ${n} frames is off the ${BLOCK} frame grid`);
  return n ? proc.render([], n)[0] : new Float32Array(0);
}

// mulberry32: the same seed gives the same jitter on every machine.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Play `events` from score time 0 for `ms` on a running instrument `{ proc, engine }`; returns the speaker channel.
 * `lagMs` and `jitterMs` (uniform +-) delay every event as a MIDI cable and a USB stack would.
 */
export function playOffline({ proc, engine }, events, ms, { lagMs = 0, jitterMs = 0, seed = 1, stretchCents = 0 } = {}) {
  const total = Math.ceil((ms * SR) / 1000 / BLOCK) * BLOCK, out = new Float32Array(total), r = rng(seed);
  const at = events.map((e) => ({ e, s: Math.max(0, Math.round(((e.t + lagMs + (jitterMs ? (2 * r() - 1) * jitterMs : 0)) * SR) / 1000 / BLOCK) * BLOCK) }))
    .sort((a, b) => a.s - b.s);
  let pos = 0;
  for (const { e, s } of at) {
    if (s >= total) break;
    if (s > pos) { out.set(renderBlocks(proc, s - pos), pos); pos = s; }
    applyEvent(engine, e, { stretchCents });
  }
  if (total > pos) out.set(renderBlocks(proc, total - pos), pos);
  return out;
}

/** Every held note off: the player's panic at the end of a take. */
export function allOff(engine) { for (const n of [...engine.state.held]) engine.noteOff(n); engine.bend(0); engine.wheel(0); }
