// demo/shell/video-fault.mjs: a failing analogue video line between a picture and whatever reads it, on a luminance
// buffer (0 to 255, w by h). Not snow: noise is band-limited along each scan line, tearing shifts whole lines along
// themselves and hooks back, a lost horizontal hold shears the picture into bands with the line's blanking as a
// drifting diagonal black stripe, a lost vertical hold rolls the frame through its black blanking bar, and tape
// dropouts are short white streaks. Whoever reads the output sees what the tube shows.

/**
 * @param o.w, o.h   the buffer's size
 * @param o.scan     'rows' (a line is a row, the frame runs top to bottom) or 'columns' (a monitor on its side:
 *                   a line is a column, the frame runs left to right)
 * @param o.random   a 0..1 source, Math.random by default (pass a seeded one for repeatable checks)
 * @returns { set({ noise, tear, hold, roll }), get(), apply(src, dst, nowMs), idle(), state() }
 *   state(): { tear: the current tear's shift as a share of a line, -0.5 to 0.5; hz: the frame rate the slipping hold
 *   runs at, 50 when held }, for whatever wants the fault to leak into sound
 */
export function createVideoFault({ w, h, scan = 'rows', random = Math.random } = {}) {
  const across = scan === 'columns';
  const LINES = across ? w : h, LEN = across ? h : w;          // lines per frame, samples per line
  const at = across ? (line, k) => k * w + line : (line, k) => line * w + k;
  const BLANK = Math.round(LINES * 0.08);                      // the vertical blanking interval, in lines
  const HBLANK = Math.round(LEN * 0.19);                       // the line's own blanking, 12 of 64 us
  const p = { noise: 0, tear: 0, hold: 0, roll: 0 };
  const shift = new Float32Array(LINES);
  let rollPos = 0, holdPos = 0, lastT = 0, tearAt = -1, tearOff = 0;

  const set = (o) => { for (const k of Object.keys(p)) if (Number.isFinite(o?.[k])) p[k] = Math.min(1, Math.max(0, o[k])); };
  const idle = () => !p.noise && !p.tear && !p.hold && !p.roll;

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
    // Tearing: a line now and then loses horizontal sync; the lines after it hook back over about 24 lines.
    if (p.tear && random() < p.tear * 0.25) { tearAt = Math.floor(random() * LINES); tearOff = (random() * 2 - 1) * LEN * 0.5 * p.tear; }
    tearOff *= 0.93;
    for (let l = 0; l < LINES; l++) {
      shift[l] = (random() - 0.5) * 10 * p.tear + (tearAt >= 0 && l >= tearAt ? tearOff * Math.exp(-(l - tearAt) / 24) : 0);
    }
    // A dropout: one line, a short white streak.
    const drop = p.noise && random() < p.noise * 0.3 ? { l: Math.floor(random() * LINES), k: Math.floor(random() * LEN), n: 6 + Math.floor(random() * 30) } : null;
    // long streaks and a bias per line, so a reader that averages a few samples still sees them
    const amp = 260 * p.noise;
    for (let l = 0; l < LINES; l++) {
      const s = Math.floor(l + rollPos) % period;            // which source line this screen line shows
      const blank = s >= LINES, off = shift[l], bias = (random() - 0.5) * 90 * p.noise;
      let n = 0;
      for (let k = 0; k < LEN; k++) {
        // one-pole low-pass along the line: the noise of a band-limited signal, streaks rather than dots
        n = 0.85 * n + 0.15 * (random() * 2 - 1);
        let kk = Math.round(k + off), v;
        if (p.hold) { kk = (((kk - holdPos - l * slope) % lineP) + lineP) % lineP; v = blank || kk >= LEN ? 0 : src[at(s, Math.floor(kk))]; }
        else v = blank || kk < 0 || kk >= LEN ? 0 : src[at(s, kk)];
        v += n * amp * 2.4 + bias;
        if (drop && drop.l === l && k >= drop.k && k < drop.k + drop.n) v = 245;
        dst[at(l, k)] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    return dst;
  }
  const state = () => ({ tear: tearOff / LEN, hz: 50 + p.roll * 2 });
  return { set, get: () => ({ ...p }), apply, idle, state };
}
