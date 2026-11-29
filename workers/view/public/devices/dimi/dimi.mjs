// demo/devices/dimi/dimi.mjs: the arithmetic of /devices/dimi/, no DOM and no device. A picture to a 1 bit 4x8
// grid, the notes one step plays, the cable that can break between the two, and the pad lights with a rate cap.
// After Kurenniemi's DIMI-O (1971): research/ojanen-ekis-notes.md, Ojanen's thesis p. 166.

import { mulberry32 } from '/shell/seed.mjs';
import { isPadLight, padLightBytes, padLed } from '/shell/circuit-led.mjs';

export const ROWS = 4, COLS = 8, CELLS = ROWS * COLS;

/**
 * Row r (0 top) to a note. Drums: the Circuit's Drum 1 to 4 on channel 10, notes 60, 62, 64, 65
 * (DRUM_MAPS.circuit in demo/shell/drum-maps.mjs, the Programmer's Reference Drum Notes Table; 65 never measured).
 * Synth 1: channel 1, C minor, the top row highest as on a piano roll.
 */
export const ROW_MAPS = {
  drums: { ch: 10, notes: [60, 62, 64, 65], label: 'Drum 1 to 4' },
  synth: { ch: 1, notes: [72, 67, 63, 60], label: 'Synth 1' },
};
export const VELOCITY = 100;

/**
 * Luminance per cell of an RGBA image, averaged over the cell's pixels, then one bit each.
 * @param {Uint8ClampedArray} px  RGBA, `w * h * 4`
 * @param {number} level  0..255: a cell brighter than this is lit
 * @returns {{ bits: Uint8Array, lum: Float32Array }}
 */
export function gridFrom(px, w, h, { level = 128, invert = false } = {}) {
  const sum = new Float32Array(CELLS), n = new Uint32Array(CELLS);
  for (let y = 0; y < h; y++) {
    const r = Math.min(ROWS - 1, Math.floor((y * ROWS) / h));
    for (let x = 0; x < w; x++) {
      const c = Math.min(COLS - 1, Math.floor((x * COLS) / w));
      const i = (y * w + x) * 4;
      sum[r * COLS + c] += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      n[r * COLS + c]++;
    }
  }
  const bits = new Uint8Array(CELLS), lum = new Float32Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    lum[i] = n[i] ? sum[i] / n[i] : 0;
    bits[i] = (lum[i] > level) !== invert ? 1 : 0;
  }
  return { bits, lum };
}

/** The lit rows of one column, as `[row, note]`. */
export function stepNotes(bits, step, map) {
  const out = [];
  for (let r = 0; r < ROWS; r++) if (bits[r * COLS + step]) out.push([r, map.notes[r]]);
  return out;
}

export const noteOn = (ch, n, v = VELOCITY) => [0x90 | (ch - 1), n, v];
export const noteOff = (ch, n) => [0x80 | (ch - 1), n, 0];

/**
 * The cable between the picture and the grid, as plans/plan-bends.md asks: every bend seeded and counted.
 * freeze: no frame passes, the grid keeps the last one. drop: each frame is lost with probability p.
 * delay: a frame waits N ms. noise: each of the 32 bits flips with probability p.
 */
// `blank`: a dropped frame arrives empty instead of being skipped, so the memory goes silent for it (a stutter).
export function createCable({ seed = 1, blank = false } = {}) {
  const set = { freeze: false, drop: 0, delayMs: 0, noise: 0, seed };
  let rand = mulberry32(seed);
  const queue = [];
  const counts = { in: 0, passed: 0, dropped: 0, flipped: 0, frozen: 0, lagMs: 0 };
  return {
    set,
    counts,
    /** Change one setting; a new seed restarts the generator so a setting is repeatable. */
    tune(k, v) {
      set[k] = v;
      if (k === 'seed') rand = mulberry32(v);
    },
    reseed() { rand = mulberry32(set.seed); },
    zero() { for (const k of Object.keys(counts)) counts[k] = 0; queue.length = 0; },
    /** A frame arrives at the cable's input at `now` ms. */
    put(bits, now) { counts.in++; queue.push({ bits, at: now }); if (queue.length > 400) queue.shift(); },
    /** The frames due at `now`, after the bends. Freeze holds the queue still. */
    take(now) {
      const out = [];
      while (queue.length && now - queue[0].at >= set.delayMs) {
        const f = queue.shift();
        if (set.freeze) { counts.frozen++; continue; }
        if (set.drop > 0 && rand() < set.drop) { counts.dropped++; if (blank) out.push(new Uint8Array(f.bits.length)); continue; }
        let bits = f.bits;
        if (set.noise > 0) {
          bits = Uint8Array.from(bits);
          for (let i = 0; i < bits.length; i++) if (rand() < set.noise) { bits[i] ^= 1; counts.flipped++; }
        }
        counts.passed++;
        counts.lagMs = Math.round(now - f.at);
        out.push(bits);
      }
      return out;
    },
    pending: () => queue.length,
  };
}

/**
 * The colours: a lit cell, a dark one, and the playing column in amber over each. 0..63 per channel.
 * The Circuit adds this to its own pad colour, so a pad it already lights stays its colour.
 */
export const LIT = [63, 63, 63], DARK = [0, 0, 0], HEAD_LIT = [63, 18, 0], HEAD_DARK = [14, 4, 0];
export const padColour = (bit, head) => (head ? (bit ? HEAD_LIT : HEAD_DARK) : (bit ? LIT : DARK));

/**
 * LED messages a second, at most. 100 is 1.2 kB/s. The Circuit's SysEx buffer is 540 bytes, 45 of these
 * messages, and how fast it drains is not measured, so the cap stays near two buffers a second. A whole
 * frame of 32 pads fits in a third of a second; a step changes two columns, 16 pads.
 */
export const LED_CAP = 100;
export const LED_BURST = 16;

/**
 * Only changed pads, a token bucket of LED_CAP a second with LED_BURST in hand. Every message passes
 * isPadLight before it is handed to `send`; one that does not is counted as refused and never sent.
 */
export function createPadLights({ send, cap = LED_CAP, burst = LED_BURST, now = () => performance.now() } = {}) {
  const want = Array.from({ length: CELLS }, () => DARK);
  const shown = Array.from({ length: CELLS }, () => null);   // null: unknown, so the first frame writes all
  let tokens = burst, last = now();
  const counts = { sent: 0, refused: 0, held: 0 };
  const stamps = [];
  const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  function refill() {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - last) / 1000) * cap);
    last = t;
  }
  function write(i, rgb) {
    const r = Math.floor(i / COLS), c = i % COLS;
    const bytes = padLightBytes(padLed(r, c), ...rgb);
    if (!isPadLight(bytes)) { counts.refused++; return false; }
    send(bytes);
    counts.sent++;
    stamps.push(now());
    shown[i] = rgb;
    return true;
  }
  return {
    counts,
    /** What the pads should show: the bits and the playing column, -1 for none. */
    show(bits, head = -1) { for (let i = 0; i < CELLS; i++) want[i] = padColour(bits[i], i % COLS === head); },
    clear() { for (let i = 0; i < CELLS; i++) want[i] = DARK; },
    /** Write what changed, playing column first, as far as the bucket allows. */
    flush(head = -1) {
      refill();
      const order = [];
      for (let k = 0; k < COLS; k++) {
        const c = head >= 0 ? (head + k) % COLS : k;
        for (let r = 0; r < ROWS; r++) order.push(r * COLS + c);
      }
      let n = 0;
      for (const i of order) {
        if (same(want[i], shown[i])) continue;
        if (tokens < 1) { counts.held++; continue; }
        tokens -= 1;
        if (write(i, want[i])) n++;
      }
      return n;
    },
    /** Forget what the pads show, so the next flush writes every pad. */
    forget() { for (let i = 0; i < CELLS; i++) shown[i] = null; },
    /** Messages in the last second. */
    rate() { const cut = now() - 1000; while (stamps.length && stamps[0] < cut) stamps.shift(); return stamps.length; },
    pending: () => want.filter((w, i) => !same(w, shown[i])).length,
    /** A message built by hand, for a check that the gate refuses it. */
    raw: (bytes) => { if (!isPadLight(bytes)) { counts.refused++; return false; } send(bytes); counts.sent++; return true; },
  };
}

/** A test frame: column c is lit in the rows where `pattern[r][c]` is '1'. Rendered as RGBA w x h. */
export function patternImage(pattern, w = 64, h = 32) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.floor((y * ROWS) / h), c = Math.floor((x * COLS) / w);
    const v = pattern[r][c] === '1' ? 230 : 20, i = (y * w + x) * 4;
    px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
  }
  return px;
}
export const bitsText = (bits) => Array.from({ length: ROWS }, (_, r) => Array.from(bits.slice(r * COLS, r * COLS + COLS)).join(''));

// ── Kurenniemi's recordings as two layers: slices for the rhythm, grains for the noisescape ──

/** The two tapes, by corpus id: Andromatic, Antropoidien tanssi (1968), and Noise, Sähkösoittimen ääniä (1971). */
export const RHYTHM_TAPE = 'ia:videoplayback-13_202304/Erkki Kurenniemi - Antropoidien tanssi (Love Records, 1968).mp3';
export const SCAPE_TAPE = 'ia:videoplayback-13_202304/Erkki Kurenniemi - Sähkösoittimen ääniä .mp3';

/**
 * Onsets as energy rises: the RMS of each hop, minus the mean of the four before it, positive part.
 * The recording is cut into `n` equal regions and the strongest rise in each region is its onset. Returns
 * sample offsets, each the start of the hop with the largest rise, within one hop of the click that made it.
 * @param {Float32Array[]} chans  one or more channels of equal length
 */
export function findOnsets(chans, { hop = 512, n = ROWS } = {}) {
  const len = chans[0]?.length || 0, frames = Math.floor(len / hop);
  if (frames < n * 2) return Array.from({ length: n }, (_, k) => Math.floor((k * len) / n));
  const rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (const c of chans) for (let i = f * hop, e = i + hop; i < e; i++) s += c[i] * c[i];
    rms[f] = Math.sqrt(s / (hop * chans.length));
  }
  const rise = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    let m = 0, k = 0;
    for (let j = Math.max(0, f - 4); j < f; j++) { m += rms[j]; k++; }
    rise[f] = Math.max(0, rms[f] - m / k);
  }
  // The last half second of a region is left out so a slice always has sound after it.
  const per = frames / n, tail = Math.min(per / 4, 44100 / 2 / hop);
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = Math.floor(k * per);
    let best = -1, at = a;
    for (let f = Math.max(1, a); f < Math.floor(k * per + per - tail); f++) {
      if (rise[f] > best) { best = rise[f]; at = f; }
    }
    out.push(at * hop);
  }
  return out;
}

/**
 * What the picture asks of the noisescape: level from how many cells are lit (none is silence), position
 * in the recording from the lit cells' centre column, and rate from their centre row (top a little higher).
 */
// Movement, not presence: the cells that changed since the last frame. A still body is silent.
export function scapeTarget(prev, bits) {
  let moved = 0, cx = 0, cy = 0;
  for (let i = 0; i < CELLS; i++) if (!!prev[i] !== !!bits[i]) { moved++; cx += i % COLS; cy += Math.floor(i / COLS); }
  if (!moved) return { moved: 0, level: 0, pos: null, rate: 1 };
  cx /= moved; cy /= moved;
  return { moved, level: Math.min(1, Math.sqrt(moved / 10)), pos: 0.05 + 0.9 * (cx / (COLS - 1)), rate: 2 ** ((((ROWS - 1) / 2 - cy) * 2) / 12) };
}

/** One pole toward a target, `k` of the way each call. */
export const glide = (from, to, k = 0.08) => from + (to - from) * k;

// ── the DIMI-O itself: the picture at its real resolution, 32 steps by 48 organ notes ──
// Ojanen's thesis p. 166 (research/ojanen-ekis-notes.md): 1 bit, 32 x 48 = 1,536 bits, four chromatic octaves.

export const O_STEPS = 32, O_NOTES = 48, O_CELLS = O_STEPS * O_NOTES;
/** Row 0 (the top) is the highest note, MIDI 90; row 47 is G2, MIDI 43, 98 Hz. */
export const O_TOP = 90;
export const organMidi = (r) => O_TOP - r;
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
/**
 * The voice, after Kurenniemi's: a square through a low-pass at O_CUTOFF times its pitch, Q O_Q, so the third harmonic
 * sits 18.9 dB under the fundamental, measured offline (the 1971 film: 16 to 29 dB; a raw square: 9.5).
 * why: research/kurenniemi-sound-2026-11-29.md
 */
export const O_CUTOFF = 1.75, O_Q = 0.707;
/** Switched notes, no envelope generator: the seconds to 95 % in and out. The attack only keeps a click away. */
export const O_ATTACK = 0.004, O_RELEASE = 0.09;
/** One pitch's gain to `want` from `t`: up in O_ATTACK, down in O_RELEASE (three time constants each). */
export const gate = (param, want, t) => param.setTargetAtTime(want, t, (want > 0 ? O_ATTACK : O_RELEASE) / 3);

/**
 * The stored harmony product mode picks from: I, vi, IV, V in C, each 8 of the 32 columns, a major and a minor triad
 * as the film plays them. Pitch classes, C = 0.
 */
// One major triad in every column, as the 1971 film holds one chord at a time (research/kurenniemi-sound-2026-11-29.md).
export const CHORDS = [{ name: 'C', pcs: [0, 4, 7] }];
// The film's dance, 2:29 to 4:00: F, B flat, D flat, C, B flat, A flat, G, each as a transpose of the stored C, held
// 5 to 18 s there (12 s here). MEASURED chords, INFERRED that the operator moved the DIMI-O's transpose by hand.
export const FILM_CHORDS = [['F', 5], ['B\u266d', -2], ['D\u266d', 1], ['C', 0], ['B\u266d', -2], ['A\u266d', -4], ['G', -5]];
export const FILM_HOLD_MS = 12000;
export const chordOf = (c) => CHORDS[Math.floor((c * CHORDS.length) / O_STEPS) % CHORDS.length];
/** The progression as 1,536 bits: in each column, every row whose pitch class is a tone of that column's chord. */
export function chordBits() {
  const b = new Uint8Array(O_CELLS);
  for (let c = 0; c < O_STEPS; c++) { const pcs = chordOf(c).pcs; for (let r = 0; r < O_NOTES; r++) if (pcs.includes(organMidi(r) % 12)) b[r * O_STEPS + c] = 1; }
  return b;
}

/** Luminance of each pixel of an RGBA image, 0..255. */
export function lumOf(px) {
  const out = new Float32Array(px.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2];
  return out;
}

/** A person mask (0..1, already mirrored and cropped) averaged into 32 x 48 cells, as 0..255. */
export function maskToOrgan(conf, w, h) {
  const sum = new Float32Array(O_CELLS), n = new Uint32Array(O_CELLS);
  for (let y = 0; y < h; y++) {
    const r = Math.min(O_NOTES - 1, Math.floor((y * O_NOTES) / h));
    for (let x = 0; x < w; x++) {
      const c = Math.min(O_STEPS - 1, Math.floor((x * O_STEPS) / w));
      sum[r * O_STEPS + c] += conf[y * w + x]; n[r * O_STEPS + c]++;
    }
  }
  return sum.map((s, i) => (n[i] ? (255 * s) / n[i] : 0));
}

/** 32 x 48 levels to 1,536 bits, `r * 32 + c`, at the page's level knob. */
export const organBits = (lum, level = 128, invert = false) => Uint8Array.from(lum, (v) => ((v > level) !== invert ? 1 : 0));

/** The lit rows of one of the 32 columns. */
export function organColumn(bits, step) {
  const out = [];
  for (let r = 0; r < O_NOTES; r++) if (bits[r * O_STEPS + step]) out.push(r);
  return out;
}

/** Each pitch's gain at one step: the lit ones at peak / sqrt(lit), so a full column does not clip, the rest 0. */
export function organTargets(bits, step, peak = 0.5) {
  const lit = organColumn(bits, step), t = new Float32Array(O_NOTES), g = lit.length ? peak / Math.sqrt(lit.length) : 0;
  for (const r of lit) t[r] = g;
  return t;
}

export const organText = (bits) => Array.from({ length: O_NOTES }, (_, r) => Array.from(bits.slice(r * O_STEPS, (r + 1) * O_STEPS)).join(''));

// ── the DIMI-O as separate parts: a memory, a sequencer's clock, and the two cables that can break ──
// Ojanen's thesis p. 166 (research/ojanen-ekis-thesis.md): memory input by camera, keyboard, or their logical product;
// transposed by semitones or run up or down; a sequencer both ways at five speeds or stepped by hand.

/** Each of the 48 pitches of one of the 32 columns, as gains: the lit ones at peak / sqrt(lit), the rest 0. */
export function columnTargets(col, peak = 0.5) {
  let n = 0; for (const b of col) n += b ? 1 : 0;
  const t = new Float32Array(O_NOTES), g = n ? peak / Math.sqrt(n) : 0;
  for (let r = 0; r < O_NOTES; r++) if (col[r]) t[r] = g;
  return t;
}
export const columnRows = (col) => { const out = []; for (let r = 0; r < O_NOTES; r++) if (col[r]) out.push(r); return out; };

/** A MIDI note to its memory row, folded by octaves into the 48 rows (MIDI 43 to 90). */
export function rowOfNote(n) {
  let m = n;
  while (m > O_TOP) m -= 12;
  while (m < O_TOP - O_NOTES + 1) m += 12;
  return O_TOP - m;
}

/**
 * Five step intervals, ms, slowest first: a quarter, an eighth, an eighth triplet, a sixteenth and a thirty-second at
 * 120 bpm. INFERRED: the thesis says five speeds and gives no rates.
 */
export const SPEEDS_MS = [500, 250, 500 / 3, 125, 62.5];
/** Run moves the memory one row every this many steps. INFERRED: the thesis gives no rate. */
export const RUN_EVERY = 4;

const mod = (a, n) => ((a % n) + n) % n;

/**
 * The 1,536 bit memory and its read pointer. `mode`: 'camera' (follows the picture), 'keyboard' (keys write at the
 * pointer), 'product' (stored AND picture). `transpose` shifts what is read by semitones; `run` (-1, 0, 1) rotates
 * the content a row every RUN_EVERY pulses, 1 upwards. The pointer moves one column per clock pulse that arrives.
 */
export function createMemory() {
  const stored = new Uint8Array(O_CELLS);
  let live = new Uint8Array(O_CELLS);
  const m = {
    stored, mode: 'camera', kept: false, transpose: 0, run: 0, off: 0, addr: -1, pulses: 0,
    get live() { return live; },
    /** A picture arrives; in camera mode the memory takes it as it is. */
    picture(bits) { live = bits; if (m.mode === 'camera') stored.set(bits); },
    /** The picture into the memory, so it reads back now as it looks now. */
    store() { m.kept = true; for (let r = 0; r < O_NOTES; r++) for (let c = 0; c < O_STEPS; c++) stored[mod(r + m.off, O_NOTES) * O_STEPS + c] = live[r * O_STEPS + c]; },
    /** Bits written as they should read back now, past the run's turn. `kept`: something was put here by hand. */
    load(bits) { for (let r = 0; r < O_NOTES; r++) for (let c = 0; c < O_STEPS; c++) stored[mod(r + m.off, O_NOTES) * O_STEPS + c] = bits[r * O_STEPS + c]; m.kept = true; },
    clear() { stored.fill(0); m.kept = false; },
    /** A played note into the column under the pointer; returns the row written. */
    key(note) {
      const r = rowOfNote(note), c = Math.max(0, m.addr);
      m.kept = true;
      stored[mod(r + m.off, O_NOTES) * O_STEPS + c] = 1;
      return r;
    },
    reset() { m.addr = -1; m.pulses = 0; },
    /** One clock pulse: the pointer moves one column `dir` (1 or -1), and the run turns every RUN_EVERY. */
    tick(dir = 1) {
      m.addr = m.addr < 0 ? (dir > 0 ? 0 : O_STEPS - 1) : mod(m.addr + dir, O_STEPS);
      m.pulses++;
      if (m.run && m.pulses % RUN_EVERY === 0) m.off = mod(m.off + m.run, O_NOTES);
      return m.addr;
    },
    /** One cell as heard: rotated by the run, ANDed with the picture in product mode, shifted by the transpose. */
    cell(r, c) {
      const s = r + m.transpose;
      if (s < 0 || s >= O_NOTES) return 0;
      const v = stored[mod(s + m.off, O_NOTES) * O_STEPS + c];
      return m.mode === 'product' ? v & live[s * O_STEPS + c] : v;
    },
    column(c) { const col = new Uint8Array(O_NOTES); for (let r = 0; r < O_NOTES; r++) col[r] = m.cell(r, mod(c, O_STEPS)); return col; },
  };
  return m;
}

/**
 * The clock cable, sequencer to memory: `miss` loses a tick (the pointer stalls), `double` doubles one (the pointer
 * skips), `wobble` moves a tick's time by up to that fraction of a step, either way, so the average holds.
 * A reset passes untouched. Seeded and counted (plans/plan-bends.md 2 and 4).
 */
export function createClockCable({ seed = 1 } = {}) {
  const set = { miss: 0, double: 0, wobble: 0, seed };
  let rand = mulberry32(seed);
  const counts = { ticks: 0, missed: 0, doubled: 0, wobbled: 0 };
  return {
    set, counts,
    tune(k, v) { set[k] = v; if (k === 'seed') rand = mulberry32(v); },
    zero() { for (const k of Object.keys(counts)) counts[k] = 0; },
    pass(ev) {
      if (ev.cls !== 'tick') return [ev];
      counts.ticks++;
      if (set.miss > 0 && rand() < set.miss) { counts.missed++; return []; }
      let at = ev.at;
      if (set.wobble > 0) { at += (rand() * 2 - 1) * Math.min(0.45, set.wobble) * (ev.ms || 0); counts.wobbled++; }
      const out = [{ ...ev, at }];
      if (set.double > 0 && rand() < set.double) { counts.doubled++; out.push({ ...ev, at: at + 2 }); }
      return out;
    },
  };
}

/**
 * The column cable, memory to organ: `drop` loses each lit note with p, `stick` holds a released note on with p until
 * its cell is next lit, `slip` hands over a neighbouring column with p. Setting stick to 0 lets every stuck note go.
 */
export function createColumnCable({ seed = 1 } = {}) {
  const set = { drop: 0, stick: 0, slip: 0, seed };
  let rand = mulberry32(seed);
  let last = new Uint8Array(O_NOTES);
  const stuck = new Uint8Array(O_NOTES);
  const counts = { columns: 0, dropped: 0, stuck: 0, slipped: 0 };
  return {
    set, counts, stuck,
    tune(k, v) { set[k] = v; if (k === 'seed') rand = mulberry32(v); if (k === 'stick' && !v) stuck.fill(0); },
    zero() { for (const k of Object.keys(counts)) counts[k] = 0; stuck.fill(0); last = new Uint8Array(O_NOTES); },
    /** `ev.bits` is the column, `ev.near` its two neighbours. */
    pass(ev) {
      counts.columns++;
      let col = ev.bits;
      if (set.slip > 0 && ev.near && rand() < set.slip) { col = ev.near[rand() < 0.5 ? 0 : 1]; counts.slipped++; }
      const out = Uint8Array.from(col);
      if (set.drop > 0) for (let r = 0; r < O_NOTES; r++) if (out[r] && rand() < set.drop) { out[r] = 0; counts.dropped++; }
      for (let r = 0; r < O_NOTES; r++) {
        if (out[r]) { stuck[r] = 0; continue; }
        if (stuck[r]) { out[r] = 1; continue; }
        if (last[r] && set.stick > 0 && rand() < set.stick) { stuck[r] = 1; out[r] = 1; counts.stuck++; }
      }
      last = out;
      return out;
    },
  };
}
