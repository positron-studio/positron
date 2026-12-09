# bullfrog.dsp on the Pi (board `pi-1`)

Written 2026-12-09 as steps nobody had run; the same day they were RUN on the board (a Pi 4, Cortex-A72, Debian
13.5 Trixie, 192.168.1.213) and every step below now says what was MEASURED there and what is still INFERRED.
Built from `bullfrog.dsp` sha256 `0b5b0bbcd6366957abf2444901d8b7a6b75e177d7de146ede33e0b0f94609689` (the
`no.lfnoise0` through two `si.smooth` drift). `build.sh` beside this file is the whole build.

## MEASURED on the board, 2026-12-09

- **Faust 2.79.3** (`faust 2.79.3+ds-2`, Trixie's package) accepts the program as it is: no error, no warning.
  Generating the C++ takes 3 s (94,666 B), `g++ 14.2.0 -O3 -ffast-math -std=c++17 -mcpu=cortex-a72` 16 s, a
  77 KB binary. `build.sh` end to end, including its offline check: 21 s.
- **It runs**: `ready {"client":"posbullfrog","ports":["posbullfrog:out_1","posbullfrog:out_2"],"rate":48000,"controls":50,...}`.
- **CPU, in JACK**: 302 ticks of 100 over 60.28 s, **5.0 % of one core** (utime + stime from `/proc/<pid>/stat`),
  with a sounding patch and the gate held. With the default patch (silent, nothing cabled into the VCA) 4.6 %.
  The JACK server was `jackd -r -d dummy -r 48000 -p 1024` that day (the dummy clock, not the Fast Track), period
  1024 frames, 21.3 ms. `jack_cpu_load` read 3.4 to 6.9 % for the graph without posbullfrog and 4.1 to 8.8 % with
  it: too noisy to subtract, so the per-process number is the one to quote.
- **CPU, offline**: `posbullfrog --render 120 ...` renders 120 s in 3.74 % of the time (block 256), the same
  instrument the browser renders at 2.24 % of an M-series core.
- **xruns over 60 s: 0.** Counted as new `JackEngine::XRun` lines in the journal over the run; the same grep finds
  24 older ones in 30 days (all client `pwm`), so it is able to fire.
- **Output finite and not silent**: 60 s captured with `jack_rec` from `posbullfrog:out_1/out_2` (never connected
  to a playback port) read -15.7 dBFS RMS, peak 0.31, every one second slice between -15.8 and -16.6 dBFS, the last
  three seconds as loud as the first. Offline in float: 120 s, 0 non-finite samples, -15.9 dBFS; the
  same patch with resonance, feedback and wet all at 1 for 30 s, 0 non-finite, -5.4 dBFS. So the drift that went
  NaN after 11 s in the browser does not, natively, in 120 s.
- **The finite check can fail**: `-ffast-math` lets g++ fold `std::isfinite` to true, so the architecture reads
  the exponent bits instead. A copy that writes one NaN at 11.008 s reported `nonfinite 1, first 11.008 s` and
  exited 1. A control id the program does not have is refused (`refused {...}`, exit 2).

The patch used for every sounding number: `vcfin=15` (MIX OUT into the VCF), `vcain=14` (VCF OUT into the VCA),
`vcaoffset=1 cutoff=0.6 reso=0.3 pulselvl=0.5 feedback=0.4 drywet=0.3 manual=1`. The default patch is silent on
purpose (VCA IN on the voice card, VCA offset 0), which is what a first try with only `manual=1` measured.

## Why there is no generated C++ in this folder

The vendored libfaust (`demo/fau/vendor/`, Faust 2.89.2) was asked for C++ and refused, MEASURED:
`-lang cpp` answers `ERROR : -lang cpp not supported since CPP backend is not built`, and so do `-lang c`, `-lang
rust` and `-lang interp`. It emits only `wasm`, `wast` and `cmajor` (`cmajor` 94,282 B for this program). So the C++
has to come from a full Faust compiler, and the place to run one is the Pi itself: this laptop kills what it
compiles and nothing is installed on it.

What would emit C++ instead: the `faust` package on the Pi (below); or Faust from source anywhere with the C++
backend; or the Cmajor output through Cmajor's own C++ generator (`cmaj generate --target=cpp`, needs the
Cmajor toolchain, not tried).

## Steps on the board (all run 2026-12-09; `build.sh` does 2 and 3)

1. **Packages** (Debian Trixie, `rig/board/README.md`):
   `sudo apt-get install -y --no-install-recommends faust libjack-jackd2-dev build-essential`. MEASURED: the
   candidate is `2.79.3+ds-2`, it installed, and it compiles this .dsp. A source build of 2.89.2 was not needed.
2. **Generate** with this folder's architecture file, which needs no Faust headers:
   `faust -a rig/bullfrog/faust/posbullfrog-arch.cpp -cn bullfrog -ftz 2 demo/devices/bullfrog/faust/bullfrog.dsp -o /tmp/posbullfrog.cpp`.
   `-ftz 2` is the flag the browser build uses (`FAUST_FLAGS` in `demo/shell/faust.mjs`).
3. **Compile**: `g++ -O3 -ffast-math -std=c++17 /tmp/posbullfrog.cpp -ljack -o rig/bullfrog/faust/posbullfrog`.
   On a Pi 4 add `-mcpu=cortex-a72` (`build.sh` adds it when `/proc/cpuinfo` says part `0xd08`). MEASURED: links
   and runs. `build.sh` stamps on the .dsp's sha256, the architecture, faust, g++ and the flags, refuses on the
   laptop (exit 2), names a missing package (exit 3), and refuses a binary whose 20 s offline render is not
   finite or below -40 dBFS (exit 6).
4. **Run**: `posbullfrog` takes no arguments, opens JACK client `posbullfrog` with `JackNoStartServer |
   JackUseExactName` (a second copy fails instead of appearing as `posbullfrog-01`), registers `out_1` and
   `out_2`, and prints one line `ready {"client":...,"ports":[...],"rate":...,"controls":50,"pid":...}`.
   The program follows the server's rate (`engine.init(rate)`); it is written for 48 kHz and has no 48 kHz lock.
   MEASURED: the ready line arrives, `set <id> <value>` lines on stdin take effect (the patch above went from
   silence to -15.7 dBFS), and `quit` exits 0. `posbullfrog --render <seconds> [id=value ...]` renders offline
   with no JACK and prints `render {"seconds","rms_db","peak","nonfinite","first_nonfinite_s","cpu_pct"}`.
   NOT RUN: a second copy refused by `JackUseExactName`, and a `gone` line when jackd stops.

## How it joins the board's JACK graph (written 2026-12-09 as rig/board/bullfrog.mjs, announced as `pi-1:bullfrog`)

As Plaits does: a JACK source summed into the capture beside the sampler and collide, not in the `inst` slot
(`.claude/skills/positron-hardware/SKILL.md`). A `rig/board/bullfrog.mjs` would copy `plaits.mjs`'s shape:
`ensureJackd()`, spawn the binary, wait for `ready`, then `wire()` its `out_1`/`out_2` to the capture with the
standing rows (`setStandingRows`, `jackRows()` from `demo/shell/graph-registry.mjs`), and announce `pi-1:bullfrog`.
Verbs as Plaits has them: `audio.start/stop {source: 'bullfrog'}`, `note.on/off/panic {node: 'bullfrog'}`.

## How its controls are driven

Over the board's existing message path, not OSC: the page already speaks to the board over its socket, and
`plaits.mjs` turns those messages into stdin lines for its child. `posbullfrog` reads one line per command:

    set <id> <value>      knob in spec units, switch 0 or 1, a jack input the index of its source (SOURCES)
    quit

which is exactly what `createBullfrogFaust({ send })` in `demo/devices/bullfrog/faust/bullfrog-faust.mjs` emits,
once its paths are bare ids (`paths: null` makes them `/bullfrog/<id>`; strip the prefix, or pass the ids as
paths). So a board verb `bullfrog.set {pairs: [[id, value], ...]}` forwarded line by line is the whole control
path; a cable on the page is `set vcfin 15`. Writes are queued and applied at the start of a JACK period, one
producer and one consumer, no lock. OSC (`faust2jackconsole -osc`) would also work and was not chosen, because
it adds a second port and a second protocol beside a path the board already has.

## NET 1 to 8 from voltergeist (MEASURED 2026-12-09)

`net <n> <volts>` on stdin sets NET n (1 to 8), held from the next JACK period on, through the same queue as `set`.
`--render` takes `netN=volts` too. `build.sh` refuses a binary whose NET 2 does not gate the voice: GATE IN from NET 2
(`gatein=30`) into EG 1 into the VCA rendered -10.7 dBFS at 5 V and -199.5 dBFS at 0 V on the board; the same patch with
GATE IN on NET 3 is -199.5 at NET 2 = 5 V, so the inputs are not crossed.

The board joins the room itself: `bullfrog.net {room, delayMs}` (rig/board/bullfrog.mjs) runs voltergeist's own browser
receiver (`demo/devices/bullfrog/net/voltergeist/web/listener.mjs`, shipped by push.sh) in node 24, follows the first
samples stream, and writes a `net` line whenever a value moves by 0.1 mV. `{room: null}`, audio.stop, the binary
exiting, or the asking page quiet for 15 s lets go and rests NET 1 to 8 at 0 V. A machine's own room (`studio-*`,
`m1-*`) is refused.

`node rig/board/bullfrog-test.mjs --live [--delay ms]`, a node sender on this laptop into `vg-bftest-*`, a 2 Hz 0 to 5 V
square on NET 2 into GATE IN, timed from each rising edge to the first frame of the board's capture back here that crosses
the level (out over the relay, the playout delay, a 1024 frame period on the dummy clock, a 20 ms capture frame, back
over the relay), 21 edges a run, 0 lost:

| delay | p50 | p90 | min | max | late on the Pi |
| --- | --- | --- | --- | --- | --- |
| 150 ms (the page's) | 182 to 190 ms | 202 to 209 ms | 164 to 176 ms | 386 to 434 ms | 75 of 2,344 |
| 60 ms | 100 to 102 ms | 117 to 124 ms | 89 to 90 ms | 151 to 176 ms | 86 of 2,320 |

So about 35 to 40 ms past the delay at p50. Frame age on arrival at the Pi (sender clock to receipt): p50 35 to 37 ms,
p95 60 to 85 ms.

## Cost

MEASURED above: 5.0 % of one Pi 4 core in JACK, 3.74 % offline. The guess written here before the run (a few per
cent of one core, from 2.24 % wasm on the laptop) held.
