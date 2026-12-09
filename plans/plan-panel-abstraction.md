# plan-panel-abstraction: how positron draws hardware instruments from now on

2026-12-09. A plan. Nothing was built, changed, committed or deployed for it; the only file written is this one.

Asked: *"Should we abstract the bullfrog drawing? Currently it's very much true to our hardware. Do we need some kind
of abstraction, skinnable abstraction maybe, because we have our sense to visually draw as well. Maybe we should wait
when the next one appears. Look at the code. Is there room for abstraction or a point of abstraction, or does it hold
us down right now? Maybe if we are going to be wiring it up (to a sound), it's better to have abstraction around. Also
a solution for the mobile views: are we just scrolling, panning it, or do we have a way to define a synth so it fits
narrower screens, a more linear or two column fashion. We have been working on it already on some of the hardware
mockups in positron, so maybe those could be converted to a panel, physical panel emulation or visualization
abstraction. Make a good plan how to draw that stuff in the future, more efficiently. The patch cable physics should
be reusable."*

Marks used on every claim: **MEASURED** (a number taken today, 2026-12-09, with the command named), **READ** (from a
file, named), **INFERRED** (reasoned here, not tried). Shots were taken with `node demo/shot.mjs <slug> 375 1280`
against the dev server on :8890, written to the session scratchpad, every Chrome closed by `shot.mjs` (checked with
`pgrep -fl "Google Chrome.*--headless"`, empty).

## 0. The short answer

1. **Yes, abstract, and the seam is now, not at the second instrument.** The second user of the Bullfrog's data is
   already here three times over: a phone layout (the traced panel hides 46 % of itself at 375 px, MEASURED), a
   patchbay picture (the page has none, which the concepts rule asks for), and a sound (the description is what the
   SynthDefs will be driven by). Each of those needs the panel as *data with no coordinates in it*, which is the
   abstraction. What waits for the second instrument is only the instrument-generic part: rack rows of modules,
   banana jacks, a second maker's ink.
2. **Five layers**: description (what the instrument is: sections, controls with ranges, jacks with direction,
   normalling and volts), geometry (where each id sits: *traced* from a photo or a vector sheet, or *auto* laid out
   from the description at a given width), renderer (one SVG renderer for both geometries, two inks), behaviour (one
   state: knob values, switches, cables, the address), sound binding (description ids to SynthDef controls and bus
   numbers, and to bay ports).
3. **Phone**: not scaling (MEASURED: at 375 px a fit would draw the panel at 0.42 of its desk size, labels about 3 px).
   Not only panning either. The same description laid out by the auto geometry: each section whole, one column under
   about 560 px of container, two columns above it, the traced skin the default on a desk. Cables on the linear layout
   are plug markers at both ends plus the table, the hero's "a smaller honest patch beats a scaled one".
4. **Medium**: one new bay medium, `voltage`, appended to `MEDIA`, for every jack on a modular. Its `kind` (audio, cv,
   gate) is a shape, not a medium, so the Bullfrog's own photo patch (MIX OUT into SH CV, audio into a CV input) is a
   legal link while the Buchla 100 replica, whose manual says "only like to like", refuses it through the bay's
   existing `accepts` check. `bay.mjs`'s medium-equality refusal does not change.
5. **Cables** leave the page as `demo/shell/cables.mjs`: Verlet ropes over any renderer that can answer "where is jack
   X in this SVG's units", settle and stop, pre-settled under reduced motion, paused when the page is hidden.
6. **Sound**: one SynthDef per section (8 of them), each input a bus control, so patching is an `n_set` and never a
   recompile; normalling is the default value of that bus control. The same program text compiles with
   `sclang-lite.mjs` in the tab (wasm scsynth) and on the Pi (`rig/board/scollide.mjs` `sc.load`), which is the
   architecture `/code/collide/` already runs. About six UGens are missing from `sclang-lite` for it.
7. **Second instrument, most likely the LA-67 Buchla 100 replica** (photos 06 and 07, 15 modules on the desk,
   documents in hand), with the Elektor Formant as the cheaper test (same 1 V per octave, 3.5 mm conventions as the
   Bullfrog). Not the DIMI: `/devices/dimi/` is a camera organ with no patch panel.

## 1. What is there today

### 1.1 The Bullfrog page (READ, `demo/devices/bullfrog/`, commit 1bdb14a7)

| part | lines | what it does |
| --- | --- | --- |
| `panel.mjs` | 120 | data traced off photo 08 at 900 px wide: `TOP`, 9 `SECTIONS`, 21 `KNOBS`, 36 `JACKS`, 3 `SWITCHES`, 1 button, 8 `LEDS`, 9 `BACK` items, `PATCHABLE` |
| `index.html` total | 248 | |
| drawing (panel, sections, pills, knobs, switches, LEDs, jacks, back) | about 73 (lines 53 to 125) | seven SVG layers, bottom to top: panel, sections, pills, parts, jacks, text, cables |
| `overlaps()` | 12 (126 to 137) | every name against every name and every `.bf-box`, from `getBBox` |
| cables, press, physics, draw, address | about 89 (138 to 226), physics about 50 of them | Verlet rope of 16 points, gravity 0.35, damping 0.96, 12 constraint passes, stops when no point moves more than 0.02 |
| table, clear, address read, `window.__frog` | about 22 | |

What `panel.mjs` mixes in one record: every entry carries both *what* (id, label, section, dir, kind) and *where*
(`x`, `y`, `r`). There is no normalling, no range, no volts (its own header says so, READ). The drawing knows the
Bullfrog by name: the voice card slot at `x 365`, the speaker grille at `452, 288`, the logo at `778, 222` are typed
into `index.html`, not into the data.

MEASURED on the page (shot.mjs `--eval`):

| fact | value |
| --- | --- |
| `__frog.overlaps()` at 1280 | `[]`, 0 overlaps |
| panel width at 1280 | 688 px (the page column) |
| smallest label box height at 1280 and 375 | 8.0 px (the 7 photo-pixel names, drawn at 0.85 scale) |
| panel at 375 | `min-width: 640px` inside a 343 px scroller: 297 px, 46 %, off screen |
| cables still moving at 2.5 s after load | yes |
| cables stopped | about 2.9 s after load (300 ms wait plus 2594 ms measured until `moving` went false) |
| asserts | `ready, 2/2 checks`: the shell's two, none of the page's; no harness reads `overlaps()` (grep of `demo/verify.mjs`: 0 hits) |

Seen in the shots, not measured: at 375 the right half (VCA/DELAY, both envelopes, S&H, the back's last four jacks)
is only reachable by dragging sideways, with no cue but the cut edge. `MIX OUT`'s name crosses the VCA/DELAY section's
edge; `overlaps()` cannot see it because section boxes are not `.bf-box`. The cables cross `SINE LEVEL`, `IN 2` and
`IN 3`, which is by design (a cable is over everything, as on the instrument).

READ, identifier clashes in `panel.mjs` that the abstraction has to fix: knob `fm` and section `fm` share an id;
LEDs `eg1`, `eg2`, `sh` share ids with sections; LEDs `div2` to `div16` share ids with the jacks `div2` to `div16`
(the LED ids are built as `` `div${2 ** (i + 1)}` ``). The address joins a cable as `from-to`, so an id may never
contain `-`. Today nothing checks either.

### 1.2 What the kit already has (READ)

| module | lines | what it is | for a patch panel |
| --- | --- | --- | --- |
| `panel-layout.mjs` (`createPanelLayout`, `createNameplate`) | 291 | a cased DOM panel: fixed column, scrolling strip, nameplate, one slack absorber | the case and the nameplate fit; no jacks, no coordinates, no cables |
| `instrument-panel.mjs` (`createInstrumentPanel`) | 192 | glued DOM rows: picture, controls, keys, plate | the phone reflow it does (§2.3) is the model; the row kinds do not describe a modular |
| `instrument.mjs` (`createInstrument`) | 207 | `createPanelLayout` plus nameplate plus presence | the plate and the on/off header |
| `knob.mjs` (`createKnob`, `snapTo`, `knobPlaces`) | 577 | the kit knob, a DOM element whose dial is SVG inside it; 38 page files use it | its value math and its dial drawing are what a panel knob must share |
| `param-knobs.mjs` | 196 | one knob per declared parameter in SuperCollider's `ControlSpec` shape `{ min, max, warp, step }`, `mapSpec`/`unmapSpec` | **the range format for the description**, so one spec serves the knob and `\name.kr(spec:)` |
| `bay.mjs` | 1382 | nodes, ports, links, `MEDIA`, the refusals | jacks are ports, cables are links (§4) |
| `bay-view.mjs`, `bay-layout.mjs`, `patchbay.mjs` | 258, 257, 271 | the bay picture, stacked under 480 px (`STACK_BELOW`) | the third skin: a patch drawn as sections and jacks |
| `view.mjs` (`createViewChooser`, `PHONE`) | | mobile, regular and full views per page, `/code/collide/` uses it | which skin a page shows by default |
| `scsynth.mjs`, `sclang-lite.mjs`, `synthdef.mjs` | 215, 1031, 329 | wasm scsynth in the tab; a subset of sclang compiled in JS; SynthDef bytes | the sound (§6) |
| `rig/board/scollide.mjs` | | the Pi's `sc.load` compiles the same text with `sclang-lite` and sends `/d_recv` | the sound on the Pi |
| `instruments.mjs` (`DESK`) | 360 | what each thing on the desk is called | the Bullfrog has no entry yet |

MEASURED, duplicated drawing logic: the "make an SVG element from tag and attrs" helper is written six times
(`line-chart.mjs`, `bay-view.mjs`, `diagram.mjs`, `bay-damage.mjs`, `bay-traffic.mjs`, the Bullfrog page; `grep -rlE
"createElementNS\(NS" demo`). A drawn cable sag exists twice: Verlet on the Bullfrog, and a sine sag for a damaged
wire in `bay-damage.mjs` (`SAG_PX 30`). No other page draws a jack or a patch cable (`grep -rliE
"verlet|catenary|droop" demo`: those two files only).

### 1.3 The replica pages and their phones (MEASURED line counts with `wc -l`; phone from today's shots)

All seven are `unlisted: true` in `demo/manifest.mjs`, still built and served.

| page | lines | kit | phone at 375, seen today |
| --- | --- | --- | --- |
| `/circuit/` | 883 | `createPanelLayout` | the whole card scrolls sideways, the 4th knob and 5th pad column cut at the edge; an empty bordered box of about 160 px under it |
| `/evo/` | 1698 | `createPanelLayout` | fixed column left, strip scrolls inside the card (plan-panel-component §2.1, READ; correct at every width when measured on 2026-09-21) |
| `/twelve/` | 1011 | `createPanelLayout` | 3 of 8 channel strips visible, master lane fixed on the right, the strips scroll; the same empty box under it |
| `/tom/` | 1336 | both | not shot today |
| `/nola/` | 3337 | neither | not shot today |
| `/fau/` | 1658 | `createInstrumentPanel` | not shot today |
| `/muta/` | 1788 | `createInstrumentPanel` | the only one that REFLOWS: six knobs in two columns plus a third split off by a rule, a 170 px empty picture row on top before audio starts; the log's first lines look clipped under the readout grid (seen, not measured) |
| `/devices/dimi/` | 1562 | neither | `@media (max-width: 760px)` drops the stage grid to one column, a viewport query, which `positron-compose` §6 says a component must not use |
| `/devices/bullfrog/` | 248 + 120 | neither | pans, 46 % hidden |

And the hero (READ, `demo/shell/hero.mjs`): `DESK` and `PHONE` are two different patches, not one squeezed.

So the project has tried four phone answers: pan the whole card (`/circuit/`), pan a strip beside a fixed column
(`/evo/`, `/twelve/`), reflow rows (`/muta/`), and draw a different, smaller picture (the hero). Only the last two keep
everything legible at 375. The Bullfrog today is the first.

### 1.4 The plans this builds on (READ)

- `plan-panel-component.md` (done): extracted `panel-layout.mjs` from three copies, and its §2.4 measured `/circuit/`'s
  card running 286 px past the page at 390. It extracted at the third copy.
- `plan-device-layouts.md` §5.2: *"the layout is DERIVED from the map, never typed twice"*, and §6.3: *"vertical is not
  a skin, it is a claim about comparison"*. This plan is the same idea for a patch panel: the description is the map,
  the geometry is derived (auto) or measured (traced), never typed alongside it.
- `plan-panel-layouts.md`: where every control sits on four devices, from manufacturer drawings. The traced geometry is
  that file's output turned into data.
- `plan-instrument-audit.md`, `plan-instrument-page.md`: instrument pages as picture, knobs, code, keys, patchbay;
  SuperCollider first.
- `plan-cv-demo.md`: *"A CV channel is a `value` link in the bay"*, for CV that leaves the machine at about 1 kHz.
  `plan-cv-wire.md`: one wire format for CV between positron and v2in.
- `plan-vcv-modules.md`: VCV signals are volts (±5 V audio, ±10 V CV, 1 V per octave), the convention §6 adopts.
- `plan-edgecast-modular.md`: *"A port is `<medium>-<dir>`; what flows is its `shape`"*, which §4 follows.

## 2. The abstraction: five layers

### 2.1 Description: what the instrument is, no coordinates

One file per instrument, `demo/devices/bullfrog/bullfrog.mjs`, exporting a plain object. Ids are unique across the
whole instrument whatever their kind, lowercase, no `-` (the address uses it). Every fact carries its source, because
`manuals.md` marks a third of the Bullfrog's normals and ranges "not stated" or INFERRED and the description must not
launder a guess into a fact.

```js
// demo/devices/bullfrog/bullfrog.mjs: the Erica Synths Bullfrog as a description. No coordinates.
// Sources are v2in research/studio/manuals.md; p.N is the user manual's PDF page.
export const BULLFROG = {
  id: 'bullfrog', maker: 'Erica Synths', model: 'Bullfrog',
  patching: 'any',                 // every jack is a voltage; any out to any in (the Buchla 100 says 'like')
  volt: 1,                         // 1.0 on a bus is 1 V, as in VCV
  signals: [                       // what a normal may name that is not a jack
    { id: 'vcosine', kind: 'audio' }, { id: 'vcopulse', kind: 'audio' }, { id: 'noise', kind: 'audio' },
    { id: 'midinote', kind: 'cv' }, { id: 'midigate', kind: 'gate' }, { id: 'manualgate', kind: 'gate' },
  ],
  sections: [
    { id: 'vco', label: 'VCO', parts: [
      { id: 'tune', is: 'knob', label: 'TUNE', main: true,
        spec: { min: 20, max: 10000, warp: 'exp', unit: 'Hz' }, src: 'p.28' },
      { id: 'shape', is: 'knob', label: 'SHAPE', spec: { min: 0.1, max: 0.9 }, says: 'pulse width', src: 'p.28' },
      { id: 'shapecv', is: 'knob', label: 'SHAPE CV', spec: { min: 0, max: 1 }, scales: ['shcv', 'pwmcv'], src: 'p.28' },
      { id: 'voct', is: 'jack', label: '1V/OCT', dir: 'in', kind: 'cv', perOct: 1, adds: 'midinote', src: 'p.28, p.74' },
      { id: 'shcv', is: 'jack', label: 'SH CV', dir: 'in', kind: 'cv', volts: null, src: 'p.28, scaling not stated' },
    ] },
    { id: 'mix', label: 'MIXER', parts: [
      { id: 'sinelvl', is: 'knob', label: 'SINE LEVEL', spec: { min: 0, max: 1 }, src: 'p.29' },
      { id: 'in1', is: 'jack', label: 'IN 1', dir: 'in', kind: 'audio', normal: 'vcosine', by: 'sinelvl', src: 'p.29' },
      { id: 'in2', is: 'jack', label: 'IN 2', dir: 'in', kind: 'audio', normal: 'vcopulse', by: 'pulselvl',
        src: 'INFERRED from p.29' },
      { id: 'mixout', is: 'jack', label: 'MIX OUT', dir: 'out', kind: 'audio', src: 'p.29' },
    ] },
    { id: 'eg1', label: 'ENV GEN 1', parts: [
      { id: 'loop1', is: 'switch', states: ['LOOP', 'FREE'], src: 'p.53' },
      { id: 'gate1', is: 'jack', label: 'GATE 1', dir: 'in', kind: 'gate',
        normal: ['manualgate', 'gatein', 'midigate'], breaks: null, src: 'p.48, breaking not stated' },
      { id: 'eg1out', is: 'jack', label: 'EG1 OUT', dir: 'out', kind: 'cv', volts: [0, 5], src: 'p.47, p.49' },
      { id: 'eg1bp', is: 'jack', label: 'BP OUT', dir: 'out', kind: 'cv', volts: [-2.5, 2.5], src: 'p.49' },
      { id: 'eg1led', is: 'led', of: 'eg1out' },
    ] },
    // ... vcf, vca, eg2, sh, div: 36 front jacks in all (manuals.md "Front panel jacks (36)")
  ],
  back: [
    { id: 'audioout', is: 'jack', label: 'AUDIO OUT', dir: 'out', kind: 'audio', big: true, mutes: 'speaker' },
    { id: 'cvin', is: 'jack', label: 'CV IN', dir: 'in', kind: 'cv', perOct: 1, combines: null },
    { id: 'midiin', is: 'din', label: 'MIDI IN', dir: 'in' },
    // ...
  ],
};
```

Three choices in it, each with its reason:
- **`spec` is `ControlSpec`**, the shape `param-knobs.mjs` already maps (`min`, `max`, `warp`, `step`). One range
  format for the knob, the SynthDef control and the address.
- **`normal` names a signal or a jack, and `null` says "the manual does not say"**, distinct from absent. A normal list
  (GATE 1's three sources) is a sum, which is what the manual implies and does not state.
- **Parts are an ordered list per section**, the order a reader meets them on the panel, so an auto layout can keep
  the instrument's own reading order without coordinates.

A node test (`demo/devices/bullfrog/bullfrog-test.mjs`, or the kit's `panel-desc-test.mjs` once it is generic) grades
the description with no browser: ids unique and dash free, every `normal`, `by`, `scales` and `of` names something
that exists, every jack has `dir` and `kind`, 36 front jacks.

### 2.2 Geometry: where each id sits

Same shape whichever way it was made: `{ box, sections: { id: rect }, at: { id: { x, y, r? } }, ink }`, in the
geometry's own units.

- **Traced** (`demo/devices/bullfrog/traced.mjs`): today's `x`, `y`, `r` moved out of `panel.mjs` into a map keyed by
  id, plus the furniture the page types today (voice card slot, grille, logo) as named marks. Source photo 08 at 900 px.
  ⚠️ A better source exists and was not used: Erica's blank patch sheet,
  `v2in/research/studio/manuals/bullfrog-blank-patch-notes.svg`, is vector at 841.89 by 595.276 pt. MEASURED: it has
  1308 `<path>` and 0 `<text>` elements, so its names are outlined glyphs; it is a coordinate source, not a semantic
  one, and re-tracing from it would replace photo-pixel guesses with the maker's own drawing.
- **Auto** (`layoutPanel(desc, { width })`, a pure function): sections flow into columns, each section whole, never
  split; inside a section the knobs in reading order on a grid, the jacks in a row under them, outs set apart as the
  panel itself does (bold names). Columns from the container's own width, never the viewport (`positron-compose` §6).
  INFERRED thresholds, to be looked at in shots: one column under 560 px of container, two from 560, three from 900.
  Section sizes from the kit's `BAY_GEOMETRY`-style constants, one set in one place.

Because both produce the same shape, the renderer, the overlap check and the cables never know which one they got.

### 2.3 Renderer: one SVG renderer, two inks

`demo/shell/panel-svg.mjs`: `renderPanel(svg, desc, geom, { ink })` draws today's seven layers (panel, sections,
pills, parts, jacks, text, cables) from description plus geometry, and exposes `where(id)` for cables and
`overlaps()` for checks (extended to section edges, which today's check misses, §1.1).

- **Hardware ink**: the instrument's colours (`#ecebe6` panel, section caps blue, green, red), the traced look today.
- **Positron ink**: the shell's tokens (`--card`, `--line`, `--dim`, medium colours for jack rings), the kit's own
  knob dial. `knob.mjs` already draws its dial as SVG inside a div; the cut is to export that dial drawing as a
  function both use, so a panel knob is not a fourth knob drawing (`positron-ui`: build from the kit, ask before a
  copy).

**Decision for the owner (not settled):** the auto skin could instead be DOM, built from `createKnob` and the glue
rows, with the cables as an SVG overlay reading jack rects. That is more "from the kit" and costs a second coordinate
system (rects, `ResizeObserver`) for the cables and the overlap check. Recommended: SVG for both skins, the dial
function shared, because one coordinate space is what makes cables, overlaps and a skin switch cheap.

### 2.4 Behaviour: one state, many views

`createPanelState(desc)`: knob values (in `spec` units), switch positions, cables, the armed jack. It validates a
cable against the description (out to in, an input holds one plug, `patching: 'like'` refuses cross-kind), serialises
to the address and back, and notifies its views. Every skin reads it and writes it; a value lives in one place.

- The address grows from `#patch=mixout-shcv,...` to `#patch=...&knobs=tune:0.3,cutoff:0.7`, because a patch without
  its knob positions is not a sound. Knob values in the address are normalised 0 to 1 through `unmapSpec`, so the
  address survives a range correction.
- Knob turning on the SVG panel: drag and wheel and arrow keys with `knob.mjs`'s `travel` and `snapTo`, so a panel knob
  and a kit knob move the same under the hand.
- Patching with a click on two jacks, as today; Escape disarms, as today.

### 2.5 Sound binding

`bind(desc, { engine, bay })` maps description ids to two things: SynthDef controls and buses (§6), and bay ports
(§4). The description never imports an engine; a page without sound uses layers one to four only.

### 2.6 Where each layer lives

| layer | file | kit or page | when |
| --- | --- | --- | --- |
| description | `demo/devices/bullfrog/bullfrog.mjs` | page | step 1 |
| traced geometry | `demo/devices/bullfrog/traced.mjs` | page | step 1 |
| cables | `demo/shell/cables.mjs` + `cables-test.mjs` | kit | step 1 |
| renderer | `demo/shell/panel-svg.mjs` | kit | step 2, because the traced and auto skins are two users |
| auto geometry | `demo/shell/panel-auto.mjs` | kit | step 2 |
| state and address | `demo/shell/panel-state.mjs` | kit | step 2 |
| SynthDefs | `demo/devices/bullfrog/voice.mjs` (program texts) | page | step 4 |
| a lesson per kit module | `lessons/kit-panel-svg.md` and friends | | with each module |

## 3. Skins and the phone

### 3.1 Three pictures of one description

| skin | geometry | ink | where it is the default |
| --- | --- | --- | --- |
| true | traced | hardware | a desk (`view.mjs` regular), and a phone on request |
| kit | auto | positron | a phone (`view.mjs` mobile), and a desk on request |
| bay | `bay-view.mjs` | medium colours | always, at the foot, as on every concept page |

The switch is `createViewChooser` (`view.mjs`), which `/code/collide/` already uses, so no new chooser is written.

### 3.2 The phone, decided

- **Refused: scale to fit.** MEASURED: the traced panel is 640 px at its legible size and the scroller is 343 px, a
  0.54 fit of that, and against the 810 photo pixels the desk draws it is 0.42; the 7 pixel names would land at about
  3 px.
- **Kept but not the default: pan.** The traced skin on a phone stays as it is today (a sideways scroller), as the
  "true" picture for someone standing at the instrument with the phone in hand.
- **The default: the kit skin, linear.** At 375 each section is a full width card in the panel's reading order (the
  description's order), knobs on a grid inside it, jacks under them. At two columns (560 px and up) sections pair as
  they sit on the panel. A section is never split: VCO's knobs and jacks stay together, which is what makes a patch
  readable. This is `/muta/`'s reflow, made from data instead of from rows typed per page.
- **Cables on the linear layout: plug markers, not ropes.** A cable from MIXER to VCO would hang across the whole page
  height. Each end gets a coloured plug ring and a small "to VCA AUDIO IN" caption; the full list is the table. Ropes
  are drawn only where both ends are in one view (the two column and true skins). That is the hero's rule: a smaller
  honest patch beats a squeezed one.
- **The bay picture is already a phone renderer.** `bay-view.mjs` stacks under 480 px. Sections become nodes, patched
  jacks become ports, cables become links. With 45 patchable jacks it would be tall, so the page hands
  `createPatchbay` only the ports that are patched (`createPatchbay` reads plain `{ nodes, ports, links }`, READ).

### 3.3 Compared with what the replica pages do

| page | its answer | what this plan takes |
| --- | --- | --- |
| `/circuit/` | whole card pans; plan-panel-component §2.4 measured 286 px past the page | nothing: the scroll boundary belongs inside the card |
| `/evo/`, `/twelve/` | fixed column plus a strip that pans | the true skin on a phone, scroller inside the card |
| `/muta/`, `/fau/` | glued rows reflow | the kit skin's per section grid |
| hero | a different patch on a phone | plug markers and the bay picture instead of hanging ropes |
| `/devices/dimi/` | viewport media query to one column | refused: the auto layout asks its own box |

### 3.4 Should the old replicas convert?

**REVERSED BY THE OWNER, 2026-12-09:** *"Ideally want to convert circuit etc too"*. They convert, as a phase after the
Bullfrog (§8 step 6). What that changes:

- The description covers a controller face as well as a patch panel: a control's kind includes `pad`, `fader`,
  `keys`, `screen`, `button` beside `knob` and `switch`, and a port can be `midi` (a Circuit pad is a note and a
  CC, an Evo rotary a CC) as well as a voltage jack. The Circuit's map is already grouped by Novation
  (plan-device-layouts §7), so its description is mostly a move.
- The renderer for a controller face stays the kit's DOM controls (`pad.mjs`, `fader.mjs`, `keyboard.mjs`,
  `knob.mjs`): they are interactive, keyboard-driven and already graded. The description decides WHICH control and
  WHERE (traced or auto geometry); the SVG renderer of §2.3 is for passive panel ink and jacks. One description, two
  renderers, chosen per control kind.
- `panel-layout.mjs` and `instrument-panel.mjs` become what the auto geometry produces for a controller face, not
  a second system: the conversion either feeds them from the description or replaces them, decided at the first
  replica (the Circuit) by which is less code.
- The phone answer is the same as for the Bullfrog: the true skin pans, the kit skin reflows by section. That fixes
  /circuit/'s panning card and /twelve/'s 3 of 8 strips by construction.
- Their page defects (the empty box under /circuit/ and /twelve/, /muta/'s log) are fixed first, on their own, because
  they are bugs today (BACKLOG).

The paragraph below is the original reasoning, kept as the record of what was weighed.

No, not now. `/circuit/`, `/evo/`, `/twelve/` are MIDI controller faces (knobs, pads, faders, keys), have no jacks and
no cables, are all `unlisted`, and already sit on `panel-layout.mjs`. Their defects (the empty box under the panel on
`/circuit/` and `/twelve/`, `/circuit/`'s panning card) are `panel-layout` and page defects, cheaper fixed there. What
they could gain later is a description file of their own (the Circuit's map is already grouped by Novation,
plan-device-layouts §7) and the kit skin on a phone. Listed under §9, not in this work.

## 4. The medium question

READ, `bay.mjs:894`: a link between two ports of different media is refused, *"Nothing here turns audio into
value"*. On the Bullfrog every jack is a voltage and the photo's own patch puts MIX OUT (audio) into SH CV (cv).

| option | the photo patch | what changes | verdict |
| --- | --- | --- | --- |
| A. jacks as `audio` and `value` by kind | refused | nothing in the bay | refused: the bay would refuse the instrument's own patch |
| B. allow audio to value on a panel (an exemption or an implicit transform) | allowed | the equality check grows a special case | refused: a refusal with an exception is the shape `bay.mjs` exists to avoid |
| C. one medium for all modular jacks, `voltage` | allowed | `MEDIA` gains one entry at the end; `MEDIUM_COLOURS` one colour; `TRANSPORTS` one row; `HEAVY` gains it | **recommended** |
| D. cables are not bay links; the bay sees the Bullfrog as one node | n/a | nothing | refused: "everything a page shows arrives on a link" (`positron-concepts`), and the patch is what the page shows |

C in detail:
- `MEDIA` appends `voltage` (READ: "New media go on the end: pages index the first three by position"). `bay-test.mjs`
  asserts eight media in order; it becomes nine.
- `kind` (audio, cv, gate) is the port's `shape`, and `volts` its range. A Buchla 100 in-port declares `accepts` for
  its own kind, and the bay's existing shape and accepts check refuses cross-kind in words. READ from the lesson's
  heading `validate: shape`; not tried with a voltage shape, so INFERRED that it needs no new code.
- `voltage` is a session, not events (it is a stream at audio rate), so it joins `HEAVY` and `bay.send` never carries
  it. `TRANSPORTS.voltage.machine` is the engine's own bus (`webaudio`); off the machine it is refused until
  plan-cv-wire settles the one CV wire format, because a CV that leaves the machine is plan-cv-demo's `value` at
  about 1 kHz.
- The borders between worlds are nodes, not exemptions: a DAC node (`value-in` to `voltage-out`, the GP8413 or
  MCP4728 of `studio.md`) for positron controls into a real jack, and the back panel's AUDIO OUT as an `audio-out`
  into the speaker. Each conversion is drawn and named on the bay picture.
- Bay ids: `web:bullfrog-<section>:<jack>`, so sections are nodes. 9 nodes (8 sections plus the back), 45 patchable
  ports.

## 5. Cable physics as a kit module

`demo/shell/cables.mjs`, about 110 lines, lifted from the page's 50 with the knobs made options.

```js
const c = createCables(layerG, {
  where: (id) => ({ x, y }),      // a jack's centre in the SVG's own units; the renderer answers it
  colours: CABLE_COLOURS,          // one list, one place
  slack: (span) => span * 1.12 + 40,
  points: 16,
  label: (cable) => 'MIX OUT (MIXER) to SH CV (VCO): click to unplug',
  onUnplug: (cable) => state.unplug(cable),
});
c.set(cables);       // keeps the rope of every cable that stays, drops a new one in
c.repin();           // jacks moved (resize, skin switch): re-pin and settle offline, no second drop
c.moving;            // true while a frame is scheduled
c.destroy();
```

- **What it needs from a renderer:** an SVG `<g>` on the top layer and `where(id)`. Nothing else, which is why one
  module serves the true skin, the two column kit skin, and a future slide.
- **Settle and stop:** one rAF loop for all ropes, stopped when no point moved more than `STILL` in a frame. MEASURED
  today: about 2.9 s from load to still. **Not settled:** whether that is calm enough for `positron-ui`'s calm motion
  rule; a cap (for example 90 frames, 1.5 s) is one number to decide by looking.
- **Reduced motion:** 400 steps offline before the first draw, as the page does now; the cable appears hung.
- **Hidden page:** the loop pauses on `visibilitychange`, as `bay-damage.mjs`'s does.
- **A skin switch or a resize never re-drops a cable:** `repin()` settles offline. A drop is for a cable just plugged.
- **Test:** `cables-test.mjs`, no browser: a rope pinned at both ends settles within N steps, never stretches past its
  length by more than 1 %, a kept cable keeps its points across `set()`.
- **The other sag** (`bay-damage.mjs`, a sine sag drawn for a broken wire) is a picture of damage, not a rope, and
  stays where it is; noted so nobody merges them by name.

## 6. Wiring to sound

### 6.1 The engine

**One SynthDef per section, eight of them** (VCO, MIXER, VCF, VCA/DELAY, ENV 1, ENV 2, S&H, DIVIDER), each in one
group in panel order. Every in-jack is a bus control (`\in_shcv.kr(silent)`), every out-jack writes its own private
audio bus. A cable is `n_set` of the input's bus control to the output's bus; unplugging sets it back to the normal's
bus, or a silent bus when the description says `normal: null`. So:

- **patching never recompiles**, which is what keeps it click free and fast, on both ends;
- **normalling is honoured by construction**: the default of each bus control is the normal's bus (MIXER IN 1 reads
  the VCO sine bus until a plug arrives);
- **a feedback patch works** (VCF OUT back into FM IN) by reading with `InFeedback`, one block late: 128 samples,
  2.7 ms at 48 kHz (arithmetic, not measured);
- **volts are floats**: 1.0 on a bus is 1 V (`volt: 1`), so the description's `volts` and `perOct` go straight in; the
  speaker gets AUDIO OUT divided by 5.

Refused: one SynthDef with a `Select` per input, recompiled per patch. It reloads the whole voice on every cable.

### 6.2 What `sclang-lite` lacks (READ, its `UGENS` table)

It knows 38 UGens (`SinOsc`, `Pulse`, `RLPF`, `EnvGen`, `In`, `DelayC`, `LocalIn`/`LocalOut`, `CombC`, `Lag`, `Impulse`
and more). The Bullfrog needs, at least: `InFeedback` (cables that loop), `Latch` (sample and hold), `PulseDivider`
(the divider), `MoogFF` or `DFM1` (the 24 dB/oct low pass, p.37), `Out.ar` to a control-named bus (READ: `Out` is in
its class list; the bus as a control is not tried), and an envelope that can loop (LOOP/FREE). About six additions,
each with a case in `sclang-lite-test.mjs`, because the subset errors on anything unknown.

### 6.3 Where it runs

| end | engine | how the defs arrive | READ from |
| --- | --- | --- | --- |
| the tab | wasm scsynth (`scsynth.mjs`, SuperSonic) | `sclang-lite` compiles in the tab, `/d_recv` | `/code/collide/`, `collide-voice.mjs` |
| the Pi (`pi-1`) | native scsynth, `scollide.mjs` | `sc.load` with the same text, compiled on the Pi by the same `sclang-lite` | `rig/board/scollide.mjs` (`ENGINES.glow` caps 16 defs and 64 nodes, enough for 8) |
| a VCV module, a microcontroller | Faust | not in this plan; the description is the contract a Faust port would read | owner's preference, plan-vcv-modules |

The real Bullfrog is a third end that cannot be driven by the patch: the page shows the patch for whoever stands at
it, and MIDI reaches it through the board. Its knob positions cannot be read back (MIDI IN only, two configurable CCs,
READ manuals.md), so the emulation and the instrument will disagree about the knobs, and the page should say which one
it is showing.

**Honest limit:** every range the manual does not state (SHAPE CV, FM, CV1 and CV2 scaling, gate thresholds, output
levels) is a guess in the emulation, marked `src: 'not stated'` in the description. The В7-26 voltmeter on the desk
(photo 22) and the GP8413 answer them; until then the emulation is "a Bullfrog-shaped synth", not a model.

### 6.4 The bay at the foot

Each section is a node, each patched jack a `voltage` port, each cable a link; the engine is one `engine` node fed by
the panel's knobs as `value` ports (one per knob, the `nodes.mjs` `knob` shape), out through AUDIO OUT (`audio`) to
the speaker. `createPatchbay` draws it, stacked on a phone.

## 7. Timing: now, or at the second instrument

| | abstract fully now | wait for the second instrument | **cut the seam now (recommended)** |
| --- | --- | --- | --- |
| what is built | all five layers, generic, kit modules, plus rack rows and bananas | nothing; the page grows as it is | description and traced geometry split, `cables.mjs`, then renderer, auto layout and state as kit modules because the page already has two skins |
| estimate (INFERRED) | 4 to 6 days | 0 now; at the second, a rewrite of the first plus the second, 3 to 4 days | step 1 half a day; steps 2 and 3 two days; sound (step 4) 2 to 3 days on its own |
| risk | designing for an instrument nobody has drawn: the panel-component extraction waited for three copies and still had to grow at the second (`/twelve/`, its §6.2) | the phone stays 46 % hidden; the sound gets wired to coordinates; the second instrument copies 89 lines of cables | the kit modules are shaped by one instrument's needs; the Buchla will add to them |

**Why the seam is now:** the reason to wait is the rule of three, and it counts users, not instruments. The
description already has four users waiting (the true skin, the phone skin, the bay picture, the sound). What has one
user is the instrument-generic part, and that is the part that waits.

**The smallest first step (the seam), half a day:**
1. Split `panel.mjs` into `bullfrog.mjs` (description, §2.1: ids made unique and dash free, normals and ranges and
   volts from `manuals.md` with their sources) and `traced.mjs` (coordinates by id, plus the slot, grille and logo
   now typed in `index.html`).
2. Lift the rope code into `demo/shell/cables.mjs` with `cables-test.mjs`.
3. The page draws from the two files through `where(id)`; nothing on screen changes. Proof: `overlaps()` still `[]`
   at 1280 and 375, and a page assert added that reads it, so the harness grades it from then on.

**What waits for the second instrument:** rack rows of modules (the Buchla is 15 modules, not 9 sections in one case),
two jack families on one panel (bananas and 3.5 mm), a maker's ink of a second kind, and a description that spans
several panels.

**The likely second instrument (READ, v2in `research/studio/studio.md` and `manuals.md`):**

| candidate | why it fits | why it is hard | documents |
| --- | --- | --- | --- |
| LA-67 Buchla 100 replica (photos 06, 07) | the big patch panel on the desk, 15 modules seen, most patchable thing there | two jack families (3.5 mm audio, black CV bananas, red pulse bananas), "only like to like", no volts per octave ("tune by ear"), CV .5 to 15 V | 29 BOMs, the CBS owner's manual scan and OCR |
| Elektor Formant (photo 10, right) | 1 V per octave, 3.5 mm jacks, ADSR 0 to 5 V: the same conventions as the Bullfrog, so the cheapest test of the abstraction | the unit is a later rebuild whose panels may differ from the book | book 1 scan and OCR |
| DIMI (`/devices/dimi/`) | already a page | no patch panel: a camera organ, the wrong shape for this abstraction | |

Recommended second: **the Formant if the aim is to prove the abstraction cheaply, the Buchla if the aim is the
instrument the room is known for.** The owner decides.

## 8. Order of work

1. The seam (§7), half a day. No visible change; asserts added.
2. `panel-svg.mjs`, `panel-auto.mjs`, `panel-state.mjs` with node tests; the kit skin on the page; `view.mjs` picks
   true on a desk and kit on a phone. Look at 375 and 1280 (`shot.mjs devices/bullfrog 375 1280`) before calling it
   done. About two days.
3. `voltage` in `bay.mjs` (one entry, one colour, one transport row, `bay-test.mjs` updated), the patchbay block at the
   foot of `/devices/bullfrog/`. Half a day.
4. The sound: the six UGens in `sclang-lite` with tests, eight section SynthDefs, `n_set` patching, the tab first
   (nothing opens on a visit: the first key or knob boots the engine, as on `/code/collide/`), then the Pi through
   `sc.load`. Two to three days, and the result is marked as guessed wherever the manual is silent.
5. The second instrument's description and traced geometry, and whatever the kit modules need to grow for it.
6. The replicas, owner's call 2026-12-09 (§3.4): /circuit/ first (its map is already grouped), then /evo/ and
   /twelve/, then the rest that use `createInstrumentPanel` (/tom/, /nola/, /fau/, /muta/) as each is touched. Each
   page's assert count before and after is the check that nothing was lost.

Steps 1 to 3 touch shared files (`bay.mjs`, `shell.css` for the positron ink, `knob.mjs` for the dial export), so by
CLAUDE.md they are done once by one agent, before any page work fans out.

## 9. Refused, and why

- **Scaling the traced panel to fit a phone:** names at about 3 px (§3.2).
- **A medium per jack kind** (audio, cv, gate as three bay media): the bay would refuse the photo's own patch (§4 A).
- **An exemption in the bay's medium check:** a refusal with a special case is a refusal nobody can trust (§4 B).
- **A theme system of CSS variables for arbitrary instruments now:** two inks are needed; a system for N is the
  instrument-generic part that waits.
- **Parsing Erica's patch sheet SVG for names:** its text is outlined, 0 `<text>` elements (§2.2). It is a coordinate
  source only.
- **One SynthDef recompiled per patch:** reloads the voice on every cable (§6.1).

## 10. Not settled

- **Normals and ranges the manual does not state**: IN 2 and IN 3 normals (INFERRED), whether GATE 1 or GATE 2 break
  the gate normals, how back CV IN and front 1V/OCT combine, every CV input's scaling, gate thresholds, output levels
  (all listed "not stated" in `manuals.md`). Needs the instrument, a meter and a DAC.
- **Whether a `voltage` shape passes the bay's existing accepts check unchanged**: read, not tried.
- **Whether `sclang-lite` can take a bus number as a control into `Out` and `InFeedback`**: not tried; it may be a
  seventh addition.
- **Pi CPU for eight section defs plus delay**: not measured; `ENGINES.glow`'s 70 % refuse line is the guard.
- **The settle time**: 2.9 s measured; whether to cap it is the owner's call by eye.
- **SVG or DOM for the kit skin** (§2.3): recommended SVG, the owner decides.
- **Which instrument is second** (§7).
- **The auto layout's column thresholds** (560, 900): INFERRED, to be set from shots.
- **The empty box under `/circuit/` and `/twelve/` at 375, and `/muta/`'s clipped log**: seen in today's shots, not
  diagnosed; outside this plan, worth a `BACKLOG.md` line each.
