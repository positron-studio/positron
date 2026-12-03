# plan-m1-rig: a stable studio Mac for Live, VCV Rack and OBS, and whether it needs a Tauri app

Status (2026-12-03): plan only. Nothing on the M1 was touched, nothing was run over ssh, no browser. Asked: *"figure
out stable m1 rig supporting our use cases (live, vcv). Our rig was crashfest, what to do? Do we need tauri app like
../visualia?"*

Tags: **READ** (a file in this repo or in ../visualia, path given), **RECORDED** (measured by an earlier session, as
written in the file named), **DOC** (a vendor's documentation or source, as quoted by an earlier plan), **GUESS** (from
general knowledge of macOS, not checked here and not checked on macOS 26), **INFERRED** (reasoned from the above).

## 0. The answer

**No Tauri app.** The things that crash are VCV Rack and Ableton Live, which are third party apps a wrapper cannot
make stable, and most of the recorded crashes were caused by how we started, killed and fed them: two Rack launches
at once, kills that leave a modal on the next start, about eight Rack restarts in one sitting, and an OSC module
pushed past its limit. The agent we already have (`rig/m1/studio-agent.mjs` under launchd `KeepAlive`) is the right
supervisor; it needs to know Rack's and Live's real state, refuse unsafe launches, and say so on a page. Pair that
with a short list of machine settings, and take the shared load off the machine before a show.

The biggest structural fact is that the M1 is not a studio box. It is a **MacBook Pro M1 Pro, 16 GB**, a laptop
somebody sits at, which also runs the Visualia pool worker, Ollama, and ad hoc model jobs. A dedicated machine (or
dedicating this one) would remove more crash surface than any software here.

## 1. Corrections to the brief, checked

- The M1 is a **MacBook Pro M1 Pro, 16 GB**, reached as `ssh mbp` on the home LAN only, not a Mac mini. READ:
  `plans/plan-studio-mac.md` §1 ("Apple M1 Pro, macOS 26.6.2"), `../visualia/HANDOFF.md` Machines ("M1 Pro, home
  (16 GB)"), `../visualia-research/m1-worker/README.md` ("MacBook Pro M1 Pro 16 GB, ssh mbp").
- **Videoharp no longer uses the M1.** On 2026-12-02 the owner said *"no rack. go"* and the browser engine
  `demo/videoharp/synth-1981.mjs` replaced Rack as 1981 (BACKLOG, Videoharp lines). `demo/videoharp/index.html` has
  no reference to `m1-1`, `MAC_SITE` or the studio Mac. READ.
- **The Fast Track dropping off USB and hanging JACK happened on the Pi**, not on the M1 (`lessons/venue-setup.md`,
  "The Fast Track's USB is the Pi's whole audio"). READ. It is kept below only as a lesson about USB audio clocks.

## 2. The use cases the rig must hold

Pages that reach the M1 today, found by grep for `MAC_ROOM`, `m1-1`, `MAC_SITE`, `studio Mac` and `obs.start` outside
`archive/`: `demo/remote/live/`, `demo/remote/vcv/`, `demo/room/video-room.mjs` (the OBS button on the video rooms).
`/present/rack/` mentions Rack in words only and opens no connection. READ.

| use case | must be running on the M1 | what a visitor sees when it is down (READ, the page's own words) |
| --- | --- | --- |
| **Live on Mac**, https://positron.studio/remote/live/ | the agent (LaunchAgent `studio.positron.studio-agent`), `midisend` into IAC Driver Bus 1, Ableton Live 11 Standard open in the owner's GUI session with IAC ticked as Track input, AbletonOSC as a control surface, `audiotap` with its capture grant, Live's output on the built in speakers, the lid open | agent gone: *"The studio Mac is not answering in m1-1, so the keys go nowhere"*. Live closed: *"Ableton Live is not open on the Mac, and opening it needs the studio key"*, or the page opens it with the key. Live at its recovery dialog: the page cannot tell; keys go to a Live that is not listening, silence (INFERRED from the agent, which checks only `pgrep -x Live`) |
| **Rack on Mac**, https://positron.studio/remote/vcv/ | the agent, its OSC socket (Rx 7401, Tx 7400), VCV Rack 2 Free 2.6.6 with `cv-music.vcv` (trowaSoft cvOSCcv inside), `audiotap Rack`, `screen-rack.mjs` with Screen Recording granted to node, the lid open | agent gone: *"The studio Mac does not answer cv.get in m1-1"*. Rack closed: opens it with the key, else *"VCV Rack is not open on the Mac..."*; *"VCV Rack did not come up on the Mac"* after 60 s. **Rack at its crash dialog: the process is up, so the agent says `rack: true`, the page goes on, and the visitor hears nothing** (INFERRED: `look()` is `pgrep -x Rack` only, `studio-agent.mjs` line 63) |
| **OBS into a video room**, the Start OBS button on `/room/obs/`, `/room/replay/`, `/room/stage/` | the agent, OBS 32.2.2 with obs-websocket on 4455, Screen Recording for OBS | the button is disabled with *"the studio Mac is not online"* (`video-room.mjs` line 762) |
| not ours, same machine | Visualia Pool app 0.5.0 (login item), Ollama LaunchAgent `space.visualia.m1.ollama`, ad hoc jobs (stable-diffusion.cpp, TripoSplat, Blender, Codex) | competes for 16 GB and the GPU (INFERRED; no measurement of it hurting Live or Rack exists) |

## 3. What runs there and how it is kept alive (READ from the repo; not re-read on the machine)

| process | ours? | started by | kept alive by |
| --- | --- | --- | --- |
| `node rig/m1/studio-agent.mjs` | ours | LaunchAgent plist `rig/m1/studio.positron.studio-agent.plist`, `/opt/homebrew/bin/node` by full path, `RunAtLoad`, log `/tmp/studio-agent.log` | `KeepAlive true`. RECORDED for the predecessor (`rig/m1/README.md`, "It stays up by itself"): `kill -9`, back 12 s later with the capture grant intact |
| `midisend` (`~/positron-studio/bin/midisend`) | ours | spawned by the agent | respawned on next use when it exits |
| `audiotap` (`~/positron-rack/bin/audiotap`) | ours | spawned by the agent while a page listens | stopped after 20 s of no page; its TCC grant is keyed to path and ad hoc identity `studio.positron.audiotap` |
| `osascript` window finder and the screen capture | ours | `screen-rack.mjs` inside the agent, `execFile` with a 4 s timeout | per request |
| WebSocket to `wss://ws.positron.studio/room/m1-1/ws`, and `node-datachannel` direct path | ours | the agent | reconnect with backoff to 30 s; a 16 s no-echo watchdog |
| OBS 32.2.2 | third party | the owner, or the agent's `open -a OBS` (signed) | nobody; the agent stops a stream into an empty room after 60 s (`lessons/rig-m1.md#obs-cleanup`) |
| Ableton Live 11 Standard (11.3.43) | third party | the owner, or signed `app.open live` | nobody |
| VCV Rack 2 Free 2.6.6, plugins Fundamental, trowaSoft, EricaCopies | third party | the owner, signed `app.open rack` (`open -a ... --args cv-music.vcv`), or `rig/m1/update-rack.sh` from this laptop | nobody |
| Visualia Pool app, Ollama | visualia's | login item `--join`; LaunchAgent | Ollama by launchd; the app by nothing (it exited at login once, 2026-11-02, cause not found) |

`push-studio.sh` copies only `cv-demo.vcv` and `cv-music.vcv`, and `update-rack.sh` restarts Rack into
`cv-music.vcv`; the Erica patches used on 2026-12-01 reached the Mac some other way. READ. So the patch Rack shows
depends on who last started it.

## 4. The crash record

| date | what happened | recorded in | recorded cause |
| --- | --- | --- | --- |
| 2026-09-11 | Live refuses an AppleScript quit; a crash recovery dialog after a kill was the known risk of the parked rig | `plans/plan-rack.md` around line 1108, `lessons/rig-m1.md` abletonosc header | Live's own behaviour |
| 2026-10-22 | Live silent for an hour | `lessons/rig-m1.md#studio-agent`, HANDOFF line 627 | four, each split out: Live opened from an ssh started process is outside the GUI session; **killing Live leaves "Live unexpectedly quit... recover?" on the next launch**; output on the Multi-Output Device; a stale IAC subscription in Live. Plus the owner's Mosaiik remote script eating six notes |
| 2026-10-23 | OBS left streaming into an empty room | `lessons/rig-m1.md#obs-cleanup` | a killed test run never sent Stop; fixed by the agent's empty room stop |
| 2026-11-29/30 | **Rack SIGABRT at start** in `getCoreMidiClientSingleton`, twice | HANDOFF session 102 line 132; `update-rack.sh` comment | two launches raced (the correlation is recorded; the CoreMIDI mechanism is INFERRED) |
| 2026-11-30 | two Racks running at once; after crashes Rack sat on a macOS **"Reopen windows?"** dialog and then opened an **empty patch**; the M1 restarted at 16:52 | HANDOFF session 103 lines 101 to 102 | the double launch; macOS window restoration after an unclean exit |
| 2026-11-30 | the tap gave 0 bytes with the lid closed | HANDOFF session 103 | the tap is clocked by the default output, which a closed lid removes |
| 2026-11-30 | Rack's window picture not confirmed after the Screen Recording grant | HANDOFF session 102 | grant given to `/opt/homebrew/Cellar/node@24/24.20.0/bin/node`; outcome unknown |
| 2026-12-01 | **trowaSoft cvOSCcv crashed Rack four times** | `rig/m1/vcv/make-erica-midi.mjs` header; `plans/plan-rack-agent.md` §2.5 ("SIGBUS at about 1000 bundles a second"); `demo/archive/dance/index.html` line 668 | its receive thread, under load and on packets arriving at start |
| 2026-12-01 | about eight Rack restarts in one sitting; each left **"Clear your patch and start over?"** waiting for a click; *"you keep on crashing vcv"*; somebody else was using the Mac | memory `ask-before-restarting-rack` | kills, and per that note even an osascript quit, left `log.txt` without its closing `END` |
| 2026-12-01 13:03 | Rack pid 56133 up for 5 minutes with no `Loading patch` or `Running window` line, autosave stale 6 minutes | `plans/plan-rack-agent.md` §2.4 | INFERRED to be the crash dialog; the screen was not looked at |
| 2026-12-02 | the owner dropped Rack from Videoharp (*"no rack. go"*) | BACKLOG | a consequence, not a crash |
| same machine, visualia | Pool app exited at login after a restart (2026-11-02, cause not found); Python crashed twice on 16 GB running TripoSplat without split attention; `ssh mbp` timed out from about midday 2026-11-16; seen on battery at 11 % with Low Power Mode on; a job queue left paused with `kill -STOP` | `../visualia/HANDOFF.md` lines 539, 618 to 661, Machines; `../visualia-research/m1-worker/README.md` | as stated; none of these is recorded as touching Live or Rack |

### Facts, as recorded

1. Two Rack launches at once crash it at start (twice).
2. An unclean Rack exit makes the next start stop at a modal **before** the patch loads, with no engine, no autosave
   and no cvOSCcv. Yes clears the patch, No keeps it. There is no setting to turn it off (DOC: Rack v2 source, as read
   in `plan-rack-agent.md` §2.2: `logger::wasTruncated()` checks that `log.txt` ends in `END`).
3. An unclean Live exit makes the next start stop at a recovery dialog. Moving `CrashDetection.cfg` and
   `CrashRecoveryInfo.cfg` out of `~/Library/Preferences/Ableton/Live 11.3.43/` starts it clean (RECORDED 2026-10-22).
4. cvOSCcv crashes Rack under load. A MIDI over IAC version of the patch exists (`cv-erica-midi.vcv`).
5. A GUI app opened from ssh is outside the session; the agent must open apps (it does, as a LaunchAgent).
6. A closed lid silences the tap.
7. Our agent restarts itself fine under launchd.

### Inference, not measured

- **Most of the "crashfest" was self-inflicted**: restarts while iterating on patches, races between launches, and the
  OSC module. Rack and Live on their own, left running and fed at a sane rate, have no recorded crash here.
- Modals are the real failure mode, more than crashes: each crash turns into a dialog that only a person at the
  screen can answer, and the agent reports the app as running while it waits.
- Memory pressure from Ollama and model jobs on 16 GB may make Live or Rack fragile; nothing measured says so.
- A Homebrew upgrade of `node@24` moves the Cellar path and probably drops the Screen Recording grant given to it,
  since Homebrew's node is ad hoc signed (GUESS about how TCC keys an ad hoc binary).

## 5. Options

### (a) launchd supervision of our processes only, health checks, Rack and Live left to the owner

What exists: the agent under `KeepAlive`. What to add, in the agent:

- **A state per app, not a pid**: Rack `closed | dialog | stale | running` as `plan-rack-agent.md` §4 defines it (no
  `Running window` line in the newest `log.txt` 10 s after start means `dialog`; autosave older than 45 s means
  `stale`), Live `closed | running` plus a `dialog` guess when `CrashDetection.cfg` is present at start (INFERRED rule,
  to measure), OBS as today. Put it in `board.alive`.
- **One launch path with a lock**: `app.open rack` refuses while Rack is starting, running or quitting, so two launches
  cannot race. Same for Live.
- **The pre-launch repairs, only when the app is not running**: Rack, append `END` to `log.txt` after keeping a copy
  (DOC, untested); Live, move the two crash files aside (RECORDED to work).
- **Never auto-restart Rack or Live.** A signed `rack.restart` follows the safe sequence (quit, wait up to 20 s,
  refuse if still up, repair, open), refuses outright at `dialog`, and is the only restart path, including
  `update-rack.sh`.
- `brew pin node@24` (and do not upgrade OBS or Live unattended), log to a file that rotates instead of `/tmp`.

Cost: about a day of agent code with node tests in the style of `cv-rack-test.mjs`. Fixes: double launches, the
dialogs after our own restarts, "running" that is really a modal. Does not fix: a crash inside Rack or Live.

### (b) a single supervisor (node or Swift) with a status page

The agent already is that supervisor; a second one would be a second process tree for nothing. The new part is the
**page**: one status block (on `/remote/vcv/` and `/remote/live/`, or a small `/remote/mac/`) reading `board.alive`
from `m1-1`, which says *"Rack is waiting for a click on the Mac"*, *"Live is open"*, *"the lid is closed, no sound"*,
the agent's uptime and last restart. Swift would buy a signed binary for TCC and nothing else. Cost: half a day.
Fixes: the owner stops guessing from silence.

### (c) a Tauri app like visualia's

What visualia's is (READ `../visualia-pool/app/README.md`, `../visualia/plans/worker-app.md`): Visualia Pool, a 3.6 to
4.2 MB per user app around one Rust core (`pool-core`) that also ships as a 1.3 MB CLI; the worker runs in process as a
tokio task; a small window for Join / Leave and model downloads; the course key in the macOS keychain; Tauri's signed
updater from `pool.visualia.space`; a login item. It is a **client app for many unattended machines owned by other
people**, not a supervisor of other apps.

What it bought them: one auditable bundle for school IT, no bundled runtime after dropping a 127 MB Node sidecar, the
key in the keychain, updates without anybody at the machine, a button a student can press.

What it cost them: Rust only builds on the M1 (ThreatLocker on the work Mac); every ad hoc build is a new identity, so
the keychain asks again and *"nobody is at the M1 to allow it"*; a bundle without a proper ad hoc seal was killed at
launch on another Mac (`OS_REASON_CODESIGNING`); a Developer ID is still an open question; an updater key that, if
lost, strands installed apps; one unexplained exit at login (0.2.0).

For positron: one machine, one operator, no install audience. It would mean rewriting a 481 line agent in Rust or
shipping Node inside it. Its one real benefit, a stable bundle identity for the Screen Recording and audio capture
grants, holds only with a Developer ID; with ad hoc signing each rebuild asks for the grants again, which is worse
than today's `audiotap` that is never rebuilt. And it would not touch Rack's or Live's crashes. **Rejected.**

### (d) moving pieces off the M1

- **Rack headless** (`-h`) exists in Rack 2 (DOC, `plan-vcv-modules.md` §4) but writes no autosave, has no window for
  the screen frames and blocks on stdin; whether it still raises the crash modal is not known. Wrong for `/remote/vcv/`
  as built (`plan-rack-agent.md` §2.3).
- **A browser engine instead of Rack**, as Videoharp did on 2026-12-02: removes the M1 from that page entirely. The
  cost is the sound (the owner found the browser 1981 *"more boring than our rack"* before it was reworked).
- **Cardinal** (VCV in wasm, or its own app): no Erica modules, can load a patch over OSC but not list it (DOC,
  `plan-rack-agent.md` §2.5).
- **Rack or Cardinal on the Pi**: GUESS that Cardinal has Linux arm64 builds; not checked, and it would bring Rack's
  modals and the Pi's USB audio problems together.
- **Live cannot leave a Mac or Windows GUI session.** OBS could move to any Mac.
- **The visualia pool off the M1** (or paused during shows): frees memory and GPU. Costs visualia its `m1-1` worker.

### (e) hardware and OS measures

| measure | fixes | status |
| --- | --- | --- |
| Power adapter in, Low Power Mode off (`sudo pmset -a lowpowermode 0`) | throttling, battery death | the command is from visualia's HANDOFF; the battery state was seen there |
| Lid open, or clamshell with an external display and power | tap silence (RECORDED) | the clamshell case is not measured with the tap |
| No sleep: `sudo pmset -a sleep 0 disksleep 0` and the display allowed to sleep | sockets and audio dropping at night | GUESS (standard pmset keys) |
| Automatic macOS updates off, and no unattended `brew upgrade` (pin `node@24`) | reboots, the first launch prompt OBS got after an update (`plan-studio-mac.md` §1), lost TCC grants | GUESS for the settings path on macOS 26 |
| Keep the built in output as the audio clock; no USB interface as the default output | the tap and Rack keep a clock that cannot unplug | INFERRED from the Pi's Fast Track lesson |
| A dedicated macOS user for the rig | separates the rig from whoever uses the laptop | **not recommended blind**: the agent, the tap and the apps need an active GUI session and per user TCC grants; whether a background fast user session keeps audio is unknown |
| A dedicated machine (a Mac mini, or this M1 given to the rig) | everything shared: a person at the keyboard, the pool worker, model jobs, sleep, battery | the strongest measure; price not checked |

### Preventing the dialogs that block a restart

| dialog | prevention | status |
| --- | --- | --- |
| Rack: *"VCV Rack crashed during the last session... Clear your patch and start over?"* | never kill Rack; quit with osascript and wait; before a launch with Rack not running, keep a copy of `log.txt` and append `END` | DOC (source read); never tried. **Conflict to settle**: `plan-rack-agent.md` says an osascript quit was clean, the memory note says an osascript quit also left no `END` (note `update-rack.sh` uses `quit saving no`) |
| macOS *"Reopen windows?"* after Rack crashed | `defaults write <Rack's bundle id> ApplePersistenceIgnoreState -bool YES`, or globally `defaults write -g NSQuitAlwaysKeepsWindows -bool false` | GUESS; bundle id not read; not checked on macOS 26 |
| macOS *"quit unexpectedly"* report window | `defaults write com.apple.CrashReporter DialogType none` (reports still written to `~/Library/Logs/DiagnosticReports`) | GUESS; long standing setting, not checked on macOS 26; it does not block a relaunch as far as known |
| Live: *"Live unexpectedly quit... recover?"* | move `CrashDetection.cfg` and `CrashRecoveryInfo.cfg` aside before an agent launch | RECORDED 2026-10-22 |
| Rack crash at start from two launches | one launch path with a lock (option a) | cause RECORDED, fix INFERRED |
| Rack crash from cvOSCcv | use `cv-erica-midi.vcv` (VCV's own MIDI to CV on IAC) for anything shown; keep cvOSCcv for `/remote/vcv/` only at the 150 ms playout rate, never near 1000 bundles a second | RECORDED crashes; the MIDI patch's stability not measured |
| OBS first run or Gatekeeper prompt after an update | no unattended upgrades | RECORDED once, prevention GUESS |

## 6. Recommendation

**(a) and (b) together in the existing agent, plus the (e) settings, plus a rule for the shared load. No Tauri.**

Reasons: the recorded failures are modals and races around launches, which the agent can see and refuse; the agent
already has the right shape (LaunchAgent in the GUI session, `KeepAlive`, recovered from `kill -9` in 12 s); a page
that names the modal turns "silence, guess why" into one sentence; and the apps that actually crash are not ours to
wrap. Rack and Live stay owner started; the agent reports them and offers one signed safe restart. If shows matter,
dedicate a machine: it is the one measure that removes the person, the pool worker and the battery from the picture.

### First three steps, each small

1. **Rack and Live state in the agent, read only** (half a day). `rack: { state, ageSec }` and `live: { state }` in
   `board.alive`, from `log.txt`, the autosave mtime and the crash files, plus the agent's uptime. No restart, no
   change to Rack. Test with a node test against fixture log files, then one ask against the running agent.
2. **One status line on `/remote/vcv/` and `/remote/live/`** (half a day) that shows those states in words, and makes
   Play refuse with *"Rack is waiting for a click on the Mac"* instead of going silent. One `verify.mjs` per page.
3. **One sitting with the owner at the M1** (about 15 minutes): power in, lid open, Low Power Mode off, sleep off,
   automatic updates off, `brew pin node@24`, the two `defaults` lines above, and one measured clean Rack quit
   (`osascript`, then check that `log.txt` ends in `END`) to settle the conflict before any `rack.restart` is built.

## 7. What could not be settled without being at the machine

- Whether an osascript quit leaves `END` (the conflict above), and whether appending `END` really starts Rack into its
  patch.
- Rack's and Live's bundle identifiers, and whether `ApplePersistenceIgnoreState`, `NSQuitAlwaysKeepsWindows` and
  `CrashReporter DialogType` still behave this way on macOS 26.6.2.
- What `~/Library/Logs/DiagnosticReports` on the M1 says about each Rack crash (SIGBUS in cvOSCcv versus our kills);
  not read here.
- Memory and GPU headroom with Live, Rack, OBS and an Ollama model loaded together on 16 GB.
- Whether the Screen Recording grant survives a node upgrade, and whether the Rack window frames ever worked.
- Whether a dialog in Live can be detected from files at all.
- The machine's state today: which Rack patch is loaded, whether a dialog is up, whether the output is muted, whether
  the lid is open, whether the Visualia app is running.
- Whether a background fast user session keeps audio and capture grants (only matters for a dedicated rig user).
