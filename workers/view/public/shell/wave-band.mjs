// demo/shell/wave-band.mjs: a scope drawn to whatever box holds it, for a page's wave band (page data's ground with
// slide: 'band'). `source()` returns the AnalyserNode to read, or null while nothing sounds: then it is a dim centre
// line, never an invented wave. The trace is scaled to its window's own peak (at most 50x), so a quiet sustain still
// shows its shape; triggered on a rising zero crossing so a held note stands still.

export function createWaveBand({ source = () => null, window: WINDOW = 512, colour = '--hi' } = {}) {
  const el = document.createElement('canvas');
  el.className = 'pos-wave-band';
  let buf = null, raf = 0, last = null;
  const ink = () => getComputedStyle(document.documentElement).getPropertyValue(colour).trim() || '#ffd400';
  function frame() {
    raf = requestAnimationFrame(frame);
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const g = el.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.lineWidth = 2 * dpr; g.lineJoin = 'round';
    g.beginPath();
    const an = source();
    if (an) {
      if (!buf || buf.length !== an.fftSize) buf = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(buf);
      let i0 = 0;
      for (let i = 1; i < buf.length - WINDOW; i++) if (buf[i - 1] < 0 && buf[i] >= 0) { i0 = i; break; }
      let peak = 0.02;
      for (let i = 0; i < WINDOW; i++) peak = Math.max(peak, Math.abs(buf[i0 + i]));
      for (let i = 0; i < WINDOW; i++) {
        const x = (i / (WINDOW - 1)) * w, y = h / 2 - (buf[i0 + i] / peak) * h * 0.42;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.strokeStyle = ink();
      last = peak;
    } else { g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.strokeStyle = 'rgba(255,255,255,.18)'; last = null; }
    g.stroke();
  }
  raf = requestAnimationFrame(frame);
  return { el, peak: () => last, destroy: () => cancelAnimationFrame(raf) };
}
