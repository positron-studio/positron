# plan-glow-pi: Glow played on the Pi, the dots on its screen

Status (2026-12-06): proposal. Written from reading the code and one measurement on the laptop (the compile table in
section 2). The Pi is offline, so **nothing here has run on the board**. Asked: *"Plan glow on pi incl image (dots
only)"*.

Tags: **MEASURED** (run, with where), **READ** (taken off code or a document), **INFERRED** (reasoned, not checked),
**COMPUTED** (arithmetic on numbers tagged elsewhere).

"Dots only" is read as: the Pi's screen shows the gold cloud and nothing else. No title, no keys, no patchbay, no
labels (the owner's rule for Pi screens, *"no labels on pi sceen"*). The cloud is drawn the way the page draws it.
If it meant plainer dots than the page's (no soft edge, no twinkle, no tint), that is one shader switch (section 4.3).

## 0. The verdict

**The Pi plays Glow on its own: the MK-425C's keys and wheels into the board, Glow's SuperCollider programs loaded
through the board's own `sc.load` with its guard loosened, the sound out of the Fast Track, and the cloud on HDMI through KMS. Then /glow/ gets a here | Pi switch
that plays the same engine from the page.** Four findings decide the shape:

1. **Glow's sound is already portable text, and the board's visitor path refuses all of it.** `layer-voices.mjs`
   holds the programs as sclang-lite, the compiler the board runs (READ). But `sc.load` is a guard for text a visitor
   typed: one output bus (64), at most 64 blocks, 26 UGen classes. `lsine` is 178 blocks, writes bus 10, and uses Lag,
   LFNoise2 and BPF (MEASURED, section 2). **Decided 2026-12-06: loosen the guard** (the owner, *"Loosen"*, in answer to
   this plan's first version, which refused it). Glow goes through `sc.load` like any page, on `poscollide`, and
   any page gets the same room (section 2.2).
2. **The page's logic has to leave the page first.** The throw, the extras, the pulse, the surge and flurry, the stab
   and spill and the octaves are about 200 lines inside `demo/glow/index.html` (READ). `gestures.mjs` and `harmony.mjs`
   are already plain JS, written so node can run them (READ, the `gestures.mjs` header). The rest moves into a plain
   module that takes `send(osc)` and `now()`, and the page and the board both run it. This step needs no Pi.
3. **The picture needs two things the C runner lacks, and one it has elsewhere.** `passes.c` has no table texture
   (w x h R32F) and no draw of n points from `gl_VertexID`, which is all the cloud is (READ, `passes.c:90-224`). The
   KMS scan-out it needs already exists in `rig/hdmi/hdmi-scan.c` (READ, measured there at 1920x1080 at 60 on
   2026-10-16).
4. **The spectrum the cloud rises with has to be made on the board.** In the tab it is an AnalyserNode (`fftSize`
   2048, `scsynth.mjs:98`, READ). On the board it is the board's own capture of its output (`ensureCapture` in
   `jacksynth.mjs`, READ) through a plain JS analyser that copies AnalyserNode's window, smoothing and dB scale, so
   `cloud-history.mjs` gets the same bytes on both.

## 1. What runs where

| part | today (tab) | on the Pi |
| --- | --- | --- |
| keys and wheels | on-screen keyboard, or a USB keyboard through Web MIDI | the MK-425C on the board's USB. `keyboard.mjs` already parses note, cc and bend (READ, `eventOfBytes`) |
| harmony, gestures | `harmony.mjs`, `gestures.mjs` | the same files in node |
| the throw, pulse, octaves | inline in `glow/index.html` | `demo/shell/glow-engine.mjs` (new), the same file in both |
| sound | SuperSonic (scsynth in wasm) | native scsynth, `poscollide` on UDP 57131, through `sc.load` with the loosened guard |
| spectrum | AnalyserNode | `demo/shell/spectrum.mjs` (new) on the board's capture |
| picture | `passes.mjs` cloud pass, WebGL2 | `passes.c` with a table, a points step and `--kms`, V3D, HDMI-A-1 |

## 2. Sound

### 2.1 What the guard refuses today (MEASURED 2026-12-06 on the laptop, compiling `PROGRAMS` with the board's own limits)

| program | bus | blocks | classes the board's visitor guard refuses |
| --- | --- | --- | --- |
| lsine | 10 | 178 | Lag, LFNoise2, BPF |
| lecho | 12 | 49 | Lag, CombC, Limiter, LeakDC |
| lspace | 0 | 10 | Lag, FreeVerb2, Limiter |
| lhead | 10 | 21 | Lag |
| lring, lgrain | 30, 10 | 15, 24 | none (Glow does not use them) |

The guard caps: 64 blocks, text 4,000 characters, Out only on bus 64 (`scollide.mjs`, READ).

### 2.2 The guard, loosened (decided 2026-12-06)

What changes in `rig/board/scollide.mjs`, for every page:

| limit | today | loosened |
| --- | --- | --- |
| blocks per program | 64 | 256 (lsine is 178) |
| classes | 26 | plus Lag, LFNoise2, BPF, CombC, LeakDC, Limiter, FreeVerb2 |
| Out | bus 64 only | bus 64, or a private bus in 66 to 95 |
| In | any bus | bus 64 and 66 to 95 only |
| delay lines | DelayC with no cap | DelayC and CombC: maximum delay a constant of at most 15 s |
| text | 4,000 characters | unchanged (lsine is 1,954) |

- 🔴 **The delay cap closes a hole that is there today.** scsynth allocates a delay line's buffer from its maximum
  delay, and `checkDef` reads only class names and the Out bus (READ, `scollide.mjs:104-122`). `DelayC.ar(x, 1000, t)`
  passes now and asks for 48 million samples, about 192 MB a node, on a 2 GB Pi (COMPUTED). Glow's longest is 14 s
  (`lecho`, READ), about 2.7 MB. The cap is checked on the constant input; a maximum that is not a constant is refused.
  At 48 nodes of two 15 s lines that is at most about 550 MB (COMPUTED), so the server also refuses a new node while the
  delay memory it holds would pass 256 MB.
- **The buses become parameters of the programs**: `layer-programs.mjs` builds the text from `{ dry, wet, out }`,
  10, 12 and 0 in the tab, 66, 68 and 64 on the board. Otherwise the text is the same and compiles the same.
- **The programs leave `layer-voices.mjs` for `layer-programs.mjs`.** `layer-voices.mjs` imports `scsynth.mjs`, which
  loads SuperSonic. Node cannot import that, and `push.sh` copies only what a `rig/board/*.mjs` imports directly (READ,
  the hardware skill). The page imports the new file through `layer-voices.mjs`, so nothing changes for it.
- **Order:** the echo and room nodes must run after the layers. `sc.hit` and `note.*` add to the page group's head
  today; the board gets an `sc.node` verb that places a held node at the group's tail, which is where the echoes go.
- The new classes are all core scsynth plugins (INFERRED from the SuperCollider plugin list, confirmed by the server's
  own `/fail` replies on the board).
- `rig/board/test.mjs` gets the refusals: a 1000 s DelayC, a non-constant maximum, an Out on bus 2, an In on bus 0,
  257 blocks. It runs on the laptop, no Pi.
- Out: the capture, then whichever output node is linked, today the Fast Track (`pi-1:fasttrack`) or HDMI audio.

### 2.3 Cost, to be measured

Unknown on the Pi: scsynth CPU per `lsine` voice. Five keys held made 15 voices in the tab (MEASURED 2026-12-06,
`__demo.layers.voices()` in headless Chrome). `poscollide`'s own limits hold: at most 48 nodes, new notes refused above 70 % average CPU. If 15 voices do not fit one core, the first cut is the extras (shimmer, sag and the rest
are SinOscs inside every voice), not the voice count.

## 3. The engine leaves the page (no Pi needed)

- `demo/shell/glow-engine.mjs`: `createGlowEngine({ send, now, harmony, onLabel })` with `noteOn`, `noteOff`, `bend(v)`
  (-1 to 1), `mod(v)` (0 to 100), `tick(now)`, and `state()` for the readouts. Everything it says goes out through
  `send` as OSC, and the node lines (`mod`, `pitch`, `harmony`) through `onLabel`.
- The page keeps its keyboard, its bay, its views and its picture. It hands keys and wheels to the engine.
- **Proof that nothing moved:** record the OSC the page sends for one scripted performance (notes, a hold, a press
  again, a slow push, a flick, a mod sweep) before and after, with the random draws seeded. The two logs must be the
  same, and Glow stays 8 of 8. A node test drives the engine with no browser at all.

## 4. The picture

### 4.1 What the cloud needs from the runner (READ, `passes-glsl.mjs` `cloudVert`, `cloudFrag`, `passes.mjs:179`)

- A 160 x 72 R32F table, the spectrum history, read with `texelFetch` in the vertex shader.
- 21,600 points from `gl_VertexID`, no attributes, additive blend, point size 1.2 to 7 px.
- Uniforms per frame: `t`, `head`, `gain`, `swell`, `shimmer`, `warm`, `glow`.

### 4.2 What `passes.c` gets

1. A data kind `table`: w x h R32F, nearest, rewritten when a frame carries it. Each frame sends only the new row
   (640 bytes) and its index, not the whole table: 46 KB a frame is 2.8 MB/s at 60 fps (COMPUTED), and one row is
   38 KB/s.
2. A step kind `points`: `glDrawArrays(GL_POINTS, 0, n)` on an empty VAO, additive.
3. `--kms`: present on HDMI with `hdmi-scan.c`'s SetCrtc and vsynced PageFlip, instead of writing RGBA to stdout. Pull
   the KMS code into `rig/vis/kms.c` that both programs build with, so there is one copy of it.

`pass-feed.mjs` gets a `cloud` list, so the laptop's container (llvmpipe) can prove the list and the shaders before the
Pi is back, as figure and weak were proven on 2026-12-05 (READ, `rig/vis/README.md`).

### 4.3 Cost, and the plainer dots switch

COMPUTED from the board's own numbers: 21,600 points at an average of about 10 pixels each is about 0.2 Mpix a frame,
13 Mpix/s at 60 fps, against 400 to 460 Mpix/s for a flat fill on V3D (`rig/vis/README.md`). The fragment shader is a
few multiplies. Expected well inside one frame. Unknown: V3D's speed at vertex texture fetch and at `GL_POINTS` (the
README has no point numbers). `passes` prints its own frame time on the board.

If "dots only" meant plainer dots, `cloudFrag` takes a `plain` uniform: hard round dots, no twinkle, no silver or
bronze. The same switch would work in the browser.

### 4.4 The screen is one show at a time

`hdmi.mjs` already owns HDMI-A-1 with shows `camera`, `pattern`, `oled` and refuses while another program holds it
(READ). `glow` becomes the fourth show, and starting it stops the others the same way.

## 5. The board and the patchbay

- `boardGraph()` (`graph-registry.mjs`) gains `pi-1:glow` with `midi-in` (accepts note, cc, bend), `audio-out` and
  `video-out`, and the links `pi-1:mk-425c:midi-out -> pi-1:glow:midi-in`, `pi-1:glow:audio-out -> pi-1:fasttrack`,
  `pi-1:glow:video-out -> pi-1:hdmi0`. `demo/fake-board.mjs` gets the same node because it calls the same function.
- `rig/board/glow.mjs` runs `glow-engine.mjs` in node and loads the programs through the board's own collide core.
- Verbs: `glow.start`, `glow.stop`, `glow.status` (voices, CPU, frame time, the node lines). Glow sounds beside the sampler,
  collide and Plaits, summed into the one capture; it replaces nothing. (This line said it took the board's one audio
  slot until 2026-12-06; that slot is `inst` only, see plans/plan-pi-multi.md section 1.)
- `keyboard.mjs` sends the MK-425C to `circuit` or `plaits` today (`KBD_TARGETS`, READ). `glow` becomes a third target.

## 6. /glow/ with a here | Pi switch (after the board plays it alone)

- Pi: the page's keys and wheels go to `pi-1:glow:midi-in` over the relay. The sound comes back as the board's heavy
  audio link (`relay` or `datachannel`), the same one the remote pages use. The dots stay on the Pi's screen.
- The Pi's picture back in the page (H.264, the `/shader/remote/` path) is left out. It would be the picture of a
  screen standing in the room, about 400 ms late.
- From the remote pages, the trip is about 139 ms on the relay and 44 to 46 ms direct (READ,
  `plan-pi-supercollider-defs.md` §3.1). Glow's drone is slow enough that this matters less than for drums (INFERRED).

## 7. Order, each step shown before the next

1. **Engine out of the page** (section 3). No Pi. Proof: the same OSC log, Glow 8 of 8, and a node test.
2. **`layer-programs.mjs` with the buses as parameters, `spectrum.mjs`, and the loosened guard in `scollide.mjs`.** No
   Pi. Proof: the page sounds and looks the same; `spectrum.mjs` fed the same samples as an AnalyserNode gives the same
   bytes to within 1; `rig/board/test.mjs` loads Glow's three programs at the board's buses and refuses the five
   cases in 2.2.
3. **`passes.c` table, points and the `cloud` list in the container.** No Pi. Proof: the container's frames beside
   the browser's, compared by eye and by mean difference as on 2026-12-05.
4. **Pi back: `push.sh`, then `rig/board/glow.mjs` running the engine against `poscollide`.** Measure CPU at 5, 15 and 30 voices, and key to sound from the
   MK-425C. Listen side by side with the tab.
5. **Pi: `passes --kms` and the `glow` HDMI show.** Measure the frame time at 1920x1080 at 60. Look at it on the
   screen.
6. **The board plays Glow alone:** keyboard, sound, dots, and the patchbay showing the three links.
7. **/glow/ here | Pi.**

Steps 1 to 3 are about a session's work. Steps 4 to 6 need the Pi on the LAN for `push.sh` and to build `passes` on the
board (this laptop kills locally compiled binaries).

## 8. Not known

- scsynth CPU per Glow voice on the Pi 4, and whether 15 voices fit.
- Whether SuperSonic and native scsynth sound the same for these programs. Nobody has listened to both side by side
  (also open in `plan-building-blocks.md` 10.8).
- V3D's cost for vertex texture fetch and points.
- Whether the MK-425C's mod wheel sends CC 1 (its pitch wheel sends bend: `keyboard.mjs` parses 0xE0, READ).
- What the owner meant by "dots only" (the reading is at the top).

## Portable (added 2026-12-06)

Other studios will want the same setup (*"its need to be portable"*). So nothing in this plan hard codes this desk: the site and room names (`pi-1`, `studio-1`, today constants in `demo/shell/graph-registry.mjs` and `bay-node.mjs`) become settings with these as defaults, the board installs from scratch with `rig/board/provision.sh` on any Pi 4, and what a studio needs to stand one up goes into `positron-studio-start`.
