# plan-pi-multi: the Pi playing several instruments at once

Status (2026-12-06): proposal, written from reading the board's code. The Pi is offline, so **nothing here was measured
on the board**. Asked: *"I'm thinking about having a multi-instrument capability on P, so I could have like a sampler
and glow working at the same time. So start think about and plan of having P doing multiple things."*

Tags: **MEASURED**, **READ** (off code or a document), **INFERRED** (reasoned, not checked), **COMPUTED**.

## 0. The verdict

**The board is already multi-instrument, and the "one sound slot" is a stale sentence.** The sampler, collide (page
programs and the drums) and Plaits each run as their own JACK client and sum into one capture at the same time (READ,
below). What it lacks to play a sampler and Glow together as a performance is not a second slot. It is five
things: a level and a mute per instrument, Glow on a scsynth of its own instead of sharing collide's, a keyboard that
can feed more than one instrument (split or layer), stop meaning *my* instrument rather than everybody's, and one status
that lists everything sounding. Each is small, and none needs the relay to carry more than it does today.

## 1. What the board is today (READ, `rig/board/board.mjs`, `jacksynth.mjs`, `scollide.mjs`, `plaits.mjs`)

| instrument | process | JACK client | started by | stopped by |
| --- | --- | --- | --- | --- |
| sampler (piano) | scsynth, UDP 57130 | `possampler` | `audio.start {source: 'sampler'}` | `audio.stop {source: 'sampler'}` |
| collide (page programs, the SC drums) | scsynth, UDP 57131 | `poscollide` | `audio.start {source: 'collide'}` | `audio.stop {source: 'collide'}` |
| Plaits | `posplaits` (C) | `posplaits` | `audio.start {source: 'plaits'}` | `audio.stop {source: 'plaits'}` |
| `inst` | `synth` or `moog`, a pipe in node | none | `audio.start {source: 'synth'}` | `audio.stop` |

- `handle()` gives collide and Plaits their verbs before the `switch`, so their `audio.start` never reaches the
  replace-the-slot code (`board.mjs:674-675`). The sampler is `samp`, not `inst`, "beside whatever `inst` is, summed
  into the same capture" since 2026-10-11 (`lessons/rig-board.md#sampler`).
- **The one slot is `inst`, and `JACK_SYNTHS` is empty** (`jacksynth.mjs:239`, since Yoshimi left on 2026-10-13). So
  the slot holds only `synth` and `moog`, which no page offers (`lessons/rig-board.md#moog`).
- One capture: ffmpeg reads JACK client `posboard` as **mono**, 48 kHz, cut into 20 ms frames (`ensureCapture`,
  `jacksynth.mjs:714`). Every instrument's outs are patched into it, and the relay gets one stream.
- jackd2 1.9.22 (`rig/board/packages.txt`). JACK2 runs clients that do not depend on each other in parallel on
  separate cores (INFERRED from JACK2's design; not measured on this board). The Pi 4 has four.
- Limits that are shared today: collide holds at most 48 nodes and refuses new notes above 70 % average CPU, for every
  page together (`scollide.mjs`). Glow alone made 15 voices from five keys (MEASURED in the tab, 2026-12-06).

**Why the one-slot rules exist, and why they do not stop this.** `lessons/rig-board.md#replace` and `#pipe-beside`:
two sources writing frames into one socket interleave samples, 100 messages a second against the relay's 60, 5,495
dropped. That is about **pipe sources**, which write frames themselves. JACK instruments sum inside JACK before the one
capture, so the relay still sees one 20 ms frame stream. `#one-instrument` (2026-09-16) says a second instrument "takes
the sound away from somebody in another building who is listening to the first": that is the tenancy question in
section 5, not a technical limit.

So plan-glow-pi section 5's line *"one audio slot is shared by every page, so `glow.start` replaces whatever holds
it"* is wrong, and is corrected there.

## 2. What is missing, and the fix for each

### 2.1 A level and a mute per instrument

JACK sums at an input port and has no gain on a connection. Rather than add a mixer client (another hop and another
process), each instrument's existing last stage takes a level:

| instrument | where the level goes |
| --- | --- |
| sampler | an `amp` on its output def, or a `/n_set` on a bus level node after its group |
| collide servers | the limiter node at the tail (`LIMITER_NODE 901`, `posCollideOut`) gets `level` |
| Plaits | a gain in `posplaits`' process callback, set over its control socket |

One verb for all of them: `mix.set { source, level, mute }`, `mix.get` answers every source with its level, mute and a
peak meter (each engine reports one already or can, via `SendReply` on the scsynth ones). The patchbay shows each
instrument's `audio-out` linked to a `pi-1:mix` node and the mix linked to the capture and the outputs, so the picture
says what sums.

### 2.2 Glow on a scsynth of its own

Glow through collide shares collide's 48 nodes and its 70 % CPU refusal with the drums and any page's programs. Thirty
held Glow voices would starve a drum hit. And one scsynth is one DSP thread (INFERRED from scsynth's design), so
everything on collide is on one core.

**Make the collide service instantiable**: `createCollideService({ engine })` already takes an engine with a port and
a client (`ENGINES.own`, `ENGINES.shared`, READ). Add `ENGINES.glow` (UDP 57132, client `posglow`), started by
`audio.start {source: 'glow'}`, with the loosened guard of plan-glow-pi 2.2 and limits of its own. Then sampler, drums,
Glow and Plaits are four JACK clients JACK2 can put on four cores. The guard stays the same code for both servers.

### 2.3 One keyboard into several instruments

The MK-425C's link today goes to one target, `circuit` or `plaits` (`KBD_TARGETS`, `keyboard.mjs`). The bay already
links with options (`{ channel N }`, READ). It gets:

- **several links at once** from `pi-1:mk-425c:midi-out`, one per instrument,
- a `range` option on a link (`{ range: [36, 59] }`, the keys it carries): a split, sampler below middle C and Glow
  above, and two links with the same range: a layer,
- the wheels going only to links that say so (`{ wheels: true }`), because a pitch wheel bending the piano while it
  throws Glow is not what anybody meant.

The keyboard's panel line (and the OLED) says the split: `sampler 36-59 | glow 60-84`.

### 2.4 Stop means mine

Today `audio.stop {source: 'collide'}` takes the whole server down with every page's programs on it (READ,
`scollide.mjs:499`). With several instruments up for several people, a stop names a source and stops only that, and a
page that started an instrument is its holder (the board already tracks when each client was last heard,
`clientSeen`, READ). A source with no holder heard for `QUIET_MS` (15 s) releases its notes and stays up quiet; it is
stopped only by `audio.stop`, the panel, or `board.stop`. Nobody's instrument goes away because somebody else started
another.

### 2.5 One status

`audio.status` answers about `inst` only (`board.mjs:1070`). It becomes the list: every source, running or not, its
holder, level, voices, CPU and the JACK links into the mix. `/remote/*` pages and the patchbay read that list.

## 3. The stream stays one stream

The relay keeps getting one 20 ms frame of the mix, 50 a second, which is what it carries today. Hearing one instrument
alone from another building would need either several streams (over the relay's 60 messages a second, refused) or
several channels in one frame (one message, more bytes: four mono instruments is 7,680 bytes a frame, 384 KB/s,
COMPUTED). Left out until somebody asks to solo remotely; the mute in 2.1 covers the room.

**Stereo is worth doing with this.** Glow pans its layers and its two echoes sit one each side (READ,
`layer-voices.mjs` `lecho`). The capture is mono (`-ac 1`), so the board folds that away. A stereo capture is two
channels in the same message, 3,840 bytes a frame, 192 KB/s (COMPUTED), declared in the port's `shape` (`channels: 2`)
so receivers check it, as the hardware skill requires.

## 4. CPU, the thing to measure first

Nothing here has numbers on the board. On the Pi 4 at the same time: jackd, the capture ffmpeg, node (board.mjs, the
Glow engine, the spectrum), the sampler's scsynth, collide's, Glow's, `posplaits`, and for Glow's picture `passes`
feeding V3D. Measured elsewhere: the board's own CPU split ran the 720p shader at 18.6 % user and 14 % sys of 400 %
beside the instruments (READ, `rig/vis/README.md`). The test, once the Pi is back: sampler with the pedal down and a
chord, Glow with 15 and 30 voices, the drums at 120 bpm, Plaits held, all at once; per process CPU, JACK xruns, and
which core each client landed on.

## 5. Who the room belongs to

The board is in one room and every listener hears the mix. Several instruments mean several people can each hold one,
and the old fear (*"takes the sound away from somebody"*) turns into: they can now hear each other. That is the point of
a shared instrument rack, and it is a choice the owner makes, not a limit. The plan's defaults: anybody may start an
instrument that is down; only its holder (or the panel) may stop it or change its level; anybody may mute the whole mix
from the panel.

## 6. Order

1. **Correct the record.** DONE 2026-12-06: plan-glow-pi section 5 and the `positron-hardware` skill, the only two
   places the sentence was repeated (`grep -rn "one audio slot"` over plans, lessons, skills and the standing files).
2. **`mix.set` / `mix.get` and the list `audio.status`**, with fakes in `rig/board/test.mjs`. No Pi.
3. **`ENGINES.glow`**: the collide service as two instances, one guard. No Pi for the code and tests.
4. **Keyboard links with `range` and `wheels`**, in `keyboard.mjs` and the bay. No Pi for the code.
5. **Stop means mine**, holders per source.
6. **Pi back: the four-at-once CPU test** (section 4). Then the patchbay picture with `pi-1:mix`.
7. **Stereo capture**, if 6 leaves room.

Steps 1 to 5 are about a session. Step 6 decides whether all four fit or one has to give.

## 7. Not known

- Whether JACK2 actually spreads these clients over the four cores on this board, and the CPU of all four together.
- Whether the relay and the pages take a stereo frame without change beyond the `shape` (the board side says
  `channels`; every receiver has to check it).
- What the owner wants a remote listener to be able to do: hear the mix, mute, or solo.
- Whether the Circuit counts as an instrument here. It is hardware with its own audio into the Fast Track input, so it
  is in the mix only when its input is linked; it has no level verb of the board's.

## Portable (added 2026-12-06)

Other studios will want the same setup (*"its need to be portable"*). So nothing in this plan hard codes this desk: the site and room names (`pi-1`, `studio-1`, today constants in `demo/shell/graph-registry.mjs` and `bay-node.mjs`) become settings with these as defaults, the board installs from scratch with `rig/board/provision.sh` on any Pi 4, and what a studio needs to stand one up goes into `positron-studio-start`.

## Measured on the Pi (2026-12-06)

The board code above was pushed to the Pi (192.168.1.213, `rig/board/push.sh`) the same day. `audio.status` answers the
new `sources` list. Glow's server (`audio.start {source: 'glow'}`, UDP 57132, JACK client `posglow`) started in 2.9 s;
`lsine` (178 blocks), `lecho` and `lspace` loaded at the board's buses through the loosened guard, so the Pi's scsynth
3.13 takes Lag, LFNoise2, BPF, CombC, LeakDC, Limiter and FreeVerb2. MEASURED: the echo and the room as held nodes
plus five voices, **9.5 % CPU** in scsynth (956 UGens, 8 synths), node at 9.1 %. So 15 voices are about 25 % of one
core (COMPUTED, not run). The four-at-once test is still to do.

### Four at once (MEASURED 2026-12-06, the Pi 4, one relay client)

Sampler (4 notes held), collide with the four SuperCollider drums from the board's sequencer at 120 bpm, Glow (15
voices plus echo and room, 17 nodes, 2,736 UGens) and Plaits (one note), all started by `audio.start` and summed in the
one capture. `top`, a 3 s sample:

| process | CPU of one core |
| --- | --- |
| Glow's scsynth | 24.3 % |
| board.mjs (node, the sequencer and every verb) | 16.3 % |
| the three ffmpeg captures | 6.7 % together |
| collide's scsynth (drums) | 1.7 % |
| the sampler's scsynth | 1.3 % |
| jackd | 0.7 % |
| posplaits | under the list's cut |

The whole machine: 15.9 % user, 5.7 % system, **78 % idle** across four cores. **0 xruns** in the board's journal for
that minute. So the four fit with room to spare; Glow is the heaviest by far, and its 15 voices are about a quarter of
one core. Starting order and times: sampler 9.8 s (it loads the piano), collide 1.0 s, glow 1.1 s, plaits 0.5 s.

**A defect found:** `audio.status`'s per-source `cpu` reads the same figure (about 24 to 26 %) for every scsynth, even
collide with one synth. Under JACK, scsynth's `/status` average is the JACK graph's DSP load, not the server's own.
The field should come from each process's own time (`/proc/<pid>/stat`) instead. Logged in BACKLOG.
