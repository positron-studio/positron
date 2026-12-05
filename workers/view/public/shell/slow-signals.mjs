// demo/shell/slow-signals.mjs: slow control signals, a slow LFO and a seeded random walk (plans/plan-building-blocks.md
// section 3.1, modulators, and 3.3). Each answers a value from 0 to 1 for a time in ms, so one can drive any parameter
// through `span`. No DOM and no audio: node runs it on the Pi as the page does, and a seed gives the same walk on both.

/** A sine from 0 to 1 and back over `period` seconds, starting at `phase` (0 to 1 of a turn; 0.75 starts at the bottom). */
export function createLfo({ period = 40, phase = 0.75 } = {}) {
  return { at: (t) => 0.5 + 0.5 * Math.sin(2 * Math.PI * (t / 1000 / period + phase)) };
}

/**
 * A random walk from 0 to 1: every `every` seconds it takes a step of up to `step` either way, bouncing off the ends,
 * and glides between steps so it never jumps. The same seed walks the same path, asked in any order.
 */
export function createWalk({ seed = 1, every = 2, step = 0.12, start = 0.5 } = {}) {
  let rng = seed >>> 0 || 1;
  const rnd = () => { let x = rng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; rng = x; return x / 4294967296; };
  const pts = [start];
  const point = (k) => {
    while (pts.length <= k) {
      let p = pts[pts.length - 1] + (rnd() * 2 - 1) * step;
      if (p < 0) p = -p; if (p > 1) p = 2 - p;
      pts.push(p);
    }
    return pts[k];
  };
  return {
    at(t) {
      const s = Math.max(0, t) / 1000 / every, k = Math.floor(s), f = s - k, e = f * f * (3 - 2 * f);
      return point(k) + (point(k + 1) - point(k)) * e;
    },
  };
}

/** A 0 to 1 signal onto a parameter's own range. */
export const span = (x, lo, hi) => lo + (hi - lo) * x;
