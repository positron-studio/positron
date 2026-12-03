// demo/drums/drum-page.mjs: a drum machine page on the views (page-views.mjs): the step grid is the main picture
// (scrolling down when there are more rows than room), play and the tempo under the words, a knob per drum when the
// voices carry one. No scope: a hit is gone in milliseconds. The machine is drum-machine.mjs; its own bar is not shown.
// why: plans/plan-instrument-page.md

import { checkPage } from '/shell/page-data.mjs';
import { renderView } from '/shell/page-views.mjs';
import { createViewChooser } from '/shell/view.mjs';

const BPM = { min: 60, max: 180, step: 5, def: 120 };

/** `m` is createDrumMachine's return; `words` the page's title, sub and desc. Returns { view() }. */
export function mountDrumPage(m, { id, words }) {
  const api = m.api;
  const knobSpecs = api.ALL.flatMap((v) => (v.params ?? (v.param ? [v.param] : [])).map((p) => ({ v, p })));
  // the pads scroll inside the box only when even the smallest pad cannot fit them (a sample kit can have 64)
  m.grid.style.overflowY = 'auto';
  // the grid sits in the middle of its box, the same room on every side
  m.grid.classList.add('pos-pg-centred');
  const PAGE = checkPage({
    id,
    words,
    actions: [
      { id: 'play', label: ['play', 'stop'], kind: 'latch', icon: ['play', 'stop'], primary: true },
    ],
    params: [
      { id: 'bpm', label: 'tempo', type: 'abs', ...BPM, unit: 'bpm' },
      ...knobSpecs.map(({ v, p }) => ({ id: p.name, label: p.label ?? p.name, type: 'abs', min: p.min, max: p.max,
        ...(p.step ? { step: p.step } : {}), def: p.value, unit: p.unit ?? '' })),
    ],
    // square: sixteen steps by sixteen rows
    layers: [{ role: 'main', name: 'pads', aspect: '1 / 1' }],
    // full screen: the words, the knobs, the pads to the bottom margin
    knobsBeside: true,
  });
  const state = { params: Object.fromEntries(PAGE.params.map((p) => [p.id, p.def])), sources: {}, actions: { play: false } };
  let view = null;
  const sync = () => { state.actions.play = api.playing(); state.params.bpm = api.bpm(); view?.sync(); };
  const ctx = () => ({
    state, patch: m.patchbay, chooser, pages: [], onHow: (open) => { if (open) api.refresh(); },
    parts: { main: m.grid },
    set(pid, v) {
      if (pid === 'bpm') { api.setBpm(v); state.params.bpm = api.bpm(); return; }
      state.params[pid] = v;
      api.bay.send(`web:knob-${pid}:value-out`, { of: 'param', name: pid, v });
    },
    async act(aid) {
      if (aid === 'play') { if (api.playing()) api.stop(); else await api.start(); }
      sync();
    },
    pick() {},
  });
  function show(v) { view?.destroy(); view = renderView(v, PAGE, ctx()); sync(); }
  const chooser = createViewChooser((v) => show(v));
  show(chooser.view());
  // a stop from elsewhere (the space key, a page check) reaches the latch
  setInterval(() => { if (state.actions.play !== api.playing()) sync(); }, 400);
  return { view: () => view, page: PAGE };
}
