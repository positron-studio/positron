# Video Research Unit (software.is-lost.org): a video synthesizer inside VCV Rack

Asked 2026-12-03 with a phone screenshot of the catalog page: *"Research"*. Read from the catalog page, the plugin's
page and the repository README (github.com/kvarnelis/VideoResearchUnit, read through the GitHub API). Nothing was
installed or run: every number below is the README's, not a measurement here.

## What it is

- One VCV Rack 2 plugin, 29 modules (VRU-01 to VRU-29), version 2.5.0, Apple silicon Macs only, GPL-3.0, free.
  Repository created 2026-11-12, 13 stars, last push 2026-11-23 (the plugin page still says 2.4.0).
- Part of "software is lost", a small catalog of eleven titles by the same person (Zotero, Obsidian and Mac tools,
  a desktop cat). GitHub user `kvarnelis`; very likely Kazys Varnelis, not confirmed.
- Built with coding agents: the repository carries a 30 KB `AGENTS.md`, as positron carries CLAUDE.md.

## The modules, by job

| job | modules |
| --- | --- |
| sources | Video Oscillator (bars, rows, test cards, with sound outputs), Ramps, Shapes, Scope Trace (oscilloscope and Lissajous with phosphor), Video Player (files, or YouTube through yt-dlp), Raster (paints signals into a picture line by line), Syphon In |
| processors | Deflection Yoke (the old Wobbulator: audio-rate raster bending), Scan Processor (the old RuttEtra: scan lines lifted by brightness), Line Field, Rotator (kaleidoscope), Focus, Color Lab, Colorizer, Wave Shaper |
| mixers and keys | Keyer, Bus Mixer (mix, add, multiply, screen, difference, max, matte), Video Mixer (four pictures, dissolves, wipes, keys) |
| time and memory | Feedback, Freeze Frame, Frame Delay (up to 31 frames) |
| outputs and bridges | Display (full screen, stills and movies), Syphon Out, Video Probe (picture to CV), 1V CV Out (CV scaled for video hardware) |
| modulation | Dual LFO Chaos, Octoscillator (eight chaotic sources, 24 outputs), Vector Osc, Scan Sync (pulses that follow the raster) |

The lineage is the analog video synthesizers (Rutt-Etra, Paik-Abe's wobbulator, Sandin), named in the modules
rather than in prose.

## The design, and why it matters to positron

**A cable carries a description, never the picture.** A Rack cable carries one number per audio sample on up to 16
channels, 768,000 numbers a second at 48 kHz, against 2.4 million for one 1024 x 768 frame. So each module that
makes or changes a picture owns a bus (1 to 64), and its BUS output carries that number as a voltage (bus 3 is 3 V).
Every owner rewrites a recipe in one shared table at audio rate: what it is, its knob values now, which bus it reads.
Nothing is drawn until an output (Display, Syphon Out, Video Probe) asks; it then walks the recipes back to the source
and draws the whole chain in one pass, each picture once even when several modules read it.

This is positron's rule from the positron or visualia test, arrived at from the other side: the device draws the
pixels live from a description (a shader, parameters, a seed), and what travels is data, never finished media.
VRU's bus number is a light link that names a heavy thing, which is what a positron link already is.

Other choices worth taking:

| VRU | what it would mean here |
| --- | --- |
| a chain longer than 17, or a cable that loops, holds the last good picture and the Display writes CYCLE | a bay link that would make a cycle could be drawn as one, rather than refused or hung |
| Frame Delay is a leaf in the graph, so a loop through it is legal; Feedback keeps its own last frame and needs no loop cable | feedback as a node with memory, not a cable back |
| Video Probe (picture to CV) and Raster (CV to picture) | the same bridge as the Videoharp's fingertips becoming CV, as two kit nodes |
| a processor with nothing patched shows bus 1, so a forgotten cable can hide behind a picture that looks right; they say so in the README | the same trap as a green page with no coverage |
| `vru-render-patch` renders a saved patch headless with the real module classes, and writes a report of which modules ran for real, which were stand-ins and which were unsupported: "Read it before you trust a picture" | exactly positron's stand-in rule (a stand-in makes a page runnable, not graded), written into the tool's output |
| the bus API headers are MIT while the plugin is GPL, so closed plugins can read and publish pictures | a way for another Rack plugin, or a bridge to positron, to read VRU pictures |

## How it could meet positron

- **On the Mac with Rack.** /remote/vcv/ uses VCV Rack on the studio Mac (a MacBook Pro M1 Pro, plans/plan-m1-rig.md).
  The Videoharp's 1981 engine left Rack on 2026-12-02 for the browser (`synth-1981.mjs`), so its CV reaches Rack only
  if that route is brought back. VRU would add a picture to the /remote/vcv/ patch, played by the same CV, and Video
  Probe could send a picture's brightness back as CV.
- **Out of Rack.** Syphon Out to OBS, then WHIP, is the path that already exists for /room/stage/. The README says
  Syphon has not been checked with OBS or Resolume.
- **Into a page.** A page cannot read the bus table; only another Rack plugin can, through the MIT headers. A bridge
  plugin that publishes VRU frames over the relay would be new work and is not proposed.

## What could not be settled

- Nothing was run. Whether VRU's 60 fps holds beside the Videoharp's 1981 patch on the studio Mac is unknown;
  installing it means adding a plugin to Rack there, which is the owner's to do (no Rack restarts without asking).
- Whether `kvarnelis` is Kazys Varnelis.
- Latency of sound bending a picture: the README has a section on it, not read in full here.
