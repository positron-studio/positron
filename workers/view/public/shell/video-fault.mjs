// demo/shell/video-fault.mjs: a failing analogue video line between a picture and whatever reads it, on a luminance
// buffer (0 to 255, w by h). Not snow: noise is band-limited along each scan line, tearing shifts whole lines along
// themselves and hooks back, a lost horizontal hold shears the picture into bands with the line's blanking as a
// drifting diagonal black stripe, a lost vertical hold rolls the frame through its black blanking bar, and tape
// dropouts are short white streaks. Then three faults of the whole picture: an echo some lines later (a video delay
// line), hum bars (a ground loop's dark band rolling slowly through the frame), tape flutter (the frame jitters and
// the lines waver with an unsteady transport), the gain control hunting (the picture darkens and brightens), and lost
// frames that go black. Whoever reads the
// output sees what the tube shows.

/**
 * @param o.w, o.h   the buffer's size
 * @param o.scan     'rows' (a line is a row, the frame runs top to bottom) or 'columns' (a monitor on its side:
 *                   a line is a column, the frame runs left to right)
 * @param o.random   a 0..1 source, Math.random by default; two faults given the same seeded source, the same settings and the
 *                   same `now` on same-sized buffers move together
 * @param o.ink      'dark' (a picture where dark is the subject: an echo darkens) or 'light' (a mask where light is the
 *                   subject, black the empty field: an echo lightens, blanking and dark bands hide it)
 * @returns { set({ noise, tear, rate, hold, roll, echo, reps, hum, beat, flutter, pump, drop }), get(), apply(src, dst, nowMs), idle(), state() }
 *   tear: how far a tear throws the lines, up to 0.6 of a line; rate: how often, 0.2 to 4 a second
 *   hum: the bars' contrast and bend; beat: their speed, the slip between mains and field, 0.1 to 10 a second
 *   echo: how far the copy lands, up to 48 lines; reps: 1 to 6 copies, each one echo further and fainter
 *   state(): { tear: the current tear's shift as a share of a line, -0.5 to 0.5; roll: where the roll is, 0 to 1; hz: the frame rate the slipping hold
 *   runs at, 50 when held }, for whatever wants the fault to leak into sound
 */
export function createVideoFault({ w, h, scan = 'rows', random = Math.random, ink = 'dark' } = {}) {
  const across = scan === 'columns';
  const LINES = across ? w : h, LEN = across ? h : w;          // lines per frame, samples per line
  const at = across ? (line, k) => k * w + line : (line, k) => line * w + k;
  const BLANK = Math.round(LINES * 0.08);                      // the vertical blanking interval, in lines
  const HBLANK = Math.round(LEN * 0.19);                       // the line's own blanking, 12 of 64 us
  const p = { noise: 0, tear: 0, rate: 0, hold: 0, roll: 0, echo: 0, reps: 0, hum: 0, beat: 0, flutter: 0, pump: 0, drop: 0 };
  const shift = new Float32Array(LINES);
  let rollPos = 0, holdPos = 0, lastT = 0, tearAt = -1, tearOff = 0, pumpPh = 0, humPh = 0, walk = 0, blackUntil = -Infinity, copy = null;

  const set = (o) => { for (const k of Object.keys(p)) if (Number.isFinite(o?.[k])) p[k] = Math.min(1, Math.max(0, o[k])); };
  const idle = () => Object.entries(p).every(([k, v]) => !v || k === 'reps' || k === 'rate' || k === 'beat');

  function apply(src, dst, now = performance.now()) {
    if (idle() && !rollPos) { dst.set(src); lastT = now; return dst; }
    const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
    lastT = now;
    // Roll: up to two frames a second at full.
    const period = LINES + BLANK;
    rollPos = p.roll ? (rollPos + p.roll * 2 * period * dt) % period : 0;
    // Horizontal hold: each line starts a little later than the last, up to three bands across the frame, the bands
    // drifting at up to a line's length a second.
    const lineP = LEN + HBLANK, slope = p.hold * 3 * lineP / LINES;
    holdPos = p.hold ? (holdPos + p.hold * lineP * dt) % lineP : 0;
    // Tearing: at `rate` a line loses horizontal sync and the lines after it are thrown along themselves, hooking back
    // over about 24 lines; the throw dies away over about 0.35 s.
    if (p.tear && random() < (0.2 + 3.8 * p.rate) * dt) {
      tearAt = Math.floor(random() * LINES); tearOff = (random() < 0.5 ? -1 : 1) * (0.4 + 0.6 * random()) * LEN * 0.6 * p.tear;
    }
    tearOff *= Math.exp(-dt / 0.35);
    // Flutter: the transport's speed wavers (about 5.5 and 13 Hz plus a slow walk), so the frame jitters by up to 8 lines
    // and the lines waver along themselves in a wave down the frame.
    const ts = now / 1000;
    if (p.hum) humPh = (humPh + dt * (0.1 + 9.9 * p.beat * p.beat) * 2 * Math.PI) % (2 * Math.PI);
    walk = walk * 0.98 + (random() - 0.5) * 0.4;
    const jitter = p.flutter ? p.flutter * 5 * (Math.sin(2 * Math.PI * 5.5 * ts) + 0.5 * Math.sin(2 * Math.PI * 13 * ts + 1) + walk) : 0;
    for (let l = 0; l < LINES; l++) {
      shift[l] = (random() - 0.5) * 2 * p.tear + (tearAt >= 0 && l >= tearAt ? tearOff * Math.exp(-(l - tearAt) / 24) : 0)
        + (p.flutter ? p.flutter * LEN * 0.04 * Math.sin(2 * Math.PI * (2 * l / LINES + 3 * ts)) : 0)
        + (p.hum ? p.hum * LEN * 0.05 * Math.cos(4 * Math.PI * l / LINES + humPh) : 0);
    }
    // A dropout: one line, a short white streak.
    const streak = p.noise && random() < p.noise * 0.3 ? { l: Math.floor(random() * LINES), k: Math.floor(random() * LEN), n: 6 + Math.floor(random() * 30) } : null;
    // long streaks and a bias per line, so a reader that averages a few samples still sees them
    const amp = 260 * p.noise;
    for (let l = 0; l < LINES; l++) {
      const s = ((Math.floor(l + rollPos + jitter) % period) + period) % period;   // which source line this screen line shows
      const blank = s >= LINES, off = shift[l], bias = (random() - 0.5) * 90 * p.noise;
      let n = 0;
      for (let k = 0; k < LEN; k++) {
        // one-pole low-pass along the line: the noise of a band-limited signal, streaks rather than dots
        n = 0.85 * n + 0.15 * (random() * 2 - 1);
        let kk = Math.round(k + off), v;
        if (p.hold) { kk = (((kk - holdPos - l * slope) % lineP) + lineP) % lineP; v = blank || kk >= LEN ? 0 : src[at(s, Math.floor(kk))]; }
        else v = blank || kk < 0 || kk >= LEN ? 0 : src[at(s, kk)];
        v += n * amp * 2.4 + bias;
        if (streak && streak.l === l && k >= streak.k && k < streak.k + streak.n) v = 245;
        dst[at(l, k)] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    // Echo: the picture again, up to 48 lines later, 1 to 6 times, each copy 0.9 of the one before, darkening what it
    // falls on; on a monitor on its side that is further along a line read across the lines.
    const lag = Math.round(p.echo * 48), reps = 1 + Math.round(p.reps * 5);
    if (lag) {
      if (!copy || copy.length !== dst.length) copy = new Float32Array(dst.length);
      copy.set(dst);
      for (let r = 1, amt = 0.85; r <= reps && r * lag < LINES; r++, amt *= 0.9) {
        for (let l = r * lag; l < LINES; l++) for (let k = 0; k < LEN; k++) {
          const i = at(l, k), c = copy[at(l - r * lag, k)];
          if (ink === 'light') { const g = amt * c; if (g > dst[i]) dst[i] = g; }
          else { const g = 255 - amt * (255 - c); if (g < dst[i]) dst[i] = g; }
        }
      }
    }
    // Hum bars: 100 Hz ripple, so two bars a frame, each a light band and a dark one (the ripple swings the level both
    // ways), rolling at the beat between mains and field; the bend above pushes the lines along where they are.
    if (p.hum) {
      for (let l = 0; l < LINES; l++) {
        const g = 1 + p.hum * 0.9 * Math.sin(4 * Math.PI * l / LINES + humPh);
        for (let k = 0; k < LEN; k++) { const i = at(l, k), v = dst[i] * g + p.hum * 40 * (g - 1); dst[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
      }
    }
    // Pump: the gain control hunting, about 0.65 Hz with a wander, taking up to 75 % of the light away at the bottom.
    if (p.pump) {
      pumpPh += dt * (0.65 + 0.2 * (random() - 0.5)) * 2 * Math.PI;
      const g = 1 - p.pump * 0.75 * (0.5 + 0.5 * Math.sin(pumpPh));
      for (let i = 0; i < dst.length; i++) dst[i] *= g;
    }
    // Drop: a lost frame is black for 200 to 350 ms, up to about twice a second at full.
    if (p.drop && now >= blackUntil && random() < p.drop * 2 * dt) blackUntil = now + 200 + random() * 150;
    if (now < blackUntil) dst.fill(0);
    return dst;
  }
  const state = (now = performance.now()) => ({ tear: tearOff / LEN, roll: rollPos / (LINES + BLANK), hz: 50 + p.roll * 2, black: now < blackUntil });
  return { set, get: () => ({ ...p }), apply, idle, state };
}
