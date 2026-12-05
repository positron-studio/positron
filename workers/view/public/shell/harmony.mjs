// demo/shell/harmony.mjs: keys onto a slowly moving chord, so no key is wrong (plans/plan-building-blocks.md
// section 9.2). A key keeps its register and snaps to the nearest tone of the chord sounding now; the chord moves on its
// own every `every` seconds through a progression, and after each progression another is picked from the pool, so it
// does not loop (Seaside's lesson). No DOM and no audio: node runs it on the Pi as the page does.

/** Chords as [name, root pitch class, tones above the root]. */
export const POOL = [
  [['Am9', 9, [0, 3, 7, 10, 14]], ['Fmaj7', 5, [0, 4, 7, 11]], ['Cmaj7', 0, [0, 4, 7, 11]], ['Em7', 4, [0, 3, 7, 10]]],
  [['Dm9', 2, [0, 3, 7, 10, 14]], ['Bbmaj7', 10, [0, 4, 7, 11]], ['Fmaj9', 5, [0, 4, 7, 11, 14]], ['C6', 0, [0, 4, 7, 9]]],
  [['Em9', 4, [0, 3, 7, 10, 14]], ['Cmaj7', 0, [0, 4, 7, 11]], ['Gadd9', 7, [0, 4, 7, 14]], ['Dsus2', 2, [0, 2, 7]]],
];

/** @param {{ every?: number, seed?: number }} [o] every: seconds a chord lasts */
export function createHarmony({ every = 20, seed = 1 } = {}) {
  let rng = seed >>> 0 || 1;
  const rnd = () => { let x = rng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; rng = x; return x / 4294967296; };
  let prog = 0, step = 0, since = null;
  const chord = () => POOL[prog][step];
  function advance(t) {
    if (since == null) { since = t; return; }
    while (t - since >= every * 1000) {
      since += every * 1000; step++;
      if (step >= POOL[prog].length) { step = 0; const next = Math.floor(rnd() * (POOL.length - 1)); prog = next >= prog ? next + 1 : next; }
    }
  }
  return {
    /** The chord at time t (ms): its name and pitch classes. */
    at(t) { advance(t); const [name, root, tones] = chord(); return { name, classes: tones.map((x) => (root + x) % 12) }; },
    /** The key's pitch snapped to the nearest chord tone at time t; a tie goes down. */
    snap(note, t) {
      const { classes } = this.at(t);
      for (let d = 0; d <= 6; d++) for (const s of [-d, d]) if (classes.includes((((note + s) % 12) + 12) % 12)) return note + s;
      return note;
    },
  };
}
