// Three views of one page's data (page-data.mjs): desktop (a regular page), slide (createPresentLayout) and mobile
// (one column for a thumb, the same for every page). A view builds the controls from the data and places the page's
// own pictures; it never draws them and never touches the sound. why: plans/plan-page-views.md section 2
//
// renderView(view, page, ctx) -> { destroy(), sync() }
//   ctx: { state, set(id, v), act(id), pick(id, on, solo), main: Element|null, patch: Element|null, chooser, onHow, pages, leave,
//          parts: { [role]: Element } for page.layers }
// Layers are stacked here and nowhere else: ground, marks, main, then the view's own UI (z 10 and up), in that DOM
// order too, so a page never appends a picture to body and never sets a z-index on one.
// Every view returns how(), setHow(on) and go(by) as well, so a page's keys and its How it works work in any of them.

import { el } from './shell.mjs';
import { createKnob } from './knob.mjs';
import { createSlider } from './slider.mjs';
import { createChoice } from './choice.mjs';
import { createPicker } from './picker.mjs';
import { createIconButton } from './icon-button.mjs';
import { createButtonGroup } from './button-group.mjs';
import { createPresentLayout, descPara } from './present-layout.mjs';
import { icon } from './icons.mjs';
import { showParam, LAYER_ROLES } from './page-data.mjs';

const CSS = `
/* icon and word centred on each other, not the icon on the word's baseline */
button.pv-act { display: inline-flex; align-items: center; gap: 10px; text-transform: uppercase; }
button.pv-act > svg { flex: none; display: block; }
.pv-lw { display: inline-grid; }
.pv-lw > span { grid-area: 1 / 1; }
.pv-lw > .pv-lw-off { visibility: hidden; }
.pv-layer { position: fixed; inset: 0; width: 100vw; height: 100vh; height: 100dvh; margin: 0; display: block; }
.pv-layer[data-layer="ground"] { z-index: 1; pointer-events: none; }
.pv-layer[data-layer="marks"] { z-index: 2; pointer-events: none; }
.pv-layer[data-layer="main"] { z-index: 3; }
/* a kit video panel as main brings its own frame: the box gives up its shape; on a slide it is the bare picture, dimmed */
.pv .pv-main:has(> .pos-vp) { aspect-ratio: auto; height: auto; max-height: none; border: 0; background: none; overflow: visible; }
.pv .pv-main > .pos-vp { position: relative; inset: auto; height: auto; }
.pos-vp.pv-layer { border: 0; border-radius: 0; background: #000; }
.pos-vp.pv-layer .pos-vp-stage { position: absolute; inset: 0; aspect-ratio: auto; border-radius: 0; filter: brightness(.5); transition: filter .35s; }
body.prl-open .pos-vp.pv-layer .pos-vp-stage { filter: brightness(.12); }
.pos-vp.pv-layer .pos-vp-stage > canvas, .pos-vp.pv-layer .pos-vp-stage > video { width: 100%; height: 100%; object-fit: cover; }
.pos-vp.pv-layer .pos-vp-foot { display: none; }
/* the desk and the phone are a stack: --pos-gap between blocks, set here and on no block (positron-compose) */
.pv { position: relative; z-index: 20; --pv-m: clamp(16px, 4vw, 48px); min-height: 100vh; min-height: 100dvh; padding: var(--pv-m); box-sizing: border-box;
  display: flex; flex-direction: column; gap: var(--pos-gap); }
.pv > * { margin-top: 0; margin-bottom: 0; }
/* inside a block, one tight gap: the title and its lines, the control rows, a heading and its list */
.pv-words { display: flex; flex-direction: column; gap: 10px; }
.pv-ctls { display: flex; flex-direction: column; gap: 20px; }
.pv-srcs { display: flex; flex-direction: column; gap: 10px; }
.pv-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pv-eye { text-decoration: none; }
.pv-h1 { font: 600 clamp(28px, 5vw, 48px)/1.1 var(--mono); margin: 0; text-wrap: balance; }
.pv-sub { font: 400 17px/1.5 var(--sans); color: var(--dim); margin: 0; max-width: 60ch; text-wrap: balance; }
.pv-hint { font: 400 13px/1.5 var(--sans); color: var(--dim2); margin: 0; }
.prl .prl-head p.pv-hint { margin: 1em 0 1.4em; color: var(--dim); font-size: .85em; }
.pv-main { width: 100%; aspect-ratio: 16 / 9; max-height: 60vh; position: relative; border: 1px solid var(--line); border-radius: 4px; overflow: hidden; background: var(--card); }
.pv-main > * { position: absolute; inset: 0; width: 100%; height: 100%; }
/* a kit drawing (synth-view.mjs, the scope's wave) takes the whole picture box rather than its own --sv-h */
.pv-main > .pos-sv .pos-sv-c, .prl-main > .pos-sv .pos-sv-c { height: 100%; }
.prl-main > .pos-sv { height: 100%; }
.pv-row { display: flex; align-items: center; gap: 16px; margin: 0; overflow-x: auto; min-width: 0; }
.pv-sec { font: 600 12px/1 var(--mono); letter-spacing: .14em; text-transform: uppercase; color: var(--dim); margin: 0; }
.pv-src { display: flex; flex-direction: column; gap: 1px; max-width: 520px; background: var(--line); border: 1px solid var(--line); border-radius: 4px; overflow: hidden; }
.pv-src-row { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 6px 0 12px; background: var(--card); }
.pv-src-row label { flex: 1; display: flex; align-items: center; gap: 10px; font: 400 14px/1.3 var(--mono); cursor: pointer; min-height: 44px; }
.pv-src-row input { width: 18px; height: 18px; accent-color: var(--hi); margin: 0; }
.pv-how p { font: 400 15px/1.55 var(--sans); color: var(--how-ink); max-width: 62ch; }
/* no "patchbay" heading over the patch under How it works, as on the slide, and no empty row where it was */
.pv-how .pb-head > .pos-sec-h { display: none; }
.pv-how .pb-head:not(:has(> :not(.pos-sec-h))) { display: none; }
/* one height for every form element on a phone: buttons, segments, sliders, source rows */
.pv-mobile { --pv-ctl: 48px; }
.pv-mobile .pv-src-row, .pv-mobile .pv-src-row label { min-height: var(--pv-ctl); }
.pv-mobile .pv-main { aspect-ratio: auto; height: 45svh; max-height: none; }
/* a box in its picture's shape, the full width of the column; a portrait picture runs as tall as that makes it */
.pv .pv-main.pv-shaped { aspect-ratio: var(--pv-ar); width: 100%; height: auto; max-height: none; }
/* the ground's box is a wide strip on the desk and a short one on a phone */
.pv .pv-main.pv-ground { aspect-ratio: 32 / 9; }
.pv-mobile .pv-main.pv-ground { aspect-ratio: auto; height: 25svh; }
/* a ground that says slide: 'band' is a strip across the top, the words under it; on a slide the top 28 % */
.pv-band { position: relative; width: 100%; height: 120px; overflow: hidden; }
.pv-mobile .pv-band { height: 96px; }
.pv-band > * { position: absolute; inset: 0; width: 100%; height: 100%; }
/* the band takes a click (wave or spectrum): on the slide the layout lets clicks through its empty parts to it */
.pv-layer.pv-layer-band[data-layer] { pointer-events: auto; }
.prl.pv-banded { pointer-events: none; }
.prl.pv-banded > * { pointer-events: auto; }
/* under the top bar, not behind it, and ending one margin above the title, so the wave never touches the words */
.pv-layer.pv-layer-band { top: calc(max(var(--pr-m), env(safe-area-inset-top)) + var(--ctl-lg)); height: calc(28dvh - var(--ctl-lg) - var(--pr-m) * 1.5); bottom: auto; }
.prl.pv-banded .prl-head, .prl.pv-banded .prl-main { margin-top: calc(28dvh - var(--ctl-lg) - var(--pr-m) / 2); }
/* the keys at the foot: the full width on the desk, the slide's bottom row, a strip fixed to the phone's bottom edge */
/* only the key width: the kit's own margin-inline is what lines the keys up with the pad row under them */
.pv-keys .keys { --k-max: 1fr; }
/* keys fade with no pointer activity and return on the next one (watchIdle) */
.pv-keys.pv-fades { transition: opacity .4s; }
/* not on a phone: there the keys are a panel fixed to the bottom edge and are what the thumbs play (asked 2026-12-05) */
body.pv-idle .pv:not(.pv-mobile) .pv-keys.pv-fades { opacity: 0; transition: opacity 1.5s; }
.prl-foot > .pv-keys, .prl-foot > .pv-keys > div, .prl-foot > .pv-keys .kbd { width: 100%; max-width: none; }
.prl-foot > .pv-keys .keys { --k-h: 12dvh; --k-hs: 7.5dvh; }
.pv-mobile .pv-keys { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; padding: 8px var(--pv-m) max(8px, env(safe-area-inset-bottom)); background: var(--bg); border-top: 1px solid var(--line); }
/* shorter keys on a phone: the strip fixed to the bottom edge takes less of the picture */
.pv-mobile .pv-keys .keys { --k-h: 64px; --k-hs: 40px; }
.pv-mobile .pv-keys .kbd { margin-bottom: 0; }
.pv-mobile.pv-has-keys { padding-bottom: calc(var(--pv-m) + 130px); }
/* a code page's knobs are the program's own controls: they sit on top of the code, in one panel */
.pv-codepanel { display: flex; flex-direction: column; gap: 16px; min-height: 0; min-width: 0; }
/* a program with many controls: the knob row scrolls sideways inside the panel, never past it */
.pv-codepanel > .pv-knobs { flex: none; overflow-x: auto; scrollbar-width: none; min-width: 0; }
.pv-codepanel > .pv-knobs > * { flex: none; }
.pv-codepanel > .pv-choices { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rows-gap, 16px); }
.prl-main.prl-main { min-width: 0; }
.prl-main.prl-main > .pv-codepanel { width: 100%; height: 100%; }
.prl-main > .pv-codepanel > .pos-code { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.prl-main > .pv-codepanel .pos-code-scroll { flex: 1 1 auto; min-height: 0; max-height: none; }
/* full screen: three columns, the words, the knobs as a block two wide, the code the full height */
.prl-main > .pv-codepanel.pv-side { flex-direction: row; gap: var(--pr-m); }
.prl-main > .pv-codepanel > .pv-knobs { display: grid; grid-template-columns: repeat(var(--pv-kcols, 2), auto); align-content: start;
  gap: 18px 16px; overflow-x: visible; overflow-y: auto; max-height: 100%; }
.prl-main > .pv-codepanel.pv-side > :last-child { flex: 1 1 0; min-width: 0; min-height: 0; }
/* a picture beside the knobs (knobsBeside) runs to the bottom margin and scrolls down inside itself */
/* square, the column's height: a square grid then has the same room on every side, and spare width stays outside */
.prl-main > .pv-codepanel.pv-side > .pv-beside { flex: 0 1 auto; width: 100cqh; height: auto; aspect-ratio: 1 / 1; align-self: flex-start; min-width: 0; overflow-y: auto; }
/* with nothing in the foot row, the picture beside the knobs reaches the page's bottom margin */
.prl.pv-tall .prl-foot { margin-top: 0; }
.prl-main > .pv-codepanel .pos-knob { --knob-w: calc(var(--ctl-w) * 1.6); --knob-num-h: 20px; }
/* a step grid at the slide's foot: the pad from the screen's height, since its width alone would make it tall */
.prl-foot > .pv-keys .pos-pg { --pg-cell: clamp(28px, 5.4dvh, 64px) !important; }
/* the code reads as a page of its own: room round the text (the bottom keeps the compile note's 58 px) */
.pv .pos-code textarea, .prl .pos-code textarea, .pv-code-fold .pos-code textarea { padding: 18px 22px 58px; }
.pv-code-fold > summary { cursor: pointer; list-style: none; padding: 12px 0; }
.pv-mobile .pv-params { display: flex; flex-direction: column; gap: 18px; margin: 0; }
.pv-sl-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }
.pv-sl-name { font: 500 11px/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--dim); }
.pv-sl-val { font: 500 15px/1 var(--mono); font-variant-numeric: tabular-nums; }
.pv-mobile .pv-params .sld { display: flex; width: 100%; height: var(--pv-ctl); gap: 0; }
.pv-mobile .pv-params .sld-l, .pv-mobile .pv-params .sld-v { display: none; }
.pv-mobile .pv-params .sld-lane { flex: 1; width: auto; height: var(--pv-ctl); }
.pv-mobile .pv-params .sld-knob { height: var(--pv-ctl); }
.pv-mobile .pv-primary { width: 100%; height: var(--pv-ctl); display: flex; align-items: center; justify-content: center; gap: 10px; font: 600 15px/1 var(--mono); }
.pv-mobile .pv-src { max-width: none; }
.pv-mobile .pv-acts { display: flex; flex-wrap: wrap; gap: 8px; }
/* one height for every button and segment on a phone, --pv-ctl */
.pv.pv-mobile .pv-acts button.pv-act, .pv.pv-mobile .pv-acts .pv-acts-g, .pv.pv-mobile .pos-choice .step, .pv.pv-mobile .pos-choice button { height: var(--pv-ctl); font-size: 15px; }
.pv-mobile button { min-height: var(--pv-ctl); }
/* a step grid's pads are buttons sized by the grid, square, never the phone's 48 px control height */
.pv-mobile .pos-pg-pad { min-height: 0; }
/* and the keyboard's own row (octave, notes off) keeps the kit's size: the keys are its touch surface */
.pv-mobile .kbd button { min-height: 0; }
.pv-mobile .pos-icobtn { width: var(--pv-ctl); height: var(--pv-ctl); }
/* a group on a phone fills the row, its inner row and every cell at the phone height, so no border is cut */
.pv.pv-mobile .pv-acts { flex-wrap: nowrap; }
.pv.pv-mobile .pv-acts .pv-acts-g { display: flex; width: 100%; }
.pv.pv-mobile .pv-acts .pos-bgroup-row, .pv.pv-mobile .pos-choice-seg { flex: 1; height: var(--pv-ctl); }
.pv.pv-mobile .pv-acts .pos-bgroup-row > button { flex: 1; justify-content: center; }
/* the solo button sits inside its row with the row's own 6 px right inset on every side */
.pv.pv-mobile .pv-src-row .pos-icobtn { width: calc(var(--pv-ctl) - 12px); height: calc(var(--pv-ctl) - 12px); min-height: 0; }
/* a row never wraps: its groups stay whole and a row too wide scrolls sideways */
.pv-row { flex-wrap: nowrap; align-items: center; }
.pv-row > * { flex: none; }
.pv-knobs { display: flex; align-items: flex-end; gap: 16px; }
.prl .pv-rows .pv-row { margin: 0 0 20px; }
/* the slide's words column is narrow: a row breaks between whole groups (the buttons, the knobs), never inside one */
.prl .pv-rows .pv-row { flex-wrap: wrap; row-gap: 20px; overflow: visible; }
.prl .pv-rows .pv-row:last-child { margin-bottom: 0; }
/* the choice segments at the views' own sizes: 44 px on the desk and a phone, 56 px on a slide beside its large knobs */
.pv .pos-choice, .prl .pv-row .pos-choice { height: auto; flex-wrap: wrap; row-gap: 8px; }
.pv .pos-choice-l, .prl .pv-row .pos-choice-l { flex-basis: 100%; }
.prl .pv-row button.pv-act { width: auto; height: 56px; font-size: 17px; padding: 0 22px; }
.prl .pv-row .pv-acts-g { height: 56px; }
.pv .pos-choice .step, .pv .pos-choice button { height: var(--ctl-lg); }
.pv .pos-choice button { font-size: 14px; padding: 0 16px; }
.pv .pos-choice-l, .prl .pv-row .pos-choice-l { font-size: 11px; }
.prl .pv-row .pos-choice { height: auto; }
.prl .pv-row .pos-choice .step, .prl .pv-row .pos-choice button { height: 56px; }
.prl .pv-row .pos-choice button { font-size: 17px; padding: 0 16px; }
/* a narrow slide (an iPad upright in full view): the words column is under 300 px */
@media (max-width: 900px) { .prl .pv-row .pos-choice button { font-size: 15px; padding: 0 12px; } }
/* the desk: the kit's standard knob; a long name is not cut */
.pv-desktop .pv-row .pos-knob-lab { overflow: visible; text-overflow: clip; width: max-content; max-width: none; }
.pv-desktop .pv-knobs { gap: 24px; }
.pv-desktop .pv-row button.pv-act { height: var(--ctl-lg); font-size: 14px; padding: 0 18px; }
.pv-desktop .pv-row .pv-acts-g { height: var(--ctl-lg); }
.pv-topr { display: flex; align-items: center; gap: 12px; }
.pv-how > .pv-how-h { margin: 0 0 10px; }
.pv-topr > .pv-arrows { margin-right: 12px; }
.pv-topr .pv-arrows button.pos-lg { width: var(--ctl-lg); height: var(--ctl-lg); padding: 0; justify-content: center; }
.pv-mobile .pv-topr .pv-arrows button.pos-lg { width: var(--pv-ctl); height: var(--pv-ctl); }
.pv-mobile .pv-topr .pv-arrows, .pv-mobile .pv-topr .pv-arrows .pos-bgroup-row { height: var(--pv-ctl); }
.pv-fullbtn.pos-lg { flex: none; width: var(--ctl-lg); padding: 0; display: inline-flex; align-items: center; justify-content: center; }
`;
let styled = false;
const style = () => { if (!styled) { document.head.append(Object.assign(document.createElement('style'), { textContent: CSS })); styled = true; } };

/** The full screen button at the right of a header: regular to full (the slide) and back. */
function fullButton(chooser) {
  const full = chooser.full();
  const b = createIconButton({ icon: full ? 'fullscreen-exit' : 'fullscreen', label: full ? 'regular view' : 'full view', onPress: () => chooser.toggle() });
  b.el.classList.add('pos-lg', 'pv-fullbtn');
  return b.el;
}

/** One control per param, the kind the view asks for; returns the elements and a sync that redraws them from state. */
function paramControls(page, ctx, kind) {
  const ctls = [];
  for (const p of page.params ?? []) {
    const v = ctx.state.params[p.id];
    let c, set;
    if (p.type === 'enum' && p.options.length > 4) {
      // more than four: the kit picker, back and on either side of the name, the whole list behind the name
      const at = () => p.options.indexOf(ctx.state.params[p.id]);
      const go = (i) => { const n = (i + p.options.length) % p.options.length; ctx.set(p.id, p.options[n]); pk.show(String(p.options[n]), n); };
      const pk = createPicker({ label: p.label, what: p.label, prev: () => go(at() - 1), next: () => go(at() + 1), onPick: (i) => go(i) });
      pk.options(p.options.map(String), Math.max(0, p.options.indexOf(v)));
      c = { el: pk.el };
      set = (x) => { const i = p.options.indexOf(x); if (i >= 0) pk.show(String(x), i); };
    } else if (p.type === 'enum') {
      // a redraw sets the choice quietly: createChoice's set() calls onPick, which would set and redraw again, for ever
      let quiet = false;
      c = createChoice({ label: p.label, options: p.options.map((o) => [String(o), o]), at: p.options.indexOf(v), onPick: (val) => { if (!quiet) return ctx.set(p.id, val); } });
      set = (x) => { quiet = true; try { c.set(p.options.indexOf(x)); } finally { quiet = false; } };
    } else if (kind === 'slider') {
      // a phone: the name and the value (in the param's own words) on a line above a lane the full width
      const head = el('div', 'pv-sl-head'), name = el('span', 'pv-sl-name', p.label), val = el('span', 'pv-sl-val', showParam(p, v));
      head.append(name, val);
      const s = createSlider({ label: '', aria: p.label, min: p.min, max: p.max, step: p.step, value: v, unit: p.unit ?? '', onInput: (x) => { val.textContent = showParam(p, x); ctx.set(p.id, x); } });
      const wrap = el('div', 'pv-sl'); wrap.append(head, s.el);
      c = { el: wrap };
      set = (x) => { s.set(x); val.textContent = showParam(p, x); };
    } else {
      c = createKnob({ label: p.label, min: p.min, max: p.max, step: p.step, value: v, unit: p.unit ?? '', format: (x) => showParam(p, x), hand: true, onInput: (x) => ctx.set(p.id, x) });
      set = (x) => c.set(x);
    }
    c.el.dataset.param = p.id;
    if (p.hue != null) c.el.style.setProperty('--param-hue', String(p.hue));
    ctls.push({ p, el: c.el, set, ctl: c });
  }
  const knobs = ctls.filter((c) => c.p.type !== 'enum').map((c) => c.el), choices = ctls.filter((c) => c.p.type === 'enum').map((c) => c.el);
  return { els: ctls.map((c) => c.el), knobs, choices, sync: () => { for (const c of ctls) c.set(ctx.state.params[c.p.id]); }, ctls };
}

/** Action buttons: a latch shows its state, a momentary acts on press. */
function actionButtons(page, ctx, { large = false } = {}) {
  const acts = page.actions ?? [];
  if (!acts.length) return { group: null, els: [], sync: () => {}, btns: [] };
  // one joined group, the kit's; no aria-pressed (the group's rule): a latch says its state with its icon
  const g = createButtonGroup({ buttons: acts.map((a) => ({ id: a.id, label: [a.label].flat()[0], onPress: () => ctx.act(a.id) })) });
  g.el.classList.add('pv-acts-g');
  const btns = acts.map((a) => {
    const names = Array.isArray(a.icon) ? a.icon : [a.icon || 'play', a.icon || 'play'];
    const b = g.button(a.id);
    // not pos-lg: present-layout squares a large button in a group, which is for an icon alone
    b.classList.add('pv-act');
    b.dataset.action = a.id;
    // a label pair (['start', 'stop']) is both words in one cell, the other one invisible, so the button never resizes
    const words = Array.isArray(a.label) ? a.label : [a.label];
    const draw = () => {
      const live = !!ctx.state.actions[a.id], w = el('span', 'pv-lw');
      w.append(...words.map((t, k) => el('span', k === (live && words.length > 1 ? 1 : 0) ? '' : 'pv-lw-off', t)));
      b.replaceChildren(icon(names[live ? 1 : 0] || names[0], { size: large ? 22 : 16 }), w);
    };
    draw();
    return { a, b, draw };
  });
  // an action that needs a param value is switched off, with the reason, while the param is anything else
  const gate = () => { for (const a of acts) if (a.needs) { const miss = Object.entries(a.needs).find(([k, v]) => ctx.state.params[k] !== v); g.enable(a.id, !miss, miss ? `needs ${miss[0]} ${miss[1]}` : ''); } };
  gate();
  return { group: g.el, els: [g.el], sync: () => { btns.forEach((x) => x.draw()); gate(); }, btns };
}

/** The sources as a list of switches; solo, where the page allows it, is a button on each row. */
function sourceList(page, ctx) {
  if (!page.sources?.length) return null;
  const wrap = el('div', 'pv-src');
  const rows = page.sources.map((s) => {
    const row = el('div', 'pv-src-row');
    const lab = el('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!ctx.state.sources[s.id] });
    box.addEventListener('change', () => ctx.pick(s.id, box.checked, false));
    lab.append(box, s.label);
    row.append(lab);
    if (page.picks?.solo) { const solo = createIconButton({ icon: 'headphones', label: `${s.label} alone`, onPress: () => ctx.pick(s.id, true, true) }); row.append(solo.el); }
    row.dataset.source = s.id;
    wrap.append(row);
    return { s, box };
  });
  return { el: wrap, sync: () => rows.forEach((r) => { r.box.checked = !!ctx.state.sources[r.s.id]; }) };
}

/** How it works on the desk and the phone: a part of the page like any other, always shown (a button only on the slide). */
function howFold(page, ctx) {
  const d = el('section', 'pv-how');
  d.dataset.how = '1';
  d.append(el('h2', 'pv-sec pv-how-h', 'How it works'), ...(page.words.desc ? [descPara('', page.words.desc)] : []), ...(ctx.patch ? [ctx.patch] : []));
  queueMicrotask(() => ctx.onHow?.(true));
  return d;
}

/** Where this page is in ctx.pages (a deck), matched with its query first, as present-layout.mjs does; -1 if not in one. */
function deckGo(pages = [], leave = null) {
  const at = location.pathname + location.search;
  const here = pages.includes(at) ? pages.indexOf(at) : pages.indexOf(location.pathname);
  const go = async (by) => { if (here < 0) return; const to = pages[(here + by + pages.length) % pages.length]; if (to === at) return; await leave?.(); location.href = to; };
  return { here, go };
}

/** The header: the name, then at the right the deck's arrows (when the page is in one), set apart, and the full button. */
function header(ctx, withFull) {
  const top = el('div', 'pv-top');
  const eye = el('a', 'pos-hero-eye pv-eye'); eye.href = '/';
  eye.append('POSITRON', el('b', '', '.'), 'STUDIO');
  const right = el('div', 'pv-topr');
  const deck = deckGo(ctx.pages, ctx.leave);
  if (deck.here >= 0) {
    const arrows = createButtonGroup({ buttons: [
      { id: 'prev', icon: 'arrow-left', label: 'previous', onPress: () => deck.go(-1) },
      { id: 'next', icon: 'arrow-right', label: 'next', onPress: () => deck.go(1) },
    ] });
    arrows.el.classList.add('pv-arrows');
    for (const b of arrows.el.querySelectorAll('button')) b.classList.add('pos-lg');
    right.append(arrows.el);
  }
  if (withFull) right.append(fullButton(ctx.chooser));
  top.append(eye, ...(right.children.length ? [right] : []));
  return top;
}

/** The control rows: the actions' group and the knobs side by side, never wrapping inside either (a row too wide
 * scrolls), and the choices on a row of their own under them. */
function controlRows(acts, params) {
  const top = el('div', 'pv-row');
  if (acts.group) top.append(acts.group);
  if (params.knobs.length) { const k = el('div', 'pv-knobs'); k.append(...params.knobs); top.append(k); }
  const out = top.children.length ? [top] : [];
  if (params.choices.length) { const c = el('div', 'pv-row pv-choices'); c.append(...params.choices); out.push(c); }
  return out;
}

/** The title and its lines, one block; the hint is about clicks, so a phone drops it. */
function words(page, hint) {
  const w = el('div', 'pv-words');
  w.append(el('h1', 'pv-h1', page.words.title), ...(page.words.sub ? [el('p', 'pv-sub', page.words.sub)] : []),
    ...(hint && page.words.hint ? [el('p', 'pv-hint', page.words.hint)] : []));
  return w;
}

/** The sources heading and its list, one block. */
function sources(src) {
  const b = el('div', 'pv-srcs');
  b.append(el('div', 'pv-sec', 'sources'), src.el);
  return b;
}

/** The picture box; a main layer with an aspect gets a box of its shape (--pv-ar, a number a page may change). */
function mainBox(ctx) {
  const main = el('div', 'pv-main'); if (ctx.main) main.append(ctx.main);
  const m = /^(\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?)$/.exec(ctx.aspect || '');
  if (m) { main.classList.add('pv-shaped'); main.style.setProperty('--pv-ar', String(+m[1] / +m[2])); }
  return main;
}

/** The ground and marks of a page on the desk and the phone: a picture box of their own, marks over the ground. */
function groundBox(ctx) {
  if (!ctx.under?.length) return [];
  const b = el('div', 'pv-main pv-ground'); b.append(...ctx.under);
  return [b];
}

/** A ground that says slide: 'band', as a strip above the words on the desk and the phone. */
function bandBox(ctx) {
  if (!ctx.band) return [];
  const b = el('div', 'pv-band'); b.append(ctx.band);
  return [b];
}

/** The page's code box: in the flow on the desk, folded on a phone (typing code there is not the first thing to meet). */
function codeBlock(page, ctx, folded = false, knobs = []) {
  const code = page.code ? ctx.parts?.code : null;
  if (!code) return [];
  if (!folded) return [codePanel(code, knobs)];
  const d = el('details', 'pv-code-fold'); d.append(el('summary', 'pv-sec', 'code'), code);
  return [d];
}

/** The code and the knobs that set its controls, one panel: knobs on top, then the choices when they came along. */
function codePanel(code, knobs, choices = []) {
  const b = el('div', `pv-codepanel${code ? ' pv-side' : ''}`);
  // as many rows as the panel's height holds and as many columns as that needs, so every knob shows without a scroll
  if (knobs.length) {
    const k = el('div', 'pv-knobs'); k.append(...knobs); b.append(k);
    k.style.setProperty('--pv-kcols', String(Math.ceil(knobs.length / 3)));
    const fit = () => {
      const kh = knobs[0].getBoundingClientRect().height, gap = parseFloat(getComputedStyle(k).rowGap) || 0, h = b.getBoundingClientRect().height;
      if (!kh || !h) return;
      const rows = Math.max(1, Math.floor((h + gap) / (kh + gap)));
      k.style.setProperty('--pv-kcols', String(Math.ceil(knobs.length / rows)));
    };
    new ResizeObserver(fit).observe(b);
  }
  if (choices.length) { const c = el('div', 'pv-choices'); c.append(...choices); b.append(c); }
  if (code) b.append(code);
  return b;
}

/** The page's keys (or step grid) at the foot; on a phone the strip is fixed to the bottom edge and the page leaves room for it. */
function keysBlock(page, ctx, root = null) {
  const keys = page.keys ? ctx.parts?.keys : page.grid ? ctx.parts?.grid : null;
  if (!keys) return [];
  root?.classList.add('pv-has-keys');
  const b = el('div', `pv-keys${page.keys ? ' pv-fades' : ''}`); b.append(keys);
  if (page.keys) watchIdle();
  return [b];
}

/** On-screen keys fade out after IDLE_MS with no pointer, key or touch, and come back on the next one: a played page is
 *  the picture and the sound, and a MIDI keyboard does the playing. Watched once per page. */
const IDLE_MS = 4000;
let idleWatched = false;
function watchIdle() {
  if (idleWatched) return;
  idleWatched = true;
  let timer = 0;
  const wake = () => { document.body.classList.remove('pv-idle'); clearTimeout(timer); timer = setTimeout(() => document.body.classList.add('pv-idle'), IDLE_MS); };
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel']) addEventListener(ev, wake, { passive: true });
  wake();
}

function renderDesktop(page, ctx) {
  const root = el('div', 'pv pv-desktop');
  const main = mainBox(ctx);
  const params = paramControls(page, ctx, 'knob'), acts = actionButtons(page, ctx);
  const withCode = !!(page.code && ctx.parts?.code);
  const rows = controlRows(acts, withCode ? { ...params, knobs: [] } : params);
  const src = sourceList(page, ctx);
  const ctls = el('div', 'pv-ctls'); ctls.append(...rows);
  const fold = howFold(page, ctx);
  // the controls under the words, above the picture: what starts the page is the first thing under its title
  root.append(header(ctx, true), ...bandBox(ctx), words(page, true), ...(rows.length ? [ctls] : []), ...(ctx.main ? [main] : []), ...groundBox(ctx), ...codeBlock(page, ctx, false, withCode ? params.knobs : []), ...keysBlock(page, ctx, root), ...(src ? [sources(src)] : []), fold);
  document.body.append(root);
  const how = root.querySelector('[data-how]');
  return { root, params, how: () => true, setHow: (on) => { if (on) how.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, go: (by) => deckGo(ctx.pages, ctx.leave).go(by), destroy: () => root.remove(), sync: () => { params.sync(); acts.sync(); src?.sync(); } };
}

function renderSlide(page, ctx) {
  const params = paramControls(page, ctx, 'knob'), acts = actionButtons(page, ctx, { large: true });
  const withCode = !!(page.code && ctx.parts?.code);
  // no picture and no code: the knobs take the picture box rather than crowd the words' column
  // only a page with no picture at all: a picture that fills the slide keeps its knobs under the words
  const knobsRight = !withCode && !ctx.main && !(page.layers ?? []).some((l) => l.role === 'main') && params.knobs.length > 0;
  // page.knobsBeside: the knob block between the words and the picture, the picture the full height (the drum pads)
  const beside = !withCode && !!ctx.main && !!page.knobsBeside && params.knobs.length > 0;
  if (beside) ctx.main.classList.add('pv-beside');
  // with no picture the choices join the knobs on the right, so the words column holds only the words and the actions
  const row = el('div', 'pv-rows'); row.append(...controlRows(acts, knobsRight ? { ...params, knobs: [], choices: [] } : withCode || beside ? { ...params, knobs: [] } : params));
  const code = withCode ? codePanel(ctx.parts.code, params.knobs) : beside ? codePanel(ctx.main, params.knobs) : knobsRight ? codePanel(null, params.knobs, params.choices) : null;
  const lay = createPresentLayout({ title: page.words.title, sub: page.words.sub ?? '', desc: page.words.desc ?? '', main: beside ? code : ctx.main ?? code,
    ...(ctx.aspect ? { aspect: ctx.aspect, extra: '0px' } : {}), ...(page.gain ? { gain: page.gain } : {}),
    actions: [row], patch: ctx.patch, pages: ctx.pages ?? [], onHow: ctx.onHow, leave: ctx.leave });
  if (page.words.hint) lay.root.querySelector('.prl-head > p')?.after(el('p', 'pv-hint', page.words.hint));
  // the full screen button at the right end of the top bar, after How it works
  lay.root.querySelector('.prl-top').append(fullButton(ctx.chooser));
  if (ctx.bandSlide) lay.root.classList.add('pv-banded');
  if (beside) lay.root.classList.add('pv-tall');
  const keys = keysBlock(page, ctx);
  if (keys.length) lay.root.querySelector('.prl-foot').prepend(...keys);
  return { root: lay.root, params, how: lay.how, setHow: lay.setHow, go: lay.go, destroy: () => lay.destroy(), sync: () => { params.sync(); acts.sync(); } };
}

function renderMobile(page, ctx) {
  const root = el('div', 'pv pv-mobile');
  const main = mainBox(ctx);
  const acts = actionButtons(page, ctx);
  const primary = acts.btns.find((x) => x.a.primary);
  if (primary) primary.b.classList.add('pv-primary');
  const others = acts.btns.filter((x) => x !== primary).map((x) => x.b);
  if (primary) primary.b.remove();
  const params = paramControls(page, ctx, 'slider');
  const box = el('div', 'pv-params'); box.append(...params.els);
  const src = sourceList(page, ctx);
  const ctls = el('div', 'pv-ctls');
  if (primary) ctls.append(primary.b);
  if (others.length) { const a = el('div', 'pv-acts'); a.append(acts.group); ctls.append(a); }
  if (params.els.length) ctls.append(box);
  const fold = howFold(page, ctx);
  root.append(header(ctx, false), ...bandBox(ctx), words(page, false), ...(ctx.main ? [main] : []), ...groundBox(ctx), ...(ctls.children.length ? [ctls] : []), ...codeBlock(page, ctx, true), ...keysBlock(page, ctx, root), ...(src ? [sources(src)] : []), fold);
  document.body.append(root);
  const how = root.querySelector('[data-how]');
  return { root, params, how: () => true, setHow: (on) => { if (on) how.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, go: (by) => deckGo(ctx.pages, ctx.leave).go(by), destroy: () => root.remove(), sync: () => { params.sync(); acts.sync(); src?.sync(); } };
}

function layerParts(page, ctx) {
  const parts = (page.layers ?? []).map((l) => {
    const node = ctx.parts?.[l.role];
    if (!node) throw new Error(`page ${page.id}: layer ${l.role} (${l.name}) has no element in ctx.parts`);
    return { role: l.role, node, fill: l.slide === 'fill', band: l.slide === 'band', aspect: l.aspect };
  });
  return parts.sort((a, b) => LAYER_ROLES.indexOf(a.role) - LAYER_ROLES.indexOf(b.role));
}

/** Only the slide has a background: there ground and marks fill the screen behind the words, and main does too when it
 * says slide: 'fill'. On the desk and the phone every layer is already in a picture box (main in its own, ground and
 * marks together in a second). Full screen ones are inserted before the view's root, back to front. */
function placeLayers(view, parts, root) {
  for (const { role, node, fill, band } of parts) {
    node.dataset.layer = role;
    const full = view === 'slide' && (role !== 'main' || fill);
    node.classList.toggle('pv-layer', full);
    node.classList.toggle('pv-layer-band', full && !!band);
    if (band && !full) continue;
    if (full) document.body.insertBefore(node, root);
  }
}

export function renderView(view, page, ctx) {
  style();
  document.body.dataset.view = view;
  document.title = page.words.title;
  const parts = layerParts(page, ctx);
  const main = parts.find((p) => p.role === 'main');
  const boxed = main && !(view === 'slide' && main.fill) ? main.node : null;
  const band = parts.find((p) => p.band);
  const under = view === 'slide' ? [] : parts.filter((p) => p.role !== 'main' && !p.band).map((p) => p.node);
  const v = ({ desktop: renderDesktop, slide: renderSlide, mobile: renderMobile })[view](page, { ...ctx, ...(main ? { main: boxed, aspect: main.aspect } : {}), under,
    band: band && view !== 'slide' ? band.node : null, bandSlide: !!band && view === 'slide' });
  placeLayers(view, parts, v.root);
  return v;
}
