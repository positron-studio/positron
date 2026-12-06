// rig/board/keyboard.mjs: the Evolution MK-425C plugged into the Pi plays the Circuit, by the board.
// The board reads the keyboard's raw MIDI and forwards it along a link in its own bay,
// `pi-1:mk-425c:midi-out -> pi-1:circuit:midi-in { channel N }`, into the Circuit input's gate.
// why: lessons/rig-board-keyboard.md#header

import { createBay, printLink } from '../../demo/shell/bay.mjs';
import { boardPort } from '../../demo/shell/graph-registry.mjs';
import { createMidiParser } from './midi-back.mjs';
import { spread } from './sequencer.mjs';

/** Synth 1 and Synth 2 of the Circuit, which listen on channels 1 and 2. */
export const KBD_CHANNELS = Object.freeze([1, 2]);
/** Where the keyboard can play: the Circuit (a channel), or one of the board's own engines. */
export const KBD_TARGETS = Object.freeze(['circuit', 'plaits', 'glow', 'sampler']);
/** Links the keyboard may hold at once: a split or a layer over the board's instruments. */
export const KBD_MAX_LINKS = 4;
/** The keyboard's ALSA card id (`/proc/asound/Keyboard`), resolved to a card number at every open. */
export const KBD_CARD = 'Keyboard';
const LAT_KEEP = 512;

/** A parsed message `[status, d1, d2?]` as a bay event, or null. A note on at velocity 0 is a note off. */
export function eventOfBytes(m) {
  if (!Array.isArray(m) || m.length < 2) return null;
  const [st, d1, d2] = m, k = st & 0xF0, ch = (st & 0x0F) + 1;
  if (k === 0x90 && d2 > 0) return { cls: 'note', ch, d1, d2 };
  if (k === 0x80 || k === 0x90) return { cls: 'note', ch, d1, d2: 0, off: true };
  if (k === 0xB0) return { cls: 'cc', ch, d1, d2 };
  if (k === 0xC0) return { cls: 'program', ch, d1 };
  if (k === 0xE0) return { cls: 'bend', ch, d1, d2 };
  if (k === 0xA0 || k === 0xD0) return { cls: 'touch', ch, d1, d2 };
  return null;
}

/** A bay event as the bytes the Circuit's gate reads, or null for a class this file never writes. */
export function bytesOfEvent(ev) {
  const c = (ev.ch - 1) & 0x0F;
  if (ev.cls === 'note') return ev.off || !ev.d2 ? [0x80 | c, ev.d1, 0] : [0x90 | c, ev.d1, ev.d2];
  if (ev.cls === 'cc') return [0xB0 | c, ev.d1, ev.d2];
  if (ev.cls === 'program') return [0xC0 | c, ev.d1];
  return null;
}

/**
 * The board's verbs around the keyboard: `kbd.link { target, channel, range, wheels, add }`, `kbd.unlink
 * { target?, channel? }`, `kbd.status`, each answered `kbd.state`. The device is open while any link is held.
 * `target` is `circuit` (needs a channel), `plaits`, `glow` or `sampler` (events to `play`). Several links at
 * once (plans/plan-pi-multi.md 2.3): `add: true` keeps the others, two ranges are a split, one range on two
 * targets a layer, and only a link with `wheels: true` gets the pitch bend and the mod wheel (CC 1).
 * Without `add` a link replaces every other, as it always did.
 * @param {object} o
 * @param {() => object|null} o.graph    the board's graph (beat.mjs `graphOf`)
 * @param {() => void} [o.refresh]       list the ALSA ports again, so a replugged keyboard is in the graph
 * @param {(bytes: number[], refused: (why: string) => void) => void} o.midiSend  into the Circuit's gate
 * @param {(card: string, h: { data: (chunk: Uint8Array) => void, end: (why: string) => void }) => { close(): void }} o.open
 * @param {(card: string) => boolean} o.present
 * @param {(ev: object, target: string) => {ok: boolean, why?: string}} [o.play]  an event into a board engine
 * @param {(ev: object) => void} [o.onNote]  each note on forwarded, after it is written
 * why: lessons/rig-board-keyboard.md#service
 */
export function createKeyboardService({ graph, refresh = () => {}, midiSend, play = (ev, t) => ({ ok: false, why: `this board has no ${t}` }), open, present, onNote = () => {}, log = () => {},
  card = KBD_CARD, source = 'mk-425c', checkMs = 2000,
  now = () => performance.now(), setTimer = (fn, ms) => setInterval(fn, ms), clearTimer = (t) => clearInterval(t) }) {
  const SRC = boardPort(source, 'midi-out');
  /** key `${target}:${channel}` -> { key, to, TO, ch, range, wheels, bay, held: Set<`${ch}:${note}`> }, in the order made */
  const links = new Map();
  let linkWhy = '', reader = null, readerSaid = '', parser = createMidiParser();
  const n = { read: 0, forwarded: 0, refused: 0, sysex: 0, realtime: 0, opens: 0, ends: 0, wheels: 0 };
  const lat = [];
  let lastRefusal = '', lastWritten = [];
  const first = () => links.values().next().value ?? null;
  const any = () => links.size > 0;

  /** A bay from the board's graph with the keyboard's out, one target's in and the one link; '' or why not. */
  function wire(L) {
    let g = graph();
    if (g && !g.ports.some((p) => p.id === SRC)) { refresh(); g = graph(); }
    if (!g) return 'the board has not said what it is yet';
    const a = g.ports.find((p) => p.id === SRC), b = g.ports.find((p) => p.id === L.TO);
    if (!a) return `${SRC} is not on this board: is the keyboard plugged in?`;
    if (!b) return `${L.TO} is not on this board: ${L.to === 'circuit' ? 'is the Circuit plugged in?' : `is ${L.to} on this board?`}`;
    const next = createBay();
    const ends = [SRC, L.TO].map((id) => id.split(':').slice(0, 2).join(':'));
    for (const nd of g.nodes) if (ends.includes(nd.id)) next.addNode(nd);
    next.addPort(a);
    next.addPort({ ...b, deliver: (ev, l, meta) => write(L, ev, meta) });
    const tf = [...(L.to === 'circuit' ? [{ op: 'channel', to: L.ch }] : []), ...(L.range ? [{ op: 'range', lo: L.range[0], hi: L.range[1] }] : [])];
    const r = next.link(SRC, L.TO, tf);
    if (!r.ok) return `${r.why} ${r.fix || ''}`.trim();
    L.bay = next;
    return '';
  }

  /** One event into a link's target; answers '' or why it was not taken. */
  function send(L, ev) {
    if (L.to !== 'circuit') { const r = play(ev, L.to); return r?.ok === false ? (r.why || 'refused') : ''; }
    const bytes = bytesOfEvent(ev);
    if (!bytes) return `${ev.cls} is not written by the keyboard link`;
    let no = '';
    midiSend(bytes, (why) => { no = why || 'refused'; });
    if (!no) lastWritten = [...lastWritten, bytes].slice(-8);
    return no;
  }
  const isWheel = (ev) => ev?.cls === 'bend' || (ev?.cls === 'cc' && ev.d1 === 1);
  function write(L, ev, meta) {
    // The wheels reach only a link that asked for them; counted, never refused.
    if (!L.wheels && isWheel(ev)) { n.wheels++; return false; }
    const no = send(L, ev);
    if (no) { n.refused++; lastRefusal = no; return false; }
    n.forwarded++;
    if (ev?.cls === 'note') {
      const key = `${ev.ch}:${ev.d1}`;
      if (ev.off || !ev.d2) L.held.delete(key);
      else {
        L.held.add(key);
        if (Number.isFinite(meta?.readAt)) { lat.push(now() - meta.readAt); if (lat.length > LAT_KEEP) lat.shift(); }
        onNote(ev);
      }
    }
    return true;
  }

  /** Every note a link started, ended, so a key let go while unlinking does not hang on its target. */
  function release(L, why) {
    if (!L.held.size) return 0;
    const k = L.held.size;
    for (const key of [...L.held]) {
      const [ch, d1] = key.split(':').map(Number);
      write(L, { cls: 'note', ch, d1, d2: 0, off: true });
    }
    L.held.clear();
    log(`keyboard: released ${k} held note${k === 1 ? '' : 's'} on ${L.to}, ${why}`);
    return k;
  }
  const releaseAll = (why) => { let k = 0; for (const L of links.values()) k += release(L, why); return k; };

  /** One chunk off the keyboard: SysEx and real time counted and dropped by the parser, the rest along every link. */
  function data(chunk) {
    const readAt = now();
    readerSaid = '';
    for (const b of chunk) { if (b === 0xF0) n.sysex++; else if (b >= 0xF8) n.realtime++; }
    for (const m of parser.feed(chunk)) {
      n.read++;
      const ev = eventOfBytes(m);
      if (ev) for (const L of links.values()) L.bay?.send(SRC, ev, { readAt });
    }
  }

  function openReader() {
    if (reader || !any()) return;
    const absent = `the keyboard is not plugged in, no /proc/asound/${card}`;
    if (!present(card)) { if (readerSaid !== absent) log(`keyboard: ${absent}, waiting for it`); readerSaid = absent; return; }
    try {
      parser = createMidiParser();
      const r = open(card, { data, end: (why) => {
        if (reader !== r) return;
        reader = null;
        releaseAll(`the keyboard went away (${why})`);
        // Said once per reason: a device held elsewhere ends every retry the same way.
        if (readerSaid !== why) log(`keyboard: the keyboard stopped (${why}), trying again every ${checkMs / 1000} s`);
        readerSaid = why;
        n.ends++;
      } });
      reader = r; n.opens++;
      if (!readerSaid || readerSaid === absent) log(`keyboard: reading ${card} into ${[...links.values()].map((L) => printLink(L.bay.links()[0])).join(', ')}`);
    } catch (e) {
      const why = e.code || e.message;
      if (readerSaid !== why) log(`keyboard: ${card} could not be opened, ${why}`);
      readerSaid = why;
    }
  }
  function closeReader() {
    const r = reader;
    reader = null;
    try { r?.close(); } catch { /* gone */ }
  }
  const ticker = setTimer(() => { if (any() && !reader) openReader(); }, checkMs);
  ticker?.unref?.();

  const textOf = (L) => (L.bay?.links()[0] ? printLink(L.bay.links()[0]) : null);
  /** The panel line: `sampler 36-59 | glow 60-84`, the target and its keys for every link. */
  const splitOf = () => [...links.values()].map((L) => `${L.to}${L.to === 'circuit' ? ` ${L.ch}` : ''}${L.range ? ` ${L.range[0]}-${L.range[1]}` : ''}`).join(' | ');
  function state(extra = {}) {
    const L = first();
    const dropped = [...links.values()].reduce((s, x) => s + (x.bay?.links()[0]?.dropped ?? 0), 0);
    const notesHeld = [...links.values()].reduce((s, x) => s + x.held.size, 0);
    return { ok: true, held: any(), target: L ? L.to : null, channel: L ? L.ch : null, synth: L ? L.ch : null, link: L ? textOf(L) : null,
      links: [...links.values()].map((x) => ({ target: x.to, channel: x.ch, range: x.range, wheels: x.wheels, link: textOf(x) })),
      split: splitOf() || null,
      reading: !!reader, present: !!present(card), card, why: linkWhy || readerSaid || undefined,
      counts: { ...n, dropped, notesHeld }, lastRefusal: lastRefusal || undefined,
      written: lastWritten, lat: spread(lat), ...extra };
  }

  function drop(L, why) {
    release(L, why);
    links.delete(L.key);
    log(`keyboard: ${SRC} -> ${L.TO} removed, ${why}`);
  }
  function unlink(why, match = () => true) {
    const gone = [...links.values()].filter(match);
    for (const L of gone) drop(L, why);
    if (!any()) { closeReader(); readerSaid = ''; }
    return gone.length > 0;
  }

  /** `range` is `[lo, hi]` of note numbers, or absent; answers the range or why it is not one. */
  function rangeOf(r) {
    if (r == null) return { range: null };
    if (!Array.isArray(r) || r.length !== 2 || !r.every((x) => Number.isInteger(x) && x >= 0 && x <= 127) || r[0] > r[1]) {
      return { why: 'range is [lo, hi], two note numbers from 0 to 127 with lo not above hi' };
    }
    return { range: [r[0], r[1]] };
  }

  return {
    handles: (msg) => typeof msg?.type === 'string' && /^kbd\.(link|unlink|status)$/.test(msg.type),
    async handle(msg, reply) {
      switch (msg.type) {
        case 'kbd.link': {
          const dest = msg.target ?? 'circuit';
          if (!KBD_TARGETS.includes(dest)) return reply('kbd.state', state({ ok: false, why: `target is one of ${KBD_TARGETS.join(', ')}` }));
          // Off the Circuit the keyboard plays as it is; `channel` 0 marks the link.
          const ch = dest === 'circuit' ? Number(msg.channel) : 0;
          if (dest === 'circuit' && !KBD_CHANNELS.includes(ch)) return reply('kbd.state', state({ ok: false, why: `channel is ${KBD_CHANNELS.join(' or ')}, synth 1 or synth 2 of the Circuit` }));
          const rg = rangeOf(msg.range);
          if (rg.why) return reply('kbd.state', state({ ok: false, why: rg.why }));
          if (msg.wheels !== undefined && typeof msg.wheels !== 'boolean') return reply('kbd.state', state({ ok: false, why: 'wheels is true or false' }));
          const key = `${dest}:${ch}`, wheels = msg.wheels === true, add = msg.add === true;
          const was = links.get(key);
          if (was && (!add ? links.size === 1 : true) && String(was.range) === String(rg.range) && was.wheels === wheels) {
            openReader(); return reply('kbd.state', state({ already: true }));
          }
          if (add && !was && links.size >= KBD_MAX_LINKS) return reply('kbd.state', state({ ok: false, why: `the keyboard holds ${KBD_MAX_LINKS} links at once; unlink one first` }));
          const L = { key, to: dest, TO: boardPort(dest, 'midi-in'), ch, range: rg.range, wheels, bay: null, held: new Set() };
          linkWhy = wire(L);
          if (linkWhy) { log(`keyboard: ${SRC} -> ${L.TO} refused: ${linkWhy}`); return reply('kbd.state', state({ ok: false })); }
          const moving = `moving to ${dest === 'circuit' ? `channel ${ch}` : dest}`;
          if (add) { if (was) drop(was, 'replaced'); } else unlink(moving);
          links.set(key, L);
          log(`keyboard: ${textOf(L)} held, by ${msg.from ?? 'nobody named'}`);
          openReader();
          return reply('kbd.state', state());
        }
        case 'kbd.unlink': {
          const t = msg.target, c = msg.channel;
          unlink('asked', (L) => (t == null || L.to === t) && (c == null || L.ch === Number(c)));
          linkWhy = '';
          return reply('kbd.state', state());
        }
        case 'kbd.status': return reply('kbd.state', state());
        default: return undefined;
      }
    },
    /** For the beat: whether a link is held, the first link's target and channel, every link, and whether the keyboard is read. */
    beat: () => ({ held: any(), target: first()?.to ?? null, channel: first()?.ch ?? null, reading: !!reader, forwarded: n.forwarded,
      ...(links.size > 1 ? { split: splitOf() } : {}) }),
    status: state,
    stop() { unlink('the board is stopping'); clearTimer(ticker); },
  };
}

/**
 * The real reader: `cat` on the card's raw MIDI device, so a byte is handed over the moment it is read
 * and a replug ends the process. Resolves the card number every time: card numbers move.
 * why: lessons/rig-board-keyboard.md#reader
 */
export function rawMidiReader({ spawn, readlinkSync }) {
  return (card, { data, end }) => {
    const c = /^card(\d+)$/.exec(readlinkSync(`/proc/asound/${card}`))?.[1];
    if (c == null) throw new Error(`/proc/asound/${card} is not a card`);
    const p = spawn('cat', [`/dev/snd/midiC${c}D0`], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stdout.on('data', (b) => data(b));
    p.stderr.on('data', (d) => { err += String(d); });
    p.on('exit', (code, sig) => end(err.trim().split('\n').at(-1) || `cat exited ${sig ?? code}`));
    return { close: () => { try { p.kill('SIGTERM'); } catch { /* gone */ } } };
  };
}
