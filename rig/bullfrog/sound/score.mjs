// A score is the stimulus of one take: timed MIDI for the Bullfrog plus a click on its own track
// for alignment (plans/plan-bullfrog-sound.md 4.1 and 6.4), written and read as a Standard MIDI File.

export const SCORE_FORMAT = 'bullfrog-score/1';
export const BLOCKS = ['R', 'V', 'S', 'N', 'F', 'E', 'D', 'H', 'P'];
export const TAKE_RE = /^bf-(\d{8})-t(\d{3})-([0RVSNFEDHP])-([a-z0-9]+(?:-[a-z0-9]+)*)$/;

export function takeName({ date, take, block, variant }) {
  const name = `bf-${date}-t${String(take).padStart(3, '0')}-${block}-${variant}`;
  if (!TAKE_RE.test(name)) throw new Error(`take name ${name} does not match bf-<yyyymmdd>-t<nnn>-<block>-<variant>`);
  return name;
}

export function parseTakeName(name) {
  const m = TAKE_RE.exec(name);
  return m ? { date: m[1], take: Number(m[2]), block: m[3], variant: m[4] } : null;
}

// Defaults: the Bullfrog on MIDI channel 1 (not stated in the manual; check on the visit),
// the click on channel 10, note 37, 10 ms long.
export const DEFAULTS = { channel: 1, clickChannel: 10, clickNote: 37, clickMs: 10, velocity: 100 };

export function validateScore(s) {
  const errs = [];
  if (s.format !== SCORE_FORMAT) errs.push(`format is ${s.format}, not ${SCORE_FORMAT}`);
  if (!BLOCKS.includes(s.block)) errs.push(`block ${s.block} is not one of ${BLOCKS.join(' ')}`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.variant ?? '')) errs.push(`variant ${s.variant} is not lowercase words joined by dashes`);
  if (!(s.durationMs > 0)) errs.push('durationMs missing');
  let lastOff = -Infinity, lastT = -Infinity;
  for (const e of s.events ?? []) {
    if (!(e.t >= 0)) errs.push(`event at ${e.t} ms has no time`);
    if (e.t < lastT) errs.push(`events out of order at ${e.t} ms`);
    lastT = e.t;
    if (e.note !== undefined) {
      if (!(e.note >= 0 && e.note <= 127)) errs.push(`note ${e.note} out of range`);
      if (!(e.gate > 0)) errs.push(`note at ${e.t} ms has no gate`);
      // One voice, highest note priority (manual p.74): an overlap is a legato on purpose or a mistake.
      if (e.t < lastOff && !e.legato) errs.push(`note at ${e.t} ms overlaps the one before and is not marked legato`);
      lastOff = Math.max(lastOff, e.t + e.gate);
    }
    if (e.bend !== undefined && !(e.bend >= -8192 && e.bend <= 8191)) errs.push(`bend ${e.bend} out of range`);
    if (e.mod !== undefined && !(e.mod >= 0 && e.mod <= 127)) errs.push(`mod ${e.mod} out of range`);
    if (e.t + (e.gate ?? 0) > s.durationMs) errs.push(`event at ${e.t} ms ends after durationMs`);
  }
  return errs;
}

// Timed messages, sorted; at one instant note offs go first so a repeated note retriggers.
// track: 0 conductor (markers), 1 the Bullfrog, 2 the click.
export function timeline(score) {
  const o = { ...DEFAULTS, ...score }, ch = o.channel - 1, cc = o.clickChannel - 1, out = [];
  const clicked = new Set();
  const click = (t) => {
    if (clicked.has(t)) return;   // two stimuli at one instant get one click
    clicked.add(t);
    out.push({ t, track: 2, bytes: [0x90 | cc, o.clickNote, 127] });
    out.push({ t: t + o.clickMs, track: 2, bytes: [0x80 | cc, o.clickNote, 0] });
  };
  for (const e of score.events) {
    if (e.marker !== undefined) out.push({ t: e.t, track: 0, marker: e.marker });
    if (e.note !== undefined) {
      out.push({ t: e.t, track: 1, bytes: [0x90 | ch, e.note, e.vel ?? o.velocity] });
      out.push({ t: e.t + e.gate, track: 1, bytes: [0x80 | ch, e.note, 0] });
      if (score.clickNotes !== false) click(e.t);
    }
    if (e.bend !== undefined) { const v = e.bend + 8192; out.push({ t: e.t, track: 1, bytes: [0xE0 | ch, v & 0x7F, v >> 7] }); }
    if (e.mod !== undefined) out.push({ t: e.t, track: 1, bytes: [0xB0 | ch, 1, e.mod] });
    if (e.cc !== undefined) out.push({ t: e.t, track: 1, bytes: [0xB0 | ch, e.cc, e.value] });
    if (e.click && e.note === undefined) click(e.t);
  }
  const rank = (m) => (m.marker !== undefined ? 0 : (m.bytes[0] & 0xF0) === 0x80 ? 1 : 2);
  return out.map((m, i) => ({ ...m, i })).sort((a, b) => a.t - b.t || rank(a) - rank(b) || a.i - b.i).map(({ i, ...m }) => m);
}

// ── Standard MIDI File, format 1 ────────────────────────────────────────────────────────────
// 1000 ticks per quarter at 120 bpm: one tick is exactly 0.5 ms, so a score in whole or half
// milliseconds survives the round trip exactly.
export const PPQ = 1000, TEMPO_US = 500000;
const msToTick = (ms) => Math.round(ms * PPQ * 1000 / TEMPO_US);

export function vlq(n) {
  const out = [n & 0x7F];
  while ((n >>= 7)) out.unshift((n & 0x7F) | 0x80);
  return out;
}

function chunk(id, bytes) {
  const b = Buffer.alloc(8 + bytes.length);
  b.write(id, 0, 'ascii'); b.writeUInt32BE(bytes.length, 4); Buffer.from(bytes).copy(b, 8);
  return b;
}

function textMeta(type, s) { const t = [...Buffer.from(s, 'utf8')]; return [0xFF, type, ...vlq(t.length), ...t]; }

export function encodeSmf(score, { name } = {}) {
  const msgs = timeline(score), end = msToTick(score.durationMs);
  const tracks = [[], [], []];
  tracks[0].push({ tick: 0, data: textMeta(0x03, name ?? `${score.block}-${score.variant}`) });
  tracks[0].push({ tick: 0, data: [0xFF, 0x51, 0x03, TEMPO_US >> 16, (TEMPO_US >> 8) & 0xFF, TEMPO_US & 0xFF] });
  tracks[1].push({ tick: 0, data: textMeta(0x03, 'bullfrog') });
  tracks[2].push({ tick: 0, data: textMeta(0x03, 'click') });
  for (const m of msgs) tracks[m.track].push({ tick: msToTick(m.t), data: m.marker !== undefined ? textMeta(0x06, m.marker) : m.bytes });
  const body = tracks.map((evs) => {
    const bytes = [];
    let last = 0;
    for (const e of evs) { bytes.push(...vlq(e.tick - last), ...e.data); last = e.tick; }
    bytes.push(...vlq(Math.max(0, end - last)), 0xFF, 0x2F, 0x00);
    return chunk('MTrk', bytes);
  });
  const head = Buffer.alloc(14);
  head.write('MThd', 0, 'ascii'); head.writeUInt32BE(6, 4); head.writeUInt16BE(1, 8); head.writeUInt16BE(tracks.length, 10); head.writeUInt16BE(PPQ, 12);
  return Buffer.concat([head, ...body]);
}

// A general reader: running status, meta and sysex, tempo changes. Returns timed messages in
// the timeline() shape so a file can be compared with the score it came from.
export function parseSmf(buf) {
  const b = Buffer.from(buf);
  if (b.toString('ascii', 0, 4) !== 'MThd') throw new Error('not a Standard MIDI File');
  const format = b.readUInt16BE(8), ntrk = b.readUInt16BE(10), division = b.readUInt16BE(12);
  if (division & 0x8000) throw new Error('SMPTE division is not handled');
  let p = 8 + b.readUInt32BE(4);
  const tracks = [];
  for (let k = 0; k < ntrk; k++) {
    if (b.toString('ascii', p, p + 4) !== 'MTrk') throw new Error(`track ${k} has no MTrk header`);
    const len = b.readUInt32BE(p + 4), end = p + 8 + len;
    let q = p + 8, tick = 0, status = 0;
    const evs = [];
    const readVlq = () => { let v = 0, c; do { c = b[q++]; v = (v << 7) | (c & 0x7F); } while (c & 0x80); return v; };
    while (q < end) {
      tick += readVlq();
      let s = b[q];
      if (s & 0x80) q++; else s = status;
      if (s === 0xFF) {
        const type = b[q++], l = readVlq(), data = b.subarray(q, q + l); q += l;
        evs.push({ tick, meta: type, data });
        if (type === 0x2F) break;
      } else if (s === 0xF0 || s === 0xF7) { const l = readVlq(); q += l; }
      else {
        status = s;
        const n = (s & 0xF0) === 0xC0 || (s & 0xF0) === 0xD0 ? 1 : 2;
        evs.push({ tick, bytes: [s, ...b.subarray(q, q + n)] }); q += n;
      }
    }
    tracks.push(evs);
    p = end;
  }
  const tempos = tracks.flat().filter((e) => e.meta === 0x51).map((e) => ({ tick: e.tick, us: (e.data[0] << 16) | (e.data[1] << 8) | e.data[2] })).sort((a, c) => a.tick - c.tick);
  const toMs = (tick) => {
    let ms = 0, at = 0, us = 500000;
    for (const t of tempos) { if (t.tick > tick) break; ms += (t.tick - at) * us / division / 1000; at = t.tick; us = t.us; }
    return ms + (tick - at) * us / division / 1000;
  };
  const msgs = [];
  tracks.forEach((evs, track) => {
    for (const e of evs) {
      if (e.bytes) msgs.push({ t: toMs(e.tick), track, bytes: e.bytes });
      else if (e.meta === 0x06) msgs.push({ t: toMs(e.tick), track, marker: e.data.toString('utf8') });
    }
  });
  const endMs = Math.max(...tracks.map((evs) => toMs(evs.length ? evs[evs.length - 1].tick : 0)));
  return { format, division, tracks: tracks.length, endMs, messages: msgs };
}
