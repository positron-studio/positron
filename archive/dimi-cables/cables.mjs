// archive/dimi-cables/cables.mjs: createClockCable and createColumnCable as they stood in demo/devices/dimi/dimi.mjs
// at commit 050b86e1, verbatim. They used mulberry32 from /shell/seed.mjs and O_NOTES from dimi.mjs.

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
