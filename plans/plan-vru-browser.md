# plan-vru-browser: the Video Research Unit modules, reinterpreted in the browser

2026-12-04. Asked: *"Just as plan: possible to port or reinterpret those vcv video modules to browser? Are they gpu?"*
Plan only, nothing built. Sources: VRU 2.5.0 `README.md` and `docs/architecture.md` (read 2026-12-04, copies in the
session scratchpad), the Curves measurements of the same day (`/remote/curves/`, `plans/plan-rack-video-whip.md`),
`plans/plan-visuals.md` and `plans/plan-audio-shader.md`. Tags: MEASURED, DOCUMENTED (VRU's own docs say so),
ESTIMATED, UNCONFIRMED.

## 1. Are they GPU? Almost entirely no

- DOCUMENTED: every picture is computed **on the CPU, per pixel, spread over 8 threads (12 on a Mac with 16 or more
  cores)** into an RGBA buffer. OpenGL is used only at the end: Display uploads that buffer to a texture to show it,
  and Syphon Out publishes it from there.
- DOCUMENTED: the one exception is **Shapes**, which draws on the graphics card through OpenGL by default on macOS and
  falls back to the CPU.
- DOCUMENTED: the README's own open item is *"Move more processors, Feedback included, from CPU frames to
  shader-native texture rendering"*. The author knows.
- MEASURED 2026-12-04 on the M1 Pro: Curves (15 modules, 1024x768, Scope Trace into Feedback into Deflection Yoke)
  holds Rack at **266 % CPU**, 2.7 cores, for one picture at 30 fps. That is what CPU rendering costs, and it is
  why the rig gets hot and why a heavier patch would not fit.
- So the honest summary: VRU is a CPU video synthesizer with a GL screen. The maths is per pixel and stateless for most
  modules, which is exactly the shape a fragment shader wants. It just is not written as one.

## 2. Port or reinterpret

### 2a. Port the C++ to WebAssembly: refused

- It would work for the maths: the docs say the cores are plain functions with no Rack types (`shapes_math`,
  `renderVideoMixerFrame`, the tests call the same code), so they would compile.
- It would land as CPU work in the browser. 2.7 M1 Pro cores on a desk becomes a phone that cannot hold it. WASM
  threads also need the page cross-origin isolated (COOP and COEP headers), which positron's pages are not today.
- The code is GPL-3.0-or-later. Compiling it in makes those files GPL, which positron (R&D, `positron-is-rnd`) could
  live with, but it buys a slow copy of something a GPU does natively.

### 2b. Reinterpret as shaders: recommended

Each VRU module is a function of (pixel position, time, knobs, input pictures). A **bus is a texture**, a **cable is a
render pass reading another pass's texture**, and a **patch is a small render graph**. That is WebGL2 and GLSL ES 3.00,
the dialect the kit already uses (`demo/shell/rt-shader.mjs`, `mirror-shader.mjs`, `glsl-wish.mjs`,
`plan-audio-shader.md` section 5.1). It also matches the project's standing rule for pictures (`plan-visuals.md`
section 0): **render in the viewer's browser, send parameters and seeds, not pixels.** By the positron or visualia
test it is positron: a device draws live from a description.

We write our own shaders from the behaviour the docs describe (for example Shapes' distance picture
`v = clamp(0.5 - d / (2 L), 0, 1)`). Describing a formula is not copying the code; no VRU source is pasted.

## 3. Module by module

| kind | modules | in the browser | difficulty |
| --- | --- | --- | --- |
| generators, one pass | Video Oscillator, Ramps, Shapes | a fragment shader of (x, y, t, knobs); Shapes as signed distance | easy |
| per pixel processors | Color Lab, Colorizer, Wave Shaper, Keyer, Rotator | one pass over one input texture. Rotator is the kaleidoscope `/shader/mirror/` already has | easy |
| mixers | Bus Mixer, Video Mixer | one pass over two or four textures, blend modes and wipes as maths | easy |
| blur and smear | Focus | two passes (separable blur), misconvergence as per channel offsets | easy |
| state across frames | Feedback, Freeze Frame, Frame Delay | ping-pong framebuffers; Frame Delay is a ring of N textures (memory: N x width x height x 4 bytes, 30 frames at 1024x768 is about 94 MB, ESTIMATED) | medium |
| beam and vector | Scope Trace, Vector Osc | audio samples drawn as a line strip with additive blending, phosphor as a decaying feedback texture; VRU's "same energy per pixel of travel" rule becomes brightness divided by segment length | medium, and the look is the hard part |
| sound bends picture | Deflection Yoke | the frame's audio samples (about 800 at 48 kHz and 60 fps) as a 1D texture, one sample per scan line, used as a UV offset. This is VRU's own line rate idea, done as a texture lookup | medium |
| relief from lines | Scan Processor, Line Field | a vertex shader: a mesh of lines displaced by sampling the input texture's brightness | medium |
| picture to signal | Video Probe, Scan Sync, Raster | Probe needs the GPU to hand back numbers: an async `readPixels` of a tiny mip level through a fence, at frame rate, never audio rate. Raster (signals painted line by line) is a texture write, easy. Scan Sync is ramps on the frame clock, computable in an AudioWorklet | Probe hard, the rest easy |
| control sources | Dual LFO Chaos, Octoscillator | not video: JS or worklet modulators feeding knobs | easy |
| replaced by the browser | Display, Syphon In and Out, Video Player, 1V CV Out | the canvas; `captureStream` and WebRTC instead of Syphon; a `<video>` element as a texture (own files only: a YouTube player cannot be read as a texture across origins); 1V CV Out is hardware and stays on the rig | not ported |

About 24 of the 29 have a direct browser form, 4 are replaced by what a browser already is, and 1 (Video Probe) needs
care.

## 4. The one real design difference: who holds the clock

- In Rack the audio thread is the master clock and every video module reads its voltages at audio rate.
- In a browser, sound is in an AudioWorklet and pictures are in `requestAnimationFrame`. The crossing is **one
  texture of samples per frame**, which `plan-audio-shader.md` section 2.4 already argues for over uniforms. Anything
  audio rate in VRU (Yoke, Scope Trace, FM of the oscillators) becomes "the last frame's samples, indexed by line or by
  position along a trace".
- Knobs, keys and CC need nothing new: they are the page's params and the bay's links.

## 5. What it would change about Curves

| | Curves today (M1 renders, WHIP stream) | Curves in the browser (ESTIMATED) |
| --- | --- | --- |
| key to picture | MEASURED 335 to 434 ms, median 400 | one or two frames, 17 to 33 ms |
| picture | 1024x768 at 30 fps, MEASURED 28 fps at the page | the screen's size and refresh rate |
| bandwidth | MEASURED about 3 Mbit/s per viewer | zero for the picture |
| M1 | Rack at 266 % CPU plus OBS at 25.6 % | not needed for the picture |
| viewers | each one a WebRTC subscriber | each one draws their own |

Two shapes, both keeping the M1 where it earns its place:
- **All local**: page synth makes the sound, shaders make the picture. Curves becomes a concept page like
  `/code/collide/`, playable on a phone.
- **Hybrid**: Rack on the M1 still makes the sound (the rig is the instrument), the browser analyses the received
  audio track and draws the picture itself, notes and CC arrive over the relay. The picture then follows the sound the
  listener hears, with no video stream at all.

## 6. Steps, if it is wanted

1. **One page, three passes, side by side with the stream.** Scope Trace (two oscillators a fifth apart from the keys,
   Lissajous), Feedback (zoom, rotate, hue), Deflection Yoke (bend by the sound): the same four knobs and three octave
   keys as `/remote/curves/`. Measure fps on the iPhone mini and at the desk, and key to picture lag with the meter
   Curves already has. Stop and report there.
2. A small pass graph in the kit (one module, a bus as a texture, a pass as a node with video ports), so the patchbay
   draws it like any other concept. `rt-shader.mjs` is the starting point, not a second runtime.
3. Translate a `.vcv` graph (modules and cables, as `make-curves.mjs` writes them) into that pass graph, so one
   description drives both Rack and the browser. That is the consistency `/remote/videoharp/` and Curves share.
4. More modules by the table above, cheapest first.

## 7. What is not settled

- **The look.** VRU spends much of its code on the CRT beam: glow, phosphor energy, field timing. A shader that is
  right in maths can still look thin beside it. Only step 1 side by side answers that.
- **Feedback's exact maths** (order of zoom, turn, shift and hue, and its decay) is read from docs, not from running
  both.
- **Float render targets on phones.** Phosphor and feedback want half float textures; WebGL2 rendering to RGBA16F
  needs `EXT_color_buffer_half_float` or `EXT_color_buffer_float`. UNCONFIRMED on the iPhone here; the fallback is
  8 bit with dithering, which bands in long trails.
- **WebGPU** would make compute passes (Probe's readback, a histogram) cleaner, but the kit is WebGL2 and nothing above
  needs compute. Not chosen.
- **Cost on a phone** of six passes at screen size is ESTIMATED as small; `demo/verify-gl.mjs` can measure it on step 1.

## 8. The glitch, bend and fault plans, and what they change here (added 2026-12-04)

Asked: *"First look up plans for video glitch circuitbend etc in positron. Do they affect port plan?"* Read:
`plans/plan-bends.md` (2026-10-28), `plans/plan-faults.md` (2026-11-29), `plans/plan-frames.md` (screens, fx-chain,
strobe), `plans/plan-crossmodal.md`, `research/video-art-2026-09.md`, `demo/shell/video-fault.mjs`,
`demo/shell/video-cable.mjs`. They change the port in four places; none of them argues against it.

1. **One chain description, not a second one.** `plan-frames.md` (plan-fx-chain) already wants a picture described
   as a short Hydra-like chain that runs *"byte for byte in the browser, on the Pi and on the Pico"*, as bytecode for
   `rig/pico/firmware/fx.c`. The VRU passes must be ops in that same description, not a new format. What cannot hold
   is "byte for byte": a GPU in float and `fx.c` on a 1-bit 128x64 surface will not hash the same. So: one description,
   two runtimes (GLSL passes for screens with a GPU, `fx.c` for the small screens), and the hash tests stay within one
   runtime. Owner decision, listed in 10.
2. **Faults are bends on video links, not modules.** `plan-bends.md` rules: a bend is a typed transform on a link,
   stays inside one medium, is seeded and recallable, is off by default with one panic action, and counts what it
   did. Changing medium is a converter node (`plan-crossmodal.md`). So in the browser graph:
   - Deflection Yoke and Scope Trace are **converter nodes** (audio in, video out), not bends.
   - VRU has no idea of a bend; positron adds it. Hum bars, tearing, lost hold, roll, dropouts and echo
     (`video-fault.mjs`) and cable loss (`video-cable.mjs`) become **bends on a video link**, each a shader pass with a
     seed, inserted where the link ends (plan-bends open question, ends is safer for consent).
   - Both of those modules are CPU per pixel on a luminance buffer today, the same cost VRU pays. They are ported to
     passes in the same kit; their seeded maths and their counts stay.
3. **Loops between nodes wait on the bay.** `plan-faults.md` section 1 measured that the bay refuses a same-medium
   cycle and proposes `loops: { decay: 0.85 }` on a video in-port plus a `loop` link option. VRU's Frame Delay exists
   to make exactly such loops. So: feedback inside one node (Feedback, phosphor) needs nothing; a loop *between*
   nodes needs plan-faults L1 built first, and the pass runtime breaks every cycle with the previous frame's texture
   (one frame of delay, always).
4. **The looks are already researched.** `research/video-art-2026-09.md` section 6 (the beam speed brightness law) is
   VRU's "same energy per pixel of travel" rule for Scope Trace, section 2 (phosphor age as colour) is a Feedback
   variant, section 3 (MilkDrop's warp mesh) is a better Feedback than a single zoom and turn.
   `demo/shell/mirror-shader.mjs` already has shader feedback (`uFb`, the last frame back in at 0.78).

Net change to section 6: step 2 (the pass kit) is written as ops of the plan-fx-chain description and has a `bend`
slot on each video input from the start; cross-node loops are out of scope until plan-faults L1.

## 9. Porting Videoharp to passes (added 2026-12-04)

Asked: *"Plan: what it takes videoharp to port to this approach?"* Read from `demo/videoharp/index.html` (1020 lines).

### 9.1 What it is today

Videoharp is already half this approach: its tube is a GPU shader. The other half is CPU.

| stage | where | how |
| --- | --- | --- |
| camera recoloured to the film's blues | CPU, `draw()` | `getImageData` of 480x360 every frame, a per pixel loop through a 256 entry LUT, `putImageData`, then drawn up to 1280x960 |
| background gradient, strings | Canvas 2D | tapered paths with a 48 stop gradient per string, every frame |
| upload | CPU to GPU | the whole 1280x960 Canvas 2D frame becomes a texture every frame |
| beam | one fused WebGL1 shader | bulge, magnets (fingertips pull and twist), ripples, sag blur, Rack's misconvergence and palette, hum bars, burn-in spots, phosphor (`max(now, last x decay)` through two framebuffers) |
| glass | WebGL1 shader | the rounded screen mask |
| sound | Web Audio | the organ, or 1981 (CV out to the relay and back) |

The beam shader is about eight VRU modules fused into one: Deflection Yoke (magnets, ripples), Focus (sag blur),
Color Lab and Colorizer (Rack's palette, misconvergence), Video Oscillator rows (hum bars), Shapes (burn spots),
Feedback (phosphor), Display (glass).

### 9.2 What porting takes

| step | what | size | gain |
| --- | --- | --- | --- |
| a | **Camera on the GPU.** The `<video>` element straight to a texture, the LUT as a 256x1 texture, recoloured in the shader. Removes a per frame readback and a 172,800 pixel JS loop | small, independent of everything else | CPU per frame, worth most on a phone (ESTIMATED; measure frame time before and after with `dbg.frameMax`) |
| b | **WebGL2.** The kit and section 6 are GLSL ES 3.00; Videoharp is WebGL1 | small | one dialect |
| c | **Strings as a line pass.** Tapered quads with the glow per segment as a 9x48 texture, instead of Canvas 2D and a full frame upload | medium; optional | removes the last full frame upload |
| d | **The beam shader as kit passes**, the same Yoke, Focus, Colorizer, Feedback the browser Curves uses, so the two pages share one set of modules | medium, after the kit (section 6 step 2) | the patchbay can show the tube's real chain; consistency with Curves |
| e | **Fusion in the kit.** Ten full screen passes at 1280x960 cost fill rate a phone notices; the fused shader exists because one pass is cheap. The kit compiles adjacent per pixel passes into one shader, so (d) costs nothing at run time | medium, part of the kit | (d) without the slowdown |
| f | **Bends where the faults are.** Hum bars and misconvergence become seeded bends on the tube's input (section 8.2), the tube node stays clean | small after (d) | the plan-bends rules apply to the harp's faults |
| g | **The same description in Rack.** With (d) the tube's chain is a VRU chain (Colorizer, Deflection Yoke, Focus, Feedback, Display), so `make-*.mjs` could build it in Rack from the page's description, which is the patchbay to Rack consistency asked for with Curves | medium; only if Rack should draw Videoharp too | one description, two renderers |

### 9.3 What must not change

The look was tuned by the owner over many rounds (the bulb, the glass, the strings' taper and glow, Rack's colour).
Every step is graded by screenshots against today's page at the same seed and the same pointer path: landscape and
portrait, desk, phone and slide, `?look=rack`. The share cards draw their own tube and are not touched.

### 9.4 Order

(a) now, alone, because it is a measurable win with no kit. Then Curves step 1, which proves the passes. Then the kit
(section 6 step 2, with 8.1 and 8.2 in it), then (b), (d), (e) together, then (f). (c) and (g) only if asked.

## 10. Open for the owner

1. One chain description with two runtimes (GLSL and `fx.c`), hashes compared only within a runtime: yes or no.
2. Should Rack ever draw Videoharp (9.2 g), or does the browser own Videoharp's picture?
