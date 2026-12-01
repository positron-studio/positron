// A page's data: what it is, what it plays, what can be turned and pressed, said once and drawn by any view
// (desktop, slide, mobile). The engine stays code; a view only calls set(id, value), act(id) and pick(id, on, solo).
// why: plans/plan-page-views.md section 1
//
// PAGE = {
//   id, words: { title, sub, hint, desc },
//   sources: [{ id, label, on }],                       things a press opens, each a switch
//   actions: [{ id, label, kind: 'latch' | 'momentary', icon, primary }],
//   params:  [{ id, label, type: 'abs' | 'bi' | 'enum', min, max, step, def, unit, format, options }],
//   picks:   { solo: true },                            sources can be heard alone
// }

const PARAM_TYPES = new Set(['abs', 'bi', 'enum']);
const ACTION_KINDS = new Set(['latch', 'momentary']);

/** Throws on the first thing wrong, naming it; returns the page. */
export function checkPage(page) {
  const bad = (why) => { throw new Error(`page data ${page?.id ?? '?'}: ${why}`); };
  if (!page?.id || !/^[a-z0-9/-]+$/.test(page.id)) bad('id is the slug, lowercase');
  if (!page.words?.title) bad('words.title is required');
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
  const dp = p.step ? Math.max(0, String(p.step).split('.')[1]?.length ?? 0) : 2;
  return `${Number(v).toFixed(dp)}${p.unit ? ` ${p.unit}` : ''}`;
}
