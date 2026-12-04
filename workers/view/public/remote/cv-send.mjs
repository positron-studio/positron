// CV to VCV Rack on the studio Mac (rig/m1/cv-rack.mjs, room m1-1): volts sampled at 1 kHz on this page's clock,
// ten samples to one `cv` message of rows [t, ch1..ch4], null for a channel nobody linked, sent only while active.
// Used by /archive/vcv/ and /archive/ballet/. why: plans/plan-cv-demo.md

export const CV_CHANNELS = 4;
/** Samples per message: 1 kHz in batches of ten is about 100 messages a second while active. */
export const CV_BATCH = 10;

/**
 * What reaches m1:rack:value-in in one batch: `take(ev)` keeps one channel's ten values (`{ ch, t, v }`),
 * `rows()` hands back the batch as rows and starts a fresh one, or null when no channel had anything.
 */
export function createCvFrame(channels = CV_CHANNELS) {
  let frame = new Array(channels).fill(null), t = null;
  return {
    take(ev) { if (Array.isArray(ev?.v) && ev.ch >= 1 && ev.ch <= channels) { frame[ev.ch - 1] = ev.v; t = ev.t; } },
    rows() {
      const f = frame, ts = t;
      frame = new Array(channels).fill(null); t = null;
      if (!ts || f.every((x) => x == null)) return null;
      return ts.map((ti, i) => [Math.round(ti * 1000) / 1000, ...f.map((x) => (x ? x[i] : null))]);
    },
  };
}

/** The message the studio agent takes (`case 'cv'` in rig/m1/studio-agent.mjs). */
export const cvMessage = (rows) => ({ type: 'cv', node: 'rack', cv: rows });

/**
 * The 1 kHz clock. Every 10 ms, while `active()`, `onBatch(ts)` once for each ten samples owed since the last
 * call (ts: ten stamps 1 ms apart), then `onTick()`. A gap over 100 ms restarts it rather than catching up.
 */
export function createCvClock({ active, onBatch, onTick, everyMs = 10 }) {
  let lastT = null;
  const timer = setInterval(() => {
    const now = performance.now();
    if (!active()) { lastT = null; return; }
    if (lastT == null || now - lastT > 100) lastT = now - CV_BATCH;
    while (now - lastT >= CV_BATCH) {
      const ts = Array.from({ length: CV_BATCH }, (_, i) => lastT + i + 1);
      lastT += CV_BATCH;
      onBatch(ts);
    }
    onTick?.();
  }, everyMs);
  return { stop: () => clearInterval(timer) };
}
