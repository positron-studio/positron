// demo/shell/bay-damage.mjs: a broken link drawn broken on a bay picture. A wire whose `read(key)` answers damage
// has its own path and traffic hidden and a damaged copy drawn over it; a wire with none is never touched.
// One rAF loop, stopped when nothing is damaged or the page is hidden; reduced motion draws the damage still.
// why: lessons/kit-bay-damage.md#header

const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

/** The fields a damage answer may carry. Fractions are 0..1, `delayMs` is ms, `freeze` is a flag, `lost` and
 *  `flipped` are running totals whose rise flashes a gap or throws sparks. */
export const DAMAGE_FIELDS = ['drop', 'delayMs', 'flip', 'freeze', 'hold', 'roll', 'dropout', 'miss', 'double', 'wobble', 'stick'];

const STEP = 4;                     // px between samples along a wire
const TAPER = 12;                   // px at each end where sideways motion fades out, so the wire stays on its ports
const SAG_PX = 30;                  // the sag at the longest delay
const SAG_MS = 2000;                // the delay that sags the most
const HOLD_PX = 3, HOLD_CHUNK = 10, HOLD_MS = 90;
const ROLL_PX = 5, ROLL_LAMBDA = 56, ROLL_MS = 2600;
const DASH_ON = 9, GAP_MIN = 2, GAP_MAX = 16;
const MARK = { len: 4, every: 26, n: 12, pxPerSec: 36, width: 3 };
const SPARK = { ms: 280, alive: 24, perFrame: 2, owed: 16, rate: 24 };
const FLASH = { ms: 450, alive: 3, every: 140 };
const KINK = { len: 12, off: 4, ms: 1400 };
const CUT = { freeze: 6, fray: 9, droop: 5, reach: 18 };
// The far end of the drift. Not --bad, which sits beside the video medium's own colour. why: lessons/kit-bay-damage.md#colour
export const DAMAGE_RED = '#f2453a';

const hash = (a, b = 0) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/** A page's answer made whole, or null when it says nothing is wrong. */
export function damageOf(raw) {
  if (!raw) return null;
  const dm = { delayMs: Math.max(0, Number(raw.delayMs) || 0), freeze: !!raw.freeze };
  for (const k of DAMAGE_FIELDS) if (k !== 'delayMs' && k !== 'freeze') dm[k] = clamp01(raw[k]);
  dm.lost = raw.lost == null ? null : Number(raw.lost) || 0;
  dm.flipped = raw.flipped == null ? null : Number(raw.flipped) || 0;
  const any = dm.freeze || dm.delayMs > 0 || DAMAGE_FIELDS.some((k) => k !== 'delayMs' && k !== 'freeze' && dm[k] > 0);
  return any ? dm : null;
}

/** 0 healthy to 1 fully broken, from every fault at once. */
export function severity(dm) {
  if (!dm) return 0;
  if (dm.drop >= 1 || dm.freeze) return 1;
  const parts = [dm.drop, Math.min(1, dm.delayMs / SAG_MS) * 0.8, Math.min(1, dm.flip * 4) * 0.7, dm.hold * 0.6,
    dm.roll * 0.6, dm.dropout * 0.6, dm.miss, dm.double * 0.7, Math.min(1, dm.wobble / 0.45) * 0.5, dm.stick * 0.6];
  return 1 - parts.reduce((a, c) => a * (1 - c), 1);
}

const rgb = (hex) => { const h = String(hex).trim().replace('#', ''); const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0); };
const mix = (a, b, u) => { const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * u).toString(16).padStart(2, '0')).join(''); };
/** The medium colour drifting to amber, then red, as `sev` rises. */
export function damageColour(base, sev, { warn = '#e0b060', bad = DAMAGE_RED } = {}) {
  return sev <= 0.5 ? mix(base, warn, sev * 2) : mix(warn, bad, (sev - 0.5) * 2);
}

/**
 * @param {object} o
 * @param {object} o.view     a createBayView, read for its `wires` (key -> path)
 * @param {Function} o.read   `(key) => damage | null` for one wire, see DAMAGE_FIELDS
 * @param {Function} [o.parts]  `(key) => elements` another layer drew on that wire, hidden with it
 * @param {Function} [o.moving] `(key) => boolean`, whether flow marks move on it now
 * @param {object} o.colours  medium -> hex, the wire's own colour
 */
export function createBayDamage({ view, read, parts = () => [], moving = () => true, colours = {} }) {
  const css = getComputedStyle(document.documentElement);
  const tok = (name, fb) => css.getPropertyValue(name).trim() || fb;
  const C = { warn: tok('--warn', '#e0b060'), bad: DAMAGE_RED, grey: tok('--dim2', '#6a7280'), fg: tok('--fg', '#e6e6e6') };
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const still = () => !!mq?.matches;
  const state = new Map();          // key -> one damaged wire
  let raf = 0;

  function sample(path) {
    let L = 0;
    try { L = path.getTotalLength(); } catch { /* not laid out */ }
    const n = Math.max(8, Math.min(240, Math.ceil(L / STEP)));
    const pts = [];
    for (let i = 0; i <= n; i++) { const p = path.getPointAtLength((L * i) / n); pts.push({ x: p.x, y: p.y, s: (L * i) / n }); }
    for (let i = 0; i <= n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1;
      pts[i].tx = dx / m; pts[i].ty = dy / m; pts[i].nx = -dy / m; pts[i].ny = dx / m;
    }
    return { L, pts };
  }

  function setup(key, path, w) {
    w ??= { key, lost: null, flipped: null, owedSparks: 0, owedLost: 0, lastFlash: -1e9, sparkAcc: 0, info: null };
    w.g?.remove();
    w.path = path;
    const m = /md-(\w+)/.exec(path.getAttribute('class') || '');
    w.base = colours[m?.[1]] || C.fg;
    Object.assign(w, sample(path));
    w.g = make('g', { class: 'lv-dmg', 'pointer-events': 'none' });
    const line = (extra = {}) => make('path', { fill: 'none', 'stroke-linejoin': 'round', ...extra });
    w.wire = line({ 'stroke-width': 2 });
    w.fray = line({ 'stroke-width': 1.5, 'stroke-linecap': 'round' });
    w.kinks = line({ 'stroke-width': 1.5 });
    w.marks = line({ 'stroke-width': MARK.width, 'stroke-linecap': 'butt' });
    w.bead = make('circle', { r: 3, display: 'none' });
    w.sparks = Array.from({ length: SPARK.alive }, () => ({ e: make('circle', { r: 1.6, display: 'none' }), t0: 0, live: false }));
    w.flashes = Array.from({ length: FLASH.alive }, () => ({ e: make('circle', { display: 'none' }), t0: 0, live: false }));
    w.g.append(w.wire, w.fray, w.kinks, w.marks, w.bead, ...w.sparks.map((p) => p.e), ...w.flashes.map((p) => p.e));
    path.after(w.g);
    w.marksKey = '';
    state.set(key, w);
    return w;
  }

  function clear(key, w) {
    w.g?.remove();
    if (w.path) w.path.style.visibility = '';
    for (const e of parts(key)) if (e) e.style.visibility = '';
    state.delete(key);
  }

  /** The point at arc length `s` on the drawn (displaced) wire. */
  const at = (w, P, s) => { const i = Math.max(0, Math.min(P.length - 1, Math.round((s / (w.L || 1)) * (P.length - 1)))); return P[i]; };
  const pathOf = (runs) => runs.filter((r) => r.length > 1).map((r) => 'M' + r.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L')).join(' ');

  function marksPattern(dm) {
    const segs = [];
    for (let j = 0; j < MARK.n; j++) {
      const P = MARK.every * (1 + dm.wobble / 0.45 * 0.8 * (hash(j, 3) * 2 - 1));
      if (dm.miss > 0 && hash(j, 1) < dm.miss) { if (segs.length) segs[segs.length - 1] += P; else segs.push(0, P); continue; }
      if (dm.double > 0 && hash(j, 2) < dm.double) segs.push(MARK.len, 3, MARK.len, Math.max(2, P - 2 * MARK.len - 3));
      else segs.push(MARK.len, Math.max(2, P - MARK.len));
    }
    return segs.map((v) => v.toFixed(1)).join(' ');
  }

  function paint(key, w, dm, t) {
    const motion = !still() && !dm.freeze;
    const T = motion ? t : 0;
    const frayed = dm.drop >= 1, cut = frayed || dm.freeze;
    const sev = severity(dm);
    const colour = dm.freeze ? C.grey : damageColour(w.base, sev, C);
    const sag = Math.min(SAG_PX, 0.4 * w.L) * Math.pow(Math.min(1, dm.delayMs / SAG_MS), 0.7);
    const half = w.L / 2, gapHalf = frayed ? CUT.fray : CUT.freeze;
    const runs = [[]];
    let maxSag = 0;
    for (const p of w.pts) {
      const u = w.L ? p.s / w.L : 0;
      const env = Math.min(1, p.s / TAPER, (w.L - p.s) / TAPER);
      let o = 0, dy = sag * Math.sin(Math.PI * u);
      if (dm.hold > 0) {
        const c = Math.floor(p.s / HOLD_CHUNK), k = T / HOLD_MS, k0 = Math.floor(k), f = k - k0;
        const a = hash(c, k0) * 2 - 1, b = hash(c, k0 + 1) * 2 - 1;
        o += dm.hold * HOLD_PX * (a + (b - a) * f);
      }
      if (dm.roll > 0) o += dm.roll * ROLL_PX * Math.sin(2 * Math.PI * (p.s / ROLL_LAMBDA - T / ROLL_MS));
      if (cut) {
        const dist = Math.abs(p.s - half) - gapHalf;
        if (dist < 0) { if (runs.at(-1).length) runs.push([]); continue; }
        if (dist < CUT.reach) dy += CUT.droop * (1 - dist / CUT.reach) ** 2;
      }
      const q = { x: p.x + p.nx * o * env, y: p.y + p.ny * o * env + dy, s: p.s, tx: p.tx, ty: p.ty, nx: p.nx, ny: p.ny };
      maxSag = Math.max(maxSag, q.y - p.y);
      runs.at(-1).push(q);
    }
    const all = runs.flat();
    const d = pathOf(runs);
    w.wire.setAttribute('d', d);
    w.wire.setAttribute('stroke', colour);
    w.wire.style.opacity = dm.freeze ? 0.7 : (0.55 + 0.4 * sev).toFixed(3);
    const gap = dm.drop > 0 && !frayed ? GAP_MIN + (GAP_MAX - GAP_MIN) * dm.drop : 0;
    if (gap) w.wire.setAttribute('stroke-dasharray', `${DASH_ON} ${gap.toFixed(1)}`); else w.wire.removeAttribute('stroke-dasharray');

    // Frayed: three short strands splayed out of each loose end.
    if (frayed && runs.length > 1) {
      const ends = [[runs[0].at(-1), 1], [runs.at(-1)[0], -1]];
      const strands = [];
      for (const [p, dir] of ends) for (const a of [-0.55, 0, 0.55]) {
        const c = Math.cos(a), s = Math.sin(a), tx = p.tx * dir, ty = p.ty * dir;
        strands.push(`M${p.x.toFixed(1)},${p.y.toFixed(1)} L${(p.x + 5 * (tx * c - ty * s)).toFixed(1)},${(p.y + 5 * (tx * s + ty * c)).toFixed(1)}`);
      }
      w.fray.setAttribute('d', strands.join(' ')); w.fray.setAttribute('stroke', colour); w.fray.removeAttribute('display');
    } else w.fray.setAttribute('display', 'none');

    // Dropout: short stretches drawn twice, a little to one side, hopping to new places now and then.
    const nk = cut ? 0 : Math.ceil(dm.dropout * 3);
    if (nk) {
      const epoch = Math.floor(T / KINK.ms), ks = [];
      for (let j = 0; j < nk; j++) {
        const s0 = w.L * (0.15 + 0.7 * hash(j + 11, epoch + j * 7)), a = at(w, all, s0), b = at(w, all, s0 + KINK.len);
        ks.push(`M${a.x.toFixed(1)},${a.y.toFixed(1)} L${(a.x + a.nx * KINK.off).toFixed(1)},${(a.y + a.ny * KINK.off).toFixed(1)} L${(b.x + b.nx * KINK.off).toFixed(1)},${(b.y + b.ny * KINK.off).toFixed(1)} L${b.x.toFixed(1)},${b.y.toFixed(1)}`);
      }
      w.kinks.setAttribute('d', ks.join(' ')); w.kinks.setAttribute('stroke', colour); w.kinks.removeAttribute('display');
    } else w.kinks.setAttribute('display', 'none');

    // Flow marks: slower with delay, some missing with miss, in pairs with double, uneven with wobble.
    const flows = !cut && moving(key);
    const pattern = marksPattern(dm);
    if (flows) {
      if (pattern !== w.marksKey) { w.marks.setAttribute('stroke-dasharray', pattern); w.marksKey = pattern; }
      const total = pattern.split(' ').reduce((a, v) => a + Number(v), 0) || 1;
      const v = MARK.pxPerSec / (1 + dm.delayMs / 300);
      w.marks.setAttribute('d', d);
      w.marks.setAttribute('stroke', colour);
      w.marks.style.strokeDashoffset = (-((v * T) / 1000) % total).toFixed(1);
      w.marks.removeAttribute('display');
      w.speed = v;
    } else { w.marks.setAttribute('display', 'none'); w.speed = 0; }

    // Stick: a bead held at the far end.
    if (dm.stick > 0 && !cut) {
      const p = at(w, all, w.L - 6);
      w.bead.setAttribute('cx', p.x.toFixed(1)); w.bead.setAttribute('cy', p.y.toFixed(1));
      w.bead.setAttribute('r', (2.5 + 1.5 * dm.stick).toFixed(2)); w.bead.setAttribute('fill', C.warn);
      w.bead.style.opacity = motion ? (0.8 + 0.2 * Math.sin(T / 700)).toFixed(3) : '1';
      w.bead.removeAttribute('display');
    } else w.bead.setAttribute('display', 'none');

    // Flip: specks along the wire, one per flipped bit counted (capped), or at a rate when nothing is counted.
    const rise = (name) => { const v = dm[name]; if (v == null) return 0; const was = w[name]; w[name] = v; return was == null || v < was ? 0 : v - was; };
    const flips = rise('flipped'), losses = rise('lost');
    if (!motion) {
      const n = cut ? 0 : Math.round(dm.flip * 12);
      w.sparks.forEach((p, i) => {
        if (i >= n) { p.live = false; p.e.setAttribute('display', 'none'); return; }
        const q = at(w, all, w.L * (0.1 + 0.8 * hash(i, 5))), o = (hash(i, 6) * 2 - 1) * 3;
        p.live = true; p.e.setAttribute('cx', (q.x + q.nx * o).toFixed(1)); p.e.setAttribute('cy', (q.y + q.ny * o).toFixed(1));
        p.e.setAttribute('fill', C.fg); p.e.style.opacity = '0.9'; p.e.removeAttribute('display');
      });
    } else {
      if (dm.flip > 0 && !cut) {
        if (dm.flipped != null) w.owedSparks = Math.min(SPARK.owed, w.owedSparks + flips);
        else { w.sparkAcc += (dm.flip * SPARK.rate * Math.min(100, t - (w.lastT ?? t))) / 1000; const k = Math.floor(w.sparkAcc); w.sparkAcc -= k; w.owedSparks = Math.min(SPARK.owed, w.owedSparks + k); }
      } else w.owedSparks = 0;
      for (let k = 0; k < SPARK.perFrame && w.owedSparks > 0; k++) {
        const free = w.sparks.find((p) => !p.live);
        if (!free) break;
        w.owedSparks--;
        const s = w.L * (0.08 + 0.84 * Math.random()), q = at(w, all, s), o = (Math.random() * 2 - 1) * 3;
        free.live = true; free.t0 = t; free.x = q.x + q.nx * o; free.y = q.y + q.ny * o;
        free.e.setAttribute('fill', C.fg); free.e.removeAttribute('display');
      }
      for (const p of w.sparks) {
        if (!p.live) continue;
        const u = (t - p.t0) / SPARK.ms;
        if (u >= 1) { p.live = false; p.e.setAttribute('display', 'none'); continue; }
        p.e.setAttribute('cx', p.x.toFixed(1)); p.e.setAttribute('cy', p.y.toFixed(1));
        p.e.style.opacity = (1 - u).toFixed(3);
      }
    }
    // Drop: a gap flashes when a frame was really lost.
    if (motion && gap) {
      w.owedLost = Math.min(FLASH.alive, w.owedLost + losses);
      if (w.owedLost > 0 && t - w.lastFlash > FLASH.every) {
        const free = w.flashes.find((p) => !p.live);
        if (free) {
          w.owedLost--; w.lastFlash = t;
          const per = DASH_ON + gap, nGaps = Math.floor(w.L / per);
          const g = Math.max(1, Math.min(nGaps - 1, 1 + Math.floor(Math.random() * Math.max(1, nGaps - 2))));
          const q = at(w, all, g * per + DASH_ON + gap / 2);
          free.live = true; free.t0 = t;
          free.e.setAttribute('cx', q.x.toFixed(1)); free.e.setAttribute('cy', q.y.toFixed(1));
          free.e.setAttribute('r', (gap / 2 + 1.5).toFixed(1)); free.e.setAttribute('fill', C.bad); free.e.removeAttribute('display');
        }
      }
    } else w.owedLost = 0;
    for (const p of w.flashes) {
      if (!p.live) continue;
      const u = (t - p.t0) / FLASH.ms;
      if (u >= 1 || !gap) { p.live = false; p.e.setAttribute('display', 'none'); continue; }
      p.e.style.opacity = (0.9 * (1 - u)).toFixed(3);
    }
    w.lastT = t;
    w.info = { sev, colour, dash: gap ? [DASH_ON, gap] : null, sag: maxSag, cut, frayed, grey: dm.freeze,
      subpaths: runs.filter((r) => r.length > 1).length,
      cutGap: cut && runs.length > 1 ? Math.hypot(runs.at(-1)[0].x - runs[0].at(-1).x, runs.at(-1)[0].y - runs[0].at(-1).y) : 0,
      marks: flows ? pattern : '', speed: w.speed, kinks: nk, bead: dm.stick > 0 && !cut,
      sparks: w.sparks.filter((p) => p.live).length, flashes: w.flashes.filter((p) => p.live).length };
  }

  /** Draw every wire's damage at time `t`; answers whether anything is damaged. */
  function draw(t = performance.now()) {
    let any = false;
    for (const [key, path] of view.wires) {
      let dm = null;
      try { dm = damageOf(read(key)); } catch { dm = null; }
      let w = state.get(key);
      if (!dm) { if (w) clear(key, w); continue; }
      any = true;
      if (!w || w.path !== path || !w.g.isConnected) w = setup(key, path, w);
      path.style.visibility = 'hidden';
      for (const e of parts(key)) if (e && e.style.visibility !== 'hidden') e.style.visibility = 'hidden';
      paint(key, w, dm, t);
    }
    for (const [key, w] of state) if (view.wires.get(key) !== w.path) clear(key, w);
    return any;
  }

  function loop(t) {
    raf = 0;
    if (draw(t) && !document.hidden && !still()) raf = requestAnimationFrame(loop);
  }
  /** Look again: call after the damage may have changed. Cheap when nothing is damaged. */
  function wake() {
    if (raf || document.hidden) return;
    if (still()) { draw(performance.now()); return; }
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  mq?.addEventListener?.('change', wake);

  return { draw, wake, inspect: (key) => state.get(key)?.info || null, active: () => state.size, running: () => !!raf, colours: C };
}
