# rig/vis — what the board can draw

Three small C programs that produced every number in `plans/plan-visuals.md` §3.
⚠️ **They were written into `/tmp` on the board and were one reboot from gone.**
A measurement whose instrument cannot be rebuilt is an anecdote, so they live
here now.

    scp rig/vis/*.c <user>@<pi>:/tmp/ && ssh <user>@<pi> '
      cd /tmp && gcc -O2 -o v3dbench v3dbench.c -lEGL -lGLESv2 -lgbm &&
                 gcc -O2 -o v3dpipe  v3dpipe.c  -lEGL -lGLESv2 -lgbm'

Needs `libgbm-dev libegl1-mesa-dev libgles2-mesa-dev` — about 19 MB, already on
the board.

## How it draws anything at all, with no screen

The board is headless: both HDMI ports are disconnected and there is no X
server, so the ordinary way in — a window, a swapchain — does not exist. The
DRM/KMS path fails outright (`glmark2-es2-drm`: *"Failed to find a suitable
connector"*), which is the wrong lesson to draw from, because it is about
finding a **display**, not about the GPU.

The way in is **EGL surfaceless over GBM on the render node**:

    open("/dev/dri/renderD128")      the GPU without a display attached
    gbm_create_device(fd)
    eglGetPlatformDisplay(EGL_PLATFORM_GBM_KHR, …)
    eglCreateContext(…)              no surface, no window, no connector
    glBindFramebuffer(…)             render into an FBO and read it back

That gets the **real `v3d` driver** — `V3D 4.2.14.0`, OpenGL ES 3.1, GLSL ES
3.10 — not a software rasteriser. Checking which one you got is not optional:
the software fallback is 218% of one core for half the work, and it renders
*faster than the real GPU* on a laptop, which is how a GPU test can pass while
measuring nothing (§5.1).

## The three programs

| | |
|---|---|
| `v3dbench.c` | fps for one shader at one size, `glFinish` per frame. The shader is a real generative pass — 8-segment kaleidoscope fold, three octaves of value noise, a domain-warp displacement, and a feedback tap from the previous frame — chosen because it is the thing being asked about rather than a synthetic fill. |
| `v3dpipe.c` | the whole chain: render → `glReadPixels` → raw RGBA on stdout. Pipe it into ffmpeg. Reports wall clock, fps and its own CPU split to stderr. |
| `v3dcompute.c` | GLES 3.1 compute shaders, which nobody here had checked the board for. They work: 262,144 particles integrated at 183 dispatches a second, verified by mapping the buffer back rather than by trusting the dispatch to have happened. |

## The numbers, and the one that matters

    ./v3dpipe 1280 720 900 1 | ffmpeg -f rawvideo -pix_fmt rgba -s 1280x720 \
      -r 30 -i - -pix_fmt yuv420p -c:v h264_v4l2m2m -b:v 2M -y out.h264

**29.6 fps at 720p for 30 s, alongside the running instruments, zero audio
dropouts** — 18.6% user + 14.0% sys of 400%, 79 MB, `throttled=0x0`.
`h264_v4l2m2m` is the board's **hardware** encoder on `/dev/video11`; the render
is 19.76 ms, the readback 8.21 ms, the write 5.81 ms.

Per frame at 720p: the generative pass is 18.31 ms (54.6 fps), three extra blur
passes cost ~5.7 ms each, and reading 3.7 MB back costs 7.59 ms — **486 MB/s**,
which is what makes the box-encodes-and-streams path viable at all.

**It is ALU-bound, not fill-bound.** The generative shader holds ~50 Mpix/s at
both 720p and 480p while a flat fill does ~400–460. The GPU is not running out
of pixels, it is running out of arithmetic — so **the lever is shader
complexity, not resolution.**

⚠️ **Set the CPU governor to `performance` before taking any number.** Not
mainly for the 6–13% it is worth, but because under `ondemand` two runs of the
same thing disagree by 7%: a GPU-bound workload does not look busy to a CPU
governor, so the clock it gets depends on whatever ran just before it. That is
how the first governor A/B in `plans/plan-visuals.md` went wrong, and the mistake is
recorded there rather than quietly corrected.

🔴 **None of this works on a Pi 5.** Broadcom removed the H.264 block from
BCM2712 — encode *and* decode — and Raspberry Pi's own docs say the Pi 5 uses
software encoders whose latency "can sometimes be an issue for real-time
streaming applications". `plan-hardware` §4 recommends a Pi 5; for visuals that
is the wrong board.

## passes.c: the pass list runner, and its container

`passes.c` is the C twin of `demo/shell/passes.mjs`: it reads a pass list
(`demo/shell/pass-list.mjs`) and the GLSL bodies (`demo/shell/passes-glsl.mjs`,
compiled here as `#version 310 es`) on stdin, renders every frame headless and
writes raw RGBA on stdout, rows bottom first. `pass-feed.mjs` makes the list and
the per frame data from the same modules the browser runs, so the uniforms, the
2048 trace points and the weak model's block state are the same numbers on both.
It uses GBM on the render node when there is one (the Pi, as `v3dbench.c`) and
Mesa's surfaceless platform when there is not.

This laptop kills locally compiled macOS binaries, so it is built and run in an
arm64 Debian container (OrbStack) on Mesa's llvmpipe:

    docker build -t positron-passes rig/vis
    docker run --rm positron-passes --caps            # renderer, GLES version, whether RGBA16F is drawn
    node rig/vis/pass-feed.mjs figure 90 | docker run --rm -i positron-passes > figure.rgba
    node rig/vis/pass-feed.mjs weak 60   | docker run --rm -i positron-passes > weak.rgba
    node rig/vis/pass-feed.mjs cloud 60  | docker run --rm -i positron-passes > cloud.rgba

On the Pi: `gcc -O2 -o passes passes.c kms.c -I/usr/include/libdrm -lEGL -lGLESv2 -lgbm -ldrm -lm`, then the
same pipe without docker. Pass `--float 0` to the feed when `--caps` says half float
is not drawn, which is still UNCONFIRMED on V3D.

MEASURED 2026-12-05, 640x360, against the browser running the same list
(`createPasses(canvas).list(list)`, Chrome on ANGLE Metal): figure into feedback,
mean channel difference 0.001 to 0.011 of 255, at most 13, under 0.001 % of pixels over 8 in any
compared frame; through the weak signal, mean 0.005 to 0.029, at most 39 on
0.002 % of pixels. Never byte for byte, and not meant to be
(`plans/plan-vru-browser.md` section 8.1).

`--kms [/dev/dri/card1]` puts the screen target on HDMI instead of stdout: fitted into the connector's current mode
with black bars, SetCrtc once, then a vsynced page flip per frame, the previous CRTC restored on exit. The KMS code is
`kms.c`, borrowed from `rig/hdmi/hdmi-scan.c` (which still has its own copy). UNTESTED: it compiles in the container,
which has no screen; it has never drawn on one.

    node rig/vis/pass-feed.mjs cloud 3600 1280 720 | ./passes --kms

### The cloud: a table and points

`cloud` is /glow/'s gold cloud (`cloudList`, `cloudFrames` in `pass-list.mjs`): a 160 x 72 `table` (R32F, nearest,
clamped) holding the spectrum history from `cloud-history.mjs`, and one `points` step drawing 21,600 points from
`gl_VertexID` on an empty VAO, additive. The spectrum is synthetic (`cloudBins`: three slow bumps over a seeded floor),
so every run feeds the same bytes. A history row is pushed every other frame, as the page does about every 33 ms, and
only that row goes down the pipe (640 bytes and its index). The vertex `texelFetch` and attribute-less `gl_VertexID`
work on llvmpipe under `#version 310 es`. Figure and weak came out byte for byte as before the change.

MEASURED 2026-12-06, 640x360, 60 frames, against Chrome on ANGLE Metal running `createPasses(canvas).cloud()` on the
same history and uniforms: mean channel difference up to 2.4 of 255, max 255, 6.8 % of pixels over 8. By eye the two
are the same cloud (same waves, same crests, same brightness: mean level 1.53 against 1.51), with the sparkle in
different places. The cause is the hash, not the runner: `h11` is `fract(sin(n * 12.9898) * 43758.5453)` with `n` up
to 21,600, and `sin` of a large argument differs between llvmpipe and Metal, so each point's jitter and twinkle phase
differ. With an integer hash swapped into both (a scratch test only, the shader is unchanged) the same comparison is mean
0.065 at most, max 45, 0.13 % of pixels over 8. Point size and point rasterisation agree. V3D will scatter the sparkle
differently again, and that is fine: the Pi's picture does not have to match the browser's (the owner, 2026-12-06: *"No need vis identical"*), so the hash stays.

⚠️ **llvmpipe proves the API and the shaders, not V3D speed.** It is a CPU
rasteriser on an M2 Pro (4.7 ms a frame for figure into feedback at 640x360, 4.9 ms for the cloud). The
V3D numbers are the ones above: about 50 Mpix/s for a heavy generative pass
(18.3 ms at 720p), a flat fill 400 to 460 Mpix/s, about 5.7 ms per extra blur
pass at 720p. No pass of ours has been timed on V3D yet; `passes` prints its own
draw and readback time per frame on stderr when it runs there.

## Measured on V3D, 2026-12-06

`passes` built on the Pi with `gcc -O2 -std=gnu11 -o passes passes.c kms.c -lEGL -lGLESv2 -lgbm -ldrm -lm`. `--caps`:
`V3D 4.2.14.0`, OpenGL ES 3.1 Mesa 26.2.1, GLSL ES 3.10, `"half": true`, so **RGBA16F targets are drawn on V3D**
(the open question above is answered). 120 frames each at 640x360 (these lists fix their own size), governor as found,
no HDMI screen connected:

| list | draw | readback |
| --- | --- | --- |
| figure into feedback | 4.11 ms | 1.92 ms |
| weak | 3.38 ms | 2.17 ms |
| cloud (21,600 points, vertex texelFetch) | 0.79 ms | 1.86 ms |
| mirror | 3.93 ms | 1.87 ms |
| slot (/shader/mirror/ shape B: 742x742 source, mirror, copy) | 12.27 ms | 1.93 ms |

The slot list's broken body was refused (`PROGRAM-REFUSED 0 compile: 0:9(28): error: syntax error, unexpected ';'`)
and the good one taken (`PROGRAM-OK 0`) with every frame drawn. `--kms` is still untried: no screen.
