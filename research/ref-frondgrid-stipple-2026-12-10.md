# Reference: Frond Grid, STIPPLE (Instagram, 2026-12-10)

Link: https://www.instagram.com/p/Dgwz3tuHG2J/ (one video with sound, needs an Instagram login). Product page:
https://frondgrid.com/stipple/. Read 2026-12-10 in Chrome: the caption, a zoomed still of the plug-in's screen
from the video, the maker's profile, the front page and the product page. The video was not played with sound.
SEEN is on the screen or in the maker's own words; GUESSED is how it probably works, not checked.

Brief for an agent designing rhythm in positron: one control from strict time to a beat falling apart, and a
readout of where each hit really landed.

## What it is

A drum machine plug-in (AU and VST3 on macOS 12+, x64 VST3 on Windows with the WebView2 runtime, so the screen is
a web view). US$45 for launch week, then US$49. Version 1.2.0 in the post, 1.2.1 on the site the same day.

The maker's words (SEEN): every sound is a click between 0.2 and 40 ms long (breath, record dust, a low sub now
and then). At GRID 100% it plays exactly on its grid. Lower it and clicks drop out, land late and come back, stray
clicks fall between the steps, and short slices start to repeat. NEW SEED gives other accidents with the same
settings; LOOP keeps the ones you like coming round. Eight lanes, each with its own length and step size, so they
loop against each other. Draw clicks with a pencil, open any one to set its sound, repeats, pitch or chance. 72
presets; the FREE ones are made with GRID turned down.

## The screen (SEEN, zoomed still)

- Top bar: `STOP`, `BPM 76`, `VARY`, `CLEAR ALL`, `UNDO`, `PROGRAM`, `HELP`. A preset row `START FROM < FREE Night
  Ash >` with `SAVE` and the preset's one line description beside it.
- **WHAT PLAYED, LAST 2 SECONDS**: eight thin lines, one per lane, with a dot or tick where each click actually
  landed, a grey band marking the playhead. Legend `SCATTER, STRAYS`, `STUTTER`, `SWING 8%`.
- **PATTERN, DRAW IN EMPTY CELLS, CLICK A CLICK TO CHANGE IT, HIGHER IS LOUDER**: one tall row per lane (`SUB C1`,
  `VINYL C#1`, `VINYL D1`, ...), each click a vertical line whose height is its level, the playhead the same grey band.
- **DRAW** palette, one tool per kind of click: HIT, x2, x3, x4, BOUNCE, FLAM, x8, RUSH, DRAG, RUFF, GHOST, ECHO,
  ERASE.
- **GRID** panel (`LIMIT ON`): `SEED 0101 < >`, `NEW SEED`, then sliders GRID 15%, WANDER 60%, SPEED 0, SKIPS +54,
  SLIPS 0, STRAYS 0, GLITCH +13, SWAY +35, FX SWAY -24.
- **WHAT GLITCH DOES**: REPEATS, ROLLS, HOLDS, each 100%.
- **OVER TIME**: `LOOP OFF 1 2 4 8` (bars, GUESSED).
- Footer: `REC` (records WAV and MIDI), `AUDIO DRAG`, `MIDI DRAG`, `FOLDER`.

Look: monochrome, all caps labels in a small sans, hairline grid, values right aligned in cells, one dark filled
state per group. Close to positron's kit in spirit; no colour except black.

## How it maps to positron

`demo/drums/drum-machine.mjs` has a step grid and a sequencer that schedules hits 150 ms ahead, and no timing
looseness at all (no swing, chance or humanise found by grep on 2026-12-10). What STIPPLE suggests:

| idea | does | where it would go |
| --- | --- | --- |
| one GRID knob | 100% is the written pattern; below, each hit gets a seeded chance to drop, a late offset, and a chance of a stray hit between steps | the sequencer's scheduling step, before the bundle is sent |
| seed and LOOP | the accidents come from a seeded generator; LOOP re-seeds every N bars so a happy accident repeats | the same place, a seed per bar |
| WHAT PLAYED | a strip drawing where each hit landed against where it was written | a readout on the drum page; positron already has played-vs-written data at scheduling time |
| per lane length | lanes of different lengths drift against each other | the step grid, per row |
| per click kind (FLAM, ROLL, ECHO) | one cell expands into several hits | the scheduler, as a cell property |

GUESSED: WANDER is how far late a hit may land, SKIPS the drop share, STRAYS the extra hits, GLITCH the share of
hits that become REPEATS, ROLLS or HOLDS, SWAY a slow drift of the whole lane. Not checked against the manual, which
is behind the product page's `Details` headings and was not opened.

Not seen: the sound (the video stayed muted), the manual, and how GRID combines its sub-knobs.
