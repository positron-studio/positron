# bullfrog.dsp on the Pi (board `pi-1`): the steps, not yet taken

Written 2026-12-09. Nothing here has been run on the Pi; no ssh was made. Every step is INFERRED from how
`posplaits` reaches the board (`rig/board/plaits/`, `rig/board/plaits.mjs`, `rig/board/push.sh`), unless marked.

## Why there is no generated C++ in this folder

The vendored libfaust (`demo/fau/vendor/`, Faust 2.89.2) was asked for C++ and refused, MEASURED:
`-lang cpp` answers `ERROR : -lang cpp not supported since CPP backend is not built`, and so do `-lang c`, `-lang
rust` and `-lang interp`. It emits only `wasm`, `wast` and `cmajor` (`cmajor` 94,282 B for this program). So the C++
has to come from a full Faust compiler, and the place to run one is the Pi itself: this laptop kills what it
compiles and nothing is installed on it.

What would emit C++ instead: the `faust` package on the Pi (below); or Faust from source anywhere with the C++
backend; or the Cmajor output through Cmajor's own C++ generator (`cmaj generate --target=cpp`, needs the
Cmajor toolchain, not tried).

## Steps on the board

1. **Packages** (Debian Trixie, `rig/board/README.md`):
   `sudo apt-get install -y --no-install-recommends faust libjack-jackd2-dev build-essential`.
   `libjack-jackd2-dev` and `g++` are what posplaits already needs. Check the version with `faust --version`:
   the .dsp uses `ma.tanh`, `de.fdelay3`, `no.lfnoiseN`, `ba.selectn` and lambdas, all old library functions, but
   it was only ever compiled by 2.89.2. Trixie's `faust` version is NOT checked (`apt-cache policy faust` says).
   If it is too old or refuses the program, build Faust from its git tag 2.89.2 on the Pi instead (cmake, about
   20 minutes on a Pi 4, INFERRED).
2. **Generate** with this folder's architecture file, which needs no Faust headers:
   `faust -a rig/bullfrog/faust/posbullfrog-arch.cpp -cn bullfrog -ftz 2 demo/devices/bullfrog/faust/bullfrog.dsp -o /tmp/posbullfrog.cpp`.
   `-ftz 2` is the flag the browser build uses (`FAUST_FLAGS` in `demo/shell/faust.mjs`).
3. **Compile**: `g++ -O3 -ffast-math -std=c++17 /tmp/posbullfrog.cpp -ljack -o rig/bullfrog/faust/posbullfrog`.
   On a Pi 4 add `-mcpu=cortex-a72`. The architecture was syntax checked here with clang and a stub class and stub
   `jack.h` (`-fsyntax-only`, no binary); it has never been linked against the generated class.
   A `build.sh` beside it in the shape of `rig/board/plaits/build.sh` (stamp on the .dsp's sha256, refuse on the
   laptop, name the missing package) is the natural next file, and `push.sh` would call it after posplaits.
4. **Run**: `posbullfrog` takes no arguments, opens JACK client `posbullfrog` with `JackNoStartServer |
   JackUseExactName` (a second copy fails instead of appearing as `posbullfrog-01`), registers `out_1` and
   `out_2`, and prints one line `ready {"client":...,"ports":[...],"rate":...,"controls":50,"pid":...}`.
   The program follows the server's rate (`engine.init(rate)`); it is written for 48 kHz and has no 48 kHz lock.

## How it joins the board's JACK graph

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

## Cost to expect

In node on this laptop the whole instrument renders at 2.24 % of one core at 48 kHz (MEASURED, wasm,
`render-test.mjs`). Native `-O3` on a Pi 4 is roughly a third to a half of the M-series speed per core
(INFERRED), so a few per cent of one Pi core; to be measured with `posbullfrog` running and `jack_cpu_load`.
