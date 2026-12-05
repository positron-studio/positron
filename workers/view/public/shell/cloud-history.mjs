// demo/shell/cloud-history.mjs: the recent spectrum as rows of energy for the cloud pass, newest row at `head - 1`.
// Log frequency across (low on the left), 0 to 1 per cell, eased so a cell rises fast and falls slowly. Plain JS, no
// DOM: the page fills it from an AnalyserNode, the Pi from its own analysis.

/** @param {{ cols?: number, rows?: number, lo?: number, hi?: number }} [o] lo and hi: the share of the bins drawn */
export function createCloudHistory({ cols = 160, rows = 72, lo = 0.003, hi = 0.1 } = {}) {
  const data = new Float32Array(cols * rows), last = new Float32Array(cols);
  let head = 0;
  return {
    cols, rows, data, get head() { return head; },
    /** One row from byte bins (getByteFrequencyData, 0 to 255). */
    push(bins) {
      const N = bins.length, row = head * cols;
      for (let c = 0; c < cols; c++) {
        const b = Math.min(N - 1, Math.floor(N * lo * (hi / lo) ** (c / (cols - 1))));
        const v = Math.min(1, Math.max(0, (bins[b] - 40) / 200));
        last[c] = v > last[c] ? v : last[c] * 0.86 + v * 0.14;
        data[row + c] = last[c];
      }
      head = (head + 1) % rows;
    },
    /** The mean energy of the newest row, 0 to 1. */
    level() { const r = ((head - 1 + rows) % rows) * cols; let s = 0; for (let c = 0; c < cols; c++) s += data[r + c]; return s / cols; },
  };
}
