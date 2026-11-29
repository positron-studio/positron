# DIMI cables, archived 2026-11-29

Asked: *"archive "broken cables" work, we might return to it"*.

**The full working version is commit `050b86e1`** (`backlog: DIMI Ballet analysis and plan, broken cables to
archive; repair a bad byte`). `git show 050b86e1:demo/devices/dimi/index.html` is the page with every cable in it.

## What it was

/devices/dimi/ had the DIMI-O's parts (camera, reading, memory, sequencer, organ) joined by cables that broke on
purpose, seeded and counted (plans/plan-bends.md 2, 4 and 7):

- **The video cable**, an analog cable before the reading: hold (lines jitter sideways), roll (the picture slips
  down and wraps), dropout (a line repeats the one above). `createAnalogCable` from `demo/shell/video-cable.mjs`,
  a node `web:vcable` between `web:cam` and `web:eye`, the frames bent onto a second canvas (`bentCv`) that the
  reading, the segmenter and the tube all read.
- **The picture cable**, digital, after the reading: drop, delay, flip, freeze on the 32 x 48 bits. `createCable({
  blank: true })` from dimi.mjs, on the `web:eye -> web:memory` link (`organCable`, `organTake`). A dropped frame
  arrived empty, so drop and dropout reached the sound as gaps and repeated note rows.
- **The clock cable**, sequencer to memory: missed, doubled, wobble (`createClockCable`, in `MEM_CLK`'s deliver).
- **The column cable**, memory to organ: dropped notes, stuck notes, a neighbour column (`createColumnCable`, in
  `ORGAN_IN`'s deliver, with its knobs on `web:organ:value-in`).
- On the page: one "video cable" row (hold, roll, dropout, drop, delay, flip, freeze) with counts under it; the
  clock and column rows only under `?all`. The reset button set every break to 0.
- On the patchbay: each cable's wire drawn broken by `createPatchbay(..., { damage })`
  (`demo/shell/bay-damage.mjs`, lessons/kit-bay-damage.md).
- 18 self-check asserts: three clock, three column, one picture, five video (zero, roll, hold, dropout, the reading
  takes the broken picture), five patchbay damage, one drop and dropout reach the sound.

The companion concept page, Broken cables, is at /archive/cable/ (`demo/archive/cable/`), with its own copy of the
four cables in `cable.mjs`.

## What is here

- `removed.diff`: the change that took the cables out of `demo/devices/dimi/index.html` and `dimi.mjs`. It holds
  every removed line verbatim. `git apply -R archive/dimi-cables/removed.diff` puts them back on the page as it was
  left (checked: it reverse applies cleanly on the tree it was made from).
- `cables.mjs`: `createClockCable` and `createColumnCable` as they stood in dimi.mjs.

## What stayed, and why

- `demo/shell/bay-damage.mjs` and `patchbay.mjs`'s `damage` option: shared kit, used by /archive/cable/.
- `demo/shell/video-cable.mjs`: used by /archive/cable/'s `cable.mjs`.
- `createCable` in dimi.mjs: the `?all` 4 x 8 grid's cable (drop, delay, flip, freeze toward the Circuit) uses it.
  That grid cable and its knobs are still on the page under `?all`; it is the older Circuit grid, not the DIMI-O.

## How it was wired, to put it back by hand

Ports `web:vcable:video-in`, `video-out`, `value-in` and `web:organ:value-in`; links `cam -> vcable -> eye`,
`panel -> vcable:value-in`, `panel -> organ:value-in` (the bay held 19 links with them, 16 without). The panel
sent params named `video <k>`, `picture <k>`, `clock <k>`, `column <k>`; `memory:value-in` routed `picture` and
`clock`, `vcable:value-in` routed `video`, `organ:value-in` routed `column`.
