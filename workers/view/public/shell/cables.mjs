// demo/shell/cables.mjs: patch cables that hang. Each cable is a rope of points pinned at two jacks (Verlet:
// gravity, then the segments pulled back to length), always settled offline. The cables a page opens with are drawn
// hanging; a cable plugged later drops into its hang in DROP_MS; reduced motion skips that. Plan: plan-panel-abstraction §5.

const NS = 'http://www.w3.org/2000/svg';
const GRAVITY = 0.35, DAMP = 0.96, ITERATIONS = 12, OFFLINE = 400, DROP_MS = 220;
// Saturated colours only: black vanishes on a black panel (the Formant), white on a light one (the Bullfrog).
export const CABLE_COLOURS = ['#d9473f', '#2f6fc0', '#e0b33a', '#3aa06a', '#c35bb3', '#e8893a'];

/** A rope between two points, with `seg` the rest length of each of its segments. No DOM: the test drives it. */
export function createRope(A, B, { points = 16, slack = (span) => span * 1.12 + 40 } = {}) {
  const span = Math.hypot(B.x - A.x, B.y - A.y);
  const r = { A: { ...A }, B: { ...B }, seg: slack(span) / (points - 1), pts: [] };
  for (let i = 0; i < points; i++) {
    const x = A.x + (B.x - A.x) * i / (points - 1), y = A.y + (B.y - A.y) * i / (points - 1);
    r.pts.push({ x, y, px: x, py: y });
  }
  return r;
}

/** One step; answers how far the furthest point really moved, after the rope held it. */
export function stepRope(r) {
  const inner = r.pts.slice(1, -1);
  for (const p of inner) {
    const vx = (p.x - p.px) * DAMP, vy = (p.y - p.py) * DAMP + GRAVITY;
    p.px = p.x; p.py = p.y; p.x += vx; p.y += vy;
  }
  const last = r.pts.length - 1;
  for (let it = 0; it < ITERATIONS; it++) {
    Object.assign(r.pts[0], { x: r.A.x, y: r.A.y });
    Object.assign(r.pts[last], { x: r.B.x, y: r.B.y });
    for (let i = 0; i < last; i++) {
      const p = r.pts[i], q = r.pts[i + 1], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
      const f = (d - r.seg) / d / 2, ox = dx * f, oy = dy * f;
      if (i > 0) { p.x += ox; p.y += oy; }
      if (i + 1 < last) { q.x -= ox; q.y -= oy; }
    }
  }
  let moved = 0;
  for (const p of inner) moved = Math.max(moved, Math.abs(p.x - p.px), Math.abs(p.y - p.py));
  return moved;
}

/** Settle without drawing: for reduced motion, and for a re-pin that must not drop the cable again. */
export function settleRope(r, steps = OFFLINE) {
  for (let i = 0; i < steps; i++) stepRope(r);
  for (const p of r.pts) { p.px = p.x; p.py = p.y; }
}

/** A smooth line through the rope: quadratic curves through the midpoints. */
export function ropePath(pts) {
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    d += ` Q${pts[i].x} ${pts[i].y} ${(pts[i].x + pts[i + 1].x) / 2} ${(pts[i].y + pts[i + 1].y) / 2}`;
  }
  return `${d} L${pts.at(-1).x} ${pts.at(-1).y}`;
}

/**
 * Cables drawn into an SVG group. The renderer answers `where(id)`, a jack's centre in the SVG's units.
 * `set(cables)` keeps every rope that stays, draws the first set hanging and drops each later one in; `repin()` follows moved jacks without a drop.
 * @param {SVGGElement} g
 * @param {{ where:(id:string)=>{x:number,y:number}, colours?:string[], slack?:(span:number)=>number,
 *   points?:number, label?:(c:{from:string,to:string})=>string, onUnplug?:(c:{from:string,to:string})=>void }} o
 */
export function createCables(g, { where, colours = CABLE_COLOURS, slack, points = 16, width = 5, label = () => '', onUnplug } = {}) {
  const ropes = new Map(), key = (c) => `${c.from} ${c.to}`;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  let drawn = [], raf = 0, cables = [], first = true;
  // A plugged cable's straight line, eased into its settled rope: key to { from, t0 }.
  const drops = new Map();
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

  function frame(now) {
    raf = 0;
    for (const { k, r, path } of drawn) {
      const drop = drops.get(k);
      if (!drop) continue;
      drop.t0 ??= now;
      const u = Math.min(1, (now - drop.t0) / DROP_MS), e = 1 - (1 - u) ** 3;
      path.setAttribute('d', ropePath(r.pts.map((p, i) => ({ x: drop.from[i].x + (p.x - drop.from[i].x) * e, y: drop.from[i].y + (p.y - drop.from[i].y) * e }))));
      if (u >= 1) drops.delete(k);
    }
    if (drops.size) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && drops.size) raf = requestAnimationFrame(frame); };

  function draw() {
    g.replaceChildren();
    drawn = cables.map((c, i) => {
      const k = key(c), r = ropes.get(k), colour = colours[i % colours.length];
      const path = el('path', { class: 'pos-cable', d: ropePath(drops.get(k)?.from ?? r.pts), stroke: colour, 'stroke-width': width, fill: 'none', 'stroke-linecap': 'round' });
      const title = label(c);
      if (title) { const t = el('title', {}); t.textContent = title; path.append(t); }
      if (onUnplug) path.addEventListener('click', () => onUnplug(c));
      g.append(path, el('circle', { cx: r.A.x, cy: r.A.y, r: width, fill: colour }), el('circle', { cx: r.B.x, cy: r.B.y, r: width, fill: colour }));
      return { k, r, path };
    });
  }

  return {
    set(next) {
      cables = next.slice();
      const keep = new Set(cables.map(key));
      for (const k of [...ropes.keys()]) if (!keep.has(k)) ropes.delete(k);
      for (const c of cables) {
        if (ropes.has(key(c))) continue;
        const r = createRope(where(c.from), where(c.to), { points, slack }), from = r.pts.map((p) => ({ ...p }));
        settleRope(r);
        ropes.set(key(c), r);
        if (!first && !reduced) drops.set(key(c), { from });
      }
      for (const k of [...drops.keys()]) if (!keep.has(k)) drops.delete(k);
      first = false;
      draw();
      wake();
    },
    repin() {
      for (const c of cables) {
        const r = ropes.get(key(c));
        Object.assign(r.A, where(c.from)); Object.assign(r.B, where(c.to));
        settleRope(r);
      }
      draw();
    },
    get moving() { return !!raf; },
    destroy() { if (raf) cancelAnimationFrame(raf); raf = 0; drops.clear(); g.replaceChildren(); },
  };
}
