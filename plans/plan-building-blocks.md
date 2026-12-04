# plan-building-blocks: tear down Weak signal, find the small pieces, add one at a time

2026-12-04. A plan, nothing built or torn down for it. Asked: *"rethink that weak signal and landscape thing. It's too
literally too obvious. It feels like we need a layer of effects and source content which makes sense for the art
piece. We need to start with some smaller elements. I'm also not sure where sound is right. Maybe ambient sound
generation has to be a separate demo. When we kind of build it up from ambient building blocks. And maybe same goes to
cascading video effects and special levels, loopbacks and glitching and stuff. Basically what you did was too early,
too obvious. Have a plan to maybe tear it down and let's start figure out what the building blocks are. So we add one
in time, maybe sound and video separate at first."*

Read for it: `plan-ambient-piece.md` (tape and heads, slow signals, scenes), `plan-feedback-demo.md` (a patch built
up one link at a time), `plan-frames.md` (screens, fx-chain, strobe), `plan-bends.md`, `plan-faults.md`,
`plan-vru-browser.md`, `plan-visual-worlds.md` (analysis section), `demo/ambient/drone/`, `demo/ambient/signal/`,
`demo/shell/passes.mjs`, `demo/shell/ambient-sound.mjs`, `demo/kit/video/`.

## 1. What went wrong

- **Too literal.** A weak TV signal over a painted landscape illustrates its own title. The glitch is the subject and
  the landscape is scenery invented to have something to break. Neither was chosen for what the piece is about.
- **Too early.** It went straight to a finished piece (scenes, coupling, self-playing) before there was a vocabulary
  to compose with. Every decision was made at once, so none of them can be judged alone.
- **Sound and picture fused from the start.** The drone ducks when blocks are lost, so neither half has been heard or
  seen on its own terms. Whether the sound is right cannot be answered while it only exists as the picture's echo.
- **Source content was made up.** `plan-ambient-piece.md` section 8 names the material: the owner's own photos,
  panoramas, tripod series, close-ups, and field recordings from the same places. None of it was used.

## 2. The tear-down

| piece | what happens | why |
| --- | --- | --- |
| `/ambient/signal/` | archived to `/archive/signal/`, off the front page | a finished piece built on the wrong premise; kept as a record, not deleted |
| `tape` node and the six painted scenes in `passes.mjs` | out of the catalogue, into the archive with the page | invented scenery; the real source content is the owner's |
| `weak` node | stays, as one breakage block among several (section 4) | a block that breaks a picture is a good element; the broadcast story around it is what goes |
| `drone`, `echoes` nodes | stay, as the first two sound blocks, moved onto the sound track (section 3) | small and separable once nothing couples them |
| `passes.mjs`, the catalogue entries, `/kit/video/` | stay | the mechanism (a block is a catalogue node with a kit specimen and a GPU or Web Audio runtime) is what this plan builds on |
| `/shader/trace/` (Curves here) | stays | it answers a different question (Rack against the browser) and is measured |

Nothing is torn down until the owner says so (open question 1).

## 3. Two tracks, built separately

Each track gets a kit part where every block stands alone (`/kit/video/` exists, `/kit/sound/` is new) and one
build-up page where the patch grows a block at a time, the way `plan-feedback-demo.md` builds its patch one link at a
time. The build-up page starts with one block and the owner adds the next only when the last one has been heard or
seen. No scenes, no self-playing, no coupling between tracks yet.

### 3.1 Sound: ambient building blocks

Small enough that each one can be listened to alone for a minute and judged.

| kind | blocks | notes |
| --- | --- | --- |
| sources | sine, saw cluster (`drone` today), noise, one field recording or a played-in buffer | the field recording is the owner's material, open question 3 |
| shaping | slow envelope, filter, wavefolder | |
| time | echo (`echoes` today), looping buffer with a read head, freeze | the read head is the tape idea of `plan-ambient-piece.md` section 1, in sound only |
| space | reverb | `/ambient/drone/` has its space in SuperCollider |
| modulators | slow LFO, random walk, sample and hold, slew | the shared slow signals of `plan-ambient-piece.md` section 2, built as their own blocks |
| loop | the output back into an echo, gain capped | waits on the bay's loop consent, `plan-faults.md` section 1 |

First two blocks: one source and one time block (a sine into an echo). Everything after is added one at a time.

### 3.2 Video: cascading effects, loopbacks and breakage

| kind | blocks | notes |
| --- | --- | --- |
| sources | base figure (the scope trace of a signal), noise field, camera, one still | the still is the owner's photo, open question 3 |
| processors | transform (zoom, turn, shift), colour map, key, mix, blur | |
| time | feedback (exists), frame delay, freeze, slit-scan | |
| loopbacks | feedback between two blocks, the camera facing the screen | between-block loops wait on `plan-faults.md` L1 |
| breakage | weak blocks (exists), tearing, roll, hold loss, dropout | as bends on a link, `plan-bends.md`: seeded, counted, off by default; `video-fault.mjs` has the maths on the CPU |

First two blocks: one source (the base figure) and one time block (feedback), the two that `/kit/video/` already
shows. Then one at a time, breakage last.

### 3.3 Slow signals belong to neither track

The modulators in 3.1 are value nodes. They drive sound blocks first, and later the same block can drive a video
block too. They are built once, as their own kit blocks, so when the two tracks meet the link between them is a slow
signal and not a story.

## 4. When the tracks meet

Only after each vocabulary has been played with alone, and only through links the patchbay can show: one slow signal
into both, or a converter from sound to picture (`plan-crossmodal.md`). The art piece's meaning comes from the source
content (the owner's photos and recordings, `plan-ambient-piece.md` section 8), and the effects are chosen for what
they do to that material, not for a theme of their own.

## 5. Order, one step at a time, each one shown before the next

1. Tear-down, once agreed: archive `/ambient/signal/` and the tape (section 2).
2. `/kit/sound/`: the sine, noise, drone and echo as standalone specimens, each with a start and its knobs.
3. Sound build-up page: sine into echo. The owner listens.
4. Video build-up page: base figure into feedback. The owner looks.
5. From here, one block per step on either track, in the order the owner picks from the tables in 3.1 and 3.2. Each
   step adds a kit specimen and a block on the build-up page, and is deployed and checked before the next.
6. Slow signals as blocks, driving one track.
7. The first link between tracks, when both tracks feel ready.

## 6. Open questions for the owner

1. Tear down now: archive `/ambient/signal/` and the tape, as section 2 says?
2. Where the two build-up pages live: `/ambient/<slug>/` for sound and `/video/<slug>/` for picture, or both under one
   group?
3. Source content: which of your photos and recordings, if any, should the first still and the first field recording
   be? Or start with only generated sources and add material later?
4. Sound in the browser (Web Audio, as `ambient-sound.mjs`) or in SuperCollider as `/ambient/drone/` is, which runs on
   the Pi's scsynth later?

## 7. What this plan does not know

How any block sounds or looks to the owner; that is the point of adding them one at a time. Whether the browser's Web
Audio is good enough for ambient sound against `/ambient/drone/`'s SuperCollider is unheard. Nothing here was measured.
