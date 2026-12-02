// demo/shell/video-cable.mjs: an analog video cable losing its signal, no DOM. The line operations work on any
// picture whose rows are `w * bpp` entries: 1 bit cells (bpp 1, /archive/cable/) or RGBA pixels (bpp 4,
// the DIMI camera, archive/dimi-cables/). Every fault is seeded and counted (plans/plan-bends.md 2 and 4).

import { mulberry32 } from '/shell/seed.mjs';

const mod = (a, n) => ((a % n) + n) % n;

/** The picture slipped down by `off` rows, wrapping: row y of the result is row y - off of `buf`. A new array. */
export function rollRows(buf, w, h, bpp, off) {
  const row = w * bpp, out = new buf.constructor(buf.length);
  for (let y = 0; y < h; y++) { const s = mod(y - off, h) * row; out.set(buf.subarray(s, s + row), y * row); }
  return out;
}

/**
 * The line sync lost, in place: each row with chance `p` moves sideways by 1 to `most` units, either way, wrapping.
 * Returns each row's shift (0 for a row left alone). Draws from `rand` in a fixed order, so a seed repeats.
 */
export function holdRows(buf, w, h, bpp, rand, p, most) {
  const row = w * bpp, shifts = new Int16Array(h);
  for (let y = 0; y < h; y++) {
    if (rand() >= p) continue;
    const s = (rand() < 0.5 ? -1 : 1) * (1 + Math.floor(rand() * Math.max(1, most)));
    const line = buf.slice(y * row, y * row + row);
    for (let x = 0; x < w; x++) { const from = mod(x - s, w) * bpp, to = y * row + x * bpp; for (let k = 0; k < bpp; k++) buf[to + k] = line[from + k]; }
    shifts[y] = s;
  }
  return shifts;
}

/** A dropout, in place: each row after the first, with chance `p`, repeats the row above it. Returns the rows repeated. */
export function dropoutRows(buf, w, h, bpp, rand, p) {
  const row = w * bpp, rep = [];
  for (let y = 1; y < h; y++) if (rand() < p) { buf.copyWithin(y * row, (y - 1) * row, y * row); rep.push(y); }
  return rep;
}

/**
 * The same cable for a real picture, RGBA. hold: lines jitter sideways. roll: the picture slips down and wraps, a
 * little further every frame. dropout: a line repeats the one above. bars: a dark band drifts slowly down. flicker:
 * a frame's brightness dips. snow: single pixels flip to white or black. Each 0..1, all 0 by default, where
 * `bend` hands back an exact copy. The rates follow the 1 bit cable's, scaled from its 32 x 48 to `w` x `h`.
 */
export function createAnalogCable({ seed = 1 } = {}) {
  const set = { hold: 0, roll: 0, dropout: 0, bars: 0, flicker: 0, snow: 0, seed };
  const counts = { frames: 0, held: 0, rolled: 0, repeated: 0, barred: 0, flickered: 0, snowed: 0 };
  let rand = mulberry32(seed), off = 0, bar = 0;
  return {
    set, counts,
    tune(k, v) { set[k] = v; if (k === 'seed') rand = mulberry32(v); },
    /** Counts to 0, the roll and the band back to the top, the generator back to its seed. */
    zero() { for (const k of Object.keys(counts)) counts[k] = 0; off = 0; bar = 0; rand = mulberry32(set.seed); },
    /** One frame: `src` is left alone; returns `{ px, marks }`, the frame as it leaves the cable and what happened. */
    bend(src, w, h) {
      counts.frames++;
      let px = new Uint8ClampedArray(src);
      const marks = {};
      if (set.roll > 0) {
        off = mod(off + Math.max(1, Math.round((set.roll * 6 * h) / 48)), h);
        px = rollRows(px, w, h, 4, off); counts.rolled++; marks.roll = off;
      }
      if (set.hold > 0) {
        const shifts = holdRows(px, w, h, 4, rand, set.hold, Math.round((set.hold * 6 * w) / 32));
        for (const s of shifts) if (s) counts.held++;
        marks.shifts = shifts;
      }
      // A dropout here is a band: a run of lines, a whole note row (h / 48) up to 8 of them, repeats the line above, so a
      // shape smears down over several notes and is heard, not a single line lost inside one note.
      if (set.dropout > 0) {
        const rep = [], row = w * 4, note = Math.max(1, Math.round(h / 48));
        for (let y = 1; y < h;) {
          if (rand() < set.dropout * 0.06) {
            const len = note * (1 + Math.floor(rand() * set.dropout * 8));
            for (let j = 0; j < len && y < h; j++, y++) { px.copyWithin(y * row, (y - 1) * row, y * row); rep.push(y); }
          } else y++;
        }
        marks.repeated = rep; counts.repeated += rep.length;
      }
      if (set.bars > 0) {
        const bh = Math.max(1, Math.round((set.bars * 12 * h) / 48)), k = 1 - 0.7 * set.bars;
        bar = mod(bar + Math.max(1, Math.round(h / 96)), h);
        for (let j = 0; j < bh; j++) {
          const y = mod(bar + j, h);
          for (let i = y * w * 4, e = i + w * 4; i < e; i += 4) { px[i] *= k; px[i + 1] *= k; px[i + 2] *= k; }
          counts.barred++;
        }
        marks.bar = [bar, bh];
      }
      if (set.flicker > 0 && rand() < set.flicker * 0.5) {
        const g = 1 - set.flicker * (0.4 + 0.5 * rand());
        for (let i = 0; i < px.length; i += 4) { px[i] *= g; px[i + 1] *= g; px[i + 2] *= g; }
        counts.flickered++; marks.flicker = g;
      }
      if (set.snow > 0) {
        let n = 0; const p = set.snow * 0.1;
        for (let i = 0; i < px.length; i += 4) {
          if (rand() >= p) continue;
          const v = px[i] + px[i + 1] + px[i + 2] >= 384 ? 0 : 255;
          px[i] = px[i + 1] = px[i + 2] = v; n++;
        }
        counts.snowed += n; marks.snow = n;
      }
      return { px, marks };
    },
  };
}
