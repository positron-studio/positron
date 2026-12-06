# plan-mirror-passes: a mirror pass in the video kit, and the two kaleidoscope pages over it

2026-12-05. Plan only, nothing built, nothing run in a browser, no network.

Asked, in three steps the same morning:
*"Plan if mirror can be ported to our video components"*, then *"the one with browser and pi shader"*, then
*"Mirroring or whatever its called could be superuseful, a classic actually"*.

So the subject is a general `mirror` pass (video in, video out) in `demo/shell/passes*.mjs`, run the same in the
browser and on the Pi through `rig/vis/passes.c`, and then `/shader/remote/` (https://positron.studio/shader/remote/)
and `/shader/mirror/` (https://positron.studio/shader/mirror/) as thin pages over it. The archived
`demo/mirror/index.html` (https://positron.studio/mirror/, 1883 lines, two panes plus a headset) is not ported.

Read: `demo/shader/mirror/index.html` (178), `demo/shell/mirror-shader.mjs` (199), `demo/shader/remote/index.html`
(835), `demo/shell/passes.mjs` (274), `demo/shell/pass-list.mjs` (151), `demo/shell/passes-glsl.mjs` (166),
`demo/kit/video/index.html` (115), `demo/shell/nodes.mjs` (the `shader` and pass entries), `rig/vis/passes.c` (296),
`rig/vis/pass-feed.mjs` (39), `rig/vis/v3dpipe.c` (414), `rig/vis/README.md`, `rig/board/video.mjs` (206),
`rig/board/board.mjs` (`video.*` cases), `rig/board/camera.mjs` (header), `demo/shell/camera.mjs` (header), and the
prior plans below. Skimmed `demo/mirror/index.html`.

## 0. What earlier plans already decided

- `plans/plan-building-blocks.md` 10.2: a block is GLSL in the ES 3.00 / 3.10 subset, plus plain JS with no DOM, plus a
  dumb runner; the Pi's runner is "a C runner, the successor of `v3dpipe`". 10.5: each block is proven on both
  machines, compared by eye and by Pi frame time, never by hash. 10.7: the Pi was offline on 2026-12-04.
- `plans/plan-vru-browser.md` section 3 table: VRU's Rotator "is the kaleidoscope `/shader/mirror/` already has", rated
  easy. 9.2 a: the camera goes to the GPU as a texture, not through `getImageData`.
- `plans/plan-audio-shader.md`: the board takes five named uniforms and one body without `#version` (READ against
  v3dpipe there); "structure is portable, pixels are not" (same body, 41 % apart in summed red between ANGLE Metal and
  SwiftShader, line 718).
- `plans/plan-camera.md` 2.4: on the Pi the camera is better as numbers than as a texture. Not overruled here; a camera
  texture is a browser step first (section 4).

## 1. What the two pages do today

### 1.1 `/shader/mirror/` (Mirror shader)

1. Bay of three nodes, `knob-segments`, `shader`, `screen` (`demo/shader/mirror/index.html:63-81`). No camera, no
   sound, nothing opens on a visit.
2. The engine is the kit's `createMirrorShader` (`:85`, `mirror-shader.mjs:87-199`): one WebGL2 canvas at 640x360,
   a fullscreen triangle from `gl_VertexID` (`mirror-shader.mjs:6-8`), two RGBA8 targets swapped each frame as the
   feedback tap (`:139-150`), the result blitted to the canvas (`:176-178`).
3. The fragment program `MIRROR_FS` (`mirror-shader.mjs:9-33`) does three things in one body:
   the fold (`:24-27`: centre by `uRes.y`, `atan`, `abs(mod(a + seg/2, seg) - seg/2)`), a generator (`:28-31`: three
   octaves of value noise at the folded point, a warp, three cosines for colour), and feedback (`:32-33`: the previous
   frame read at the warped folded point times 0.9, mixed at `uFb` 0.78).
4. Uniforms: `uT`, `uRes`, `uPrev`, `uSegments`; `uFb`, `uScale`, `uWarp`, `uHue` are constants in the text.
5. Per frame: one draw, one blit, no upload. Read back only when a harness asks (`pixels()`, `:191-197`).
6. The knob (1 to 32, opens on 8, `index.html:144-146`) sends `{of:'param', name:'segments'}` over its link; the
   shader's `value-in` sets `P.segments` (`:52-58`).
7. The code box (`:111-138`) holds the whole `MIRROR_FS`; `createCompileIdle` rebuilds it after typing stops, a bad
   edit keeps the last good program, a body without `uSegments` gets the note "No uSegments, the knob drives nothing".
8. Footer: renderer name and fps (`:91-106`).

`mirror-shader.mjs` is also the engine of `/shader/wish/` and `/code/wish/` (`rt-shader.mjs:11`, `rt-wish.mjs:6`,
`glsl-wish.mjs:5`), whose model writes bodies to the same uniform contract (`glslContract`, `mirror-shader.mjs:46-57`).

### 1.2 `/shader/remote/` (Shader on Pi)

1. Bay: `knob-segments` and `code` each cabled to two shaders, the local one and the board's `pi-1:shader`; each
   shader to its own screen, the Pi's over `relay-h264` (`demo/shader/remote/index.html:643-670`).
2. Local side: its own copy of the GL engine and of the program (`:59-87`, `:513-560`, `:675-693`), the same as
   `mirror-shader.mjs` but not imported.
3. Pi side, real (`:285-505`): asks room `studio-1` for `video.status` / `video.start`; the board runs
   `rig/board/video.mjs`, which spawns `v3dpipe W H 0 passes` piped into `ffmpeg h264_v4l2m2m`
   (`video.mjs:108-120`). The knob goes as `video.params {mirrors}` (`board.mjs:1032-1046`, mapped to v3dpipe's
   `seg` verb, clamped 2 to 64), the code box as `video.shader {body}` without `#version` (`board.mjs:1026-1030`,
   `video.mjs:170-189`, base64 on v3dpipe's stdin). H.264 comes back over the relay or a direct channel and is decoded
   by `createBoardVideo`.
4. v3dpipe (`rig/vis/v3dpipe.c`): its own copy of the program as `FS_KAL` with `uSeg` (`:25-43`), sets `uSegments`
   too (`:217-222`), compiles a new body on the render thread and keeps the old one on failure (`:330-342`),
   crossfades old to new over 900 ms by constant alpha blending (`:360-375`), reads back RGBA every frame (`:381`).
   It also takes a 64x4 `data` texture (`:177-181`, `:258-281`) that nothing in `rig/board` sends today.
5. Pi side, simulated until a board answers (`:139-283`): a second WebGL2 context at 1280x720 and 30 fps running
   v3dpipe's loop with `PI_BOOT` (a third copy of the program, `:120-137`), the crossfade, then each frame through
   `createImageBitmap` into a 2D canvas after a modelled delay (`UP_MS` 34 measured, the rest assumed, `:115-118`).
6. Lag readout: local lag is knob to next frame; Pi lag is knob to the first frame whose 64x36 downscale differs
   (2D `getImageData` per decoded frame, `:320-332`).

### 1.3 A defect found while reading, not fixed (no code changes in this task)

Both pages set `uT = i / 30` per rendered frame (`mirror-shader.mjs:170`, `remote/index.html:679`) and render at the
display rate, while the Pi renders 30 fps. On a 60 Hz screen the local picture moves twice as fast as the Pi's; on a
120 Hz screen four times. `UNIFORM_MEANING.uT` (`mirror-shader.mjs:40`) says "about 1 or 2 per second". The feedback
mix 0.78 is per frame too, so the trail length also depends on the frame rate. The passes already solve this with
`dt` (`pass-list.mjs:35-39`). Step 0 below.

## 2. The mirror pass

### 2.1 Modes, one program

One program `mirror` (`fullVert` + `mirrorFrag`), one sampler `img`, so it takes any target: the trace, the feedback,
the cloud of `/ambient/glow/`, a photo from `imageTex`, a camera (section 4).

| mode | name | what it does to the sample point `p` (centred, aspect corrected, rotated by `turn`) |
| --- | --- | --- |
| 0 | through | nothing; the pass is a copy |
| 1 | left right | `p.x = abs(p.x)`: one half mirrored onto the other |
| 2 | top bottom | `p.y = abs(p.y)` |
| 3 | four | `p = abs(p)`: quad mirror |
| 4 | kaleidoscope | `segments` wedges: `a = abs(mod(a + seg/2, seg) - seg/2)`, exactly `mirror-shader.mjs:25-27` |
| 5 | tiles | mirrored repeat `segments` x `segments` (a triangle wave, so every seam is a mirror) |
| 6 | polar | angle across and radius down: the picture unrolled, the classic tunnel when fed back |

Uniforms, as `pass-list.mjs` `UNIFORMS.mirror({ mode, segments, turn, centre, zoom, fit }, { w, h })`:
`res` (vec2), `mode` (float, compared with `< 0.5`, `< 1.5`, as `bandsFrag` does, because both runners set only
floats from a frame: `passes.mjs:102-108`, `passes.c:190-195`), `segments` (1 to 64, the board's clamp), `turn`
(0 to 1 turns, rotates the mirror lines: rotate in, fold, rotate back), `centre` (vec2, 0 to 1), `zoom`, and `fit`
(vec2, the source's extent in sample units, `[w/h, 1]` for a source that fills the frame; section 3.2 needs it larger).

### 2.2 The GLSL sketch (not compiled, not run)

    mirrorFrag: FRAG + `in vec2 uv; uniform sampler2D img; uniform vec2 res, centre, fit;
    uniform float mode, segments, turn, zoom; out vec4 o;
    void main() {
      vec2 asp = vec2(res.x / res.y, 1.0), p = (uv - centre) * asp / zoom;
      float c = cos(6.2831853 * turn), s = sin(6.2831853 * turn); mat2 R = mat2(c, -s, s, c);
      p = R * p;
      if (mode < 0.5) {} else if (mode < 1.5) p.x = abs(p.x); else if (mode < 2.5) p.y = abs(p.y);
      else if (mode < 3.5) p = abs(p);
      else if (mode < 4.5) { float seg = 6.2831853 / max(segments, 1.0), r = length(p), a = atan(p.y, p.x + 1e-6);
        a = abs(mod(a + 0.5 * seg, seg) - 0.5 * seg); p = vec2(cos(a), sin(a)) * r; }
      else if (mode < 5.5) { vec2 t = p * segments * 0.5 + 0.5; p = (1.0 - abs(1.0 - mod(t, 2.0)) - 0.5) * 2.0 / segments * fit; }
      else { p = vec2(atan(p.y, p.x + 1e-6) / 6.2831853, length(p) - 0.5) * fit * 2.0; }
      p = transpose(R) * p;
      o = vec4(texture(img, clamp(p / (2.0 * fit) + 0.5, 0.0, 1.0)).rgb, 1.0); }`

Subset concerns: no extensions, no derivatives, no dynamic loops, no `layout(binding)` (ES 3.10 only, which v3dpipe's
comment warns about at `:232-235`); `atan(y, x)` is undefined at the origin, hence the `1e-6`; `transpose` and `mod`
are core in both. Wrap modes are CLAMP_TO_EDGE in both runners (`passes.mjs:45-48`, `passes.c:98-103`), so tiling is
done in the shader, never by `GL_MIRRORED_REPEAT`. Both runners skip a uniform the body does not use
(`passes.mjs:103`, `passes.c:191`).

A second new program, `copy` (four lines: `o = texture(img, uv)`), because `present` always adds a vignette
(`passes-glsl.mjs:159`) and the pages have none. The list format has no blit.

### 2.3 In the kit

- `passes-glsl.mjs`: `mirrorFrag`, `copyFrag`. `pass-list.mjs`: `PROGRAMS.mirror`, `PROGRAMS.copy`,
  `UNIFORMS.mirror`, and a `mirrorList()` (trace into mirror onto the screen) beside `figureFeedbackList`.
- `passes.mjs`: `mirror: () => mirrorPass(r)` with `run(input, out, opts)`, the shape of `yokePass` (`:195-204`).
- `/kit/video/`: a MIRROR section over the base figure, with a mode choice and sliders for segments and turn, the way
  the YOKE section is built (`demo/kit/video/index.html:77-81`). The base figure folded is already a good picture.
- `nodes.mjs`: a `mirror` node beside `trace`, `feedback`, `yoke` (`:381-396`): `video-in`, `value-in`
  (`{ of: 'param', names: ['mode', 'segments', 'turn', 'centre'] }`), `video-out`, pages `kit/video` and later the
  two shader pages.
- `rig/vis/pass-feed.mjs`: a `mirror` case feeding `mirrorList`, so the container renders it as it does `figure`.

## 3. The two pages over the pass

### 3.1 Two shapes, and which keeps what

**Shape A, faithful.** The page's whole body stays one program, run as a step whose fragment body is the code box
(section 3.3), into a ping-pong target, then `copy` to the screen. The look is the same program, so it can be the
same picture. The mirror pass is not used; the page only moves onto the runner.

**Shape B, decomposed.** The body loses its fold: a `source` step (noise, warp, the feedback read) draws into a target,
then `mirror` (mode 4) folds it into `out`, then `copy`. Next frame `source` reads `out` as `uPrev`. Written out:
`out(p) = T(fold p) = mix(c(fold p), out_prev(warp(fold p)), 0.78)`, which is today's formula except that `c` and the
feedback are read through one texture sample instead of computed at the folded point. The knob then drives the kit's
mirror pass, not a uniform in the code.

What B changes for a visitor (ESTIMATED, none of it rendered):
- the noise is sampled from a 640x360 texture with linear filtering instead of evaluated exactly, a slight softening;
- the folded point reaches radius about 1.02 at the corners (`sqrt(0.889^2 + 0.5^2)`), outside a frame sized source
  (x to 0.889, y to 0.5), so the source target must cover the disc: a square target of side 2.06 in sample units
  (about 740x740 for a 360 high output) with `fit = [1.03, 1.03]`, or the corners streak;
- the code box teaches something else: you edit the source, the knob folds whatever you wrote. The note "No
  uSegments, the knob drives nothing" (`index.html:117-134`) goes away, because the knob always folds.

What would turn the first two into facts: render A and B for the same 60 frames at the same `uT` and compare with
`pixels()` the way `rig/vis/README.md` compared runners (mean channel difference, share of pixels over 8).

### 3.2 `/shader/mirror/` as a thin page

List: `source` (code box) into `src` (740x740, 8 bit), `mirror` into `out` (640x360), `copy` to screen (shape B), or
`kaleido` (code box) into a ping-pong `out`, `copy` (shape A). The page keeps its bay, knob, code box and readout; the
engine lines (`:85-106`) become `createPasses(canvas).list(list)` plus a frame call. One extra 640x360 pass in the
browser costs nothing measurable on a desk GPU (ESTIMATED).

### 3.3 The code box in the pass world: a program slot

Today `PROGRAMS` are fixed names compiled once (`passes.mjs:37`), `program()` logs a failed compile and links anyway
(`:22-34`), and `passes.c` exits 2 on a compile error (`passes.c:85`) and reads its list once (`:266-268`). A live
edited body needs, in both runners:
- a step whose program is a slot: `{ program: 'slot', frag: <body> }`, the vertex body always `fullVert`;
- browser: `list.swap(step, body)` returning `{ ok, error }`, compiling with a try that keeps the last good program,
  which is `mirror-shader.mjs`'s `build()` (`:102-128`) moved into the runner;
- Pi: a stdin line between frames, `program <step> <base64 body>` (a frame header starts with `{`, so the two cannot
  be confused), compiled on the render thread, kept only if it compiles, answered on stderr as `PROGRAM-OK` or
  `PROGRAM-REFUSED <log>`. That is v3dpipe's protocol (`v3dpipe.c:251-256`, `:330-342`) moved into passes.c.
- the uniform contract does not change: the slot gets `uT`, `uRes`, `uSegments` from the frame and `uPrev` as an
  input, so `glslContract` and the wish pages keep working. User bodies use `gl_FragCoord` and ignore `uv`; an unused
  varying links fine.
- The 900 ms crossfade exists only on the Pi and in the simulation, never on `/shader/mirror/`. Keeping it needs a
  `blend: 'const'` step option and an alpha uniform in both runners. Recommended: drop it in the first port and say
  so on the page's log; add it back if the owner misses it.

### 3.4 `/shader/remote/` as a thin page, and v3dpipe and passes.c as one thing

They can be one thing, and plan-building-blocks 10.2 already says so. passes.c already renders headless on GBM or
surfaceless, sets uniforms by name, reads back RGBA bottom first like v3dpipe (`passes.c:283-287`). What it lacks to
replace v3dpipe under `video.mjs`:

| v3dpipe has | passes.c needs |
| --- | --- |
| runs forever, paced by the encoder pipe | nothing new: it renders one frame per header, so a node feeder beside `board.mjs` sends 30 headers a second |
| `seg fb scale warp hue` verbs on stdin (`:282-289`) | none: `board.mjs` `video.params` maps to frame uniforms in node (the clamps move to JS) |
| `shader <b64>`, keep last good, crossfade | the program slot (3.3); crossfade optional |
| stops on a short write (`:392`), prints fps every 300 frames | the same two, small |
| `data` 64x4 texture | the existing `block` data kind (`pass-list.mjs:7`), if anything ever sends it |

Then `video.mjs:108` spawns `passes` with the feeder instead of `v3dpipe`, behind a `runner` field on `video.start` so
the old path stays one message away. The page itself changes little: its local side is 3.2; its simulated Pi becomes
a second `createPasses(...).list(list)` at 1280x720 and 30 fps, which is then literally the Pi's list rather than a
re-typed copy of v3dpipe. The lag measurement and the H.264 path do not change.

Copies of the kaleidoscope today, all to become one: `MIRROR_FS`, remote's `FS` and `PI_BOOT`, v3dpipe's `FS_KAL`,
`v3dbench.c`'s, and `demo/mirror`'s `FS_BODY` (left alone, archived).

## 4. The camera as a source

Neither page uses a camera. For the mirror pass on a camera:
- Browser: `videoTex(video)` in `passes.mjs` beside `imageTex` (`:86-90`): an RGBA8 texture, linear, no mip chain,
  clamped, with `update()` doing `texImage2D` from the `<video>` when a new frame arrived (`requestVideoFrameCallback`
  where present). The video element comes from `demo/shell/camera.mjs` (`createCamera`, nothing opens until a press).
  No `getImageData`, as plan-vru-browser 9.2 a asks.
- Pi: passes.c has data kinds `line`, `block`, `points` and no picture. An `image` kind (w x h RGBA8 per frame on
  stdin) is the smallest change: 921,600 bytes a frame at 640x360, 27.6 MB/s at 30 fps through a pipe (ESTIMATED to
  be fine; v3dpipe already writes 3.7 MB a frame out at 720p). The camera frames would have to be decoded to RGBA on
  the Pi (MJPEG, `plan-camera.md` 1), and `rig/board/camera.mjs:3` says the camera and the shader picture share the
  hardware encoder and refuse each other. A camera into passes into the encoder needs the camera decoded, not
  encoded, which is a different path from what camera.mjs does. Unmeasured.

## 5. Lost and gained

Lost or changed for a visitor: in shape B a slightly softer noise and a code box that no longer contains the fold;
the Pi's crossfade if dropped; nothing in latency on the browser side (the same one frame); on the Pi one extra pass
at 1280x720 (ESTIMATED 2 to 3 ms from the 400 to 460 Mpix/s fill figure in `rig/vis/README.md`, beside the 18.3 ms
generative pass, so 30 fps holds; the real number is the frame time passes.c prints on V3D). If step 0 changes the
clock, the local picture slows to the Pi's speed on a 60 Hz screen.

Gained: a classic effect that any chain can use (trace, feedback, cloud, photo, camera); one GLSL text for browser and
Pi instead of five copies; a `/kit/video/` specimen and a catalogue node; the simulated Pi becoming the real list;
v3dpipe retired to a bench tool; and the wish pages following once `mirror-shader.mjs` wraps the runner.

## 6. Steps, each small and checkable

0. Clock: `uT` in seconds from `dt` and the feedback mix per second, in `mirror-shader.mjs` and remote's copy, so the
   two panes agree. Check: the fps footer and a stopwatch on both panes; `node demo/verify.mjs shader/mirror
   shader/remote` assert counts unchanged. Owner decides, since the look's speed changes.
1. `mirrorFrag`, `copyFrag`, `PROGRAMS`, `UNIFORMS.mirror`, `mirrorPass`. Check: `node -e "import('./demo/shell/pass-list.mjs')"`
   loads in node; `node demo/check-html.mjs demo/kit/video/index.html`.
2. The MIRROR specimen on `/kit/video/`. Check: `node demo/verify.mjs kit/video` assert count up by the new ones;
   `node demo/shot.mjs kit/video 375 1280`.
3. `pass-feed.mjs mirror`, run in the llvmpipe container, compared with the browser's frames as in `rig/vis/README.md`.
   Check: by eye, the same fold and structure. Not by pixel: the Pi need not match the browser (the owner, 2026-12-06:
   *"No need vis identical"*).
4. The `mirror` node in `nodes.mjs`. Check: the specimen's patchbay shows it.
5. The program slot in `passes.mjs` and `passes.c`. Check: in the container, a frame stream with a bad body midway keeps
   drawing and prints `PROGRAM-REFUSED`; a good one prints `PROGRAM-OK`.
6. `/shader/mirror/` on the runner, shape A or B as the owner chooses. Check: `verify.mjs shader/mirror` assert count
   unchanged; shape A within the runner tolerance of the old `pixels()`.
7. When the Pi is online: build passes.c there, the feeder, `video.start { runner: 'passes' }`. Check: fps on stderr
   at 1280x720 (v3dpipe did 29.6), `PROGRAM-OK` within the 1.5 s `video.mjs` waits (`:176-179`).
8. `/shader/remote/` on the runner, simulated Pi as a second list. Check: `verify.mjs shader/remote`, both lag cells.
9. `mirror-shader.mjs` as a wrapper over the runner, so `/shader/wish/` and `/code/wish/` follow. Check: their verify
   runs.
10. Later, if asked: `videoTex` and a camera into mirror on `/kit/video/` behind a press.

## 7. Recommendation

Build the mirror pass first (steps 1 to 4) whatever is decided about the pages: it is the reusable classic the owner
named, needs no Pi, and is proven on the Pi side in the container the same day. Then port `/shader/mirror/` (5, 6),
which is browser only and is what proves the program slot. Port `/shader/remote/` only when the Pi is online (7, 8),
because its point is the real board, and swapping v3dpipe for passes.c without measuring it on V3D would trade a
measured 29.6 fps for an unmeasured one. Do not port the archived `/mirror/`. For the code box, recommend shape B on
`/shader/mirror/` (the knob folds anything, which is what the mirror pass is for) and shape A on `/shader/remote/`
until the Pi has run B, so the page that times changes against the board keeps a known look.

## 8. Not settled

- Whether the Pi is online today (plan-building-blocks says offline 2026-12-04; not checked, no network in this task).
- What the mirror pass and the 740x740 source cost on V3D, and whether RGBA16F draws there (`rig/vis/README.md`).
- Whether shape B is visibly different from today; section 3.1 says how to measure it.
- Whether the owner wants the 900 ms crossfade kept, and the clock in step 0.
- The camera on the Pi: decode path, and the encoder shared with camera.mjs.
- The sin hash in the noise differs between GPUs (plan-audio-shader line 718), so the browser and Pi pictures will
  never match by pixel, only by structure. Not new, and not fixed by any of this.

## 9. Decided (2026-12-06)

The owner, asked about the three open points: *"why i need to fix speed? shape b. drop"*, then *"no need to fix. just
do it"*.
- **Clock (step 0): not fixed.** `uT` keeps advancing per rendered frame on both pages; the speed on a 120 Hz screen
  stays what it is.
- **Shape B on `/shader/mirror/`**: the code box draws the source, the kit's mirror pass folds it, the knob always folds.
- **The 900 ms crossfade is dropped.**
