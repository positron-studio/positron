// FFT, windows, Welch spectra, a biquad and seeded noise for the Bullfrog analysis.

export const nextPow2 = (n) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));

// In place radix 2 complex FFT; the length must be a power of two.
export function fft(re, im) {
  const n = re.length;
  if (n & (n - 1)) throw new Error(`fft length ${n} is not a power of two`);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(2 * Math.PI * k / len), wi = -Math.sin(2 * Math.PI * k / len);
      for (let i = k; i < n; i += len) {
        const b = i + half, tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[i] - tr; im[b] = im[i] - ti; re[i] += tr; im[i] += ti;
      }
    }
  }
}

export function hann(n) {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
  return w;
}

// 4 term Blackman-Harris: sidelobes under -92 dB, main lobe 4 bins either side.
export function blackmanHarris(n) {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = 2 * Math.PI * i / (n - 1);
    w[i] = 0.35875 - 0.48829 * Math.cos(x) + 0.14128 * Math.cos(2 * x) - 0.01168 * Math.cos(3 * x);
  }
  return w;
}

// Windowed DTFT magnitude at one frequency, scaled so a sine of amplitude A reads A.
export function dtftAmp(x, w, fs, hz) {
  let re = 0, im = 0, sw = 0;
  const d = 2 * Math.PI * hz / fs;
  for (let i = 0; i < w.length; i++) { const v = x[i] * w[i]; re += v * Math.cos(d * i); im -= v * Math.sin(d * i); sw += w[i]; }
  return 2 * Math.hypot(re, im) / sw;
}

// One sided power per bin, summing to the mean square of x (Hann, 50 % overlap).
export function welch(x, fs, nfft = 8192) {
  const w = hann(nfft);
  let sw2 = 0;
  for (const v of w) sw2 += v * v;
  const p = new Float64Array(nfft / 2 + 1), re = new Float64Array(nfft), im = new Float64Array(nfft);
  let segs = 0;
  for (let s = 0; s + nfft <= x.length; s += nfft / 2, segs++) {
    for (let i = 0; i < nfft; i++) { re[i] = x[s + i] * w[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= nfft / 2; k++) p[k] += re[k] * re[k] + im[k] * im[k];
  }
  if (!segs) throw new Error(`signal of ${x.length} samples is shorter than one ${nfft} point segment`);
  for (let k = 0; k <= nfft / 2; k++) p[k] *= ((k === 0 || k === nfft / 2) ? 1 : 2) / (nfft * sw2 * segs);
  return { power: p, df: fs / nfft };
}

// Power in [lo, hi) Hz from a welch() result, edge bins weighted by overlap.
export function bandPower({ power, df }, lo, hi) {
  let sum = 0;
  for (let k = 0; k < power.length; k++) {
    const a = Math.max(lo, (k - 0.5) * df), b = Math.min(hi, (k + 0.5) * df);
    if (b > a) sum += power[k] * (b - a) / df;
  }
  return sum;
}

// RBJ cookbook low pass, run over x.
export function lowpass(x, hz, q, fs) {
  const w = 2 * Math.PI * hz / fs, al = Math.sin(w) / (2 * q), cw = Math.cos(w), a0 = 1 + al;
  const b0 = (1 - cw) / 2 / a0, b1 = (1 - cw) / a0, a1 = -2 * cw / a0, a2 = (1 - al) / a0;
  return biquad(x, [b0, b1, b0], [1, a1, a2]);
}

export function biquad(x, [b0, b1, b2], [, a1, a2]) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

// mulberry32 plus Box-Muller: the same seed gives the same noise on every machine.
export function whiteNoise(n, seed = 1, sd = 0.1) {
  let a = seed >>> 0;
  const uni = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = sd * Math.sqrt(-2 * Math.log(1 - uni())) * Math.cos(2 * Math.PI * uni());
  return x;
}

// Golden section maximum of f on [a, b].
export function goldenMax(f, a, b, tol = 1e-7) {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d);
  while (b - a > tol) {
    if (fc > fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); }
    else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); }
  }
  return (a + b) / 2;
}
