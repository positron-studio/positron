#!/bin/sh
# Push the studio agent and the Rack patches to the studio Mac, restart the agent, then restart VCV Rack once with
# cv-music.vcv. ./rig/m1/update-rack.sh [host]   (default mbp; ssh mbp is LAN only, and a VPN on this laptop blocks it)
# Rack is restarted only after the old one has gone: two launches at once crash it in CoreMIDI.
set -e
H=${1:-mbp}
cd "$(dirname "$0")/../.."
./rig/m1/push-studio.sh "$H"
ssh "$H" 'launchctl kickstart -k gui/$(id -u)/studio.positron.studio-agent && echo "agent restarted"'
ssh "$H" '
  if pgrep -x Rack >/dev/null; then
    osascript -e "tell application \"VCV Rack 2 Free\" to quit saving no" >/dev/null 2>&1 || true
    for i in $(seq 1 20); do pgrep -x Rack >/dev/null || break; sleep 1; done
    pgrep -x Rack >/dev/null && { echo "Rack did not quit within 20 s; not starting a second one"; exit 1; }
  fi
  open -n -a "VCV Rack 2 Free" --args ~/positron-studio/rig/m1/vcv/cv-music.vcv
  for i in $(seq 1 20); do pgrep -x Rack >/dev/null && break; sleep 1; done
  pgrep -x Rack >/dev/null && echo "Rack started with cv-music.vcv" || { echo "Rack did not start"; exit 1; }
'
