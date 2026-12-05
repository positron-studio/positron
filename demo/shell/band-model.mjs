// demo/shell/band-model.mjs: a picture cut into a collage of cells, after the band transitions of
// plans/plan-elfilter-playback.md, reinterpreted. Horizontal bands of 1 to 8 % of the height, each split into one to
// three cells, and every cell drawn its own way: clean, a slice gliding sideways, one column stretched, stepped
// colour, a pale field of marks, dither or a dark bar. The collage holds and moves slowly; now and then cells change
// and a band is cut again, and a burst changes many at once. Plain JS, no DOM, seeded. tables() fills the cell table
// the bands pass reads (TABLE_H rows of `rows` floats).

export const MODES = { clean: 0, stretch: 1, steps: 2, marks: 3, dither: 4, dark: 5 };
export const TABLE_H = 20;

/** @param {{ rows?: number, seed?: number }} [o] rows: the width of the cell table (the bands pass reads 1024) */
export function createBandModel({ rows = 1024, seed = 1 } = {}) {
  let rng = seed >>> 0 || 1;
  const rnd = () => { let x = rng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; rng = x; return x / 4294967296; };
  const table = new Float32Array(rows * TABLE_H);
  let bands = [];
  const counts = { changes: 0, cuts: 0, bursts: 0, pushes: 0 };

  // a cell's look: mostly picture, some treated; `wild` 0 to 1 is the share treated
  const look = (wild) => {
    const m = rnd();
    if (m > wild) return { mode: MODES.clean, vx: 0 };
    const k = rnd();
    const mode = k < 0.34 ? MODES.clean : k < 0.48 ? MODES.stretch : k < 0.62 ? MODES.steps : k < 0.78 ? MODES.marks : k < 0.88 ? MODES.dither : MODES.dark;
    // a treated clean cell is a slice from elsewhere, and most of those glide
    return { mode, vx: mode === MODES.clean && rnd() < 0.7 ? (0.01 + rnd() * 0.05) * (rnd() < 0.5 ? -1 : 1) : 0 };
  };
  const cell = (wild) => {
    const l = look(wild);
    return { ...l, dx: l.mode === MODES.clean && l.vx ? rnd() : 0, dy: l.mode === MODES.clean && l.vx ? (rnd() - 0.5) * 0.5 : 0,
      p: l.mode === MODES.steps ? 3 + Math.floor(rnd() * 6) : l.mode === MODES.marks ? Math.floor(rnd() * 4) : rnd() };
  };
  const splits = () => { const n = rnd(); if (n < 0.45) return [1, 1]; const a = 0.2 + rnd() * 0.6; return n < 0.8 ? [a, 1] : [Math.min(a, 0.5), Math.max(a, 0.5) + rnd() * 0.3]; };
  const fresh = (y0, h, wild) => ({ y0, h, x: splits(), cells: [cell(wild), cell(wild), cell(wild)] });

  function cut(wild = 0.5) {
    bands = [];
    for (let y = 0; y < rows;) { const h = Math.max(2, Math.round(rows * (0.01 + rnd() * 0.07))); bands.push(fresh(y, Math.min(h, rows - y), wild)); y += h; }
    counts.cuts++;
  }
  cut(0);
  const any = () => bands[Math.floor(rnd() * bands.length)];
  // a change covers a run of one to six bands with one cell, so a treated block is a rectangle and not only a strip
  function change(b, wild) {
    const i0 = bands.indexOf(b), n = 1 + Math.floor(rnd() ** 1.5 * 6), i = Math.floor(rnd() * 3), c = cell(wild);
    const run = bands.slice(i0, i0 + n), top = run[0].y0, h = run.reduce((a, q) => a + q.h, 0);
    for (const q of run) { q.x = [...b.x]; q.cells[i] = { ...c, top, h }; }
    counts.changes++;
  }
  function recut(i, wild) {
    const b = bands[i], h1 = Math.max(1, Math.floor(b.h * (0.3 + rnd() * 0.4)));
    if (b.h < 4) return;
    bands.splice(i, 1, fresh(b.y0, h1, wild), fresh(b.y0 + h1, b.h - h1, wild)); counts.cuts++;
  }
  // two thin neighbours join, so the cutting does not grind everything into slivers
  function merge(wild) {
    const i = Math.floor(rnd() * (bands.length - 1)), a = bands[i], b = bands[i + 1];
    if (a.h + b.h > rows * 0.09) return;
    bands.splice(i, 2, fresh(a.y0, a.h + b.h, wild));
  }

  return {
    counts, get bands() { return bands; },
    /**
     * dt seconds. glitch 0 to 1: the share of cells treated and how often the collage changes (a cell up to 4 a
     * second, a band cut, a burst every 5 s or so at the top); drift 0 to 1: how fast the slices glide.
     */
    step(dt, { glitch = 0.5, drift = 0.5 } = {}) {
      const wild = glitch;
      if (rnd() < glitch * 4 * dt) change(any(), wild);
      if (rnd() < glitch * 0.6 * dt) recut(Math.floor(rnd() * bands.length), wild);
      if (rnd() < glitch * 0.6 * dt) merge(wild);
      if (rnd() < glitch * glitch * 0.2 * dt) this.burst(glitch);
      // above the glitch share, treated cells drift back to the picture one by one
      if (rnd() < (1 - glitch) * 3 * dt) {
        const out = bands.flatMap((b) => b.cells.map((c, i) => [b, i]).filter(([, i]) => b.cells[i].mode !== MODES.clean || b.cells[i].vx));
        if (out.length > bands.length * 3 * glitch) { const [b, i] = out[Math.floor(rnd() * out.length)]; b.cells[i] = cell(0); counts.changes++; }
      }
      for (const b of bands) for (const c of b.cells) if (c.vx) c.dx = (c.dx + c.vx * dt * drift * 2 + 1) % 1;
    },
    /** Many cells change at once, the transition. */
    burst(amount = 1) {
      for (let i = 0; i < Math.ceil(bands.length * 0.5 * amount); i++) change(any(), Math.min(1, 0.4 + amount * 0.6));
      for (let i = 0; i < 3; i++) recut(Math.floor(rnd() * bands.length), amount);
      counts.bursts++;
    },
    /** A hand on the picture: the cell at (x, y) (0 to 1, 0 at the top) pushed sideways by `by` (a share of the width). */
    push(x, y, by) {
      const r = Math.min(rows - 1, Math.max(0, Math.floor(y * rows))), b = bands.find((q) => r >= q.y0 && r < q.y0 + q.h);
      if (!b) return;
      const c = b.cells[x < b.x[0] ? 0 : x < b.x[1] ? 1 : 2];
      if (c.mode !== MODES.clean) { c.mode = MODES.clean; c.dy = 0; }
      c.dx = (((c.dx - by) % 1) + 1) % 1; counts.pushes++;
    },
    /** All bands cut again, a collage at `amount` of treated cells. */
    scramble(amount = 1) { cut(0.4 + amount * 0.5); counts.bursts++; },
    /** The cell table: row r, entry k at k * rows + r. 0 and 1 the splits, then per cell mode, dx, dy, p and the top
     *  and height of the block it belongs to (its band unless a change made it part of a run), as shares of the height. */
    tables() {
      for (const b of bands) {
        const v = [b.x[0], b.x[1]];
        for (const c of b.cells) v.push(c.mode, c.dx, c.dy, c.p, (c.top ?? b.y0) / rows, (c.h ?? b.h) / rows);
        for (let r = b.y0; r < b.y0 + b.h && r < rows; r++) for (let k = 0; k < TABLE_H; k++) table[k * rows + r] = v[k];
      }
      return table;
    },
  };
}
