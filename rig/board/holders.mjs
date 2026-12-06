// Stop means mine (plans/plan-pi-multi.md 2.4): the client that started a source holds it, only the
// holder may stop it while the holder is still heard, and a source whose holder has gone quiet for
// QUIET_MS has its notes released and stays up, holderless. Pure; board.mjs passes when a client was
// last heard and how to release each source's notes.

export const HOLD_QUIET_MS = 15000;

/**
 * @param {object} o
 * @param {(from: string) => number|undefined} o.heardAt  when a client last said anything, ms
 * @param {Record<string, () => unknown>} o.release       source -> release its notes, the source stays up
 * @param {() => number} [o.now]
 */
export function createHolders({ heardAt, release = {}, now = () => Date.now(), quietMs = HOLD_QUIET_MS, log = () => {} }) {
  /** source -> { by, at } */
  const held = new Map();
  const stat = { taken: 0, refusedStops: 0, quietReleased: 0 };
  const heard = (by, at) => Math.max(heardAt(by) ?? -Infinity, at);
  const live = (h) => !!h && now() - heard(h.by, h.at) <= quietMs;

  /** A start answered ok: `from` holds it unless somebody still heard holds it already. */
  function started(source, from) {
    if (!source || !from) return held.get(source)?.by ?? null;
    const h = held.get(source);
    if (h && h.by !== from && live(h)) return h.by;
    if (!h || h.by !== from) stat.taken++;
    held.set(source, { by: from, at: now() });
    return from;
  }
  /** '' when `from` may stop `source`, or why not. A message with no sender (the board's own) may. */
  function mayStop(source, from) {
    const h = held.get(source);
    if (!h || !from || h.by === from || !live(h)) return '';
    stat.refusedStops++;
    return `${source} is held by ${h.by}, who was heard ${Math.round((now() - heard(h.by, h.at)) / 1000)} s ago; it is theirs to stop until they have been quiet ${quietMs / 1000} s`;
  }
  /** The source stopped, by its holder, the panel or board.stop. */
  const stopped = (source) => { held.delete(source); };
  /** Every second or so: a quiet holder lets go, and that source's notes are released. */
  function sweep() {
    for (const [source, h] of [...held]) {
      if (live(h)) continue;
      held.delete(source);
      stat.quietReleased++;
      try { release[source]?.(); } catch { /* gone */ }
      log(`${source}: its holder ${h.by} has been quiet ${quietMs / 1000} s, so its notes are released and it stays up`);
    }
  }
  return {
    started, mayStop, stopped, sweep,
    holder: (source) => held.get(source)?.by ?? null,
    stats: () => ({ ...stat, held: Object.fromEntries([...held].map(([s, h]) => [s, h.by])) }),
  };
}
