// demo/shell/panel-svg.mjs: one SVG renderer for an instrument panel, from a description plus a geometry (traced or
// auto, the same shape), in two inks: 'hardware' (the instrument's own colours) and 'positron' (the shell's tokens).
// Layers bottom to top: panel, sections, pills, parts, jacks, text, cables, so a name is never under a part and a
// cable is over everything. plan-panel-abstraction §2.3.
// why: lessons/kit-panel.md#svg

const NS = 'http://www.w3.org/2000/svg';
export const LAYERS = ['panel', 'sections', 'pills', 'parts', 'jacks', 'text', 'cables'];
// The knob's sweep, as the kit knob and the instrument both draw it: 270 degrees, gap at the bottom.
const SWEEP = 270;

export function svgEl(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

/** An arc path, degrees clockwise from twelve o'clock. */
export function arc(cx, cy, r, a0, a1) {
  const p = (deg) => { const a = deg * Math.PI / 180; return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; };
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** What the manual says about a jack, for its hover. */
export function jackFacts(j) {
  const volts = Array.isArray(j.volts) ? `${j.volts[0]} to ${j.volts[1]} V` : j.volts === null ? 'range not stated' : (j.volts ?? '');
  const normal = j.normal === null ? 'normalled: not stated' : j.normal ? `normalled to ${[j.normal].flat().join(', ')}` : '';
  return [`${j.label}, ${j.dir === 'out' ? 'output' : 'input'}, ${j.kind}`, normal, volts, j.says ?? '', j.src ? `manual ${j.src}` : ''].filter(Boolean).join('\n');
}

/**
 * Draw a panel into `svg` (emptied first).
 * @param {SVGSVGElement} svg
 * @param {object} o
 * @param {{ id:string, label?:string, parts:object[] }[]} o.sections  what to draw, in reading order
 * @param {object} o.geom   { box, pill, sections, at, ink, sizes }
 * @param {'hardware'|'positron'} [o.ink]
 * @param {Record<string,string>} [o.caps]  hardware ink: a knob cap's colour per section
 * @param {(id:string)=>number} [o.travel]  a knob's travel, 0 to 1
 * @param {(id:string)=>string} [o.state]   a switch's state
 * @param {{ jack?:(id)=>void, turn?:(id,t)=>void, flip?:(id)=>void, hold?:(id,down:boolean)=>void }} [o.on]
 * @param {(p:object)=>boolean} [o.holds]   which buttons are held rather than inert
 */
export function renderPanel(svg, { sections, geom, ink = 'hardware', caps = {}, travel = () => 0, state = () => '', on = {}, holds = () => false }) {
  svg.replaceChildren();
  svg.dataset.ink = ink;
  const L = Object.fromEntries(LAYERS.map((k) => [k, svgEl('g', { 'data-layer': k })]));
  svg.append(...Object.values(L));
  const HW = ink === 'hardware', I = geom.ink, SIZE = geom.sizes, PILL = geom.pill;
  const pos = new Map();
  const label = (x, y, text, size = I.label, extra = {}, section = '', anchor = 'middle') =>
    L.text.append(svgEl('text', { x, y, 'text-anchor': anchor, 'font-size': size, 'data-section': section, ...extra }, text));

  // ── sections: a ground per box and a heading per labelled section ──
  for (const sec of sections) {
    const rects = geom.sections[sec.id];
    if (!rects) continue;
    for (const r of rects) {
      // A card the auto layout shares between two sections is drawn once.
      if (L.sections.querySelector(`[data-x="${r.x}"][data-y="${r.y}"]`)) { L.sections.append(svgEl('rect', { class: 'pnl-section', 'data-section': sec.id, x: r.x, y: r.y, width: r.w, height: r.h, fill: 'none', stroke: 'none' })); continue; }
      L.sections.append(svgEl('rect', HW
        ? { class: 'pnl-section', 'data-section': sec.id, 'data-x': r.x, 'data-y': r.y, x: r.x, y: r.y, width: r.w, height: r.h, rx: 10, fill: '#dddcd6' }
        : { class: 'pnl-section pnl-card', 'data-section': sec.id, 'data-x': r.x, 'data-y': r.y, x: r.x + 0.5, y: r.y + 0.5, width: r.w - 1, height: r.h - 1, rx: 4 }));
    }
    if (!sec.label) continue;
    const b = rects[0];
    if (HW) {
      const w = sec.label.length * I.pill * 0.66 + 30, g = svgEl('g', { class: 'pnl-pill' });
      g.append(svgEl('rect', { class: 'pnl-box', x: b.x + b.w / 2 - w / 2, y: b.y + PILL.top, width: w, height: PILL.h, rx: PILL.h / 2, fill: '#1e1e1e' }),
        svgEl('text', { x: b.x + b.w / 2, y: b.y + PILL.top + PILL.h - 4.5, 'text-anchor': 'middle', 'font-size': I.pill, 'letter-spacing': 1.5 }, sec.label));
      L.pills.append(g);
    } else {
      // The kit's section heading: uppercase, dim, at the card's inset.
      L.pills.append(svgEl('text', { class: 'pnl-head', x: b.x + 12, y: b.y + 19, 'font-size': I.pill, 'letter-spacing': 1 }, sec.label));
    }
  }

  // ── parts ──
  for (const sec of sections) for (const p of sec.parts) {
    const at = geom.at[p.id];
    if (!at) continue;
    const secId = geom.sections[sec.id] ? sec.id : '';
    if (p.is === 'knob') knob(p, at, secId);
    else if (p.is === 'switch') sw(p, at, secId);
    else if (p.is === 'button') button(p, at, secId);
    else if (p.is === 'led') L.parts.append(svgEl('circle', { class: 'pnl-box pnl-led', 'data-id': p.id, cx: at.x, cy: at.y, r: I.led, fill: HW ? '#3f8f45' : undefined }));
    else if (p.is === 'jack') jack(p, at.x, at.y, { section: secId });
  }

  function knob(p, at, sec) {
    const g = svgEl('g', { class: 'pnl-knob', tabindex: 0, role: 'slider', 'aria-label': p.label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'data-id': p.id });
    if (HW) {
      const skirt = at.r, r = skirt * 0.77, ring = skirt * I.dots;
      for (let i = 0; i <= 10; i++) {
        const t = (-135 + 27 * i) * Math.PI / 180;
        g.append(svgEl('circle', { cx: at.x + ring * Math.sin(t), cy: at.y - ring * Math.cos(t), r: skirt > 50 ? 3.4 : 2.4, fill: '#2a2a2a' }));
      }
      g.append(svgEl('circle', { class: 'pnl-box', cx: at.x, cy: at.y, r: skirt, fill: '#c8c7c1', stroke: '#a9a8a2' }),
        svgEl('circle', { cx: at.x, cy: at.y, r, fill: caps[p.section ?? sec] ?? caps[sec] ?? '#1c1c1c' }),
        svgEl('line', { 'data-knob': p.id, x1: at.x, y1: at.y - r * 0.2, x2: at.x, y2: at.y - r * 0.9, stroke: '#f4f4f0', 'stroke-width': skirt > 50 ? 5 : 3.5, 'stroke-linecap': 'round' }));
      label(at.x, at.y - skirt - (skirt > 50 ? 21 : 20), p.label, skirt > 50 ? I.main : I.label, {}, sec);
    } else {
      // The kit knob's look: a track, a value arc in the accent, a pointer; the classes are the kit knob's own.
      const r = at.r;
      g.append(svgEl('circle', { class: 'pnl-box pnl-hit', cx: at.x, cy: at.y, r: r + 3 }),
        svgEl('path', { class: 'pos-knob-track', d: arc(at.x, at.y, r, -SWEEP / 2, SWEEP / 2) }),
        svgEl('path', { class: 'pos-knob-arc', 'data-arc': p.id, d: '' }),
        svgEl('line', { class: 'pos-knob-ptr', 'data-knob': p.id, x1: at.x, y1: at.y - r * 0.15, x2: at.x, y2: at.y - r * 0.7 }));
      label(at.x, at.y - r - (p.main ? 10 : 12), p.label, p.main ? I.main : I.label, { class: p.main ? 'pnl-name pnl-main' : 'pnl-name' }, sec);
    }
    L.parts.append(g);
    grip(g, p.id);
  }

  function sw(p, at, sec) {
    const { w, h } = SIZE.switch;
    const g = svgEl('g', { class: 'pnl-sw', tabindex: 0, role: 'button', 'aria-label': p.states.join(' or '), 'data-id': p.id });
    g.append(svgEl('rect', { class: 'pnl-box pnl-sw-body', x: at.x - w / 2, y: at.y - h / 2, width: w, height: h, rx: HW ? 6 : 4, fill: HW ? '#1e1e1e' : undefined }),
      svgEl('rect', { class: 'pnl-lever', 'data-switch': p.id, x: at.x - w * 0.3, y: at.y - h * 0.42, width: w * 0.6, height: h * 0.4, rx: HW ? 4 : 2, fill: HW ? '#e8e7e2' : undefined }));
    L.parts.append(g);
    g.addEventListener('click', () => on.flip?.(p.id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on.flip?.(p.id); } });
    const cls = HW ? {} : { class: 'pnl-name' };
    label(at.x, at.y - h / 2 - (HW ? 9 : 6), p.states[0], I.jackLabel, cls, sec);
    label(at.x, at.y + h / 2 + (HW ? 18 : 12), p.states[1], I.jackLabel, cls, sec);
  }

  function button(p, at, sec) {
    const { w, h } = SIZE.button;
    const up = HW ? '#f6f6f2' : undefined;
    const b = svgEl('rect', { class: 'pnl-box pnl-btn', 'data-button': p.id, x: at.x - w / 2, y: at.y - h / 2, width: w, height: h, rx: HW ? 6 : 4, fill: up, stroke: HW ? '#a9a8a2' : undefined, 'stroke-width': HW ? 2 : undefined });
    L.parts.append(b);
    if (holds(p)) {
      let down = false;
      b.classList.add('pnl-press');
      const release = () => { if (!down) return; down = false; b.removeAttribute('data-down'); if (HW) b.setAttribute('fill', up); on.hold?.(p.id, false); };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); b.setPointerCapture?.(e.pointerId); down = true; b.setAttribute('data-down', '1'); if (HW) b.setAttribute('fill', '#c9c8c2');
        on.hold?.(p.id, true);
      });
      for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, release);
    }
    // positron ink: a button's name on the same line as a switch's beside it, whatever their heights.
    label(at.x, HW ? at.y - h / 2 - 12 : at.y - SIZE.switch.h / 2 - 6, p.label, I.label, HW ? {} : { class: 'pnl-name' }, sec);
  }

  /** A jack: a ring to press and the hole; its name on the text layer, the manual's facts on hover. */
  function jack(j, x, y, { labelBelow = false, section = '', name = true, extra = {} } = {}) {
    const out = j.dir === 'out';
    const g = svgEl('g', { class: `pnl-jack${out ? ' pnl-out' : ''}`, 'data-id': j.id, tabindex: '0', role: 'button', 'aria-label': `${j.label}, ${out ? 'output' : 'input'}` });
    const R = I.jack * (j.big ? 1.35 : 1);
    g.append(svgEl('title', {}, jackFacts(j)),
      svgEl('circle', { class: 'pnl-ring pnl-box', cx: x, cy: y, r: R, fill: HW ? '#b9b8b2' : undefined, stroke: HW ? '#6e6d68' : undefined, 'stroke-width': HW ? 2 : undefined }),
      svgEl('circle', { class: 'pnl-hole', cx: x, cy: y, r: I.jack * (j.big ? 0.65 : 0.48), fill: HW ? '#111' : undefined }));
    g.addEventListener('click', () => on.jack?.(j.id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on.jack?.(j.id); } });
    pos.set(j.id, { x, y, g });
    L.jacks.append(g);
    // positron ink: every jack's name on one line in its row, a big jack's included.
    const top = HW ? R : I.jack * 1.35;
    if (name) label(x, labelBelow ? y + R + 22 : y - top - 7, j.label, I.jackLabel, { 'font-weight': out ? 600 : 400, class: HW ? undefined : 'pnl-name', ...extra }, section);
    return g;
  }

  /** Drag up to turn right, down to turn left: 200 px is the whole travel. Arrow keys step 2 %. */
  function grip(g, id) {
    let from = null;
    g.addEventListener('pointerdown', (e) => { e.preventDefault(); g.setPointerCapture?.(e.pointerId); g.focus({ preventScroll: true }); from = { y: e.clientY, t: travel(id) }; });
    g.addEventListener('pointermove', (e) => { if (from) on.turn?.(id, Math.min(1, Math.max(0, from.t + (from.y - e.clientY) / 200))); });
    for (const ev of ['pointerup', 'pointercancel']) g.addEventListener(ev, () => { from = null; });
    g.addEventListener('keydown', (e) => {
      const step = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02 }[e.key];
      if (step) { e.preventDefault(); on.turn?.(id, Math.min(1, Math.max(0, travel(id) + step))); }
    });
  }

  /** Every pointer and lever where the state has it. */
  function pose() {
    for (const line of svg.querySelectorAll('[data-knob]')) {
      const id = line.dataset.knob, c = geom.at[id], t = travel(id), a = -SWEEP / 2 + SWEEP * t;
      line.setAttribute('transform', `rotate(${a} ${c.x} ${c.y})`);
      line.closest('.pnl-knob')?.setAttribute('aria-valuenow', Math.round(t * 100));
      const arcEl = svg.querySelector(`[data-arc="${id}"]`);
      if (arcEl) arcEl.setAttribute('d', t > 0.004 ? arc(c.x, c.y, c.r, -SWEEP / 2, a) : '');
    }
    for (const lever of svg.querySelectorAll('[data-switch]')) {
      const id = lever.dataset.switch, states = sections.flatMap((x) => x.parts).find((p) => p.id === id)?.states ?? [];
      lever.setAttribute('transform', `translate(0 ${states.indexOf(state(id)) <= 0 ? 0 : SIZE.switch.h * 0.44})`);
    }
  }

  /** The jack waiting for its other end, or none. */
  function arm(id) {
    for (const g of L.jacks.querySelectorAll('.armed')) g.classList.remove('armed');
    if (id) pos.get(id)?.g.classList.add('armed');
  }

  /**
   * Every name that touches a heading, another name or a part, or crosses its own section's edge, measured off the
   * drawn boxes, so a layout change is checked rather than looked at.
   */
  function overlaps() {
    const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
    const names = [...L.text.querySelectorAll('text'), ...L.pills.querySelectorAll('text.pnl-head')]
      .map((t) => ({ t: t.textContent, sec: t.dataset.section, b: t.getBBox() }));
    const solid = [...svg.querySelectorAll('.pnl-box')].map((e) => ({ t: e.closest('[data-id]')?.dataset.id ?? e.dataset.id ?? e.tagName, b: e.getBBox() }));
    const boxes = {};
    for (const e of svg.querySelectorAll('.pnl-section')) (boxes[e.dataset.section] ||= []).push(e.getBBox());
    const out = [];
    names.forEach((n, i) => {
      for (const m of names.slice(i + 1)) if (hit(n.b, m.b)) out.push(`${n.t} / ${m.t}`);
      for (const p of solid) if (hit(n.b, p.b)) out.push(`${n.t} / ${p.t}`);
      if (n.sec && boxes[n.sec] && !boxes[n.sec].some((b) => inside(n.b, b))) out.push(`${n.t} crosses the ${n.sec} edge`);
    });
    return out;
  }

  pose();
  return { svg, L, pos, label, jack, pose, arm, overlaps, where: (id) => pos.get(id), geom, ink };
}

/**
 * Cables as plug markers rather than ropes, for a layout where the two ends can be a screen apart (the one column
 * kit skin): a coloured ring on each end, the other end named on hover; the full list is the page's table.
 * The same face as createCables: set, repin, moving, destroy. plan-panel-abstraction §3.2.
 */
export function createPlugs(g, { where, colours, width = 3, label = () => '', onUnplug } = {}) {
  let cables = [];
  function draw() {
    g.replaceChildren();
    cables.forEach((c, i) => {
      const colour = colours[i % colours.length];
      for (const end of [c.from, c.to]) {
        const p = where(end);
        if (!p) continue;
        const ring = svgEl('circle', { class: 'pnl-plug', 'data-cable': i, cx: p.x, cy: p.y, r: 15, fill: 'none', stroke: colour, 'stroke-width': width });
        const t = label(c);
        if (t) ring.append(svgEl('title', {}, t));
        if (onUnplug) ring.addEventListener('click', () => onUnplug(c));
        g.append(ring);
      }
    });
  }
  return {
    set(next) { cables = next.slice(); draw(); },
    repin: draw,
    get moving() { return false; },
    destroy() { g.replaceChildren(); },
  };
}
