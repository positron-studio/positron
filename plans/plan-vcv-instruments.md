# plan-vcv-instruments: the Elektor Formant and the Erica Synths Bullfrog as VCV Rack modules

Asked 2026-12-09: *"Plan for vcv elekctor and bullfrog. The latter is for researc only and i van conact girts for
demo if needed."* Extended the same day by the coordinator, from the owner's *"How vcv draws ui? Can we share code?"*:
one shared panel renderer (description plus geometry in, an SVG string out, no DOM), labels as paths, and the jack
spacing checked against VCV's port.

Written from reading and from four small measurements in a scratchpad. Nothing was built, installed or pulled. No
Rack was started. Marks used on every claim: **READ** (in a file or a page, cited), **MEASURED** (run here today, the
command is named), **INFERRED** (a conclusion of this plan, not stated by any source).

## 0. The short answer

1. **Bullfrog: one module, 47 HP, private.** Its normals and its one-sample feedback need the whole graph, which
   `bullfrog.dsp` already is. In Rack the internal cable matrix becomes normalling: every input jack reads its cable
   when patched and its normal when not, and a cable from the module's own output back into itself is a real VCV
   cable. It lives in a new **private** repository, is never in the VCV Library, never in a public release, never on
   positron.studio or R2, and is handed to Girts Ozolins as a file if he wants it.
2. **Formant: nine module kinds (twelve panels), not one big module**, plus a small KEY module, joined by a
   "Formant bus" over VCV's expander messages, so the book's hardwired normals (KOV, gate, envelope, the IOS audio
   lines) work when the modules sit side by side, as the panels did in the housing. Its DSP is generic and written
   fresh in Faust; fidelity work is not worth it (the owner: emulating it is *"close to pointless"*; the value is the
   patch map and the studio). The same Faust programs give `/devices/formant/` its first sound in the browser.
3. **The Formant may not go public under that name or with the book's panels without asking.** Erica Synths has sold
   an *Elektor Formant* DIY system since August 2025, and Elektor's own podcast says Girts Ozolins *"has been closely
   involved in the redevelopment of the Elektor Formant"* (READ, §5). VCV's ethics rules forbid cloning a brand name,
   model name, panel design or layout without the owner's permission, and they are a condition of the VCV Library
   (READ). The clean public route is our own name, our own panel drawn by the auto layout, and a credit line. The
   better route is to ask Girts about both instruments in one conversation.
4. **One panel source.** A kit renderer, `demo/shell/panel-svg.mjs` (plan-panel-abstraction §8 step 2), returns an
   SVG string with no DOM, as `bay-svg.mjs` already does. The browser inserts it and adds its jacks, knobs and
   `cables.mjs`; Node writes the same string, with the widgets left out, as the VCV panel. Positions go to Rack as a
   **generated C++ header**, not as `helper.py`'s colour layer (§4.3). Text becomes paths through the **vendored
   resvg-wasm's `toString()`**, which MEASURED today converts `<text>` to `<path>` in 21 ms with no new download.
5. **Build in voltergeist's containers** (`vgr-build`, `vgr-lin`, `vgr-rack` exist locally, MEASURED with `docker
   images`). The only new thing is a Faust that emits C++: the vendored libfaust refuses `-lang cpp` (READ,
   `rig/bullfrog/faust/pi.md`). A `debian:sid` container with apt's `faust` 2.88.0 is about 65 MB of packages plus
   dependencies, to be pulled on a fixed line.
6. **Cost**: Bullfrog about 22 to 30 hours, Formant about 35 to 45, shared panel work about 8 on top of the kit step
   already planned. One hour of the owner at the M1 for the first look in Rack, and one conversation with Girts.

## 1. What is there (READ unless marked)

| thing | where | state |
| --- | --- | --- |
| Bullfrog description | `demo/devices/bullfrog/bullfrog.mjs` | 9 sections, 36 front jacks, back panel, normals with sources, `null` where the manual is silent |
| Bullfrog geometry | `demo/devices/bullfrog/traced.mjs` | traced from Erica's blank patch sheet, 1754 by 1241 px; panel box 1455 by 776 px |
| Bullfrog sound | `demo/devices/bullfrog/faust/bullfrog.dsp` | 179 lines, the whole instrument as one Faust program; 29 sources plus `supply` fed back through one `~`, so every cable is one sample; a jack input is an `nentry` holding the index of the source it reads, its normal the default |
| its tests | `rig/bullfrog/faust/render-test.mjs` | 43 ok (HANDOFF); 2.24 % of one core at 48 kHz in node wasm (READ, `pi.md`) |
| C++ for the Pi | `rig/bullfrog/faust/posbullfrog-arch.cpp`, `pi.md` | an architecture file with no Faust headers; never linked; the vendored libfaust 2.89.2 emits only wasm, wast and cmajor |
| Formant description | `demo/devices/formant/formant.mjs` | 12 panels of Elektor book 1's basic system, `wired` and `gives` naming the housing's hardwired signals (KOV, gate, env, IOS lines) |
| Formant geometry | `demo/devices/formant/traced.mjs` | one `SHEETS` entry per panel kind, traced from the book's drawings at 100 dpi; `RACK` puts 3U over 6U; a panel is 270 rack units wide, *"71 mm on the instrument"* |
| the renderers | `demo/devices/*/index.html` | each page draws its own panel (copied, not shared); plan-panel-abstraction §8 step 2 lifts them into `panel-svg.mjs` |
| SVG with no DOM | `demo/shell/bay-svg.mjs`, `share-card.mjs`, `font-metrics.mjs` | literal attributes (resvg has no cascade), widths from `font-metrics.mjs` |
| fonts as TTF | `workers/view/og/fonts/` | JetBrains Mono 400 and 600, Geist 400 and 600, made from `demo/shell/vendor/*.woff2` by `og-fonts.py` |
| resvg | `workers/view/og/vendor/resvg-wasm/` | 2.6.2, 2.4 MB, vendored |
| voltergeist's VCV plugin | `~/personal/voltergeist/plugins/vcv/` | RX and TX, 10 HP each; `Makefile` on `plugin.mk`; `build.sh` cross builds mac-arm64, mac-x64, win-x64 in `vgr-build` and lin-x64 in `vgr-lin`; Rack SDKs unpacked in `.sdk/` (187 MB, git-ignored); `tools/panel.mjs` writes panels with opentype.js and Inter, text as paths, positions in mm that *"must match"* the C++ |
| headless Rack | `plugins/vcv/test/rack-headless.sh` | VCV Rack Free 2.6.6 for Linux, `./Rack -h -u <user> patch.vcv`, under amd64 emulation in `vgr-rack`; ran 40 s, exit 0 (READ, `vcv.md`) |
| Rack on macOS | voltergeist `vcv.md` "Run on macOS" | the mac-arm64 build loaded in Rack Free 2.6.6 on an Apple silicon Mac, 2026-12-07 |
| Rack on the M1 | `rig/m1/cv-rack.mjs`, memory *ask before restarting Rack* | Rack runs on the M1 with trowaSoft cvOSCcv; never restart it without asking |
| licences | positron and voltergeist | both MIT; both repositories are **public** (MEASURED: GitHub API answered 200 with no token for both) |

## 2. The shape

### 2.1 Bullfrog: one module (recommended)

- **Why one.** The instrument is one circuit with normals across sections: GATE 1 and 2 hear the manual gate, the
  back GATE IN and MIDI together; IN 1 to 3 are normalled to the VCO and noise; VCF AUDIO IN and VCA AUDIO IN are
  normalled to the voice card; the modwheel reaches CV2. `bullfrog.dsp` models all of it as one graph with
  one-sample feedback (READ). Split into Rack modules, each internal normal would need a cable or an expander, and
  the panel would stop being the Bullfrog's panel.
- **Width.** MEASURED (scratchpad `spacing.mjs` over `traced.mjs`): the panel box is 1455 by 776 px. Scaled so the
  sections (y 260 to 984 px) fill 118 mm of the 128.5 mm height, leaving about 5 mm top and bottom for screws, the
  scale is 0.163 mm per px and the box is 237 mm wide: **47 HP** (238.76 mm). Rack has no width limit (INFERRED from
  the Panel page giving width only as *"a desired multiple of 5.08 mm"*).
- **The back.** Rack has no back panel. AUDIO OUT, CV IN and GATE IN move onto the front, into the band where the
  voice card slot is drawn (x 717 to 1037 px, y 282 to 304 px, empty furniture in Rack). PHONES OUT is the same
  signal as AUDIO OUT (`bullfrog.dsp`: `PHONES = x`) and is dropped. MIDI IN is not a jack in Rack: VCV's own
  MIDI-CV module feeds CV IN and GATE IN, and its MOD output into CV2 IN stands for the modwheel. CONFIG, BOOT, USB
  and power have no meaning in Rack. This is the one place the module's face differs from the instrument, and the
  module's manual says so (INFERRED: a design decision).
- **Polyphony.** Monophonic, as the instrument. Audio inputs sum their channels, CV inputs read channel 0, as the
  Voltage Standards page asks (READ). A 16-voice build is cheap later (2.24 % of a core per voice in wasm, MEASURED
  by `render-test.mjs`), and not asked for.

### 2.2 Formant: one module per panel kind (recommended)

Nine kinds from the book's basic system (READ, `formant.mjs`): VCO (6U, three of them), VCF 12 dB (6U), VCF 24 dB
(6U), RFM (6U), ADSR (3U, two), DUAL VCA (3U), LFOs (3U, three in one panel), NOISE (3U), COM (3U). Plus a small
**KEY** module (INFERRED: new) standing for the keyboard case: CV and GATE inputs from VCV's MIDI-CV, giving KOV and
the gate to the bus.

- **Why not one big module.** The Formant is modular in the literal sense: the book's point is build as many or as
  few modules as you like, and the studio's unit is a row of panels in an unknown order (READ, `traced.mjs` RACK).
  One module would fix the count (three VCOs, two ADSRs) and the order, and a 250 HP module is unusable on a laptop
  screen. Separate modules let Rack do what the housing did.
- **The hardwired normals: a "Formant bus" over expanders.** The housing wires signals with no cord: KOV and the
  gate to every VCO, VCF and ADSR; each VCO's IOS line into every VCF; ENV from the ADSRs; VCF to VCA; VCA to COM
  (READ, `formant.mjs` `signals`, `wired`, `gives`). VCV's expander API passes a message between adjacent modules
  with *"1-sample latency"* (READ, `include/engine/Module.hpp` in the Rack SDK, `struct Expander`). So each Formant
  module reads the bus from its left neighbour, adds what its `gives` says, and passes it right; what it `wired`
  reads, it reads from the bus. Placed side by side they behave as the housing; moved apart, the bus breaks and only
  front cables remain, which is honest. The bus struct is generated from the description's `signals`, so it cannot
  drift from `formant.mjs`. One sample per hop across up to 13 modules is 0.27 ms at 48 kHz (INFERRED arithmetic),
  irrelevant for KOV and envelopes, and the book's IOS audio lines carry no feedback loop.
- **Which ADSR feeds which filter** is *"in the wiring diagram, not read"* (READ, `formant.mjs`). The bus will carry
  ENV 1 and ENV 2 separately and each VCF and the VCA gets a right-click choice until the book's p.99 is read.

## 3. The DSP

### 3.1 Bullfrog from `bullfrog.dsp`

- **The jack becomes a real input with a normal.** Today `jack(i) = S : ba.selectn(NS, i)` with the index in an
  `nentry` (READ). For Rack each input jack is a Faust audio input plus a `connected` flag the module sets from
  `inputs[k].isConnected()`, and the jack reads `select2(connected, normal, external)`, where `normal` is the source
  the description names (`in1` to `vcosine`, `gate1` to the gate sum, `vcfin` to `voicecard`, otherwise silent). This
  is Rack's own `getNormalVoltage(normal)` (READ, `Port.hpp`), done inside the Faust graph so the normal can be an
  internal signal.
- **One source, two front ends.** Split the file into `bullfrog-core.lib` (everything in `core` with `jack` as a
  parameter) and two thin programs: `bullfrog.dsp` for the browser and the Pi (index selectors, as today, so the
  page and `render-test.mjs` do not change) and `bullfrog-rack.dsp` (external inputs and flags). Every output jack
  becomes a Faust output channel, so the module has 33 Faust inputs (30 front jacks plus CV IN, GATE IN and the
  MANUAL GATE button) and 21 outputs. (INFERRED counts from `bullfrog.mjs`; the generator counts them for real.)
- **Self-patching is still one sample.** In `bullfrog.dsp` every source is fed back through one `~`, so a cable
  reads last sample's value. A VCV cable delivers what was written in the previous engine step (INFERRED from the
  expander comment's double buffer and Rack's documented one-sample cable delay, not read today), so MIX OUT into
  SH CV, the photo patch, behaves as it does in the browser.
- **Volts are already volts.** `bullfrog.dsp` says *"1.0 is 1 V"* (READ). So the module passes voltages straight
  through, with no scaling. The Bullfrog's own levels stay: envelopes 0 to 5 V, BP OUT plus and minus 2.5 V, gates
  5 V, audio near plus and minus 5 V. They are below VCV's 10 V gate convention and still trip any Rack input,
  whose Schmitt triggers switch at *"about 0.1 V"* and *"1 to 2 V"* (READ, Voltage Standards). Tooltips state each
  jack's range from the description.
- **The C++ and the engine call.** `faust -lang cpp -os -a rig/vcv/bullfrog-arch.cpp -cn BullfrogDsp -ftz 2`:
  `-os` is the one-sample `frame()` API that faust2vcvrack itself uses (READ, its `FaustModule.cpp` calls
  `fDSP[v].frame(inputs_aux, outputs_aux)`), so Rack's per-sample `process()` costs no block overhead. Controls are
  set by pointer zones, as `posbullfrog-arch.cpp` already does with its stub `UI` struct (READ).
- **Not faust2vcvrack.** READ its script and template: it lays every control out on a generic panel in rows, makes
  every `nentry` a knob (here 30 of them would be jack selectors), multiplies audio by 5 and divides inputs by 5
  (`*zone = cv/10.f`, `outputs_aux[chan]*5.0f`), and writes its own `plugin.json` with `"brand": "Faust"`. None of that
  fits an instrument whose panel and volts are the point. It is the right tool for a quick look at a single generic
  program and nothing more here.

### 3.2 Formant: generic modules in Faust, written fresh

| kind | Faust | ranges from the book (READ, `formant.mjs`) |
| --- | --- | --- |
| VCO | one phase, PolyBLEP saw, square with PW 1 to 99 %, triangle, sine, and SPACED (a second saw; what "spaced" means is read off p.39 before writing); waves summed by five switches; FM and PWM with depth knobs | COARSE plus and minus 5 octaves, FINE, OUT trimmed to about 2.5 V |
| VCF 12 dB | state variable filter, HP, BP, LP switches, HP plus LP gives the notch | OCTAVES plus and minus 5, Q, ENV depth, TM and ES depth |
| VCF 24 dB | the nonlinear ladder already written for the Bullfrog (`ladder` in `bullfrog.dsp`), output taken after 1 to 4 stages for 6 to 24 dB, HP by subtraction | the same controls, slope switch, VCOs or ES source |
| RFM | three resonant band peaks in parallel (fo, Q, A each), bypass | dial 0 to 9 |
| ADSR | linear segments with exponential option later; AD mode runs through on a trigger | A, D, R 10 ms to 20 s, S 0.5 to 5 V, out 0 to 5 V |
| DUAL VCA | gain from ENV plus AM depth, ES level, ENV or OFF | LFO plus and minus 2.5 V at mid gives 100 % |
| LFOs | three: square, saw, triangle; the third two saws in antiphase | plus and minus 2.5 V |
| NOISE | white, a pink filter for COLOURED, a slewed sample and hold for RANDOM | about 2.5 V peak to peak |
| COM | three band tone control and volume into OUT 1 and OUT 2 | |

- **No fidelity work, and why.** The owner's judgement stands: the Formant's value is the patch map, the studio, and
  the book as a teaching text, not its exact sound. So: generic circuits, the book's ranges, and the knobs' dial 0 to
  9 mapped to those ranges. If the studio unit is ever recorded, the same measurement protocol as plan-bullfrog-sound
  §4 applies module by module; nothing here blocks it.
- **Levels.** Inside, the book's volts (about 2.5 V audio, 5 V gates and envelopes), so a cable between two Formant
  modules carries what it carried in 1977. COM OUT 1 is scaled to VCV's plus and minus 5 V audio (READ, Voltage
  Standards) so it meets an Audio module at a sane level (INFERRED: a design decision).
- **Faust, not hand C++.** The same nine programs compile with the vendored libfaust to wasm for
  `/devices/formant/`, which has no sound today (READ, HANDOFF). One source, two homes, the argument that chose
  Faust for the Bullfrog (READ, plan-bullfrog-sound §6b and its summary).

## 4. Panels

### 4.1 One renderer, string out

`panel-svg.mjs` (the kit module plan-panel-abstraction §2.3 and §8 step 2 already plans) is written as
`renderPanel(desc, geom, { ink, parts, units }) => string`, with no DOM and literal attributes, the shape
`bay-svg.mjs` has (READ: *"the patchbay picture as an SVG string with no DOM, for Node, a Worker or a browser"*).

- **In the browser**: the page inserts the string, then adds its interactive layer on top, positioned from the same
  geometry: knob dials from `knob.mjs`'s drawing, jacks that arm and take a cable, and `cables.mjs`.
- **In Node, for Rack**: the same call with `parts: 'print'` draws only what is printed on a real panel (ground,
  section grounds, headings, labels, legends, knob scales and dots, the Bullfrog's frog and grille) and leaves out
  the knobs, jacks, switches and LEDs, because Rack draws its own widgets over the panel. `units: 'mm'` scales to the
  module's HP width and 128.5 mm height.
- **What is not shared, and should not be**: the interactive parts. Rack's widgets are C++ (`RoundHugeBlackKnob`,
  `PJ301MPort`), the page's are DOM and SVG. Only their **positions and kinds** are shared, from the geometry.
- **Two inks** as planned: hardware ink (the instrument's colours) and positron ink. The private Bullfrog build uses
  hardware ink with the traced geometry. A public Formant (§5) would use positron ink with the auto geometry.

### 4.2 Labels as paths

The Panel page says *"All text objects must be converted to paths"* (READ, vcvrack.com/manual/Panel); Rack's SVG
renderer ignores `<text>` (the coordinator's note; consistent with voltergeist writing its labels as paths, READ).

- **Recommended: the vendored resvg-wasm.** Its `toString()` is *"Output usvg-simplified SVG string"* (READ,
  `vendor/resvg-wasm/index.mjs`). MEASURED today (scratchpad `t2p.mjs`): a 10 HP test panel with one `<text>` in
  JetBrains Mono 600, loaded with `workers/view/og/fonts/jetbrains-mono-latin-600-normal.ttf` and no system fonts,
  came back with **0 `<text>` and 3 `<path>` elements in 21 ms**, 5,094 bytes. It also flattens circles to paths,
  which Rack draws fine (INFERRED).
- ⚠️ **Trap MEASURED in the same run**: the output's root says `width="192" height="485.6693"`, unitless pixels at
  96 per inch, while the input said `50.8mm`. Rack reads SVG sizes at 75 per inch (INFERRED from the Rack SDK's
  `mm2px` and `RACK_GRID_HEIGHT` of 380 px for 128.5 mm), so a unitless 192 would read as 65 mm. The step rewrites
  the root `width` and `height` back to millimetres and keeps the `viewBox`, and a check asserts the panel's width
  is a whole number of HP and its height 128.5 mm.
- **The fallback**, should resvg's flattening ever lose something: opentype.js on the same TTFs, as voltergeist's
  `tools/panel.mjs` does, already installed in the local `vgr-tools` image (READ, `docker/tools.Dockerfile`). No
  download either way.
- **Cost**: about 2 hours for `panel-vcv.mjs` (render, flatten, fix the root, write light and dark twins), plus a
  node test: zero `<text>`, size checks, every position inside the panel.

### 4.3 Positions: a generated C++ header, not helper.py

VCV's `helper.py createmodule` reads a hidden components layer of coloured shapes, red params, green inputs, blue
outputs, magenta lights, yellow custom widgets (READ, Panel page), and writes the module's `.cpp` from it.
Recommended instead: Node writes `BullfrogLayout.hpp` (and one per Formant kind), a table of
`{ id, kind, widget, x_mm, y_mm }`, and the module's widget constructor loops over it. Reasons:

1. **helper.py scaffolds once.** It writes the `.cpp` and is not a build step; after the first hand edit,
   regenerating it overwrites code or is not done, and the positions drift. A header is regenerated on every build.
2. **The positions already exist as data** in `traced.mjs`. A coloured layer would be a second copy of them in a
   picture, the same mistake voltergeist's panel tool flags with *"Positions are in mm and must match"* (READ).
3. **It is Python**, and new scripts here are `.mjs` (memory, 2026-11-02).
4. A header can carry the description's ids, so the C++ enums, tooltips (`configInput(k, "CUTOFF CV1 IN")`) and the
   ranges come from the same file: generated, never typed.

### 4.4 Widget sizes against the traced panels

Rack component sizes, MEASURED from the SVGs in `voltergeist/plugins/vcv/.sdk/rack/Rack2Free/res/ComponentLibrary`
(Rack px at 75 per inch): PJ301M 23.7 px = **8.03 mm**; RoundHugeBlackKnob 18.2 mm; RoundLargeBlackKnob 12.2 mm;
RoundBlackKnob 9.6 mm; RoundSmallBlackKnob 7.7 mm; Trimpot 6.0 mm; CKSS 4.7 by 7.0 mm; VCVButton 6.1 mm; MediumLight
3 mm.

**Bullfrog**, MEASURED by `spacing.mjs` from `traced.mjs` (centre to centre):

| scale | width | closest jacks | jack centre to knob skirt | knob skirts |
| --- | --- | --- | --- | --- |
| 128.5 mm for the whole box | 47.4 HP | 9.11 mm (SINE OUT to IN 2) | 7.55 mm (DRY OUT to DRY/WET) | 21.5, 12.6, 9.9 mm |
| 118 mm for the sections (recommended) | 47 HP | about 8.97 mm | about 7.4 mm | about 21.2, 12.4, 9.7 mm |
| 110 mm | 40.6 HP | 7.80 mm, **overlap** | 6.46 mm | 18.4, 10.8, 8.5 mm |

So at the recommended scale two PJ301M bodies on the mixer row sit about **0.9 mm apart**: they fit, tighter than
VCV's *"enough space ... to put your thumbs between them"* (READ, Panel page), and as tight as the hardware's own
mixer row. Knobs map to RoundHugeBlackKnob (TUNE, CUTOFF, VCA OFFSET), RoundLargeBlackKnob (the rest) and
RoundBlackKnob (VOL). Nothing smaller than this scale is possible without moving parts, so the traced layout fixes
the module at 47 HP. The overlap check (`overlaps()` in the renderer) runs on the real Rack widget sizes, not the
traced ones.

**Formant**, MEASURED the same way:

| kind | drawn at 128.5 mm tall | closest jacks | verdict |
| --- | --- | --- | --- |
| VCO, 6U | 6.8 HP | 7.71 mm (ECV to PWM) | **overlaps**, knobs 9 mm |
| VCF, 6U | 6.7 HP | 7.74 mm | **overlaps** |
| VCF 24 dB, 6U | 6.9 HP | 7.91 mm | **overlaps** |
| RFM, 6U | 6.7 HP | one jack per row | knobs 7.4 mm, too small to grip |
| ADSR, NOISE, COM, VCA, LFOs, 3U | 12.9 to 13.4 HP | 14.6 mm or more | fine; LFO jack 8.0 mm from its rate knob's skirt |

- **3U panels: 14 HP.** A Formant panel is 71 mm wide (READ, `traced.mjs`), which is exactly 14 HP (71.12 mm). At
  that true width the book's 3U drawings are 134 to 140 mm tall, so they are drawn at 0.92 to 0.96 of true size,
  centred in 14 HP. Nearly one to one.
- **6U panels: folded, 26 HP.** A 6U panel scaled whole into 128.5 mm puts its jacks on top of each other (above).
  Cut it at the row between FINE/PW and COARSE/OUT and set the two halves side by side, each at the 3U scale: the
  VCO's taller half is 557 px of the 1000 px drawing, so the scale is 0.231 mm per px, each half 12.2 HP on a 13 HP
  field, **26 HP** for the module, and the VCO's jacks 14.2 mm apart (INFERRED arithmetic from MEASURED positions).
  The cut row per kind is data in `traced.mjs` (`fold: y`), so the renderer does it, not a hand.
- **A whole basic system** is then 6 by 14 plus 6 by 26 plus KEY at about 4: about 244 HP, two rows of a Rack
  window, the shape of the book's own drawing (INFERRED).

## 5. The Formant: name, panels and licence

What was found (READ unless marked; none of this is legal advice):

| question | finding | source |
| --- | --- | --- |
| who designed it, who published it | C. Chapman, Elektor Publishers Ltd., May 1977 onward | book 1 title page and preface, `v2in/research/studio/manuals/elektor-formant-book-1.txt` |
| Elektor's terms on published circuits and drawings | *"No part of the articles ... may be reproduced ... without the Publisher's prior written approval"*, extended to *"project software and illustrations including PCBs and their artwork"*; circuits *"for domestic, educational or experimental use only"* | https://www.elektor.com/pages/legal-notice |
| is the name in use today | yes. Erica Synths sells an *Elektor Formant* DIY system, 27 modules, *"in collaboration with Harald Antes of haraldswerk.de"*, shipping since 21 August 2025, 2,300 or 3,000 EUR plus VAT | https://synthanatomy.com/2025/08/erica-synths-formant-legendary-magazine-modular-synth-makes-a-comeback-as-a-modern-diy-kit.html, https://www.thonk.co.uk/shop/erica-elektor-formant/, https://www.ericasynths.lv/news/post/diy-formant-coming-soon/ |
| Elektor's relation to it | Elektor's own podcast: *"Girts Ozolins is an engineer at Erica Synths and has been closely involved in the redevelopment of the Elektor Formant"* (published 2026-05-12) | https://www.elektormagazine.com/news/elektor-formant-eei-59 |
| a formal licence between Erica and Elektor | **not found** in five articles; INFERRED likely, since Elektor promotes it | as above, https://www.soundonsound.com/news/erica-synths-introduce-formant |
| is "Elektor" a registered mark | **not checked**: one search found no record either way; it is the publisher's name and logo in trade, so treat it as a mark | (EUIPO TMview not queried) |
| VCV Library rule | *"You may not clone the brand name, model name, logo, panel design, or layout of components (knobs, ports, switches, etc) of an existing hardware or software product without permission from its owner, regardless of whether these are covered under trademark/copyright law."* Required for the VCV Library | https://vcvrack.com/manual/PluginLicensing |
| an existing Formant in VCV | none found; the one "Formant Filter" in Autodafe's set is an unrelated formant filter | web search 2026-12-09 |

What it means (INFERRED):

1. **The sound is free to model.** Generic circuits written fresh in Faust reproduce no article, no drawing and no
   PCB. Ranges taken from the book are facts.
2. **The book's panel drawings are Elektor's illustrations.** The traced geometry draws the book's layout and its
   printed names. For a public VCV module that is the *"panel design"* and *"layout of components"* the VCV rule names,
   and under Elektor's notice it is an illustration reproduced without approval. Note it is already public on
   https://positron.studio/devices/formant/, as a drawing for study; a distributable module is a step further.
3. **The name "Formant"** is a generic word in synthesis, but "Elektor Formant" and "Formant" are today a product
   name of Erica Synths. A VCV module called Formant would be the *"model name"* the rule names.
4. **So there are two clean routes, and one is better:**
   - **Ask** (better): Girts is the person at Erica who redeveloped it, and Elektor publicly sides with that work. A
     yes from Erica and Elektor makes a public "Elektor Formant for VCV" with the book's panels possible, and might
     interest them (a free VCV version is a tryout for a 3,000 EUR kit). Asked in the same conversation as the
     Bullfrog (§7).
   - **Inspired by** (without asking): our own plugin name and module names (not Elektor, not Formant; for example
     the module kinds by function, VCO, VCF 12, VCF 24, RESONATORS), positron ink, the auto layout from the
     description (its own arrangement, not the book's), and one credit line in the manual: *modelled on the circuits
     of the 1977 Elektor Formant by C. Chapman; not affiliated with Elektor or Erica Synths*. INFERRED to satisfy the
     VCV rule, since nothing is cloned; a nominative credit is ordinary practice, not checked with anyone.
5. **Until one of those is settled the Formant stays private too**, beside the Bullfrog (§6). Nothing about it is
   urgent.

## 6. Where it lives, and how the Bullfrog stays private

- **Not in voltergeist's plugin.** voltergeist is public and MIT, its `dist/` files are offered for download (READ,
  its README "Install"), and its plugin is about transport, not instruments. Adding instruments would also make a
  voltergeist release carry them.
- **Not in positron.** positron is public (MEASURED). Its generic pieces stay in it: `panel-svg.mjs`,
  `panel-vcv.mjs` (description plus geometry to VCV panel SVG and layout header), the Faust core libraries, which are
  already public (`bullfrog.dsp` is served on positron.studio today).
- **A new private repository, `kristjanjansen/positron-vcv`** (INFERRED name), private as
  `kristjanjansen/research` is (READ, HANDOFF). Two plugin folders:
  - `bullfrog/`: slug `PositronBullfrogResearch`, `"license": "proprietary"` (the manifest's word for freeware,
    READ, vcvrack.com/manual/Manifest), name and brand carrying no Erica word in a way a search finds (the panel says
    BULLFROG because the panel is the instrument's).
  - `formant/`: until §5 is settled. If it goes public, `git filter-repo --subdirectory-filter formant` into its own
    public repository, so the Bullfrog's history never travels with it.
- **Inputs come in by copy, pinned.** A script in the private repo copies from positron at a named commit (the
  shape of `demo/export-kit.mjs`, READ, HANDOFF 2026-12-08): the `.lib` files, the descriptions, the traced
  geometry, `panel-svg.mjs`, `panel-vcv.mjs`, the fonts. It writes the commit into a stamp, as `kit.json` does.
- **Guards, because a leak cannot be recalled** (the same reasoning as the Circuit pack, positron CLAUDE.md):
  1. `build.sh` in the private repo refuses to run unless `gh api repos/<owner>/<repo> --jq .private` answers `true`.
  2. `dist/` is git-ignored; no workflow, no release, no tag pushes artefacts anywhere.
  3. positron's and voltergeist's build checks gain one line each: refuse any `.vcvplugin` in the tree, and any
     `plugin.json` whose modules mention Bullfrog.
  4. Handing it over: the file itself, directly (mail or AirDrop) to Girts or onto the M1, never a URL on
     positron.studio, R2 or a public gist.
- ⚠️ **What is already public, and the plan does not change it**: `/devices/bullfrog/` draws Erica's panel layout
  from Erica's patch sheet and plays the emulation, and its sources are in the public repository. That is a study
  page, not a module, and the VCV rule binds only the VCV Library. It is still the first thing to tell Girts (§7),
  because it is the part he can already see.

## 7. The Girts demo

**What to show**, in this order, about 20 minutes:

1. **https://positron.studio/devices/bullfrog/**: the panel drawn from Erica's own patch sheet, the five presets from
   the manual playing through one Faust program, the filter's real self-oscillation.
2. **The Bullfrog in VCV Rack on the M1** (or the owner's Mac): the same five presets as `.vcv` patches, then patched
   with Rack's own modules (a sequencer into CV IN and GATE IN, a scope on EG1 OUT), and self-patches (MIX OUT into
   SH CV, the studio photo's patch).
3. **Into the real one**: voltergeist TX in Rack sends CV and gates over UDP to the Pi (or straight to a
   `receive` on the GP8413 DAC once wired), into the studio Bullfrog's CV IN and GATE IN; the software and the
   hardware side by side on the same patch. The DAC wiring is a BACKLOG item; until it lands, MIDI over USB from
   Rack's MIDI-CV path is the fallback (READ, HANDOFF 2026-12-08: *"MIDI works today"*).
4. **The Formant modules**, briefly, with the book's panels: the reason to ask about the Formant too.

**What to ask**:

- Is a private research module of the Bullfrog all right with Erica, and is the public browser page all right?
- Would Erica want it: kept private, given to Erica, or published by Erica as an official VCV module for the
  Bullfrog (an educational instrument, which a free VCV twin suits)?
- The VCF and the delay: schematics, or at least the topology around the AS3109 and whether the delay is a PT2399
  (READ, plan-bullfrog-sound §3.1: no Bullfrog schematic is public; Erica open-sourced its DIY range).
- The voice card's connection points (manual p.73), which internal nodes they expose and at what levels.
- The Formant: may a VCV version use the Elektor Formant name and the book's panels, and is that Erica's to grant,
  Elektor's, or both? Or would Erica rather we keep to our own name and panels?

## 8. Build and tests

### 8.1 Build path

- **The containers exist** (MEASURED, `docker images`): `vgr-build` 1.54 GB (clang 19, lld, mingw, the cross
  toolchains), `vgr-lin` 868 MB (glibc 2.31, so Rack loads the Linux plugin), `vgr-rack` 324 MB (Rack Free 2.6.6 for
  Linux), `vgr-tools` 219 MB (node, opentype.js, rsvg-convert). The Rack SDKs for mac-arm64, mac-x64, lin-x64 and
  win-x64 are unpacked in voltergeist's `.sdk/` (187 MB, READ `du`). The private repo mounts them read only; nothing
  is downloaded again.
- **The plugin build** is voltergeist's `build.sh` and `Makefile` with the slug and sources changed: mac-arm64 first
  (the M1 and the owner's Mac), lin-x64 for the headless check, Windows only if Girts asks.
- **No native compile on the laptop**, which kills what it compiles (READ, voltergeist SKILL.md *"Native C compiles
  only in containers"*, positron LESSONS §80 via plan-vcv-modules §8).

### 8.2 Where Faust's C++ comes from

| option | download | notes |
| --- | --- | --- |
| **a `vgr-faust` image on `debian:sid-slim` with apt's `faust`** (recommended) | `faust` 19.6 MB and `faust-common` 44.8 MB packages (READ, packages.debian.org, trixie arm64 sizes; sid's should be similar) plus dependencies; INFERRED 100 to 200 MB pulled | sid has **2.88.0**, trixie 2.79.3 (READ, sources.debian.org API). The vendored compiler is 2.89.2, so the C++ build is checked against the wasm render (§8.3) |
| Faust 2.89.2 built from its git tag in a container, C++ backend only | the source and cmake; INFERRED 50 to 150 MB and 20 to 40 minutes of compile | the exact version the browser runs; more work, do only if 2.88 disagrees |
| on the Pi | `apt install faust`, Trixie 2.79.3 | `pi.md` already plans it for the board; older than the vendored one, and the Pi is a live service |
| on the M1 | Homebrew `faust` or Faust's macOS release | not checked whether the M1 has it; the M1 is somebody's working machine |
| Cmajor output through `cmaj generate --target=cpp` | the Cmajor toolchain | the vendored libfaust emits cmajor today (READ, `pi.md`); untried, one more compiler in the chain |

Latest Faust release is 2.95.5 (READ, GitHub's latest-release redirect). Not needed.

The generated `.cpp` is committed in the private repo beside its `.dsp`, stamped with the `.dsp`'s sha256 and the
Faust version, like `bullfrog-aot.json` (READ, `build-aot.mjs`), so a plugin build needs no Faust at all and a
`--check` refuses a stale file.

### 8.3 Tests

- **The DSP, no Rack (the main test).** A small C++ program in `vgr-build` links the generated class, plays the
  same takes `render-test.mjs` plays (the five presets, the self-oscillation, the delay clicks), and writes raw
  float files; node reads them with `rig/bullfrog/engine/render.mjs`'s measures and compares them with the wasm
  render of `bullfrog.dsp`. Pass: the same 43 checks, plus per take a level difference under 0.1 dB and a pitch
  difference under 1 cent (INFERRED thresholds; noise takes compared by spectrum, not sample by sample). Under ASan
  and UBSan too, as voltergeist's tests run.
- **Normalling.** A table test from `bullfrog.mjs`: for every input, unpatched it reads its normal, patched it reads
  the cable. Generated from the description, so a new normal is tested without writing a test.
- **Sabotage**, voltergeist's habit (READ, `sabotage.sh`): break one normal, one output index, one volt scale; each
  must be caught.
- **Headless Rack.** VCV does have one: `Rack -h` (READ, voltergeist `rack-headless.sh`, ran 2026-12-07). It proves
  the plugin loads, the module constructs, a patch with it runs and quits with exit 0, under amd64 emulation in
  `vgr-rack`. It does not give audio: headless Rack has no audio device and steps on a fallback thread at about 0.76
  to 0.9 of real time (READ, `vcv.md`). A hidden `Probe` module in a test build could write its input to a file to
  close that gap (INFERRED, not needed for the first pass).
- **Panel checks in node**: zero `<text>`, root size in mm with whole HP, every widget inside the panel and no two
  widgets overlapping at Rack's real sizes (§4.4), the header and the SVG from the same geometry.
- **By eye and ear, on the M1**: the mac-arm64 build in Rack, one look at the panel and the five presets. Rack on the
  M1 is not restarted without asking (memory, 2026-12-01), so this is one batched restart with the owner's OK.
- **Leave nothing running**: every container `--rm`, `docker ps` empty after a run (positron CLAUDE.md).

## 9. Order of work and cost

Hours are INFERRED, from the size of the files read and from voltergeist's plugin (two modules, built and tested in
about two sessions).

| step | what | hours | needs |
| --- | --- | --- | --- |
| 1 | `panel-svg.mjs` as a string renderer (already plan-panel-abstraction step 2; counted there, not here) | (16) | |
| 2 | `panel-vcv.mjs`: print-only render, resvg flatten, mm root, layout header, node checks | 4 | |
| 3 | Bullfrog: split `bullfrog.dsp` into core lib plus browser program; `render-test.mjs` still 43 ok | 3 | |
| 4 | `bullfrog-rack.dsp`, the architecture file, the module class, the back jacks in the slot band | 6 | |
| 5 | `vgr-faust` image, C++ generated and stamped | 1, plus the pull | **a fixed line** |
| 6 | DSP test against wasm, normalling table, sabotage, ASan | 5 | |
| 7 | private repo, copy script, guards, build for mac-arm64 and lin-x64, headless load | 4 | owner creates the private repo (personal account) |
| 8 | first look on the M1, five presets as `.vcv` patches | 2 | **owner**, one Rack restart |
| 9 | Girts demo prepared (§7) | 3 | owner contacts Girts |
| | **Bullfrog subtotal** | **about 22 to 30** | |
| 10 | Formant: nine Faust programs, generic, book ranges, node render checks | 16 to 20 | |
| 11 | the Formant bus (expanders) generated from `signals`, KEY module | 5 | read book p.99 for ENV routing |
| 12 | 3U at 14 HP, 6U folded at 26 HP (`fold` rows in `traced.mjs`), headers | 5 | |
| 13 | the same programs on `/devices/formant/` in the browser | 4 | |
| 14 | tests and the M1 look | 5 | owner |
| | **Formant subtotal** | **about 35 to 45** | |
| 15 | public Formant, if §5 allows: own name, auto layout, positron ink, its own repo, VCV Library issue | 6 to 10 | an answer from Girts, or the owner's choice of the inspired-by route |

Order: steps 1 to 9 first (the Bullfrog is the one with a person waiting at the end), Formant after, the public step
last and only on an answer.

**What needs the owner**: the fixed-line moment for the Faust pull; creating the private repository as
`kristjanjansen`; the one Rack restart on the M1; contacting Girts; the Formant naming choice.

**Out of reach**: fidelity to the studio Bullfrog before the studio visit (plan-bullfrog-sound §6); the Bullfrog's
filter and delay as circuits, without Erica's schematics; Windows (no Windows machine has run voltergeist's plugin
either, READ); audio from headless Rack; a Bullfrog voice card in Rack.

## 10. Not settled

1. **Whether Erica and Elektor have a licence between them**, and so who can say yes to a VCV Formant. Not found
   in print; Girts knows.
2. **Whether "Elektor" is a registered mark**: EUIPO's TMview was not queried. Treat it as one.
3. **Rack's one-sample cable delay** is stated here from knowledge and from the expander comment's double buffer,
   not read on a VCV page today; the DSP test with a self-patch measures it in the first headless run with a probe.
4. **Faust 2.88 against 2.89.2**: whether the older compiler accepts `bullfrog.dsp` unchanged and renders within
   the thresholds. The first `vgr-faust` run answers it.
5. **What SPACED means on the VCO** (p.39) and **which ADSR feeds which filter** (p.99): read the book's pages
   before writing those two programs.
6. **Whether resvg's flattening keeps everything the hardware ink draws** (gradients, the frog, the grille): MEASURED
   only on text, a rectangle and a circle. The first full Bullfrog panel answers it; opentype.js is the fallback.
7. **Whether the public `/devices/bullfrog/` page is all right with Erica.** It is public today and this plan does
   not change it; the answer comes from the Girts conversation.

## 11. Sources

- Faust: `faust2vcvrack` script, https://github.com/grame-cncm/faust/blob/master-dev/tools/faust2appls/faust2vcvrack;
  its README, https://github.com/grame-cncm/faust/blob/master-dev/architecture/vcvrack/README.md; its template
  module, https://github.com/grame-cncm/faust/blob/master-dev/architecture/vcvrack/template/src/FaustModule.cpp
  (all read 2026-12-09). Latest release 2.95.5, https://github.com/grame-cncm/faust/releases/latest.
- Debian Faust: https://sources.debian.org/api/src/faust/ (trixie 2.79.3, sid and forky 2.88.0);
  https://packages.debian.org/trixie/arm64/faust/download (19.6 MB), faust-common (44.8 MB).
- VCV: Panels, https://vcvrack.com/manual/Panel; Voltage Standards, https://vcvrack.com/manual/VoltageStandards;
  Manifest, https://vcvrack.com/manual/Manifest; Plugin Licensing and the Plugin Ethics Guidelines,
  https://vcvrack.com/manual/PluginLicensing; the Library's submission rule, https://github.com/VCVRack/library.
  Rack SDK 2.6.6 headers `engine/Module.hpp` (Expander) and `engine/Port.hpp` (getNormalVoltage), and the Component
  Library SVGs, from voltergeist's `.sdk/`.
- Formant: Elektor book 1, C. Chapman (v2in research); Elektor legal notice, https://www.elektor.com/pages/legal-notice;
  Erica's kit, https://www.ericasynths.lv/news/post/diy-formant-coming-soon/,
  https://synthanatomy.com/2025/08/erica-synths-formant-legendary-magazine-modular-synth-makes-a-comeback-as-a-modern-diy-kit.html,
  https://www.thonk.co.uk/shop/erica-elektor-formant/, https://www.soundonsound.com/news/erica-synths-introduce-formant;
  Elektor's podcast, https://www.elektormagazine.com/news/elektor-formant-eei-59.
- positron: plans/plan-panel-abstraction.md, plans/plan-bullfrog-sound.md, plans/plan-vcv-modules.md (licences §3,
  where Rack can run §8), HANDOFF.md 2026-12-08 and 2026-12-09.
- voltergeist: plugins/vcv/ (README.md, Makefile, build.sh, docker/, plugin.json, tools/panel.mjs,
  test/rack-headless.sh), skills/voltergeist-develop/SKILL.md and vcv.md.
- Measured today, scratchpad scripts (not in the repository): `spacing.mjs` (jack and knob spacing at Rack scales),
  `t2p.mjs` (resvg text to paths), `docker images`, the GitHub API visibility of both repositories.
