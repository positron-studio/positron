// demo/shell/spectrum.mjs: Web Audio's AnalyserNode.getByteFrequencyData in plain JS, fed Float32 sample blocks, so node
// on the board makes the same bytes the tab's meter does (plans/plan-glow-pi.md section 7 step 2). Blackman window,
// magnitude over N, smoothing once per new block of input, decibels mapped to bytes as the spec says.

/**
 * @param {{ fftSize?: number, smoothingTimeConstant?: number, minDecibels?: number, maxDecibels?: number }} [o]
 *   fftSize a power of two from 32 to 32768, as the AnalyserNode takes
 */
export function createSpectrum({ fftSize = 2048, smoothingTimeConstant = 0.8, minDecibels = -100, maxDecibels = -30 } = {}) {
  if (!(fftSize >= 32 && fftSize <= 32768 && (fftSize & (fftSize - 1)) === 0)) throw new Error(`spectrum: fftSize ${fftSize} is not a power of two from 32 to 32768`);
  const N = fftSize, half = N / 2;
  const ring = new Float32Array(N);
  let at = 0, fresh = false;
  // the window, the spec's Blackman with alpha 0.16
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) { const x = i / N; win[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * x) + 0.08 * Math.cos(4 * Math.PI * x); }
  const cos = new Float64Array(half), sin = new Float64Array(half);
  for (let i = 0; i < half; i++) { cos[i] = Math.cos(-2 * Math.PI * i / N); sin[i] = Math.sin(-2 * Math.PI * i / N); }
  const rev = new Uint32Array(N);
  for (let i = 0, bits = Math.log2(N); i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const re = new Float64Array(N), im = new Float64Array(N);
  const smooth = new Float64Array(half);

  function analyse() {
    if (!fresh) return;
    fresh = false;
    for (let i = 0; i < N; i++) { const j = rev[i]; re[j] = ring[(at + i) % N] * win[i]; im[j] = 0; }
    for (let size = 2; size <= N; size *= 2) {
      const h = size / 2, step = N / size;
      for (let s = 0; s < N; s += size) for (let k = 0; k < h; k++) {
        const c = cos[k * step], sn = sin[k * step], a = s + k, b = a + h;
        const tr = re[b] * c - im[b] * sn, ti = re[b] * sn + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    const k = Math.max(0, Math.min(1, smoothingTimeConstant));
    for (let i = 0; i < half; i++) {
      const mag = Math.hypot(re[i], im[i]) / N;
      const v = k * smooth[i] + (1 - k) * mag;
      smooth[i] = Number.isFinite(v) ? v : 0;
    }
  }

  return {
    fftSize: N,
    frequencyBinCount: half,
    /** Samples in, oldest first; the last fftSize of everything pushed are what the next reading sees. */
    push(block) {
      for (let i = 0; i < block.length; i++) { ring[at] = block[i]; at = (at + 1) % N; }
      if (block.length) fresh = true;
    },
    /** Decibels per bin, as getFloatFrequencyData. */
    getFloatFrequencyData(out) {
      analyse();
      for (let i = 0; i < Math.min(out.length, half); i++) out[i] = 20 * Math.log10(smooth[i]);
    },
    /** Bytes per bin, as getByteFrequencyData: minDecibels is 0, maxDecibels 255, truncated and clamped. */
    getByteFrequencyData(out) {
      analyse();
      const scale = 255 / (maxDecibels - minDecibels);
      for (let i = 0; i < Math.min(out.length, half); i++) {
        const db = 20 * Math.log10(smooth[i]);
        const b = Math.floor(scale * (db - minDecibels));
        out[i] = b < 0 || !Number.isFinite(b) ? 0 : b > 255 ? 255 : b;
      }
    },
  };
}
