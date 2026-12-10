# Reference: Frond Grid, FIELD browser demo (2026-12-10)

Link: https://frondgrid.com/try/field/ (product page https://frondgrid.com/field/, US$39, in the Frond 9 bundle).
Read 2026-12-10 in Chrome: the cover, the page text, the loaded resources and the two scripts' text. START was not
pressed, because it plays sound in the owner's own Chrome, so nothing was heard and the panel behind START was read
from the DOM, not seen. SEEN is on the page or in its code; GUESSED is not checked.

Two reasons to keep it: what FIELD does is a positron idea (sound placed only in the gaps of a track), and how the
demo is built is the plug-in route `plans/plan-daw-plugins.md` recommends, shipped.

## What it does (SEEN, the maker's words, shortened)

- Reads the track in 5 ms slices and marks a hit wherever a slice is louder than 1.85 times its running average.
- About 60 ms around each hit is closed. Its own sounds go only into the open time. One that lands on a hit slides
  later by a 32nd note; if there is still no room it is not played.
- Between the hits it moves through nine phases (DRIFT, RUPTURE, VOID and PEEL named), holding each for a random
  length. The sound family and the rhythm turn on clocks of their own, so the added part does not settle into a loop.
- Eight words push it while it plays: SCATTER, SINK, LOOSEN, FLIP, GAP, REPEAT, REVERSE, ALIGN (`INTERVENE 1-8`).
- The demo plays over their 2 minute Field Drone with 35 of the sounds; own track, recording, export and MOD are
  in the full version, and the engine itself refuses them too.

## The panel (SEEN in the DOM, behind START)

- Six sound families with weights: PLUCK 80, RESONANCE 85, CONTACT 70, FRAGMENT 70, CIRCUIT 55, TEXTURE 75. About 80
  named sounds in all (HARP FRAGMENT, GLASS RIM, ESCAPEMENT, PACKET LOSS, CODEC FRAGMENT, FSK, SAND COLLAPSE...).
  Each sound has LEVEL, PITCH, LENGTH, PAN, MUTE, and plays from keys A to K.
- SOUND: DENSITY, GRAIN, FRACTURE, SWARM, RANDOM, EVOLVE, SWING.
- FX on the added sounds only: EVEN, SOFT, BLUR, SURFACE, CONTOUR, RESON., BEND, FOLD, CRUSH, ECHO, TONE, WIDTH.
- RHYTHM modes: EVOLVE, SPARSE, 3/5/7, BROKEN REPEAT, SPEEDING UP, LOOSEN, OFF-GRID, ALIGN, MICRO CUTS, and a
  16 step row with CHANCE, PIN, ERASE, MUTATE, CLEAR.
- SPACE (L/R, DEPTH) and CIRCLE (ANGLE, FOCUS): placing sounds around the listener.
- MIX: FIT 70, TRACK 78, ADDED 75. AUTO and GAPS on.
- MOTION NOW: each knob that moves by itself is listed with its shape, period and depth, for example
  `DENSITY 65 SINE 8 BARS -18`, `FRACTURE 58 RANDOM 4 BARS +28`, `ECHO 47 RAMP 1 BAR +25`. Ten were moving.
- REC ON BAR, EXPORT, OPEN.

The cover (SEEN, animated, silent): the track as a waveform of vertical lines, past in black and future in grey, a
red playhead labelled FIELD, and each added sound as a small red square above the track at the time it played,
filled while it sounds. "What played" again, drawn where it happened.

## How it is built (SEEN in the code)

- `field.js` (122 kB) is the plug-in's own UI page. Its header: the native host (`Main.mm`) talks to the page only
  through `send(type, ...)` and `window.setCatalog`, `setSong`, `updateField`, `applySession`,
  `FieldSession.snapshot()`. The page posts through `window.webkit.messageHandlers.field.postMessage`, which is
  WKWebView's bridge. Messages seen: `param`, `sound`, `open`, `seed`, `audition`, `place`, `play`, `record`, `save`,
  `intent`, `touch`, `dragrect`, `seek`, `ready`.
- `demo.js` (26 kB): *"connects the unchanged FIELD 1.1.1 page (field.js) to the engine in an AudioWorklet"*. It
  provides the same `webkit.messageHandlers` bridge the page expects, so the plug-in UI runs in a browser untouched.
- The engine is `engine.wasm`, 94 kB, in an AudioWorklet. The sounds are `sounds.json`, 1.6 MB; the track an MP3 of
  3.3 MB; the catalogue two JSON files. GUESSED: the same C or C++ core builds natively for the plug-in and to wasm
  for the demo.

## How it maps to positron

| idea | positron today | what it would take |
| --- | --- | --- |
| hit detection by slice energy against a running average | onset and tempo work on https://positron.studio/radio/tempo/ (`demo/radio/tempo.mjs`), `plans/plan-beat-detection.md` | reuse it; the 1.85 ratio and 5 ms slice are a known working setting to start from |
| sound only in the gaps, a hit closes a window | nothing | a scheduler that asks "is this time open" before placing; a node with the track in and the added part out |
| phases held for a random length, clocks of their own | the cast's planner (`demo/radio/cast/life.mjs`) moves through states over time | the same idea at bar scale |
| MOTION NOW list | knobs do not show their own movement | a readout of every moving knob with shape, period and depth |
| one UI page for plug-in and web, host bridged by messages | pages are web only | the route in `plans/plan-daw-plugins.md`; FIELD is evidence it ships |

Not seen: the sound, the panel's layout once started, and whether the native engine is the same code as the wasm.
