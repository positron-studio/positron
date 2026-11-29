# Stitches Noise, read for positron (2026-11-28)

Source: https://claude.ai/artifact/21kNbBUfWZ1pmQGQuYYNQW, a public artifact by an author outside this
account. Read from its saved HTML (3.5 MB, one file, 8 scripts; the app is one 2.86 MB bundle of 125
source files with their header comments intact). **Not run**: everything below is from the code and its
comments, not from playing it.

## What it is

A noise instrument in one page: a basement at a noise show seen from above, pixel art in six greys,
gear on a plywood desk, cables between jacks. 40 kinds of gear (pedals, tape loops, decks, radio,
mixer, drums, guitar and bass, zither, piezo, coil, mic, motor, swarm, throat...), 40 ready rooms
(`rooms/010-no-input.js` to `rooms/999-empty-room.js`), cassettes generated from a seed, a song
window (key, scale, eight bars of chords), a play sheet for the guitar, a transport. Gear can break
(`docs/break.md`): a damaged piece gets a bad contact on its outputs and a crack sound by material.

No network at all: no WebSocket, WebRTC, MIDI, microphone or MediaRecorder. `localStorage` (4 uses)
and one `location.hash`. It is a single-device instrument.

## How it is built, and what positron could take

| Stitches | positron today | worth taking |
| --- | --- | --- |
| A cable is `out → gain (plug fade) → DelayNode(0 s) → in`. The zero delay lets cables form loops: Web Audio mutes a cycle without a DelayNode and plays it with one 128-sample block of delay. Feedback is the point (`010-no-input`: a mixer patched into itself) | `bay.mjs` refuses a loop (`that closes a loop`, line ~1024; a store breaks one) | An audio-only loop inside one AudioContext could be allowed with the same zero DelayNode; a loop across the network stays refused |
| DSP is plain functions with no Web Audio in them (`dsp-core.js` + one `dsp-<name>.js` per part, merged by `NZ_PARTS.push`). The same source is the AudioWorklet module (`nzModuleSource`, loaded through a blob URL, a data URL on an opaque origin) and runs in node for the checks; "ports to C or Swift line for line" | worklets in `board.mjs`, `faust.mjs`, `scsynth.mjs`; harness checks are mostly CDP | The node-checkable DSP is the economical verify this repo keeps asking for: test the sound math with no Chrome |
| Units talk in messages and answer with small meter records a few dozen times a second | readouts per page | Same shape as a port's readout; one meter record per node would feed the patchbay picture |
| A part that throws is left out and listed in `D.PART_ERRORS`, so the rest still sounds | | A broken node should not silence a bay |
| Compiled devices (SYNTH, MODES, HALL, GRAINS) are wasm blobs in base64 (`window.MD_DSP`), run by one `md-device` worklet processor | Faust compiled ahead in decks | Same idea; check whether MD_DSP is Faust output before comparing further |
| A room is data: `defineRoom(order, { name, about, gear, cables: [[from, out, to, in]] })`. Positions are never stored: a room lays itself out for the screen it opens on | concept pages build a bay in code | Patches as data with no coordinates is the same shape as a bay; layout by screen matches the phone rules |
| Transport: sixteenth steps on the audio clock handed to every piece's step hook | timeline transport | Nothing new for positron |
| Desk gestures: knob drag, jack drag or tap-then-tap, pinch zoom, double tap to fit; each control captures its own pointer so two thumbs work; every press sounds on pointer down | kit controls | Tap-then-tap to link two ports is a phone answer the patchbay does not have |

## Where it would sit

By the positron or visualia rule (CLAUDE.md, 2026-11-14), it is positron's kind of thing: the device
makes the sound live from a description (a room is data, the tapes are generated from a seed). What
positron has and it lacks is the network: sites, links that leave the machine, the Pi, the Circuit.
A Stitches desk could be one node in a bay, or its gear could be bay nodes on one site.

## Not settled

- Who wrote it and under what licence: it is a public artifact from outside this account. Read for
  ideas; copying code needs the author's say.
- Whether it performs on a phone with many pieces: `230-everything-on` leaves out the compiled pieces,
  big reverbs and oversampled dirt "to keep a phone able to play it", which says the limit is real.
- It was not run here. Playing a room and reading the meters would turn the table above into measurements.
