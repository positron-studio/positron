// A Morse (CW) decoder for raw PCM: Goertzel bins across the passband, the bin whose level swings most is the keyed
// tone, a threshold from that bin's own recent levels, and the dot length learnt from the marks (5 to 30 wpm).
// Decisions run 1 s behind the input, so the threshold already knows the first mark of a burst.

const ITU = {
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J',
  '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T',
  '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y', '--..': 'Z',
  '-----': '0', '.----': '1', '..---': '2', '...--': '3', '....-': '4', '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9',
  '.-.-.-': '.', '--..--': ',', '..--..': '?', '-..-.': '/', '-...-': '=', '-....-': '-', '.-.-.': '+', '-.--.': '(', '-.--.-': ')',
};
export const MORSE = Object.fromEntries(Object.entries(ITU).map(([k, v]) => [v, k]));

const UNIT_MIN = 1.2 / 30, UNIT_MAX = 1.2 / 5;
const LN3 = Math.log(3), LN7 = Math.log(7);

/**
 * @param {object} o
 * @param {number} o.rate             samples per second of what `push` receives
 * @param {number} [o.lo] [o.hi]      the tone search range in Hz; a usb voice tuned 1 kHz low puts a keyed carrier at 1000
 * @param {number} [o.keep]           how many decoded characters `text()` keeps
 * @param {(ch:string, text:string)=>void} [o.onChar]
 */
export function createMorse({ rate, lo = 400, hi = 2400, keep = 64, onChar = () => {} }) {
  const B = Math.round(rate * 0.01), dt = B / rate;            // 10 ms blocks
  const freqs = []; for (let f = lo; f <= hi; f += 50) freqs.push(f);
  const coef = freqs.map((f) => 2 * Math.cos(2 * Math.PI * f / rate));
  const win = Float32Array.from({ length: B }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (B - 1)));
  const W = Math.round(6 / dt), D = Math.round(1 / dt), EVERY = Math.round(0.25 / dt);
  const hist = freqs.map(() => new Float32Array(W)), prev = new Float64Array(freqs.length);
  const buf = new Float32Array(B);
  let bn = 0, hn = 0, pick = -1, thr = 0, spread = 0;
  let key = false, run = 0, pend = 0, marks = [], recent = [], unit = 0.1, held = [], text = '', wordOpen = false, unknown = 0;

  // percentile of the filled part of one bin's history
  const pct = (h, n, qs) => { const s = Float32Array.from(h.subarray(0, n)).sort(); return qs.map((q) => s[Math.min(n - 1, Math.floor(q * n))]); };

  function restat() {
    const n = Math.min(hn, W);
    let best = -1, bs = 0, bt = 0;
    for (let k = 0; k < freqs.length; k++) {
      const [p25, p97] = pct(hist[k], n, [0.25, 0.97]);
      if (p97 - p25 > bs) { bs = p97 - p25; best = k; bt = p25 + 0.5 * (p97 - p25); }
      if (k === pick) { spread = p97 - p25; thr = p25 + 0.5 * spread; }
    }
    // a keyed tone swings 15 dB or more over its own noise; switch bins only for a clearly better one
    if (pick < 0 || bs > spread + 3) { if (best !== pick) { pick = best; key = false; run = 0; pend = 0; marks = []; } spread = bs; thr = bt; }
  }

  // the unit that best explains the recent marks (1 or 3 units) and gaps (1, 3 or 7), nudged toward the last one;
  // the gaps are what tell a run of dashes from a run of slow dots
  function learn(d, mark) {
    recent.push([d, mark]); if (recent.length > 40) recent.shift();
    let best = unit, be = Infinity;
    for (let u = UNIT_MIN; u <= UNIT_MAX; u *= 1.02) {
      let e = 0.05 * Math.log(u / unit) ** 2;
      for (const [x, m] of recent) {
        const r = Math.log(x / u);
        e += Math.min(0.5, (m ? [0, LN3] : [0, LN3, LN7]).reduce((a, k) => Math.min(a, (r - k) ** 2), Infinity));
      }
      if (e < be) { be = e; best = u; }
    }
    unit = best;
  }

  function emit(ch) {
    text = (text + ch).slice(-keep);
    onChar(ch, text);
  }

  function flush() {
    const code = marks.map((m) => (m < 2 * unit ? '.' : '-')).join('');
    marks = [];
    const ch = ITU[code];
    if (!ch) unknown++;
    emit(ch || '*');
    wordOpen = true;
  }

  // a gap decides a letter or a word once the unit is known
  function gapped(gap) {
    if (marks.length && gap > 2 * unit) flush();
    if (wordOpen && !marks.length && gap > 5 * unit) { emit(' '); wordOpen = false; }
  }

  // a dot and its gap fit 7 wpm as well as a dash at 20, so nothing is spelled until both lengths have been seen;
  // what came before is then replayed with the unit learnt
  function sure() {
    const ms = recent.filter(([, m]) => m).map(([x]) => x);
    if (!(ms.some((x) => x < 2 * unit) && ms.some((x) => x >= 2 * unit)) && held.filter(([, m]) => m).length < 12) return false;
    for (const [x, m] of held) if (m) marks.push(x); else gapped(x);
    held = null;
    return true;
  }

  function step(raw) {
    if (raw === key) { run += 1 + pend; pend = 0; }
    else if (++pend >= 2) {
      const len = run * dt;
      if (key) { if (len >= 0.02) { learn(len, true); if (held) held.push([len, true]); else marks.push(len); } }
      else if (len < 2.4 && recent.length) learn(len, false);
      if (!key && held && held.length) held.push([len, false]);
      key = raw; run = pend; pend = 0;
    }
    if (held && !sure()) return;
    if (!key) gapped((run + pend) * dt);
  }

  function block() {
    for (let k = 0; k < freqs.length; k++) {
      let s1 = 0, s2 = 0; const c = coef[k];
      for (let i = 0; i < B; i++) { const s0 = buf[i] * win[i] + c * s1 - s2; s2 = s1; s1 = s0; }
      const p = s1 * s1 + s2 * s2 - c * s1 * s2;
      hist[k][hn % W] = 10 * Math.log10((p + prev[k]) / 2 + 1e-12);
      prev[k] = p;
    }
    hn++;
    if (hn >= D && hn % EVERY === 0) restat();
    if (hn > D && pick >= 0) step(spread >= 12 && hist[pick][(hn - 1 - D) % W] > thr);
  }

  return {
    /** @param {Float32Array|number[]} x */
    push(x) { for (let i = 0; i < x.length; i++) { buf[bn++] = x[i]; if (bn === B) { bn = 0; block(); } } },
    text: () => text,
    wpm: () => Math.round(1.2 / unit),
    hz: () => (pick >= 0 ? freqs[pick] : 0),
    keyed: () => spread >= 12,
    unknown: () => unknown,
  };
}
