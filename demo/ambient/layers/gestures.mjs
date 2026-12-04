// demo/ambient/layers/gestures.mjs: keys as gestures, the keyboard read for how a key is played rather than only which
// one (plans/plan-building-blocks.md section 9). Notes and times in, layer events out; no DOM and no audio, so node runs
// it on the Pi as the page does. Three gestures: a tap plucks, a hold sinks (an octave below, then two), and a key
// pressed again while it still sounds adds a layer to it instead of starting over.

/** What a retrigger adds, in order: a slightly sharp copy, the fifth, the octave, a slightly flat copy, the twelfth. */
export const LAYERS = [1.0035, 1.5, 2, 0.9965, 3];

/**
 * @param {(e: object) => void} emit  gets { type: 'start'|'layer'|'sink'|'release', note, ... }
 * @param {object} [o]
 * @param {number} [o.tapMs]   a press shorter than this is a tap: released with a short ring
 * @param {number[]} [o.sinkS] seconds held before each octave below fades in
 */
export function createGestures(emit, { tapMs = 250, sinkS = [2.5, 7] } = {}) {
  const notes = new Map();   // note -> { down, vel, layers, sank, until }
  return {
    noteOn(note, vel, t) {
      const s = notes.get(note);
      if (s && (s.down != null || s.until > t)) {
        // still sounding: one more layer, up to the list's length, and it holds again
        if (s.layers < LAYERS.length) { s.layers++; emit({ type: 'layer', note, k: s.layers, ratio: LAYERS[s.layers - 1], vel }); }
        else emit({ type: 'hold', note });
        s.down = t; s.vel = vel; s.until = Infinity;
        return;
      }
      notes.set(note, { down: t, vel, layers: 0, sank: 0, until: Infinity });
      emit({ type: 'start', note, vel });
    },
    noteOff(note, t) {
      const s = notes.get(note);
      if (!s || s.down == null) return;
      const held = t - s.down;
      // a tap on a fresh key rings 0.6 s; anything with layers or depth, and any hold, rings longer, up to 14 s, so a
      // quick press that adds a layer never cuts the drone short
      const tap = held < tapMs && s.layers === 0 && s.sank === 0;
      const ring = tap ? 0.6 : Math.min(14, 2 + 0.8 * held / 1000 + 1.5 * s.layers + 2 * s.sank);
      s.down = null; s.until = t + ring * 800;   // a retrigger in the last fifth of the ring starts afresh
      emit({ type: 'release', note, ring, tap });
    },
    /** Call every frame or so: a held key sinks, and finished notes are forgotten. */
    tick(t) {
      for (const [note, s] of notes) {
        if (s.down != null) {
          const heldS = (t - s.down) / 1000;
          while (s.sank < sinkS.length && heldS >= sinkS[s.sank]) { s.sank++; emit({ type: 'sink', note, depth: s.sank }); }
        } else if (s.until < t) notes.delete(note);
      }
    },
    /** How each sounding note stands now: layers, depth, held or ringing. */
    state: () => [...notes].map(([note, s]) => ({ note, layers: s.layers, depth: s.sank, held: s.down != null })),
  };
}
