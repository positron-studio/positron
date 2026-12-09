#!/bin/bash
# rig/bullfrog/faust/build.sh [--force]: build posbullfrog ON THE BOARD from demo/devices/bullfrog/faust/bullfrog.dsp
# and posbullfrog-arch.cpp beside this file. Rebuilds only when the .dsp, the architecture, faust, g++ or the host
# changed, then renders 20 s offline and refuses a binary that is silent or not finite. Never run on the laptop,
# which kills what it compiles.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
DSP="${BULLFROG_DSP:-$ROOT/demo/devices/bullfrog/faust/bullfrog.dsp}"
ARCH_CPP="$HERE/posbullfrog-arch.cpp"
BIN="$HERE/posbullfrog"
STAMP="$HERE/posbullfrog.stamp"
FORCE=0
[ "${1:-}" = "--force" ] && FORCE=1

say() { echo "   $*"; }

[ "$(uname -s)" = "Linux" ] || { echo "posbullfrog is built on the board, not here (uname says $(uname -s))" >&2; exit 2; }
command -v faust >/dev/null || { echo "   NOT BUILT: no faust. install it with: sudo apt-get install -y --no-install-recommends faust" >&2; exit 3; }
if [ ! -f /usr/include/jack/jack.h ]; then
  echo "   NOT BUILT: the JACK headers are missing (/usr/include/jack/jack.h)." >&2
  echo "   install them with: sudo apt-get install -y --no-install-recommends libjack-jackd2-dev" >&2
  exit 3
fi
command -v g++ >/dev/null || { echo "   NOT BUILT: no g++ (build-essential, rig/board/packages.txt)" >&2; exit 3; }
[ -f "$DSP" ] || { echo "   NOT BUILT: $DSP was not shipped" >&2; exit 3; }
[ -f "$ARCH_CPP" ] || { echo "   NOT BUILT: $ARCH_CPP was not shipped" >&2; exit 3; }

# -ftz 2 is the browser build's flag (FAUST_FLAGS in demo/shell/faust.mjs). -mcpu only on a Pi 4 (Cortex-A72).
FAUST_FLAGS=(-cn bullfrog -ftz 2)
CXXFLAGS=(-O3 -ffast-math -std=c++17)
grep -qi "^CPU part.*0xd08" /proc/cpuinfo && CXXFLAGS+=(-mcpu=cortex-a72)

DSP_SHA="$(sha256sum "$DSP" | cut -d' ' -f1)"
ARCH_SHA="$(sha256sum "$ARCH_CPP" | cut -d' ' -f1)"
FAUST_V="$(faust --version | sed -n 's/^FAUST Version //p' | head -1)"
GXX="$(g++ -dumpfullversion 2>/dev/null || g++ -dumpversion)"
WANT="dsp ${DSP_SHA} arch ${ARCH_SHA:0:16} faust ${FAUST_V} g++ ${GXX} $(uname -m) flags ${FAUST_FLAGS[*]} ${CXXFLAGS[*]}"
if [ "$FORCE" = 0 ] && [ -x "$BIN" ] && [ -f "$STAMP" ] && [ "$(cat "$STAMP")" = "$WANT" ]; then
  say "posbullfrog unchanged (dsp ${DSP_SHA:0:16})"
  exit 0
fi

say "generating and compiling (faust ${FAUST_V}, dsp ${DSP_SHA:0:16})"
T0=$(date +%s)
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
faust -a "$ARCH_CPP" "${FAUST_FLAGS[@]}" "$DSP" -o "$WORK/posbullfrog.cpp" 2>&1 | tail -20
[ -s "$WORK/posbullfrog.cpp" ] || { echo "   FAILED: faust ${FAUST_V} wrote no C++" >&2; exit 5; }
g++ "${CXXFLAGS[@]}" "$WORK/posbullfrog.cpp" -o "$WORK/posbullfrog" -ljack -lpthread 2>&1 | tail -20
[ -x "$WORK/posbullfrog" ] || { echo "   FAILED to compile posbullfrog" >&2; exit 5; }

# A patch that sounds: VCO mix into the VCF, the VCF into the VCA, the manual gate held.
CHECK="$("$WORK/posbullfrog" --render 20 vcfin=15 vcain=14 vcaoffset=1 cutoff=0.6 reso=0.3 pulselvl=0.5 feedback=0.4 drywet=0.3 manual=1)"
echo "   $CHECK"
case "$CHECK" in
  *'"nonfinite":0,'*) ;;
  *) echo "   REFUSED: the offline render is not finite" >&2; exit 6 ;;
esac
DB="$(echo "$CHECK" | sed -n 's/.*"rms_db":\(-\{0,1\}[0-9.]*\).*/\1/p')"
awk -v d="$DB" 'BEGIN { exit !(d > -40) }' || { echo "   REFUSED: the offline render is silent (${DB} dBFS)" >&2; exit 6; }

# NET 1 to 8 reach the program: GATE IN from NET 2 opens EG 1 into the VCA at 5 V and leaves it shut at 0 V.
NETPATCH=(vcfin=15 vcain=14 vcaoffset=0 vcacv1=21 vcacv1lvl=1 cutoff=0.6 pulselvl=0.5 gatein=30)
ON="$("$WORK/posbullfrog" --render 4 "${NETPATCH[@]}" net2=5)"
OFF="$("$WORK/posbullfrog" --render 4 "${NETPATCH[@]}" net2=0)"
ON_DB="$(echo "$ON" | sed -n 's/.*"rms_db":\(-\{0,1\}[0-9.]*\).*/\1/p')"
OFF_DB="$(echo "$OFF" | sed -n 's/.*"rms_db":\(-\{0,1\}[0-9.]*\).*/\1/p')"
echo "   NET 2 into GATE IN: 5 V ${ON_DB} dBFS, 0 V ${OFF_DB} dBFS"
awk -v on="$ON_DB" -v off="$OFF_DB" 'BEGIN { exit !(on > -40 && off < -60) }' || { echo "   REFUSED: NET 2 does not gate the voice (5 V ${ON_DB}, 0 V ${OFF_DB} dBFS)" >&2; exit 6; }

mv -f "$WORK/posbullfrog" "$BIN"
echo "$WANT" > "$STAMP"
say "built posbullfrog in $(( $(date +%s) - T0 )) s"
