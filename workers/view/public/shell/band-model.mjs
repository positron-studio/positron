// demo/shell/band-model.mjs: a picture cut into horizontal bands that slide, jump and change how they are drawn, after
// the band transitions of plans/plan-elfilter-playback.md, reinterpreted. Plain JS, no DOM: node runs it on the Pi as
// the page does, and the same seed gives the same bands. tables() fills three row tables for the bands pass.

export const MODES = { shift: 0, smear: 1, repeat: 2, flat: 3 };

/** @param {{ rows?: number, seed?: number }} [o] rows: the length of the row tables (the bands pass reads 1024) */
export function createBandModel({ rows = 1024, seed = 1 } = {}) {
  let rng = seed >>> 0 || 1;
  const rnd = () => { let x = rng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; rng = x; return x / 4294967296; };
  const dx = new Float32Array(rows), dy = new Float32Array(rows), md = new Float32Array(rows);
  let bands = [];
  const counts = { jumps: 0, cuts: 0, pushes: 0 };
  // a band of 1 to 8 % of the height, at rest (no offset), drifting at its own slow speed
  const fresh = (y0, h) => ({ y0, h, dx: 0, dy: 0, mode: MODES.shift, vx: (rnd() - 0.5) * 0.04, live: false });
  function cut() {
    bands = [];
    for (let y = 0; y < rows;) { const h = Math.max(2, Math.round(rows * (0.01 + rnd() * 0.07))); bands.push(fresh(y, Math.min(h, rows - y))); y += h; }
    counts.cuts++;
  }
  cut();
  /** One band moved: a new offset, a source row a little off, and a way of drawing (mostly a shift). */
  function jump(b, amount) {
    const m = rnd();
    b.mode = m < 0.55 ? MODES.shift : m < 0.72 ? MODES.smear : m < 0.85 ? MODES.repeat : MODES.flat;
    b.dx = (rnd() - 0.5) * 0.8 * amount; b.dy = (rnd() - 0.5) * 0.12 * amount; b.live = true;
    counts.jumps++;
  }
  return {
    counts, get bands() { return bands; },
    /**
     * dt seconds. glitch 0 to 1: the share of bands out of place and how often one jumps (up to 6 a second);
     * drift 0 to 1: how fast the moved bands slide. Bands out of place beyond the glitch share settle home.
     */
    step(dt, { glitch = 0.5, drift = 0.5 } = {}) {
      let jumps = rnd() < glitch * 6 * dt ? 1 + Math.floor(rnd() * 2) : 0;
      while (jumps-- > 0) jump(bands[Math.floor(rnd() * bands.length)], 0.3 + glitch);
      // the share of bands allowed out of place drifts; the rest ease back to clean, without drifting
      const live = bands.filter((b) => b.live), allow = Math.round(bands.length * glitch * 0.6);
      const settling = new Set(live.length > allow ? live.slice(0, live.length - allow) : []);
      for (const b of live) {
        if (!settling.has(b)) { b.dx += b.vx * dt * drift * 4; continue; }
        b.dx *= 0.9; b.dy *= 0.9;
        if (Math.abs(b.dx) < 0.002) { b.dx = b.dy = 0; b.mode = MODES.shift; b.live = false; }
      }
      // now and then one band is cut again, so the boundaries do not stay put
      if (rnd() < 0.3 * dt) { const i = Math.floor(rnd() * bands.length), b = bands[i], h1 = Math.max(1, Math.floor(b.h * (0.3 + rnd() * 0.4))); bands.splice(i, 1, { ...b, h: h1 }, { ...fresh(b.y0 + h1, b.h - h1) }); counts.cuts++; }
    },
    /** A hand on the picture: the band at row y (0 at the top, 0 to 1) pushed sideways by dx (a share of the width). */
    push(y, by) {
      const r = Math.min(rows - 1, Math.max(0, Math.floor(y * rows))), b = bands.find((x) => r >= x.y0 && r < x.y0 + x.h);
      if (!b) return;
      b.dx += by; b.live = true; counts.pushes++;
    },
    /** All bands cut again and a few thrown at once. */
    scramble(amount = 1) { cut(); for (let i = 0; i < Math.ceil(bands.length * 0.4 * amount); i++) jump(bands[Math.floor(rnd() * bands.length)], amount); },
    /** The row tables: offset across, source row offset and mode, per row, 0 at the top. */
    tables() {
      for (const b of bands) for (let r = b.y0; r < b.y0 + b.h && r < rows; r++) { dx[r] = b.dx; dy[r] = b.dy; md[r] = b.mode; }
      return { dx, dy, md };
    },
  };
}
