# plan-faults: feedback allowed, bends in software, broken patches on the Circuit

Status: plan, 2026-11-29. Nothing built. Tags: MEASURED (run here today, node only, no device, no browser),
READ (seen in the repo or a cited source), INFERRED (reasoning, untested).

> **The ask**, 2026-11-29: *"loops: we should have some circuitbending / broken patches / feedback allowed plans?"*

This plan does not replace `plans/plan-bends.md` or row L1 of `plans/plan-feedback-demo.md`. It joins them with the
Circuit work (`plans/plan-circuit-patches.md`, `plans/plan-circuit-firmware.md`) into one order, and adds the one
thing neither has: deliberately bad patches on real hardware.

## 0. What already exists (READ unless marked)

| piece | where | state |
| --- | --- | --- |
| bends as typed link transforms, three rules, guards, order | `plans/plan-bends.md` (2026-10-28) | plan; only `fx.c` frame bends built |
| the bay consents to a loop (`loops: { gain: 0.9 }`, guard required) | `plans/plan-feedback-demo.md` 4.4 row L1, 5.1 | plan, 2 hours estimated |
| a feedback loop through the room, Palm to mic to follower | `plans/plan-palm-sound.md` 3 | plan, "waits on L1" |
| a cable as `out -> gain -> DelayNode(0 s) -> in`, one 128 sample block per trip | `research/stitches-noise-2026-11-28.md` | read from code, not run |
| the cycle refusal, a store breaks a loop | `demo/shell/bay.mjs:1018-1027`, `reachesNode` at 1252, `lessons/kit-bay.md#store-loop` | built, bay-test **262/262** MEASURED today |
| shader feedback, last frame back in at 0.78 | `demo/shell/mirror-shader.mjs:14` (`uFb`), https://positron.studio/shader/mirror/ | deployed |
| frame feedback (move, zoom, turn) | `rig/pico/firmware/fx.c:87` `fx_feedback`, `:108` `fx_feedback_grey` | built, not deployed |
| strobe, slice, glitch as nodes | `plans/plan-frames.md` "plan-strobe" | plan |
| TFT command bends (window off by n, MADCTL, gamma) | `plans/plan-pi-tft.md` 6 | plan, screen not bought |
| how bends, feedback and generation fit one talk | `plans/plan-techtrack-lab-2.md` 12 | summary |
| the 340 address patch map, ranges per address, no byte writer on purpose | `demo/shell/circuit-patch.mjs` (header: *"Nothing here produces bytes, a safety property"*) | built |
| the board's SysEx allowlist | `rig/board/inputs.mjs` `midiVerdict` (Device Inquiry, dump request `40`, pad light `74` LED 0..68) | built |
| bend in, DSP 727..729, the unbounded LED index | `research/circuit-firmware-2026-11-25.md` 8, 11 | read from disassembly |

## 1. Feedback allowed in the bay

### 1.1 What the walk does today (MEASURED, node, scratch script against `createBay()`)

| link tried | answer |
| --- | --- |
| `w:a:audio-out -> w:a:audio-in` | refused, *"that closes a loop: a ain already reaches a aout."* (the odd self-link wording of plan-feedback-demo 5.1, still there) |
| `w:a:midi-out -> w:b:midi-in`, then `w:b:midi-out -> w:a:midi-in` | first ok, second refused |
| plan-palm-sound's loop: `palm:audio-out -> mic:audio-in`, `mic:audio-out -> follow:audio-in`, then `follow:midi-out -> palm:midi-in` | **all three ok** |

The third row corrects `plan-palm-sound.md` 3, which says the bay refuses that loop. `reachesNode` walks one medium
at a time (`lessons/kit-bay.md#reaches-medium`, bay-test section I: *"Value out and audio back is a patch"*), and the
closing link is MIDI while the rest is audio, so no same-medium path exists. So **a loop that changes medium on the
way round is already allowed, unguarded.** That is the hole to close first, not a door to open: it is the loop with
the longest unknown delay (air plus analysis plus a Palm event loop) and nothing on it caps the gain.

### 1.2 The design, against the real code

One new port field, one new link option per medium, one change to `validate`.

- **Port field `loops`** on an in-port, declared like `accepts`: `loops: { gain: 0.9 }` for audio,
  `loops: { decay: 0.85 }` for video, `loops: { hops: 8, rate: 50 }` for midi and value. Absent means today's rule.
  `addPort` (`bay.mjs:852`) checks it: a number in (0, 1) for gain and decay, an integer 1..64 for hops, 1..1000
  messages a second for rate; anything else throws where the port is declared, as `transports` does.
- **Link option `loop`** in `demo/shell/link-options.mjs` `LINK_OPTIONS`: audio gets `{ gain, ceiling }` (audio
  has no options today), video `{ decay }`, midi and value `{ hops, rate }` beside `TIMING`. It prints in the text
  form like `ahead`, so a loop survives `printPatch`/`parsePatch`.
- **`validate` change**, at the block now at `bay.mjs:1018`. When `reachesNode` finds a path back:
  1. Refuse as today unless `b.loops` is set. The why names the port that would have to consent.
  2. Refuse unless the link carries `options.loop`, with a fix that prints the option to add.
  3. The link's value must not be looser than the port's (gain and decay at most the port's, hops and rate at most).
  4. Move the decision after `sessionFor` (now at 1238), because the guard depends on the transport (1.3).
  5. Make `reachesNode` medium-blind for the question *is there any path back*, so 1.1's mixed medium loop is found.
     It needs the guard of the medium of the closing link, plus a `loops` on the closing in-port. bay-test section
     I's *"a phone that sends a value may hear its audio back"* stays legal: a path back exists, so it now needs
     consent. ⚠️ That changes a passing test's meaning; decide it with the owner (open question 1).
- **Runtime guard.** `send` (`bay.mjs:1301`) has no depth counter. INFERRED: a value or MIDI loop whose `deliver`
  calls `send` recurses synchronously until the stack overflows. `meta.hops` goes up by one per link in `send`,
  and a link with `options.loop` drops (counted in `l.dropped`) past its `hops`. The rate cap counts per link per
  second, in the same place as the existing class guard at 1309.
- **Stop.** A bay level `unloop()` (one panic action, plan-bends 4) disables every link carrying `options.loop`.
- Fix the self-link wording while there (plan-feedback-demo 5.1).

### 1.3 The guard per transport

| where the loop runs | session transport | delay per trip | guard |
| --- | --- | --- | --- |
| inside one AudioContext | `webaudio` | 128 samples, 2.67 ms at 48 kHz (Web Audio mutes a cycle with no DelayNode; READ, stitches) | `GainNode` at the link gain, then a `DynamicsCompressorNode` as limiter at the ceiling, then `DelayNode(0)`; the limiter is required, not optional |
| on the Pi, JACK | `jack` | one JACK period, 480 frames is 10 ms (positron-hardware: ALSA period 480 in 1920) | the board's own limiter; scsynth's `Limiter.ar` is not in the board's `ALLOWED_CLASSES` (plan-feedback-demo L7), so it is a JACK client or a refusal |
| across the relay | `relay`, `datachannel` | 20 ms frames plus network, unmeasured as a loop | the limiter at the receiving end; the delay is part of the sound and is printed on the link, not hidden |
| through the room | a physical link the bay cannot drive | air plus capture plus analysis, 100 to 500 ms (plan-palm-sound 3) | the in-port's `loops.gain` under 1 and a limiter on the last digital stage; the room can still howl past it (plan-feedback-demo 5.2) |
| through hardware: Circuit audio out to Fast Track in to the Pi and back as MIDI | `jack` then midi | one JACK period plus USB MIDI, unmeasured | `hops` and `rate` on the MIDI in-port; **the Circuit's `midi-in` keeps `never: ['sysex']` and takes no `loops`**, so a loop may only steer notes and CCs, never patches |
| video, page or fbdev | `page`, `fbdev` | one frame, 16.7 to 33 ms | `decay` under 1, as `uFb` 0.78 does |

A loop across sites is allowed by this design (the owner asked for feedback), but only through a port that declares
it and with the guard on the receiving side. INFERRED: the relay's `RELAY_CAP` already bounds a runaway MIDI loop
from outside; the `rate` cap means it is never reached.

### 1.4 bay-test cases

Positive: a self-link into a port with `loops` and a `loop` option is ok; a two-node audio loop on `webaudio` is ok
and its session says `webaudio`; a loop's option round trips through `printLink`/`parseLink`.
NEGATIVE CONTROLS, each must stay refused: the same loop with no `loops` on the port; with `loops` but no `loop`
option; with a link gain above the port's; with `gain: 1` (not under 1); 1.1's mixed medium loop with no consent;
a loop into the Circuit's `midi-in`; a `send` round that exceeds `hops` (assert `dropped` counts it and the stack
does not grow); a store loop still passes with no `loops` (the old rule untouched).

## 2. Circuit bending in software (plan-bends, and where it meets this plan)

plan-bends says (READ): bends are `transforms` on a link, typed and never raw bytes (rule 1), consent is checked
after the bend (rule 2), seeded and recallable (rule 3); off by default, one panic action, all-notes-off when a bend
that can drop note-offs is removed, a limiter on bent audio, rate caps on bent messages, counters on the link.

What the code says now (READ, `bay.mjs:930`): *"Transforms are MIDI operations; on any other medium they are
refused, not ignored."* So plan-bends' audio and frame bends cannot be link transforms without changing that rule,
and should be nodes instead (an audio bend node with `audio-in`, `audio-out` and value-in ports), the way
`fx.c` already is. That keeps the refusal and keeps rule 2 true, since a node's out-port is checked like any other.

Build first: plan-bends' own step 1, MIDI note and CC bends as ops in the existing transform vocabulary (`OPS`,
`checkTransforms`, `apply` in `bay.mjs`), each one seeded. Rule 2 is free there: `delivers` already computes what a
transform chain can emit, and the `never` check runs on that set.

Overlap with section 1: a bend inside a loop is how a loop changes over time (pitch rot each trip). The two share
the panic action (`unloop()` also clears bends) and the counters. The conflict: a bend that doubles notes inside a
MIDI loop multiplies traffic each trip, so the `rate` cap from 1.2 has to sit after the bend, at the destination,
which is where the class guard already is (`bay.mjs:1309`).

## 3. Broken patches on the Circuit

### 3.1 The tension with plan-bends rule 1, resolved

Rule 1 says bends never touch raw bytes, because one SysEx can overwrite a device patch. A broken patch is raw
bytes by definition. Resolution: **a broken patch is not a bend.** It is a parsed `Replace Current Patch` built by
a writer that can only make command `00`, from a typed list of `(address, value)` pairs checked against
`ADDRESSES`, then admitted by a gate that matches the whole message. The bytes are wrong on purpose only inside the
340 data bytes and only within 0..127; the frame (head, command, location, F7) is never bendable. Rule 1 survives
in its intent: nothing flips a bit in a message whose meaning it did not parse.

### 3.2 What "broken" can mean, byte by byte (MEASURED from `ADDRESSES`, node)

A SysEx data byte is 7 bits, so no value above 127 can be sent at all. Of 340 addresses:

| kind | count | what an out of range value would do (INFERRED) |
| --- | --- | --- |
| full range 0..127 | 184 | nothing: no value is out of range |
| bounded below 127 | **117**, 10,748 out of range values between them | the interesting ones, below |
| name (16) and reserved (14) | 30 | name bytes show as garbage; reserved is unknown territory |
| unranged with packed bits (`LFO1_Flags` 91, `LFO2_Flags` 99) and 7 others | 9 | undocumented bit 6 set |

The 117 by what they index, which decides whether a bad value can read past a table in firmware:
`Osc1/2_Wave` 0..29 (2), `LFO1/2_Waveform` 0..37 (2), `ModMatrix*_Source*` 0..12 (40), `ModMatrix*_Destination`
0..17 (20), `MacroKnob*_Destination*` 0..70 (32), sync rates 0..35 (5), `Filter_Type` 0..5, drive and distortion
types 0..6 (2), `PolyphonyMode` and `Filter_Routing` 0..2 (2), `Chorus_Type` 0..1, category and genre, and six
centred ones (`PreGlide`, `PitchBend` x2 52..76, `KeyboardOctave` 58..69, pre and post FX level 52..82) which are
offsets from 64 in firmware (research 8). The table indexes are the ones that could fault; the centred values
probably just sound extreme.

### 3.3 Two routes, the gentle one first

**CC route, no new gate (INFERRED cheap).** `midiVerdict` already admits the 52 synth CCs on channels 1 and 2 with
any data byte 0..127, and checks no per CC range. So `osc 1 wave` (CC 19, 0..29) at 100 can be sent today. Research
8 found the firmware's CC receive tables carry each CC's range, so INFERRED: the CC path clamps, and this route
probably produces nothing broken. It is still the first test, because it is a single message, already allowed, and
a clamp would be audible as "no change past 29".

**Patch route, a new gate entry.** `isCurrentPatch(bytes, channels)` in `rig/board/inputs.mjs`, beside `isPadLight`:
length exactly 350; bytes 0..5 equal `F0 00 20 29 01 60`; **byte 6 equal `00`**; byte 7 is `00` or `01` and its
synth's channel is in `channels`; byte 8 `00`; bytes 1..348 all at most `0x7F`; byte 349 `F7`. Matched whole, never
by prefix, as `dumpRequestSynth` is. Byte 6 `01` falls through to the existing refusal, and a test says so. Paced
at 20 ms between messages (Programmer's Reference, plan-circuit-patches 5). The writer is a new file
(`demo/shell/circuit-patch-write.mjs`), so `circuit-patch.mjs` keeps its "produces no bytes" property, and it has
one exported function that returns command `00` and no way to ask for `01`.

**Morphing.** Between two patches read back with the dump request (already allowed): over the CC-mapped parameters
it is a stream of CCs, under the gate as it is, the gentlest form there is. Over the rest (waves, the mod matrix,
macro destinations) it is a sequence of `00` messages, at most one every 20 ms; INFERRED: each one reloads the synth
and may cut sounding notes, which is itself a texture to listen for.

### 3.4 Unknown, and how each is settled

| question | how | risk |
| --- | --- | --- |
| does the `00` handler clamp out of range values? | read `0x08014104` (the patch callback, research 11) in the disassembly, then run it in `rig/circuit-fw/emu.mjs` with one bad value; no device | none |
| can a bad table index hang the DSP or the UI? | the same read: does the value reach a table lookup or go straight to the DSP writer `0x0801633C` | none until sent |
| does a power cycle restore? | INFERRED yes: a `00` patch lives in RAM and the session in flash holds the saved patch (session offsets 47,300 and 47,640, `circuit-patch.mjs:610`) | the real risk is the next row |
| **does pressing Save write the broken patch into the session?** | INFERRED yes: the current patch is part of the session. A broken patch plus one Save is a broken session in flash. So the test runs with Save confirmed locked (positron-hardware: is Save lit), or with the owner not saving | the owner's sessions |
| is the owner's backup current? | it is dated 2026-09-20 (positron-hardware); a fresh pack in Components before the first send, verified as plan-circuit-patches 6 | none, reading is free |

### 3.5 The test, in order, owner watching

1. Fresh pack backup, verified (`unzip -l`, `index.json`, one patch 350 bytes from `F0 00 20 29 01 60`).
2. Record off; Save button looked at; a blank session selected.
3. CC route: CC 19 at 29, then at 100, on Synth 1. Listen.
4. Patch route: the current patch read back with `40`, kept; one address changed (`Osc1_Wave` to 30, one past the
   end), sent as `00` for Synth 1; listen; send the kept patch back.
5. Only if 4 is harmless: one address at a time up the 3.2 list, then two at once, then seeded scrambles.
6. Power cycle once, confirm the session sounds as before.

## 4. Firmware level faults (later, optional)

What the firmware read makes possible (READ, research 8 and 11, plan-circuit-firmware): the LED setter does not bound
`<led>`, so above 68 it writes past the 207 byte target array into whatever RAM follows; DSP addresses 727..729 (and
370 for Synth 2) are never fed by stock code; idea I (new DSP shapes) needs the dsp56300 emulator. A deliberate
out of bounds LED write is a real memory fault, the purest circuit bend there is.

Why it waits: the `isPadLight` gate refuses LED 69 and up on purpose, and opening it means writing RAM nobody has
mapped. The emulator can map it first (what lies after `0x20001846 + 207`). Any firmware change needs the owner's
go per build (plan-circuit-firmware 1), and idea A (bend in) is the first flash in that plan, not this.

## 5. Order, cost, evidence

| step | what | cost (INFERRED) | needs |
| --- | --- | --- | --- |
| F1 | close 1.1's hole: medium-blind path back, refused without consent; fix self-link wording; bay-test negatives | 1.5 hours | nothing |
| F2 | `loops` port field, `loop` link option, guard order after `sessionFor`, `hops` in `send`, `unloop()`, bay-test 1.4 | 2 to 3 hours | F1 |
| F3 | the webaudio guard chain (gain, limiter, DelayNode) in whatever turns an audio link into nodes on a page; one concept page loop | half a day | F2; the page is the owner's pick |
| F4 | MIDI note and CC bends (plan-bends step 1), seeded, sharing `unloop()` | half a day | F2 |
| C1 | read and emulate the `00` handler: clamp or not, table lookups | 2 to 4 hours, container only | nothing |
| C2 | `isCurrentPatch` gate and `circuit-patch-write.mjs`, node tests: `00` passes, `01` refused, 349 and 351 bytes refused, a `0x80` data byte refused | 2 hours | C1 |
| C3 | the 3.5 test on the device | 1 hour, owner present | C2, backup, owner's go |
| C4 | morphing by CC, then by `00` | half a day | C3 |
| L | room and hardware loops (palm, Circuit through the Pi) as consented links | 2 hours after F2, plus the owner's ears | F2, plan-palm-sound S10 |
| X | firmware faults (section 4) | open | the emulator map; the owner's go per build |

F1 and C1 are independent and touch no device.

**MEASURED today:** bay-test 262/262; the three loop rows in 1.1; the address counts in 3.2 (340, 184, 117, 10,748).
**READ:** everything in 0, the gate code, the firmware addresses. **INFERRED:** all delays not quoted from a
measurement, every claim about what the Circuit does with a bad value, the send recursion, Save persisting a
broken patch, all costs.

## 6. Refused, and why

- **Command `01` in any form**, including morphing into a stored slot: it writes flash, and one of 64 slots is the
  owner's work.
- **Opening the pad light gate past LED 68** before the emulator has mapped what it overwrites.
- **A `loops` field on the Circuit's `midi-in`** that would let a loop carry SysEx: `never: ['sysex']` is not
  bendable (`lessons/kit-bay.md#never-fix`), and that holds inside a loop too.
- **Calling a delay a `store`** to sneak a loop past the walk (plan-feedback-demo 5.1 already refuses this).
- **Bit flips on raw bytes** anywhere, per plan-bends rule 1.

## 7. Open questions for the owner

1. A value out and audio back (bay-test section I) is legal today. Under F1 it becomes a loop that needs consent.
   Keep it legal (only same medium loops and mixed medium loops that end on a `loops` port count), or require
   consent for every path back?
2. Is the Circuit's Save button lit (unlocked) today? If yes, the 3.5 test needs a rule of no saving during it.
3. Do you want a fresh pack backup taken before C3, and will you be at the desk for it?
4. Which page gets the first allowed loop (F3): `/ambient/drone/`, a new concept page, or `/lonely-software/`'s
   loopback made live?
5. Loops across the relay: allowed with the guard at the receiver (this plan), or kept to one machine as stitches
   suggested?
6. Broken patches as a performance (seeded scrambles on a button) or as a study (one parameter at a time, written
   up)?

## 8. What this plan could not settle

- Whether the Circuit clamps any value on the patch path. C1 answers it without the device; only C3 answers what it
  sounds like.
- Which code turns a bay audio link into Web Audio nodes on a page: not traced in this pass, so F3's cost is a guess.
- The send recursion in 1.2 is read from `send` and not run.
- Every loop delay except the 128 sample block and the 480 frame JACK period.
