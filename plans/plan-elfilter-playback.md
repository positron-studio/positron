# plan-elfilter-playback: the "timeless tttransition" look, played back in Rack and in our own passes

2026-12-05. Asked: how to play back (reinterpret, not copy) the piece in
`research/ref-elfilter-a-timeless-tttransition-2026-12-05.md` in VCV Rack with the Video Research Unit (VRU) on the
studio Mac, and in our own pass list (`demo/shell/pass-list.mjs`, run by `demo/shell/passes.mjs` in the browser and by
`rig/vis/passes.c` on the Pi); compare the two; say what is guessed. Plan only, nothing built.

Read: the reference; `plans/plan-vru-browser.md` (sections 1 to 3 and 8 to 10); VRU 2.5.0 `README.md` and
`docs/architecture.md` (session scratchpad copies) and `src/DeflectionYoke.cpp`'s enums; `rig/m1/vcv/make-curves.mjs`;
`demo/shell/passes.mjs`, `passes-glsl.mjs`, `pass-list.mjs`; `rig/vis/passes.c` and `rig/vis/README.md`;
`demo/kit/video/index.html`; `demo/ambient/below/index.html`; `plans/plan-building-blocks.md` section 10.

Tags: MEASURED (a number taken on this rig), DOCUMENTED (VRU's own docs say so), READ (our code says so), ESTIMATED,
UNCONFIRMED, GUESSED (inherited from the reference, which was seen as five muted stills).

## 0. Verdict

- **Our passes, not Rack, are the right home for this piece.** The look is hard edged, flat and per row: a table of
  band offsets looked up per pixel. That is one cheap fragment pass, it runs in the viewer's browser and on the Pi from
  one description (a seed and some knobs), and it needs one new GLSL body to get the main effect. The first look needs
  **no new GLSL at all**: the existing `yoke` pass already moves each row sideways by a texture of samples, so a stepped
  table instead of a sound gives hard bands today.
- **VRU can make a cousin of it, not the thing.** It has no band module. Its two routes (a stripes matte choosing
  between shifted copies, or a stepped signal into the Deflection Yoke's coils) give either too few distinct offsets or
  soft, beam-drawn edges, it cannot draw text or ordered dither, it renders on the CPU (Curves MEASURED 266 % for three
  modules' worth of picture), and it reaches a viewer through OBS and WHIP at a MEASURED median 400 ms, 3 Mbit/s and in
  a 4:3 frame that wastes 40 % of its width on a 4:5 picture. Worth doing only if the owner wants the CRT character as
  a second, different instrument.
- **Source: our own material only.** A still photo the owner supplies is the best first source, because the piece
  depends on a picture that reads as a place. No Instagram media is fetched, stored or traced.

## 1. In VCV Rack with VRU, on the studio Mac

### 1.1 What VRU has for each layer of the look

Layer numbers follow the reference.

| layer | VRU route | how close |
| --- | --- | --- |
| 1 horizontal band displacement | **A (keyed copies):** two to four copies of the source, each through a **Rotator** with its own X and Y slide (frame fractions, CV-able, DOCUMENTED), chosen per band by a horizontal stripes matte: **Video Oscillator** in Bars and Rows, both oscillators on ROWS with a square wave and LOCK fully up (stands still), multiplied (A x B) so the stripes come out uneven, through a **Keyer** with SOFT 0 for hard edges, into **Bus Mixer** MATTE mode (A or B by the matte), cascaded for a third and fourth copy. **B (the coil):** a field-locked stepped signal into the **Deflection Yoke** H coil input (`X_BEND_INPUT`, +/-5 V is +/-1, full scale half the width, DOCUMENTED) for the x offset and V coil (`Y_BEND_INPUT`) for a vertical move | A: hard edges, but only 2 to 4 distinct offsets on screen and a stripe layout that is periodic rather than random. B: as many offsets as steps, but see 1.4: the coil lowpass softens every band edge over about two to five scan lines, the picture is redrawn as at most 600 beam lines with dark gaps, and a vertical move lands the band on top of others (additive) rather than reselecting a source row |
| 2 smear and repeat inside bands | Rotator EDGE **Hold** (the edge colour extended) on a copy slid far enough gives flat streaks; EDGE **Repeat** gives the tiled train; the Yoke's EDGE clamp does the same for route B | close. Rotator samples bilinearly, so a slide by a fraction of a pixel softens the copy a little (DOCUMENTED, `inverse_map.hpp`) |
| 3 mosaic patches | **Video Probe** with SCAN on into **Raster** (R, G, B in): at LINES 60 and SLOW x16 a picture about 49 cells across (DOCUMENTED table). Exact for a still source, refreshed 3.7 times a second for a moving one. Keyed into rectangles by a **Shapes** matte (SIDES 4, ASPECT, MATTE switch) | coarse and slow, the right look for a still; one Probe per patch is already the heaviest reader VRU has |
| 4 grid labels, 5 red glyphs, 6 code | **none.** VRU draws no text and no bitmap glyphs. Shapes REPEAT tiles one polygon across a grid, which can stand in for 5 as red squares, not letters | not possible; would come from OBS as a text layer over the Syphon picture, which is outside the VRU patch |
| 7 stepped blue block | **Ramps** (vertical) into **Wave Shaper** (quantize, about 8 steps) into **Colorizer** (four stops, pale grey-blue to navy), keyed bottom left by a Shapes rectangle into a Bus Mixer MATTE | close, all native |
| 8 dither corner | **Video Oscillator** Snow pattern, mixed and keyed by brightness through a Keyer | a random speckle, not an ordered dither; acceptable as a reinterpretation |
| palette | **Color Lab** (saturation down, contrast, brightness) leaves whites pale; it has no "keep reds" control, so the trains lose saturation with everything else, unless the reds are keyed back from the ungraded copy (Keyer on a Colorizer that isolates warm hues, UNCONFIRMED that it separates cleanly) | partial |
| motion | **Octoscillator** (eight slow chaotic CVs) on the Rotator slides for drift; Fundamental **Random** (stepped) on the Video Oscillator FREQs for the jumps, each jump re-cutting the stripes | close for drift; a jump re-cuts every band at once, where the reference GUESSES single bands jumping |
| feedback | not used: the reference has none. Feedback and Frame Delay stay out | n/a |

A moving source gets one extra VRU-native layer: **Frame Delay** (1 to 30 frames, whole picture, DOCUMENTED, 31 pictures
kept, about 190 MB at 1440 x 1080) keyed into some bands by the same stripes matte gives stale bands, a two-age
slit-scan. Real per band ages need one Frame Delay per age.

### 1.2 How a picture gets in

- **Video Player** plays mp4, m4v or mov only (DOCUMENTED), no stills. A photo becomes a looping clip on the M1:
  `ffmpeg -loop 1 -i photo.jpg -t 10 -r 30 -pix_fmt yuv420p -vf scale=864:1080 still.mp4` (ffmpeg is there for OBS
  work; UNCONFIRMED on that machine's PATH). The clip is 8 bit and passes through H.264 once, which is fine for a photo.
- **Its YouTube mode is refused** here: it runs yt-dlp against somebody else's server (CLAUDE.md, external sources).
- **Syphon In** takes any Mac app publishing a Syphon server. A camera through it would need an app that publishes one
  (OBS does not without a plugin, UNCONFIRMED). Not needed for a still.

### 1.3 The patch, as `rig/m1/vcv/make-bands.mjs` would write it

Same shape as `make-curves.mjs`: start from nothing (no VRU demo has this chain), push modules, push cables, write
`vru/bands.vcv`. Route A, because its edges are hard:

```
src      VideoPlayer        still.mp4, LOOP on
copyA    Rotator            X slide <- octo.1, EDGE Hold      (smear streaks)
copyB    Rotator            X slide <- octo.2, Y slide <- octo.3, EDGE Repeat   (tiled, moved rows)
copyC    Rotator            X slide <- octo.4, Y slide <- octo.5, EDGE Repeat
rows1    VideoOscillator    Bars and Rows, A and B on ROWS, square, LOCK 1, A x B; FREQ A <- rnd1, FREQ B <- rnd2
key1     Keyer              BUS IN rows1, SOFT 0, MODE Matte
rows2    VideoOscillator    as rows1, other frequencies (a second, independent stripe set)
key2     Keyer              BUS IN rows2, SOFT 0, MODE Matte
mixA     BusMixer           A src, B copyA, MATTE key1, mode Matte
mixB     BusMixer           A mixA, B copyB, MATTE key2, mode Matte
mixC     BusMixer           A mixB, B copyC, MATTE (key1 x key2 through a third BusMixer Multiply), mode Matte
grade    ColorLab           SAT down, CONTRAST up a little
ramp     Ramps              vertical, one layer
steps    WaveShaper         quantize to 8
blue     Colorizer          pale grey-blue to navy
rect     Shapes             SIDES 4, ASPECT wide, MATTE, X and Y bottom left
mixS     BusMixer           A grade, B blue, MATTE rect, mode Matte
probe    VideoProbe         BUS IN mixS, SCAN on, LINES 60, SLOW x16  -> raster R G B
raster   Raster             LINES 60, SLOW x16, FILL HOLD
rect2    Shapes             a second rectangle for the mosaic patch
out      BusMixer           A mixS, B raster, MATTE rect2, mode Matte
octo     Octoscillator      slow drift CVs
rnd1,2   Random (Fundamental) stepped, slow rate: the jumps
display  Display            720 lines
syphon   SyphonOut          1024 x 768, label "bands"
```

Port and param ids for everything except the Yoke, Feedback, Scope Trace, Display and Syphon Out are not in the
scratchpad copy of VRU's source; they are read from `src/*.cpp` enums before the script is written, as
`make-curves.mjs` did, and marked "read not measured". VRU's offline `vru-render-patch` can draw the patch on the M1
without opening Rack, which is the cheap first look (DOCUMENTED; it shows Video Probe as 0 V, so the mosaic is black
there). VRU's limit of 17 modules in one chain (one source and 16 processors, DOCUMENTED) is not reached: the longest
path above is src, copyC, mixC, grade, mixS, probe, raster, out, about 8 deep (ESTIMATED; the probe to raster link is
CV, so it may count as a new chain).

Route B for the record, if the CRT character is wanted instead: **Scan Sync** TOP resets and LINE clocks a step
source (Fundamental **SEQ3**, 8 steps, reset by TOP), divided so a step lasts N lines; SEQ3 row 1 to the Yoke H coil,
row 2 to the V coil; COIL at its top (8 kHz), PERSIST and GLOW at 0, LINES 600, EDGE clamp. Fundamental has no clock
divider, so a divider from another plugin is needed (none installed that I can see in `rig/m1/vcv/*.vcv`, UNCONFIRMED),
and an 8 step sequence repeating every field gives 8 bands, equal height. Weaker than A on every axis but character.

### 1.4 What VRU cannot do here

- **No band module and no per row table.** Every band route is assembled; distinct offsets on screen are bounded by
  the number of copies (A) or steps (B).
- **Hard edges in route B are impossible**: the H and V coils pass a one-pole lowpass of 500 Hz to 8 kHz (default
  3 kHz, about five lines; at 8 kHz about two, ESTIMATED from the same law), DOCUMENTED. A band edge is a short shear.
- **Text, glyphs, code**: none (1.1).
- **Ordered dither**: none; Snow is random.
- **Keep reds while greying the rest**: no hue-selective saturation (1.1, palette).
- **Portrait output**: Syphon Out is 4:3 only (1024 x 768 or 1440 x 1080, DOCUMENTED). A 4:5 picture inside 1024 x 768
  uses 614 x 768, 60 % of the frame.
- **Slit-scan with many ages**: one Frame Delay per age, each up to about 190 MB.
- **Anywhere but this Mac**: tested only on Apple silicon (DOCUMENTED). No Pi, no viewer's browser.

### 1.5 CPU cost

- MEASURED 2026-12-04, M1 Pro: Curves (Scope Trace into Feedback into Deflection Yoke, 15 modules, 1024 x 768, 30 fps)
  holds Rack at **266 % CPU**, plus OBS at **25.6 %**.
- The route A patch has about 22 picture modules, but most are per pixel and stateless (Rotator resample, Keyer, Bus
  Mixer, Color Lab, Wave Shaper, Colorizer, Ramps), with no beam deposit and no glow, which is where Scope Trace and the
  Yoke spend their time (DOCUMENTED, the beam layer). Video Player decodes one H.264 stream on its own thread. Video
  Probe adds one 320 x 240 read a picture.
- ESTIMATED: **150 to 300 % at 720 lines**, unknowable closer without running it. The 2.5.0 speedups (34 ms to 21 ms at
  1080 lines for a heavy patch, DOCUMENTED) and Display at 720 or 540 lines are the levers. The rig already runs hot at
  266 %, so this replaces Curves while it runs; it does not sit beside it.
- To measure: `top -pid` on Rack for 60 s with the patch open, the same way Curves was measured. Rack on the M1 is not
  quit or restarted without asking (standing rule since 2026-12-01).

## 2. In our own pipeline (browser and Pi)

### 2.1 What exists, and what each is good for here

| pass | READ | use for this piece |
| --- | --- | --- |
| `yoke` | moves each row sideways by one sample of a 1 x 1024 R32F line (nearest), `depth = 0.12 x bend`, source clamped at its edge, then tone mapped `1 - exp(-1.6 c)` | **the first look, as it is**: a stepped line (one value per band) instead of sound gives hard bands with x offsets, and the clamp gives smear streaks where a band slides past the edge. Wrong in two ways: no source row offset, and the tone map dims and flattens a photo (white comes out at 0.80) |
| `weak` | per 16 px block: clean, stale, smear (moved by a motion vector), flat (the block's average from a mip chain), tint, residual | the **flat** mode is the mosaic patch (layer 3), already MEASURED browser against Pi (mean difference 0.005 to 0.029 of 255). Its model is bursts in raster order, not rectangles, so a new mask model is needed, the shader idea is reused |
| `feedback` | last picture zoomed, turned, hue shifted, decayed | **not in this chain.** The reference has no trails or glow; it is the opposite of Below |
| `trace`, `present` | scope figure; scan lines and vignette | trace is a possible source (2.4); present's scan lines and vignette are wrong here, so the chain ends on its own last pass straight to `screen` |

The runner already has what the new passes need, except a frame history: `line` data (1 x n R32F) carries a per row
table, `block` data (w x h RGBA8, nearest) carries a photo or a cell mask, and both are written only on frames that
send them, so a photo goes up once (READ, `listRunner` and `passes.c` frame headers).

### 2.2 New passes, in the subset GLSL ES 3.00 and 3.10 share

Each body goes into `GLSL` in `passes-glsl.mjs` beside the others, with `FRAG` on top (explicit highp, no `#version`,
no extensions), and a row in `PROGRAMS` with `vert: 'fullVert'`. Everything per pixel uses `texelFetch` on the tables,
so a band edge is exactly one pixel row and never filtered. Row 0 is the bottom of the picture in GL; the band model
writes its tables bottom first so no shader flips anything.

**`bands`**: the main effect, layers 1, 2 and 7.

```glsl
// bands: per output row a band's x shift (picture widths), source row shift (picture heights) and mode
// 0 clean, 1 shift (wraps), 2 smear (one source column across the band), 3 repeat twice, 4 flat step colour
in vec2 uv; uniform sampler2D src, bandX, bandRow, bandMode; uniform vec3 c0, c1; uniform float stepsW; out vec4 o;
void main() {
  int row = int(gl_FragCoord.y);
  float dx = texelFetch(bandX, ivec2(row, 0), 0).r, dy = texelFetch(bandRow, ivec2(row, 0), 0).r;
  int mode = int(texelFetch(bandMode, ivec2(row, 0), 0).r + 0.5);
  float y = fract(uv.y + dy);
  vec3 c;
  if (mode == 1) c = texture(src, vec2(fract(uv.x + dx), y)).rgb;
  else if (mode == 2) c = texture(src, vec2(clamp(dx, 0.0, 1.0), y)).rgb;
  else if (mode == 3) c = texture(src, vec2(fract(uv.x * 2.0 + dx), y)).rgb;
  else if (mode == 4 && uv.x < stepsW) c = mix(c0, c1, clamp(dx, 0.0, 1.0));
  else c = texture(src, uv).rgb;
  o = vec4(c, 1.0);
}
```

Mode 4 reuses `dx` as the step's place between the two colours (the model writes k / (steps - 1)), so the stepped
block is a stack of bands like the rest, confined to the left `stepsW` of the frame.

**`mosaic`**: layer 3, centre sampled blocks inside rectangles from a cell mask.

```glsl
// mosaic: a cell mask (one texel per 8 px cell, r = block size in px / 255, 0 = clean) picks where the picture
// turns to blocks; each block shows the texel at its centre
in vec2 uv; uniform sampler2D img, cells; uniform vec2 res; out vec4 o;
void main() {
  vec2 px = gl_FragCoord.xy;
  float b = floor(texelFetch(cells, ivec2(px / 8.0), 0).r * 255.0 + 0.5);
  vec2 q = b > 0.0 ? (floor(px / b) + 0.5) * b / res : uv;
  o = vec4(texture(img, q).rgb, 1.0);
}
```

Centre sampling needs no mip chain. If it reads too clean beside the reference, `weak`'s flat mode (`textureLod` at
`log2(block)` of a `mips: true` target) is the averaged version, already proven on both runners.

**`grade`**: the palette. Pale greys, saturation kept only near one hue (the reds and oranges).

```glsl
// grade: grey everything except hues near keepHue (0 to 1), lift the light end toward white
in vec2 uv; uniform sampler2D img; uniform float sat, keepHue, keepWidth, lift, contrast; out vec4 o;
void main() {
  vec3 c = texture(img, uv).rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), ch = mx - mn;
  float h = ch < 1e-4 ? 0.0 : mx == c.r ? mod((c.g - c.b) / ch, 6.0) / 6.0 : mx == c.g ? ((c.b - c.r) / ch + 2.0) / 6.0 : ((c.r - c.g) / ch + 4.0) / 6.0;
  float d = abs(fract(h - keepHue + 0.5) - 0.5), keep = (1.0 - smoothstep(0.0, keepWidth, d)) * smoothstep(0.1, 0.3, ch);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, mix(sat, 1.0, keep));
  c = clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);
  o = vec4(mix(c, vec3(1.0), lift * l), 1.0);
}
```

**`dither`**: layer 8, an ordered 4 x 4 dither of brightness inside one rectangle.

```glsl
// dither: inside rect (uv x0, y0, x1, y1) brightness becomes white or grey dots on a 4 x 4 Bayer grid of dot px cells
in vec2 uv; uniform sampler2D img; uniform vec4 rect; uniform float dotPx; out vec4 o;
const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
void main() {
  vec3 c = texture(img, uv).rgb;
  if (all(greaterThanEqual(uv, rect.xy)) && all(lessThanEqual(uv, rect.zw))) {
    ivec2 p = ivec2(gl_FragCoord.xy / dotPx) & 3;
    float t = (B[p.y * 4 + p.x] + 0.5) / 16.0, l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = vec3(l > t ? 1.0 : 0.62);
  }
  o = vec4(c, 1.0);
}
```

Dynamic indexing of a const array and integer `&` are core in both dialects (READ against the ES 3.00 rules; to be
confirmed by compiling on llvmpipe in the container, which is the step that proves it).

**`slit`**: stale bands from a frame history, for a moving source only. For a still photo it collapses into `bands`'
source row shift, so it waits until a moving source exists (2.6 step 5). It needs one runner change on both sides:

- a target kind `{ name: 'hist', w, h, format: '8', layers: 16 }`, allocated as a `TEXTURE_2D_ARRAY` with one
  framebuffer per layer (`framebufferTextureLayer`, core in ES 3.0 and 3.1);
- the frame names the layer a step writes (`layer: { hist: k }`), so the runner stays dumb and the JS side owns the
  ring head, as it owns everything else;
- `bindTex` binds `TEXTURE_2D_ARRAY` for such a target. ESTIMATED 30 to 40 lines in `passes.mjs` and as many in
  `passes.c`.

```glsl
precision highp sampler2DArray;   // no default precision for it in a fragment shader
// slit: each band shows the source as it was `age` frames ago, from a ring of depth layers whose newest is head
in vec2 uv; uniform sampler2DArray hist; uniform sampler2D bandAge; uniform float head, depth; out vec4 o;
void main() {
  float age = texelFetch(bandAge, ivec2(int(gl_FragCoord.y), 0), 0).r;
  o = vec4(texture(hist, vec3(uv, mod(head - age + depth, depth))).rgb, 1.0);
}
```

Memory: 16 layers at 864 x 1080 RGBA8 is 59.7 MB, at 640 x 800 32.8 MB. Fine in a desk browser; on the Pi 4 (2 GB,
GPU memory from CMA) UNCONFIRMED until allocated there. Writing into the ring is a plain copy step (a `copy` body of
three lines).

**Overlays (layers 4 to 6): optional, owner's call, default off.** Possible in the subset with no new data kind: the
5 x 8 font already in the repo (`demo/shell/oled-font.mjs`, the Pico's `font_glcd5x7`) as a `block` texture, and a
`block` grid of character codes; a `text` pass reads code then glyph with `texelFetch` and paints over its input.
The bracketed grid, the red glyphs and the assembly listing are the artist's signature, so copying them is the copy
the brief rules out. If text is wanted, our own reinterpretation is to print what is really running: the pass list's
step names and the band model's seed and counts, in the corners, as a readout of the machine making the picture.

### 2.3 The band model (plain `.mjs`, no DOM, beside `createWeakModel`)

`createBandModel({ h, seed, density, drift, jumpRate, shares })` returns a `step(dt)` that fills four `Float32Array(h)`
tables (`x`, `row`, `mode`, `age`) and returns what it did (bands moved, jumped, re-cut), as plan-bends asks every
bend to count. Same xorshift as the weak model, so a seed is recallable and the Pi and the browser compute the same
numbers (READ: that is how `pass-feed.mjs` already feeds `weak`).

- Bands: heights drawn from 1 % to 8 % of the picture (the reference's SEEN range), cut once from the seed; the
  layout re-cuts one band now and then, never all at once (the stills keep the same overall layout, SEEN).
- Where damage goes: the chance a band is not clean follows a vertical gradient, `density` at the top falling to about
  a tenth of it at the bottom, so the platform stays readable (SEEN that the lower half is mostly intact).
- Drift: each displaced band has a speed of a few pixels a frame (GUESSED), `dx += v dt`, wrapping.
- Jumps: a Poisson rate over the whole frame (`jumpRate`, a few a second, GUESSED); a jump gives one band a new source
  row, offset or mode.
- Shares: how many displaced bands shift, smear, repeat or carry a step colour.
- Steps: a run of 8 adjacent bands in the bottom left region set to mode 4 with k / 7, re-cut rarely.

The tables are `line` data of `n = h`; at 1080 rows that is three 4.3 KB uploads a frame. Optional: the sea's slow
envelope drives `jumpRate`, so the transition stutters with the sound. Whether the reference reacts to its sound is
not known (section 4).

Because the whole piece is a seed and a handful of knobs, two viewers given the same seed and start time over the
relay see the same transition with no video sent, which is the project's rule for pictures (`plan-visuals.md`
section 0).

### 2.4 The list

```js
// portrait 4:5, the reference's shape; bands, mosaic, grade, dither, straight to the screen
{
  screen: { w: 864, h: 1080 },
  targets: [{ name: 'banded', w: 864, h: 1080, format: '8' }, { name: 'tiled', w: 864, h: 1080, format: '8' },
            { name: 'graded', w: 864, h: 1080, format: '8' }],
  data: [{ name: 'photo', kind: 'block', w: 864, h: 1080 },
         { name: 'bandX', kind: 'line', n: 1080 }, { name: 'bandRow', kind: 'line', n: 1080 }, { name: 'bandMode', kind: 'line', n: 1080 },
         { name: 'cells', kind: 'block', w: 108, h: 135 }],
  steps: [
    { program: 'bands', kind: 'full', inputs: { src: 'photo', bandX: 'bandX', bandRow: 'bandRow', bandMode: 'bandMode' }, output: 'banded', uniforms: ['c0', 'c1', 'stepsW'] },
    { program: 'mosaic', kind: 'full', inputs: { img: 'banded', cells: 'cells' }, output: 'tiled', uniforms: ['res'] },
    { program: 'grade', kind: 'full', inputs: { img: 'tiled' }, output: 'graded', uniforms: ['sat', 'keepHue', 'keepWidth', 'lift', 'contrast'] },
    { program: 'dither', kind: 'full', inputs: { img: 'graded' }, output: 'screen', uniforms: ['rect', 'dotPx'] },
  ],
}
```

Frame 0 carries `photo` (3.7 MB, once); every frame carries the three band lines and, when it changed, `cells`.
8 bit targets throughout: nothing accumulates, so half float buys nothing here and the V3D half float question
(`plan-building-blocks.md` 10.8) does not block this piece.

The four passes are adjacent and per pixel, so they are the first real case for fusing passes into one shader
(`plan-vru-browser.md` 9.2 e). Not needed to start: ESTIMATED cost below.

### 2.5 Sources, all our own

| source | how it gets in | for this piece |
| --- | --- | --- |
| **a still photo the owner supplies** | browser: `createImageBitmap`, drawn once to a 2D canvas, `getImageData` into the `photo` block. Pi: `ffmpeg -i photo.jpg -vf scale=864:1080 -f rawvideo -pix_fmt rgba photo.rgba` once (ffmpeg is on the Pi for the H.264 path), sent on frame 0 | **the best first source.** The piece needs a picture with structure that reads as a place (lines, a few saturated objects, a lot of pale). Waits for the owner to choose and supply one |
| the camera | browser only: a new browser-side data source that uploads a `<video>` element with `texImage2D` each frame. The Pi has no camera in this rig | the moving source the `slit` pass is for; the room becomes the station |
| the sea, drawn | `/ambient/below/`'s scope of the Sunset Bay hydrophone (`demo/seaside/sunset.mp3`, in the repo) as a target, no new data kind; or a scrolling spectrogram (`plan-building-blocks.md` 11.3) | possible, but a scope cloud on black has no place in it, so bands read as abstract stripes. Better as the driver (the envelope on `jumpRate`) than as the picture |
| MIMproject pictures (67 images in R2) | the same as a photo | candidate only on the owner's go; who may use them was not settled when they were recovered |

Refused as sources: the Instagram videos and stills (somebody else's work on somebody else's server), VRU's YouTube
mode, any stock photo fetched from the web.

### 2.6 Cost and latency, ESTIMATED

- Browser, desk: four light full screen passes at 864 x 1080 are well under a millisecond each on the M2 Pro's GPU
  (ESTIMATED from `/kit/video/` running four blocks at once with no measured trouble). Phone: ESTIMATED fine; measured
  with `demo/verify-gl.mjs` frame times on the first build.
- Pi 4, V3D: a flat fill is MEASURED at 400 to 460 Mpix/s and a heavy shader at about 50 Mpix/s. These passes are near
  the fill end (one or two fetches, a few ALU): ESTIMATED 2 to 4 ms each at 864 x 1080 (0.93 Mpix), 8 to 15 ms for the
  four, so 30 fps holds and 60 fps is marginal until fused. No pass of ours has been timed on V3D yet (READ,
  `rig/vis/README.md`).
- Latency: one frame, 17 to 33 ms, in the viewer's own browser, against Rack's MEASURED 335 to 434 ms through OBS and
  WHIP. On the Pi out of HDMI, one frame plus scan out.
- Pi output: HDMI is 16:9, so a 4:5 picture is pillarboxed; H.264 from the Pi is MEASURED 29.6 fps at 720p.

## 3. VRU against our passes, and the order of work

### 3.1 Comparison

| | VRU on the M1 (route A) | our passes |
| --- | --- | --- |
| band edges | hard (keyed), 2 to 4 distinct offsets; route B soft and beam drawn | hard, exactly one pixel row, any number of offsets |
| band layout | periodic stripes from two oscillators | seeded random heights, density gradient, re-cut one band at a time |
| smear, repeat | yes (Rotator EDGE Hold, Repeat) | yes (modes 2, 3) |
| mosaic | Probe into Raster, 49 cells across, slow | any block size, any rectangle, every frame |
| stepped colour | yes, native | yes (mode 4) |
| dither | random speckle only | ordered |
| keep reds, grey the rest | no | yes (`grade`) |
| text overlays | no (OBS layer outside the patch) | possible with the repo's font, optional |
| slit-scan | whole frame delays keyed in, one per age, about 190 MB each | a 16 layer ring, one runner change |
| CRT character | yes, if wanted (scan lines, beam, coil softness) | not unless written |
| CPU or GPU | CPU, ESTIMATED 150 to 300 %, Curves MEASURED 266 % | GPU, ESTIMATED under 1 ms a pass on a desk, 2 to 4 ms on V3D |
| to the viewer | OBS, WHIP: MEASURED 400 ms median, 3 Mbit/s each, 28 fps, 4:3 frame; H.264 4:2:0 smears red glyphs on white and rings at one pixel bands | drawn locally, one frame, 0 bytes of video, full screen size |
| runs on | the studio Mac only | any WebGL2 browser and the Pi (HDMI or H.264) |
| licence | GPL-3.0 plugin; our patch file is just data | ours |
| effort to a first look | one generator script and a source clip, plus reading about 10 modules' enums | zero new GLSL (the stepped `yoke`), then one body |

### 3.2 Recommendation: our passes, in this order, each looked at before the next

0. **Choose the source.** The owner supplies a photo (or names one of the candidates in 2.5). Until then the steps
   below use a picture we made ourselves as a stand-in (the repo holds no photograph: the nearest are our own share
   cards such as `demo/resources/seaside-ig.png`, or a frame of `/ambient/below/`) and say so on the page. A stand-in
   proves the passes run, not the look.
1. **The stepped yoke, no new GLSL.** A fifth block on `/kit/video/`: the photo as `block` data, `createBandModel`
   with x offsets only, its table into the existing `yoke` line. Look at it at 375 and 1280 (`demo/shot.mjs`) and by
   eye: do hard bands and the clamp streaks already read as a transition? The tone map is a known wrongness, noted on
   the block. Stop and report.
2. **`bands`** (shift, smear, repeat, source row), the model with drift and jumps. Look against the reference's stills
   by eye (the owner's, from the post; nothing of it is saved in the repo). Stop and report.
3. **The same list on the Pi's runner**: in the arm64 container on llvmpipe first (proves the GLSL compiles as
   `310 es` and the frames match the browser's within the measured tolerance), then on V3D when the Pi is online, with
   ms a frame at 864 x 1080 and 1280 x 720.
4. **`grade`**, then **mode 4 steps**, then **`mosaic`**, then **`dither`**, one per look.
5. **A moving source**: the camera in the browser, then the ring target and **`slit`** on both runners.
6. Only if asked: the text overlay as our own readout; the sea envelope on `jumpRate`; a concept page for the piece;
   **the VRU patch** (`make-bands.mjs`, route A) as a second instrument with Rack's character, measured for CPU, with
   Rack never restarted without asking.

## 4. What is guessed in the reference, and how to settle it

The reference was seen as five stills (video 1 at 0, 3, 14 and 25 s; video 2 at about 1 s) and a short muted live
view. Everything below needs the video stepped at 0.1 s or finer, tab muted, by the owner or by an agent in the owner's
own logged in Chrome with the owner's go (Instagram needs a login and is somebody else's server, so nobody here fetches
or downloads it).

| GUESSED | what would settle it, frame by frame |
| --- | --- |
| each band has a random x offset and source row offset | follow one recognisable object (a red train's nose) through 20 frames: does a band's content move only in x, or also change source row? |
| offsets drift slowly at a few px a frame | measure that nose's x across consecutive frames; constant speed, eased, or stepping |
| sudden jumps, a few a second over the frame | count frames where a band's content changes discontinuously, per second; do several bands jump on the same frame (a global clock) or independently |
| band boundaries are fixed and the contents move | overlay two frames 1 s apart: do the cut rows stay at the same y |
| density follows a vertical gradient | count displaced bands per tenth of the height over 30 frames |
| smear is a frozen first row; repeat is wrap | zoom on a streak: one row stretched (identical columns) or a pixel sort (sorted by brightness, which would be a different pass) |
| mosaic blocks are uv quantized in rectangles | are the blocks averaged (JPEG like) or point sampled, do the rectangles move or blink, how long they live |
| red glyphs are a tiny bitmap font, some flicker | step and watch one glyph: fixed, blinking, wandering |
| the stepped blue block is a gradient put into the band mask | does it ever change height or step count, does picture ever show through it |
| the dither is ordered or error diffusion | a regular 4 x 4 or 8 x 8 pattern is ordered; worm-like texture is error diffusion |
| the source is one still photo | any parallax, moving people, light change, or trains moving within the photo would mean a video source, which brings `slit` forward |
| the motion is not tied to sound | play it with sound once: do jumps land on beats or transients |
| the loop length | does video 1 repeat within its 30 s, and is the end continuous with the start |
| video 2 (vertical slices, thermal contours, telemetry) | not planned here; one still is too little to break into passes. The vertical slices are `bands` turned 90 degrees (swap x and y in the shader and the model); the contour half is a Colorizer style map of a blurred brightness, a separate plan if wanted |

## 5. What was refused, and why

- **Using the Instagram media** as a source, a stand-in, a test fixture or a traced layout: it is the artist's work on
  somebody else's server. The plan reinterprets the passes, not the picture.
- **Copying the overlays as they are** (bracketed grid labels, red glyph scatter, an x86 listing): they are the
  piece's signature. Offered instead: our own readout of what is running, off by default.
- **Feedback in this chain**: the reference has none; the reference brief says so too.
- **Porting VRU's C++** (already refused in `plan-vru-browser.md` 2a: CPU work in a browser, GPL, slower than a shader).
- **VRU's YouTube mode**: yt-dlp against an external server.

## 6. Not settled

- Every GUESSED row in section 4.
- VRU route A's CPU cost (ESTIMATED 150 to 300 %), whether ffmpeg is on the M1's PATH, and the port and param ids of
  the ten VRU modules not in the scratchpad's source copy.
- Whether `dither`'s const array indexing and `bands`' integer paths compile on V3D (llvmpipe first, then the Pi).
- What any of our passes costs on V3D, and whether a 16 layer ring fits the Pi's GPU memory.
- Which photo. Nothing can be judged by eye until the owner chooses the source.
- Owner decisions: overlays or not; whether a VRU version is wanted at all; whether the piece reacts to the sea.
