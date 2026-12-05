// A page's data: what it is, what it plays, what can be turned and pressed, said once and drawn by any view
// (desktop, slide, mobile). The engine stays code; a view only calls set(id, value), act(id) and pick(id, on, solo).
// why: plans/plan-page-views.md section 1
//
// PAGE = {
//   id, words: { title, sub, hint, desc },
//   sources: [{ id, label, on }],                       things a press opens, each a switch
//   actions: [{ id, label, kind: 'latch' | 'momentary', icon, primary, needs }],   label and icon may be [off, on] for a
//            latch; needs: { param: value } switches the button off, with the reason, while that param is anything else
//   params:  [{ id, label, type: 'abs' | 'bi' | 'enum', min, max, step, def, unit, format, options }],
//   picks:   { solo: true },                            sources can be heard alone
//   layers:  [{ role: 'ground' | 'marks' | 'main', name, slide: 'box' | 'fill', aspect }],   the page's own pictures, back
//            to front; aspect ('4 / 3') is the shape of the slide's picture box for main
//   keys:    { from, count }, an on-screen keyboard the page hands over as ctx.parts.keys; the views put it at the foot
//   grid:    { rows, steps }, a step grid the page hands over as ctx.parts.grid; at the foot, where keys go
//   code:    { language }, a code box the page hands over as ctx.parts.code; the slide's picture box when there is no main
//   knobsBeside: true puts the slide's knob block between the words and main, main the full height (drum pads)
//   gain:    the slide's own level, 0 to 1 (present-layout.mjs), for a page louder than its neighbours
// }
// A layer is an element the page draws and hands over as ctx.parts[role]; page-views.mjs decides where it sits.
// ground: the whole screen behind everything, never takes a press. marks: the whole screen over the ground, never
// takes a press. main: the picture, in the picture box on the desk and the phone. On the slide, slide: 'box' (the
// default) keeps it in the slide's picture box and slide: 'fill' makes it the background under the words, where a
// press on the slide's empty parts reaches it. ground may say slide: 'band': a strip across the top on every view
// (the slide's top 28 %), the words under it.

const PARAM_TYPES = new Set(['abs', 'bi', 'enum']);
const ACTION_KINDS = new Set(['latch', 'momentary']);
export const LAYER_ROLES = ['ground', 'marks', 'main'];

/** Throws on the first thing wrong, naming it; returns the page. */
/** How it works reads in one go: about a hundred words at most. */
export const DESC_MAX = 650;

export function checkPage(page) {
  const bad = (why) => { throw new Error(`page data ${page?.id ?? '?'}: ${why}`); };
  if (!page?.id || !/^[a-z0-9/-]+$/.test(page.id)) bad('id is the slug, lowercase');
  if (!page.words?.title) bad('words.title is required');
  // a long text is a warning, never a broken page; demo/check-html.mjs refuses it before a deploy
  if ((page.words.desc ?? '').length > DESC_MAX) console.warn(`page data ${page.id}: words.desc is ${page.words.desc.length} characters, the limit is ${DESC_MAX}`);
  const ids = new Set();
  const once = (id, what) => { if (!id) bad(`${what} without an id`); if (ids.has(id)) bad(`id ${id} used twice`); ids.add(id); };
  for (const s of page.sources ?? []) { once(s.id, 'a source'); if (!s.label) bad(`source ${s.id} has no label`); }
  for (const a of page.actions ?? []) { once(a.id, 'an action'); if (!ACTION_KINDS.has(a.kind)) bad(`action ${a.id}: kind is latch or momentary, got ${a.kind}`); }
  for (const p of page.params ?? []) {
    once(p.id, 'a param');
    if (!p.label) bad(`param ${p.id} has no label`);
    if (!PARAM_TYPES.has(p.type)) bad(`param ${p.id}: type is abs, bi or enum, got ${p.type}`);
    if (p.type === 'enum') {
      if (!(p.options?.length >= 2)) bad(`param ${p.id}: an enum needs two options or more`);
      if (!p.options.includes(p.def)) bad(`param ${p.id}: def ${p.def} is not an option`);
    } else {
      if (!(p.max > p.min)) bad(`param ${p.id}: max must be above min`);
      if (!(p.def >= p.min && p.def <= p.max)) bad(`param ${p.id}: def ${p.def} outside ${p.min}..${p.max}`);
      if (p.type === 'bi' && !(p.min < 0 && p.max > 0)) bad(`param ${p.id}: a bi param runs either side of 0`);
    }
  }
  if ((page.actions ?? []).filter((a) => a.primary).length > 1) bad('one primary action at most');
  for (const a of page.actions ?? []) for (const k of Object.keys(a.needs ?? {})) if (!(page.params ?? []).some((p) => p.id === k)) bad(`action ${a.id} needs ${k}, which is not a param`);
  const roles = new Set();
  for (const l of page.layers ?? []) {
    if (!LAYER_ROLES.includes(l.role)) bad(`layer ${l.name ?? '?'}: role is ${LAYER_ROLES.join(', ')}, got ${l.role}`);
    if (roles.has(l.role)) bad(`two layers with role ${l.role}`);
    if (!l.name) bad(`layer ${l.role} has no name`);
    if (l.slide !== undefined && !((l.role === 'main' && ['box', 'fill'].includes(l.slide)) || (l.role === 'ground' && l.slide === 'band'))) bad(`layer ${l.name}: slide is 'box' or 'fill' on main, or 'band' on ground`);
    if (l.aspect !== undefined && !(l.role === 'main' && /^\d+(\.\d+)? \/ \d+(\.\d+)?$/.test(l.aspect))) bad(`layer ${l.name}: aspect is a ratio like '4 / 3', on main only`);
    roles.add(l.role);
  }
  if (page.keys !== undefined && typeof page.keys !== 'object') bad('keys is { from, count }');
  if (page.code !== undefined && !page.code?.language) bad('code needs a language');
  if (page.keys && page.grid) bad('keys or grid at the foot, not both');
  return page;
}

/** The live values a page starts from: every param at its default, every source as it says, every latch off. */
export function initialState(page) {
  return {
    params: Object.fromEntries((page.params ?? []).map((p) => [p.id, p.def])),
    sources: Object.fromEntries((page.sources ?? []).map((s) => [s.id, !!s.on])),
    actions: Object.fromEntries((page.actions ?? []).filter((a) => a.kind === 'latch').map((a) => [a.id, false])),
  };
}

/** A param's value as text: its own format, or the number and its unit. */
export function showParam(p, v) {
  if (p.format) return p.format(v);
  if (p.type === 'enum') return String(v);
  // Hz from 1000 up reads as kHz, one decimal, so a knob's number stays as narrow as its dial
  if (p.unit === 'Hz' && Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)} kHz`;
  // no step: as many decimals as the size needs (50 Hz, 7.5 s, 0.25), not always two
  const a = Math.abs(Number(v));
  const dp = p.step ? Math.max(0, String(p.step).split('.')[1]?.length ?? 0) : a >= 100 ? 0 : a >= 10 ? 1 : 2;
  return `${Number(v).toFixed(dp)}${p.unit ? ` ${p.unit}` : ''}`;
}
