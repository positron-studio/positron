// demo/drums/drum-page.mjs: a drum machine page on the views (page-views.mjs): the mix as the wave band across the
// top, play, clear and the tempo under the words, a knob per drum when the voices carry one, the step grid at the
// foot where a synth page has its keys. The machine itself is drum-machine.mjs; its own transport bar is not shown.
// why: plans/plan-instrument-page.md

import { checkPage } from '/shell/page-data.mjs';
import { renderView } from '/shell/page-views.mjs';
import { createViewChooser } from '/shell/view.mjs';
import { createWaveBand } from '/shell/wave-band.mjs';

const BPM = { min: 60, max: 180, step: 5, def: 120 };

/** `m` is createDrumMachine's return; `words` the page's title, sub and desc. Returns { view() }. */
export function mountDrumPage(m, { id, words }) {
  const api = m.api;
  const knobSpecs = api.ALL.flatMap((v) => (v.params ?? (v.param ? [v.param] : [])).map((p) => ({ v, p })));
  const band = createWaveBand({ source: () => (api.playing() ? api.analyser() : null) });
  const PAGE = checkPage({
    id,
    words,
    actions: [
      { id: 'play', label: ['play', 'stop'], kind: 'latch', icon: ['play', 'stop'], primary: true },
      { id: 'clear', label: 'clear', kind: 'momentary', icon: 'trash' },
    ],
    params: [
      { id: 'bpm', label: 'tempo', type: 'abs', ...BPM, unit: 'bpm' },
      ...knobSpecs.map(({ v, p }) => ({ id: p.name, label: p.label ?? p.name, type: 'abs', min: p.min, max: p.max,
        ...(p.step ? { step: p.step } : {}), def: p.value, unit: p.unit ?? '' })),
    ],
    layers: [{ role: 'ground', name: 'mix', slide: 'band' }],
    grid: { rows: api.VOICES.length, steps: api.shape().steps },
  });
  const state = { params: Object.fromEntries(PAGE.params.map((p) => [p.id, p.def])), sources: {}, actions: { play: false } };
  let view = null;
  const sync = () => { state.actions.play = api.playing(); state.params.bpm = api.bpm(); view?.sync(); };
  const ctx = () => ({
    state, patch: m.patchbay, chooser, pages: [], onHow: (open) => { if (open) api.refresh(); },
    parts: { ground: band.el, grid: m.grid },
    set(pid, v) {
      if (pid === 'bpm') { api.setBpm(v); state.params.bpm = api.bpm(); return; }
      state.params[pid] = v;
      api.bay.send(`web:knob-${pid}:value-out`, { of: 'param', name: pid, v });
    },
    async act(aid) {
      if (aid === 'clear') api.clear.click();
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
