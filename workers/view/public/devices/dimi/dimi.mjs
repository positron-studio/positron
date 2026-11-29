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
export function createCable({ seed = 1 } = {}) {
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
        if (set.drop > 0 && rand() < set.drop) { counts.dropped++; continue; }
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
/** An organ's harmonics, 1 to 8: a strong fundamental, falling partials, the odd ones a little louder. */
export const ORGAN_PARTIALS = [0, 1, 0.42, 0.38, 0.16, 0.2, 0.08, 0.1, 0.04];
/** Attack and release time constants, s: about 30 ms in, about a second's audible tail out. */
export const O_ATTACK = 0.01, O_RELEASE = 0.35;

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
