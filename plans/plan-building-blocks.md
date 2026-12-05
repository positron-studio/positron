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
3. Sound build-up page: sine into echo, then the keys-as-gestures block (section 9.3). The owner listens and plays.
4. Video build-up page: base figure into feedback. The owner looks.
5. From here, one block per step on either track, in the order the owner picks from the tables in 3.1 and 3.2. Each
   step adds a kit specimen and a block on the build-up page, and is deployed and checked before the next.
6. Slow signals as blocks, driving one track.
7. The first link between tracks, when both tracks feel ready.

## 6. Open questions for the owner

1. Tear down now: archive `/ambient/signal/` and the tape, as section 2 says?
2. ANSWERED 2026-12-04: one folder for now (section 10.6).
3. ANSWERED 2026-12-04: the Seaside recordings, pictures made from the sound (section 11).
4. SuperCollider, so it runs on the Pi too (section 10.4), unless the owner says otherwise.

## 7. What this plan does not know

How any block sounds or looks to the owner; that is the point of adding them one at a time. Whether the browser's Web
Audio is good enough for ambient sound against `/ambient/drone/`'s SuperCollider is unheard. Nothing here was measured.

## 8. What Seaside and Videoharp teach (added 2026-12-04)

Asked: *"look also what to learn from the Seaside demo and video harp. The way we worked with drones on video harp,
actually great fun and playable instrument. I'm not showing that we have to redo it. Maybe just think about those kind
of the drone building, and maybe we should work on MIDI keyboard rethink, maybe retriggering a note kind of builds
drone layers, and maybe work somehow as a more like a hand controller ... doesn't have to be precisely tonal
instrument ... let's not introduce hand controls or finger tracking or theremin like stuff yet."*

Read from `demo/videoharp/index.html` (`pluck`, `induce`, `drones`, the gathering and charge code),
`plans/plan-rack-distinct.md`, `plans/plan-seaside-videoballet.md`, `demo/seaside/index.html` and the Seaside and
Videoharp lines of `BACKLOG.md`.

### 8.1 Videoharp: why it plays

| what the hand does | what it sounds like | the idea under it |
| --- | --- | --- |
| crosses a string | a pluck | moving makes events |
| rests low on the picture | the same string drones: one then two octaves below fade in, a slow swell, a ring of up to 15 s | staying still makes a drone, and how deep is where you are |
| waves near a string without crossing it | the string hums, about -24 dB, swelling in 0.15 s, gone in 0.8 s | speed of movement is level, no note needed |
| slides along a ringing string | its filter sweeps, bright high and dark low, resonant while touched | the touch keeps shaping after the note |
| gathers the fingers | the tone narrows to a resonant band, Rack crushes | closeness is tension |
| two hands gathered for a while | the room charges over about 15 s, drains in 1 s when either opens | holding builds something that has to be earned |
| plays in the same room as others | everyone's strings in one harp | layers come from people |

And underneath: **the strings are the chord.** The page picks the harmony (the film's progression, or Am9 Fmaj7 Cmaj7
Em7 every 16 s for 1981), so no string is a wrong note. **The organ plucks, Rack holds** (`plan-rack-distinct.md`):
two jobs, two sounds a listener can point at, rather than one sound in two versions.

### 8.2 Seaside: what held up and what did not

- **Real material carries it.** The keys replay the hydrophone's last 1.5 s at their pitch: the sampler plays the
  sea, not a waveform. The lighthouses blink their charted rhythms, five times slower.
- **The middle of a range is where it lives.** *"100% granulator is just ripples ... around 50% is great"*: the
  extremes of a block are rarely the piece.
- **Beautiful wears thin.** *"beautiful but too repetitive over time"*: a block that loops needs a slower form above
  it (a pool of progressions, an occasional shift, breaths).
- **Levelling is part of the instrument.** Every station eased to one loudness, summed to mono, so no source buries
  the others.
- **Somebody else's server is opened only on play** (CLAUDE.md, external sources): a real stream as a source block
  is possible but always behind a press.

## 9. The keyboard as a drone instrument (added 2026-12-04)

The MK-425C has 25 velocity keys, 8 knobs, a pitch wheel, a mod wheel and a footswitch, and no aftertouch
(`plans/plan-fasttrack-mk425c.md` section 4). What Videoharp gets from a hand in space, a keyboard can get from
**time, repetition, density and velocity**, which it already sends. Not a tonal instrument first: a key is a gesture
that builds or shapes a layer.

### 9.1 Gestures a keyboard already has

| gesture | Videoharp's version | proposal |
| --- | --- | --- |
| **tap** (short press) | crossing a string | a pluck, short and bright |
| **hold** | resting still | the key sinks: the longer it is held, the deeper it goes (an octave below after a few seconds, two below later), the swell slower and the ring longer, as resting low on the picture does |
| **retrigger** a key that is still sounding | (none) | adds a layer to it rather than restarting it: a detuned copy, then the fifth, then an octave; repetition is thickness |
| **tap rate** on one key | waving near a string | fast repeated taps swell the key into a hum instead of separate notes; stopping lets it fall |
| **velocity** | how quick the movement is | distance: soft is far (darker, more echo), hard is near (bright, dry) |
| **how many keys at once** | gathering the fingers | density is tension: more keys held, more resonance and grit |
| **many keys held for long** | two hands gathered, the room charging | a slow charge over seconds that changes the whole drone, and drains when the hands lift |
| **mod wheel** | height on the picture | bright to dark over everything sounding |
| **pitch wheel** | the magnet pulling a string sharp | bends the held layers apart and lets them settle |
| **footswitch** | (none) | holds the room: what is sounding stays, so the hands are free to build the next layer |

### 9.2 Keys as the chord, not as pitches

As Videoharp's strings are the chord, the keys map onto the harmony the page holds, so no key is wrong and the
keyboard can be played by anyone. Variants to try, one at a time: every key a chord tone across octaves; white keys
chord tones and black keys colour; the lowest keys choose the root and the rest follow it. The harmony moves slowly on
its own (Seaside's lesson: a pool of progressions, not one loop).

### 9.3 What to build first

One behaviour block, on the sound track, between the keyboard and the first sound source: **keys as gestures**. It
reads notes and their timing and sends layer events (start, deepen, add, swell, charge). It is the third sound block,
after a source and an echo (section 3.1), and its first version has only three gestures: **tap plucks, hold sinks,
retrigger adds a layer.** The rest of 9.1 is added a gesture at a time, each listened to before the next.

### 9.4 Not now

Hand tracking, finger tracking, theremin-like control, cameras as controllers. Videoharp keeps those; this track
learns from them and stays on the keyboard.

### 9.5 Open questions for the owner

5. The first three gestures (tap plucks, hold sinks, retrigger adds a layer): are those the right three?
6. Which key mapping first: all chord tones, white and black split, or roots low and the rest following?
7. ANSWERED 2026-12-04: the pedal is there, and optional (section 11.1).

## 10. Everything portable to the Pi (added 2026-12-04)

Asked: *"Let's plan all the video and all the stuff to be portable to P[i]. And yes, we can keep them in one folder for
now."* That answers question 2: both build-up pages in one group. Read: `rig/vis/README.md` (the board's GPU, measured),
`rig/board/video.mjs` and `board.mjs` `video.shader` (one shader body, compiled as `310 es`, rendered by `v3dpipe`),
`rig/hdmi/README.md` and `plans/plan-pi-hdmi.md` (HDMI through KMS, no browser), `demo/shell/scsynth.mjs` and
`demo/ambient/drone/` (SuperCollider in the tab, the same text for the Pi's scsynth).

### 10.1 What the Pi is (READ and MEASURED, from the files above)

- Pi 4, 2 GB, headless, no browser and none planned (`plan-pi-hdmi.md` chose native KMS and measured it).
- GPU: V3D 4.2, OpenGL ES 3.1, GLSL ES 3.10, reached by EGL surfaceless over GBM.
- ALU bound at about 50 Mpix/s for a heavy generative shader (18.3 ms a frame at 720p), a flat fill 400 to 460 Mpix/s;
  each extra blur pass about 5.7 ms at 720p.
- Out: HDMI through KMS (`hdmi-scan`, 1920x1080 at 60, GPU scaling), or H.264 through the hardware encoder (29.6 fps at
  720p for about a third of a core, `v3dpipe` into `h264_v4l2m2m`).
- Sound: the Pi runs scsynth, and `board.mjs` answers `sc.*` from pages.
- Today the Pi runs ONE shader with one feedback tap. There is no multi-pass renderer on it.

### 10.2 The rule: a block is a description plus code with no browser in it

Every block is split into three parts, and only the last differs between the two machines.

| part | written as | runs in the browser | runs on the Pi |
| --- | --- | --- | --- |
| the picture maths | a GLSL fragment body in the subset ES 3.00 and ES 3.10 share: no extensions, no derivatives beyond core, explicit precision | WebGL2 | V3D through EGL |
| the block's logic (what feeds a pass each frame: the weak model, the samples, a slow signal, the keyboard gestures) | plain `.mjs` with no DOM, no WebGL and no Web Audio | the page | node, beside `board.mjs` |
| the runner (targets, ping-pong, binding, drawing) | small and dumb, reads a pass list | `passes.mjs` | a C runner, the successor of `v3dpipe` |

So the runner takes a **pass list**: targets (size, format, ping-pong), passes (shader, inputs, output, kind), and per
frame the uniform values and any small textures (a 1024 sample line, a block state). The browser executes it with
WebGL2. The Pi executes the same list with C, fed over stdin by node. The weak model is already plain JS
(`createWeakModel`); the samples a trace draws come from a sound block and are the same numbers on both.

### 10.3 What changes in what exists

| piece | today | to be portable |
| --- | --- | --- |
| `passes.mjs` | shaders, host logic and runner in one file | shaders into one shared module of GLSL bodies; host logic (the weak model, uniform maths) into plain modules; `passes.mjs` becomes the browser runner of a pass list |
| trace | instanced quads with blending | a second pass kind, `lines`, which the C runner has to support as well (fragment-only would cost 2048 segments per pixel) |
| feedback, yoke, weak, present | full screen passes | fine as they are once written in the shared subset |
| half float targets | used where the browser allows | UNCONFIRMED on V3D: measure whether `RGBA16F` is colour renderable; the 8 bit fallback already exists |
| mip chain for weak's flat blocks | `generateMipmap` | core in ES 3.0, so fine |
| `ambient-sound.mjs` (drone, echoes) | Web Audio | **not portable**: the sound blocks are written as SuperCollider instead (10.4) |

### 10.4 Sound: SuperCollider, which answers question 4

`/ambient/drone/` already writes its programs in sclang-lite, runs them in the tab on real scsynth (`scsynth.mjs`, the
vendored SuperSonic wasm) and says the same text runs on the Pi's scsynth. So every sound block is a SynthDef in that
form, one text for both machines, and `ambient-sound.mjs` (Web Audio) retires once its two blocks exist as SynthDefs
(`adrone` and `aspace` are most of the way there). The keyboard gestures block (section 9.3) is plain JS: notes and
times in, layer events out, the same in the page and in node on the Pi.

### 10.5 Proving it per block, not at the end

Each block is checked on both machines when it is added, the way `/shader/mirror/` shows the browser's render beside
the Pi's: the build-up page gets a **here | Pi** switch, the Pi's picture coming back over the relay as H.264 (the
existing path) or seen on its own HDMI. They are compared by eye and by a measured frame time on the Pi, never by
hash: a float GPU and another float GPU do not agree to the byte (`plan-vru-browser.md` section 8.1).

Each block gets a cost line on the Pi at 640x360, 960x540 and 1280x720, measured with a harness like `v3dbench`. A
chain's budget follows from it: the heavy shader above is about 18 ms at 720p, so a chain of light passes at 720p and
30 fps is plausible, and a long chain may have to run at 540p. Fusing adjacent passes (`plan-vru-browser.md` section
9.2 e) is how a long chain fits, later.

### 10.6 One folder, and its two pages

Both build-up pages in `ambient`, which exists in `CONCEPT_DIRS`: **`/ambient/layers/`** for sound (layers is what
the keyboard builds) and **`/ambient/below/` (named /ambient/cascade/ until 2026-12-05)** for video (effects cascading one into the next). One plain word each,
neither the group's name nor a slug used elsewhere. The kit parts stay where kit parts live (`/kit/video/`, and
`/kit/sound/`).

### 10.7 Order, with the Pi in it

0. **The pass list and the C runner**, before more video blocks: the shared GLSL module, the pass list format, the
   browser runner reading it, and `rig/vis/passes.c` running the base figure and feedback on the Pi to HDMI. Measure
   both blocks there. Without this, every video block written now is browser only and has to be redone.
1. The tear-down, when agreed (section 2).
2. Sound: sine and echo as SynthDefs, `/kit/sound/`, then `/ambient/layers/` with the keyboard gestures (9.3).
3. Video: `/ambient/below/` (named /ambient/cascade/ until 2026-12-05) with base figure into feedback, here and on the Pi.
4. One block per step on either track, each on both machines before the next.

2026-12-04: the Pi is offline. Step 0 splits: its browser half (the shared GLSL module, the pass list, `passes.mjs` reading it) needs no Pi; `rig/vis/passes.c` is written and measured when the Pi is back, built on the Pi itself (this laptop kills locally compiled binaries). The sound track (step 2) runs in the tab on SuperSonic and needs no Pi either.

### 10.8 Not known

Whether V3D renders half float; what each pass costs there (no pass of ours has run on the Pi); whether the trace's
line drawing is cheap on V3D; whether SuperSonic in the tab and scsynth on the Pi sound the same for these SynthDefs
(they are meant to, nobody has listened to both side by side). All four are measured in step 0 and step 2.

## 11. Material, the footswitch, and pictures made from sound (added 2026-12-04)

Asked: *"Food switch is there, but does it have to be must-have? Use ambient folder. Maybe you could use recorded
seaside Morse stuff, maybe. I don't have video material right now. Maybe you can experiment to convert sound to video,
or with a scope, with spectral visualizations or something we're already doing."*

### 11.1 The footswitch is optional

"Hold the room" (9.1) is a gesture, not a device. It answers to the footswitch when one is plugged in, and to one of
the MK-425C's ten buttons, or to the computer keyboard's space bar, when it is not. Nothing needs the pedal to play.

### 11.2 Sound material: the Seaside recordings

- **Already in the repo, zero cost to anyone:** `demo/seaside/sunset.mp3`, 49.1 s of the Sunset Bay hydrophone,
  recorded 2026-12-01. The first field recording block can start on it today.
- **The Morse is not recorded anywhere yet.** Seaside plays it live from a public KiwiSDR receiver (`kiwi.mjs`), which
  is somebody else's server. One recording session of a few minutes (the aviation beacon keying its name, and the WWV
  time station) would give the piece its own copy, kept in R2 beside the MIMproject material, so no block ever opens
  the receiver again. That session is a deliberate use of an external source and waits for the owner's go (CLAUDE.md,
  external sources).
- What the recordings are for: a sampler block that replays them at the keys' pitch (Seaside's lesson: the keys play
  the sea, not a waveform), and a looping buffer with a read head (3.1).

### 11.3 Video material: made from the sound

With no footage, every video source is a converter from sound to picture (`plan-crossmodal.md`), which keeps the
picture tied to what is heard without illustrating it. Candidates, all built on things this repo already does:

| converter | what it shows | already here |
| --- | --- | --- |
| scope | the wave itself, or two signals as x and y | `trace` in `passes.mjs`, `rt-scope.mjs`, `wave-band.mjs` |
| spectrogram | frequency over time, scrolling | Seaside's ground, `wave-band.mjs`'s spectrum view |
| raster | the signal painted line by line, so a keyed Morse carrier becomes bars and gaps down the picture | VRU's Raster module, read in `plan-vru-browser.md` section 3 |
| envelope | loudness as one slow number, driving a video block's parameter rather than drawing anything | `plan-visuals.md` section 4.2: drive texture from the analysis |

The first video source on `/ambient/below/` (named /ambient/cascade/ until 2026-12-05) is the scope of the recording (the base figure `/kit/video/` already
uses, fed by real sound instead of two sines). The spectrogram and the raster follow as blocks of their own, each
portable as section 10 asks: a GLSL pass fed by a texture of samples or of spectrum bins, which node on the Pi computes
the same way as the page.

### 11.4 Decisions this section records

- Folder: `ambient` (`/ambient/layers/`, `/ambient/below/` (named /ambient/cascade/ until 2026-12-05)), confirmed.
- Footswitch: optional.
- Sound material: `sunset.mp3` now; the Morse recording on the owner's go.
- Video material: none recorded; every source is made from the sound.
