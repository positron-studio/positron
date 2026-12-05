// demo/shell/spectro.mjs: a spectrogram scrolling left, newest on the right, low frequencies at the bottom on a log
// scale, in the blues of /seaside/ (whose page draws the same picture inline). One canvas, sized to wherever the view
// puts it: the whole screen behind a slide, a box of its own on the desk and the phone.

const TONE = [[20, 23, 44], [52, 64, 120], [120, 140, 200], [190, 205, 245]];
const GROUND = 'rgb(26 30 56)';
const ink = (v) => {
  const t = Math.min(1, v) * (TONE.length - 1), i = Math.min(TONE.length - 2, Math.floor(t)), k = t - i;
  return TONE[i].map((c, j) => Math.round(c + (TONE[i + 1][j] - c) * k));
};

/** `source()` returns an AnalyserNode, or null while nothing plays; the picture holds still until it returns one.
 *  `tint()` may return { c: [r, g, b], k: 0 to 1 }: the energy of the columns drawn now is coloured towards c by k. */
export function createSpectrogram({ source = () => null, px = 2, className = '', tint = () => null } = {}) {
  const el = document.createElement('canvas');
  if (className) el.className = className;
  el.width = innerWidth; el.height = innerHeight;
  const g = el.getContext('2d', { alpha: false });
  const clear = () => { g.fillStyle = GROUND; g.fillRect(0, 0, el.width, el.height); };
  clear();
  new ResizeObserver(() => {
    const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
    if (!w || !h || (w === el.width && h === el.height)) return;
    el.width = w; el.height = h; clear();
  }).observe(el);
  let bins = null, raf = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    const an = source();
    if (!an) return;
    const W = el.width, H = el.height;
    if (!bins || bins.length !== an.frequencyBinCount) bins = new Uint8Array(an.frequencyBinCount);
    an.getByteFrequencyData(bins);
    g.drawImage(el, px, 0, W - px, H, 0, 0, W - px, H);
    const N = bins.length, t = tint();
    for (let y = 0; y < H; y += 2) {
      const b = Math.min(N - 1, Math.floor(2 * N ** (1 - y / H)));   // log frequency, low at the bottom
      const v = bins[b] / 240;
      let [r, gg, bb] = ink(v);
      if (t?.k > 0) { const m = t.k * Math.min(1, v * 1.4); r = Math.round(r + (t.c[0] - r) * m); gg = Math.round(gg + (t.c[1] - gg) * m); bb = Math.round(bb + (t.c[2] - bb) * m); }
      g.fillStyle = `rgb(${r} ${gg} ${bb})`; g.fillRect(W - px, y, px, 2);
    }
  }
  raf = requestAnimationFrame(frame);
  return { el, clear, destroy: () => cancelAnimationFrame(raf) };
}
