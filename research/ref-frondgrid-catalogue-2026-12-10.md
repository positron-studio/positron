# Reference: Frond Grid, the whole catalogue against positron (2026-12-10)

Read 2026-12-10 with WebFetch only (no browser, no video, no sound): the front page https://frondgrid.com/ and all 17
product pages below. The fetch tool summarises a page, so the maker's words here are short and close to the page but
not checked character by character. STIPPLE is in `research/ref-frondgrid-stipple-2026-12-10.md` and is not redone.
SEEN is on the product page; GUESSED is how it probably works, not checked. The positron side was found by grep over
`demo/`, `plans/`, `research/`, `lessons/` and `~/personal/voltergeist` on the same day.

Every product is a macOS AU and VST3 (often standalone and Windows too), US$35 to 49, SIX MATERIALS pay what you
want. URLs all answered at `https://frondgrid.com/<name>/`, except three without the dash: `/oddparts/`,
`/bubblestudio/`, `/sixmaterials/`.

## The catalogue, one by one

| product | maker's line (SEEN) | core mechanism (SEEN) | positron today | verdict |
| --- | --- | --- | --- | --- |
| [PSI](https://frondgrid.com/psi/) | one quantum particle, and every place it might be is a note | a particle moves between a few places with walls between them; each place is a note, louder the likelier the particle is there; keys drop it, a measurement fires a note | nothing (grep for quantum, probability walk finds nothing musical) | new idea; a small concept page with SuperCollider voices per place |
| [GEAR FLOOR](https://frondgrid.com/gear-floor/) | clockwork music | gears and cams on belts turn at exact ratios from one motor; marked teeth hit strikers, so the cycle length is the product of the ratios (a 96 part machine repeats after 38 hours) | nothing as clockwork; `plans/plan-loop-ui.md` cites Patterning's loops "arranged in orbits" of different lengths | new idea, strong; also has a browser edition, the only one in the catalogue |
| [RELAY](https://frondgrid.com/relay/) | move the drums to reroute the next hit | drums on a map joined by lines; a trigger travels a line, fires the drum it reaches, which sends new triggers on its links; line length is travel time | the patchbay itself: nodes, ports and links drawn by `createPatchbay`; https://positron.studio/drums/machine/ pulls a drum's wire to silence it, but triggers do not travel links | new idea, closest to positron's own vocabulary |
| [FIELD](https://frondgrid.com/field/) | add short sounds in the gaps between hits | detects attacks in a track and fills the gaps with short samples by DENSITY and GRAIN | onset detection exists in `demo/radio/tempo.mjs` (https://positron.studio/radio/tempo/); https://positron.studio/granulator/beat/ puts grains on the beats it hears | partly there; filling the gaps is the missing half |
| [MAGMA](https://frondgrid.com/magma/) | shape the pressure curve as you play | pressure builds while a key is held and drives pitch and tone along a drawn curve; a volcano section sets resonance | aftertouch only as MIDI kinds (`demo/shell/midi-kinds.mjs`); held time as a modulator not found | not relevant beyond "held time is a control" |
| [BUTTERFLY](https://frondgrid.com/butterfly/) | shape chords and audio slices with orbits | a held chord is played in the order a chaotic 3D orbit crosses regions; ORDER to CHAOS slider | none as an arpeggiator; https://positron.studio/synth/dots/ draws notes as arcs on a ring | new idea, pairs with GEAR FLOOR (geometry decides note order) |
| [MERGER](https://frondgrid.com/merger/) | gravity bends orbits and turns collisions into rhythm | bodies orbit gravity wells; each collision is a drum hit whose pitch is the merged mass; 8 pads and 16 steps beside the field | nothing (gravity only appears as cable sag in `demo/shell/cables.mjs`) | new idea; heavier physics than needed for a concept page |
| [MACH ORBIT](https://frondgrid.com/mach-orbit/) | move orbits to shift position and delay | three bands each on a Kepler orbit round the listener; distance is delay, approach is Doppler pitch | the cast's `lorbit`, a slowly moving stereo field on the post bus (`plans/plan-cast-variety.md` 2.14) | partly there, as an effect with no picture |
| [FLOW](https://frondgrid.com/flow/) | draw how each note slides between chords | each voice of a progression is a line; you draw the bend curve between chords from 62 shapes | chords and voice leading in `/nola/` (unlisted, `demo/shell/suggest.mjs`, `plans/plan-better-chords-2026-09-25.md`, `plans/plan-key-detection-2.md`); no drawn glides | new idea on top of nola |
| [COLONY](https://frondgrid.com/colony/) | draw cells that play notes as they grow | 32 x 24 Game of Life (and 7 other rules); a birth plays a note by its row, column is pan, deaths are noise grains | only a mention: `19_CA_Sequencer` in `research/pico-synths-and-cv-2026-10-04.md`; https://positron.studio/drums/camera/ is the nearest grid that plays itself | new idea, cheapest to build |
| [ODD PARTS](https://frondgrid.com/oddparts/) | rewire a circuit to change its sound | a circuit solved by nodal analysis while it plays; real and invented parts wired INPUT to OUTPUT; V x I plots per part | https://positron.studio/devices/formant/ (Formant panels in Faust, click two jacks for a cable); `plans/plan-bends.md` (circuit bending as a link transform) | partly there and planned |
| [BUBBLE STUDIO](https://frondgrid.com/bubblestudio/) | play the sound of a bubble film in motion | up to 560 simulated bubbles pushed by notes or audio; tools TOUCH, GROW, BREAK, STIR | nothing ("bubble" in the repo is UI) | not relevant now |
| [WEFT](https://frondgrid.com/weft/) | play a phrase inside a held note | the last eight notes are woven back into the next held note as a moving phrase | `code/piano` loops by the sustain pedal (https://positron.studio/code/piano/) | not relevant beyond that echo |
| [SPRIG](https://frondgrid.com/sprig/) | draw a line for the top note of an arpeggio | a drawn contour becomes the arpeggio's top note over a chosen progression with reharmonisation | `/nola/` chords; https://positron.studio/draw/ records a drawn line (not musical) | new idea, small, pairs with FLOW |
| [MOSAIC](https://frondgrid.com/mosaic/) | keep the rhythm and swap the drum sounds | sorts hits into up to four roles by brightness and swaps each for a sample from 7,500 | https://positron.studio/drums/samples/ (packs as named rows); onset finding in tempo.mjs | partly there |
| [CUT](https://frondgrid.com/cut/) | cut a loop and move its slices on the beat | slices at attacks and reorders them on the grid; 999 seeds; lines from old to new slice place | beat finding in tempo.mjs; granulator marks where each grain read the wave (https://positron.studio/granulator/grains/) | partly there; the reorder and the line picture are missing |
| [SIX MATERIALS](https://frondgrid.com/sixmaterials/) | shape timbre by moving across harmonics | 8 whole number overtones per note, six loudness and decay profiles, a touch surface moves across them | https://positron.studio/synth/sound/ (one voice, every knob on a wire); no additive voice found | small new idea; a free product, so a fair one to study |

## Top 5 matches

1. **RELAY**. Triggers travelling links between drums is the patchbay made rhythmic: a link already has a length on
   the screen, so a link's length as travel time is one new property, and moving a node reroutes the beat. It would
   sit under `drums/` beside https://positron.studio/drums/machine/ and reuse `createBay` as it is.
2. **GEAR FLOOR**. Ratios as rhythm (a cycle as long as the product of the gear ratios) is the clockwork view of the
   polymeter that `plans/plan-loop-ui.md` already studies through Patterning. It is also the one product with a
   browser edition, so the maker has a web screen for it, as positron does. voltergeist's clock and gate streams
   (`src/clock.mjs`, `src/signals.mjs`) could carry each gear's tick to a Pi or VCV Rack as a gate.
3. **COLONY**. The cheapest new page: a cell grid, one rule, a birth plays a SuperCollider note by row. It follows
   https://positron.studio/drums/camera/ (a picture plays as a grid) and the step grid kit (`demo/shell/step-grid.mjs`).
4. **CUT plus FIELD**. Both start from attack detection, which positron already has and measured
   (`demo/radio/tempo.mjs`, `plans/plan-beat-detection.md`). CUT's picture, a line from each slice's old place to its
   new one, is the granulator's "where each grain read" readout turned into a rearrangement.
5. **ODD PARTS**. https://positron.studio/devices/formant/ already wires panels with cables, and `plans/plan-bends.md`
   wants faults as a link transform; a live circuit solve per part is the deeper version of both. GUESSED: a small
   nodal solver in Faust or JS is feasible for a handful of parts, not measured.

Near misses: FLOW and SPRIG belong together on top of `/nola/` (drawn glides and a drawn top line), and MACH ORBIT's
picture is what the cast's `lorbit` lacks.

## Shared UI patterns

- **The screen is the instrument, not a panel beside it.** Every product puts one simulated world in the middle
  (orbits, a floor of gears, a map of drums, a cell board, a circuit) and the knobs at the edge. positron's concept
  pages do the same with the patchbay picture; the difference is that Frond Grid's world moves on its own.
- **What played is drawn where it happened.** STIPPLE's last two seconds strip, FIELD's red boxes on the attacks it
  filled and a grid of 144 sounds lighting as each plays, CUT's lines from old slice to new, BUTTERFLY's orbit lighting
  the region it crosses. positron's matching habit is the granulator's grain marks and the recorder's note table.
- **A seed, a dice and favourites.** STIPPLE's NEW SEED, CUT's 999 seeds with slots A to D, FIELD's GENERATE: chance
  is always repeatable. positron's step grid has no seed today.
- **MOD lanes that act like a hand.** PSI, GEAR FLOOR and BUBBLE STUDIO automate the same gestures a person makes
  (drag, touch, stir), which is the slider automation idea in `plans/plan-slider-automation.md` in a different costume.
- **Look.** Monochrome or near it, all caps small sans labels, hairline grids, one filled state per group. Close to
  positron's kit.

Not seen: any video or sound, any manual, prices beyond the pages, and how each simulation is really computed.
