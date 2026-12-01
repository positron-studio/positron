# plan-rack-agent: the studio agent manages VCV Rack the way it manages Live, so a page's patchbay draws Rack's real patch

Status (2026-12-01): plan only, nothing built, nothing installed, nothing on the M1 changed. Asked: *"look for options to
have permanent agent for managing vcv as we have for ableton live to have automatch in patchbay"*. Not to be confused
with `plan-rack.md`, which is the retired Ableton rig of 2026-09 that was also called "the rack".

Tags: **READ** (a document or Rack's own source, URL given), **MEASURED** (read-only over `ssh mbp` today, or by the
session today as stated in the brief), **INFERRED** (reasoned, not checked).

## 0. The answer

**Read Rack's own autosave as the source of truth, and add nothing to Rack for the first step.** Rack 2 writes the
whole live patch (every module, every param value, every cable) to
`~/Library/Application Support/Rack2/autosave/patch.json` every 15 s, and the agent already lives on that machine.
A file read gives the agent the module chain with no plugin, no port, no new crash surface and no dependence on Rack
answering. The agent adds `rack.patch` (read), `rack.restart` and `rack.load` (signed), and puts a short patch hash
in `board.alive` so a page asks again only when the patch changed. The page builds one bay node per module (a run of
identical modules collapses to one node, nine VCOs are one `9 x Black WaveTable VCO`) and one link per cable,
collapsed per node pair.

What that cannot do is **set a param live**: Rack Free has no remote API (READ, as the brief says). For that, step 2
is a trial of a third party module that serves the patch over localhost, the **Neural Harmonics `MCP Server`**
(HTTP on 127.0.0.1:2600, MIT, a mac-arm64 build published), with **Roomi Fields `OSC Controller`** (in the VCV
Library, GPL-3.0) as the fallback. Both are 2026 one-author projects, both run in Rack's UI thread, and neither has
run on this machine, so neither is in the critical path until it has survived a soak on the M1.

**And one finding that matters today, before any of this:** the Rack running on the M1 right now (pid 56133, started
12:58:23) looks to be sitting at the blocking *"VCV Rack crashed during the last session"* dialog. §2.4 has the
evidence. Nobody should restart it from here; somebody at the machine should answer **No** (keep the patch).

## 1. What exists (read today)

- `rig/m1/studio-agent.mjs` (LaunchAgent `studio.positron.studio-agent`): site `m1`, room `m1-1`. Rack today is
  `running.rack` from `pgrep -x Rack`, `app.open rack` (signed) runs `open -a "VCV Rack 2 Free" --args
  rig/m1/vcv/cv-music.vcv`, CV goes in over OSC to trowaSoft cvOSCcv (`cv-rack.mjs`, Rx 7401, Tx 7400), the sound
  comes back through the tap, the window as JPEG frames (`screen-rack.mjs`). READ.
- `macGraph()` (`demo/shell/graph-registry.mjs`) gives Rack ONE node, `m1:rack`, with `value-in` (CV), `value-out`
  (CV read back) and `audio-out`. A site graph carries nodes and ports only, no links. READ.
- `/remote/vcv/` and `/remote/dance/` draw that one node by hand (`bay.addNode({ id: 'm1:rack' ... })`,
  `'VCV Rack on the Mac'`). The patch inside it is invisible to the bay. READ.
- `rig/m1/update-rack.sh` already restarts Rack the safe way: `osascript ... quit saving no`, wait up to 20 s for the
  process to go, never two launches at once (*"two launches at once crash it in CoreMIDI"*), then
  `open -n -a ... --args <patch>`. READ.
- Patches are generated, not hand edited: `rig/m1/vcv/make-music.mjs` (cv-music.vcv, 21 modules, 33 cables),
  `make-erica.mjs` (cv-erica.vcv, 19 modules, 41 cables), and the older cv-demo.vcv (5, 10). Port ids come from
  Fundamental's enums and, for EricaCopies, from a visual probe (the plugin names no ports). READ.
- Prior research: `plans/plan-vcv-modules.md` §4 (Rack's `-h/--headless` flag, Cardinal's OSC remote),
  `plans/plan-cv-demo.md` (cvOSCcv, OSC'elot). READ.

### The M1, read only, 2026-12-01 13:03 (MEASURED over ssh: `ls`, `cat`, `stat`, `pgrep`, `ps`)

| what | value |
| --- | --- |
| Rack | VCV Rack Free 2.6.6 macOS ARM64, `~/Applications/VCV Rack 2 Free.app`, pid 56133 since 12:58:23, launched with **no** patch argument (`Args:` empty in log.txt) |
| plugins | Fundamental 2.6.4, trowaSoft 2.0.9, EricaCopies 2.1.0 (and Core) |
| `settings.json` | `autosaveInterval: 15.0`, `frameRateLimit: 30`, `threadCount: 1`, `recentPatchPaths` = cv-music.vcv then cv-demo.vcv. It also holds the owner's VCV login `token`: **the agent must never send this file, only pick keys out of it** |
| `autosave/` | `patch.json` only (29,900 bytes), no `modules/` subfolder |
| `patch.json` keys | `version 2.6.6`, `zoom`, `gridOffset`, `modules`, `cables`, `masterModuleId`. **No `path`, no `unsaved`** |
| its content | 19 modules, 41 cables; module ids, models and every cable endpoint **identical to `rig/m1/vcv/cv-erica.vcv`**, different from cv-music and cv-demo (compared by a script on this laptop) |
| module entry | `id, plugin, model, version, params[{id,value}], data?, pos[x,y], leftModuleId?, rightModuleId?` |
| cable entry | `id, outputModuleId, outputId, inputModuleId, inputId, color, inputPlugOrder, outputPlugOrder` |
| mtimes | `patch.json` and `settings.json` 12:57:12, `log.txt` 12:58:30, clock 13:03:17. **The autosave had not been written for 6 minutes while Rack was running** |

## 2. Findings

### 2.1 The autosave is the live patch, written from the UI loop (READ: Rack v2 source)

- `Scene::step()` saves `autosave/patch.json` and `settings.json` every `autosaveInterval` seconds
  ([src/app/Scene.cpp](https://github.com/VCVRack/Rack/blob/v2/src/app/Scene.cpp), lines 108 to 116).
  `Window::step()` calls `APP->scene->step()` on every frame **before** it checks whether the window is visible
  ([src/window/Window.cpp](https://github.com/VCVRack/Rack/blob/v2/src/window/Window.cpp), around line 496), so an
  occluded or minimised window should still autosave. INFERRED from that order; macOS may still throttle a hidden GL
  window's frame loop, which is §6 measurement 1.
- `patch.json` carries `path` only when the patch came from a file (`loadAction` sets it) and `unsaved: true` only
  when the history is not saved ([src/patch.cpp](https://github.com/VCVRack/Rack/blob/v2/src/patch.cpp)
  `Manager::toJson`, lines 470 to 490). On a start from the autosave Rack *"keeps path and save state as it was
  stored in patch.json"* (`Manager::launch`). The file on the M1 has no `path`, so this patch was put there without a
  file load (INFERRED: copied into `autosave/` and Rack started bare, which matches the brief's "loads autosave on a
  normal start"). **So the agent cannot rely on `path` to name the patch, and names it by fingerprint**: the sorted
  module ids and models plus the sorted cable endpoints, compared with each `rig/m1/vcv/*.vcv`. MEASURED that this
  fingerprint tells today's three patches apart and matches the autosave to cv-erica.
- Saving a `.vcv` archives the autosave folder (`Manager::save`: `saveAutosave` then `archiveDirectory`); loading one
  unpacks into it, or copies a legacy plain JSON file to `patch.json` (`Manager::load`, `isPatchLegacyV1`). Our
  generated patches are plain JSON, so they load through the legacy path. READ.
- Params in `patch.json` are the engine's values as of the last autosave, so a read is up to 15 s old. Port and param
  **names are not in the file**, only ids. READ, MEASURED in the file.

### 2.2 The crash dialog, and how to never see it (READ: Rack v2 source)

- The dialog is `logger::wasTruncated()`: at start Rack opens the old `log.txt` and asks whether it ends with the
  three bytes `END` (or the v1 `Destroying logger\n`); a clean exit writes `END` as the last thing
  ([src/logger.cpp](https://github.com/VCVRack/Rack/blob/v2/src/logger.cpp) `isTruncated`, `destroy`). A missing
  `log.txt` counts as clean. Then
  ([adapters/standalone.cpp](https://github.com/VCVRack/Rack/blob/v2/adapters/standalone.cpp) line 256):
  `if (logger::wasTruncated() && osdialog_message(..., "standalone.crashed"))` leaves a blank patch, else
  `APP->patch->launch(patchPath)`. The string is *"VCV Rack crashed during the last session, possibly due to a buggy
  module in your patch. Clear your patch and start over?"*
  ([translations/en.json](https://github.com/VCVRack/Rack/blob/v2/translations/en.json)). **Yes clears the patch,
  No keeps it.**
- The dialog is modal and comes **before** the patch loads and before `Running window`, so while it is up: no patch,
  no engine work from the patch, no autosave, and any in-patch plugin (cvOSCcv, an MCP or OSC module) is not
  running either. READ.
- **So the agent avoids it without touching Rack's settings**: before any launch, if `pgrep -x Rack` is empty and
  `log.txt` does not end in `END`, copy it to `~/.positron/rack-crash-<time>.log` (the evidence of the crash is kept)
  and append `END`. READ in the source, never tried; §6 measurement 2.
- There is no setting that turns the dialog off. `safeMode` is something else (no plugins, a throwaway autosave
  folder). READ (`settings.cpp`, `patch.cpp`).

### 2.3 Quitting, starting, loading (READ unless marked)

- `osascript 'quit app "VCV Rack 2 Free"'` quits cleanly (MEASURED by the session today, as the brief says). A clean
  quit goes through `Manager::~Manager`, which saves the autosave once more, then `logger::destroy` writes `END`.
  READ.
- A start loads the autosave in under a second (MEASURED today, the brief). Today's log puts the window at 0.97 s and
  plugin loading at 0.65 to 0.67 s after launch (MEASURED, log.txt).
- A path argument loads that file and sets `path` (so the next autosave names it). On macOS the bundle also takes a
  path from `glfwGetOpenedFilenames()`, read **once at startup** (`standalone.cpp` around line 245). So
  `open -a "VCV Rack 2 Free" x.vcv` sent to a Rack **already running** is probably ignored; INFERRED, §6
  measurement 4.
- Loading a patch **without** a restart exists only through the GUI: File, Open, or dropping a `.vcv` on the window
  (`Scene::onPathDrop` -> `loadPathDialog`, which can ask to confirm). Driving the GUI is rejected (§5). So in Rack
  Free a new patch means a restart, which costs about two to three seconds of silence (INFERRED from the timings
  above plus the quit wait).
- `-h/--headless` exists in Rack 2 (READ, plan-vcv-modules §4 and `standalone.cpp` getopt). Headless Rack never
  writes the autosave (`if (!settings::headless) saveAutosave()` in `~Manager`, and no Scene steps), has no window
  for the screen frames or for the person using the M1, and blocks on stdin. Wrong for this rig. READ.

### 2.4 What the M1 is doing right now (MEASURED read-only, INFERRED conclusion)

Every log line is flushed as it is written (`logger.cpp`, `fflush` per line, READ). Today's `log.txt` (Rack pid
56133, start 12:58:23) ends at 6.388 s with the library's network requests, and has **no** `Loading autosave`,
`Loading patch` or `Running window` line, which Rack logs on every normal start. The autosave was last written at
12:57:12, before this Rack started, and had not moved by 13:03. That is exactly the shape of the crash dialog
waiting for a click (INFERRED; the screen was not looked at, as instructed). A previous Rack that did not exit
cleanly between 12:57:12 and 12:58:23 would explain it. **While it waits, the dance harp and /remote/vcv/ get no
sound from Rack and cvOSCcv is not listening.** The fix is a person answering **No** on the M1, or, if Rack is
quit cleanly first, the `END` repair in §2.2.

### 2.5 Plugins that serve the patch (READ from their pages; none installed or tried)

| module | how | reads | writes | load a .vcv | install | risk |
| --- | --- | --- | --- | --- | --- | --- |
| **Neural Harmonics `MCP Server`** ([GitHub](https://github.com/Neural-Harmonics/vcv-rack-plugin)) | HTTP and MCP on **127.0.0.1:2600** | `GET /status`, `GET /modules`, `GET /modules/:id/params`, `GET /cables`, `GET /library` | `POST /modules/:id/params`, `POST /cables`, `POST /modules/add` | *"save or load .vcv files"* through MCP; no REST path documented | not in the VCV Library; v2.1.1 (2026-03-14) ships `mac-arm64.zip`, unzip into `plugins-mac-arm64/` | MIT, 37 stars, last push 2026-07-26. Its README: edits run on Rack's UI thread and *"if Rack is busy, hidden behind a modal ... MCP calls can time out"* |
| **Roomi Fields `OSC Controller`** ([Library](https://library.vcvrack.com/RoomiFields/OscController), [README](https://github.com/roomi-fields/vcv-osc/blob/main/README.md)) | OSC in UDP 7770, replies 7771, OSCQuery HTTP 7772 | `/state/dump`, `/state/watch`, `/param/get`, `/param/watch`, names accepted (`Fundamental/VCO`, param labels) | `/param/set`, `/cable/add`, `/cable/remove`, `/module/add`, `/module/remove`, module presets | not documented, presets only | in the VCV Library 2.1.2, so Rack Free installs it from the owner's account (INFERRED that the Library builds mac-arm64, as it does for every plugin) | GPL-3.0, 2 stars, created 2026-07-17. **Binds all interfaces with no auth** (README); cables use Rack's app layer, *"not part of the stable plugin ABI"* |
| Cardinal standalone ([OSC-REMOTE-CONTROL.md](https://github.com/DISTRHO/Cardinal/blob/main/docs/OSC-REMOTE-CONTROL.md)) | OSC on 2228 | `/hello` only; no module or cable listing (a TODO in its docs) | `/param h:module i:param f:value` | **yes**, `/load b:<patch blob>` | a different app, its own fixed plugin set | replaces Rack; EricaCopies and trowaSoft availability inside it not checked |
| trowaSoft cvOSCcv (installed) | OSC | CV only | CV only | no | in use | SIGBUS at about 1000 bundles a second (MEASURED today, the brief) |
| OSC'elot, stoermelder MIDI-CAT, RSBATech | OSC or MIDI to mapped params | mapped params only | mapped params | no | Library | a map per param, no patch view |
| [sandraschi/vcv-rack-mcp](https://github.com/sandraschi/vcv-rack-mcp) | an external MCP that writes patch JSON and talks OSC to an in-Rack module | | | | v0.1.0 2026-11-23 | a client, not a server in Rack; nothing the agent needs |

Rack Pro inside Live as a VST would expose params to AbletonOSC, but costs $149, puts Rack inside Live's set and
exposes only the params mapped to the plugin's host knobs. Not considered further.

## 3. The recommendation, with reasons

**Step 1: the file, no plugin.** The agent reads `autosave/patch.json` (and `log.txt`'s tail and two keys of
`settings.json`) on a 5 s poll of the mtime, and serves the summary.

- It works whatever the patch is, including the owner's own patches with modules nobody has heard of.
- It adds nothing to Rack. The one OSC module already in the patch crashed Rack under load; a second network module
  in the same process is a second chance of that, and it would have to be in every patch the agent ever loads.
- It still answers when Rack does not: closed, at the crash dialog, busy. Both plugins go silent exactly then.
- It tells the truth about its age: the mtime is in the reply, so a page can say "15 s ago" instead of pretending.
- The cost is the 15 s lag and no live param set. The patchbay needs the chain, which changes rarely, so the lag is
  acceptable for drawing; a knob on a page is the case that needs step 2.

**Step 2 (only if a page needs live params): the Neural Harmonics `MCP Server`**, read-only first. Chosen over Roomi
Fields because it binds 127.0.0.1 (Roomi binds every interface with no auth, on a machine on a LAN), and because HTTP
request and reply matches how the agent already asks things (OBS over WebSocket, AbletonOSC with retries) without a
second UDP receiver in Rack. Roomi Fields is the fallback because it is the one in the VCV Library (installs and
updates through Rack Free itself) and accepts names. Either one goes into `make-music.mjs` and `make-erica.mjs` as one
more module, and the agent prefers it when it answers and falls back to the file when it does not. A param set goes
through it at a capped rate (20 a second, INFERRED as safe, nothing measured, chosen far below the 1000 a second that
broke cvOSCcv).

**Rejected:** GUI automation (System Events clicks, drag and drop of a `.vcv`) for loading or for clicking away the
crash dialog: it needs Accessibility rights, moves the person's mouse on a machine somebody else uses, and fails
silently when a window is behind another. Headless Rack (§2.3). Cardinal as a replacement (it can load a patch over
OSC and set params, but cannot list modules or cables, and the Erica and trowaSoft modules this rig depends on are not
confirmed in it).

## 4. The agent's new messages

All replies follow the existing `reply(type, { re, ...body })` shape. Nothing here reads or sends `settings.json`'s
token.

| message | signed | does | reply |
| --- | --- | --- | --- |
| `rack.patch` `{ params?: bool }` | no | read `patch.json`, `log.txt` tail, two `settings.json` keys | `rack.patch { ok, state, file, path, unsaved, savedAt, ageSec, hash, modules, cables }` |
| `rack.restart` | yes, over `'restart'` | quit, wait, repair `END`, start with no argument (the autosave, so the live state survives) | `rack.state { ok, state, file, ms }` |
| `rack.load` `{ name }` | yes, over the name | as restart, then start with `rig/m1/vcv/<name>.vcv`; **only names of files beside the agent**, never a path a page sends (the rule `RACK_PATCH` already follows) | `rack.state { ok, state, file, ms }` |
| `rack.param` `{ set: [[module, param, value]] }` | no, as `live.param` | step 2 only, through the plugin, clamped to the param's range from the plugin, at most 20 a second | none |
| `board.alive` gains `rack: { state, file, hash, ageSec }` | | the page compares `hash` and asks `rack.patch` again only when it moved | |

- `state` is one of `closed` (no process), `dialog` (process up, the newest `log.txt` has no `Running window` line
  after 10 s; INFERRED rule, §6 measurement 2), `stale` (process up, `Running window` seen, autosave older than
  45 s, three intervals), `running`.
- `file` is the fingerprint match against `rig/m1/vcv/*.vcv` (cv-erica today), else `path`'s basename, else `null`
  (somebody's own patch).
- `modules`: `{ id, plugin, model, pos, left, right, params? }`; `cables`: `{ id, from: [module, port], to: [module,
  port], color }`. Today's patch is 19 and 41, about 4 KB of JSON without params (INFERRED from the sizes), well
  inside a relay message.
- Restart sequence, the one `update-rack.sh` already uses plus the repair: if `state` is `dialog`, refuse and say so
  (only a person may answer it, because a quit there is untested and Yes would clear the patch); else
  `osascript quit`, wait up to 20 s for `pgrep -x Rack` to go, refuse if it did not (never two at once); if `log.txt`
  does not end in `END`, keep a copy and append it; `open -n -a "VCV Rack 2 Free" [--args <file>]`; wait for
  `Running window` in the new log (20 s); reply. The tap, the screen and the CV playout already cope with Rack going
  away (`running.rack` turns false within 5 s).
- A port name table, `rig/m1/vcv/ports.mjs`, keyed `plugin/model`, gives the bay a label and a medium per jack:
  Fundamental from its enums (as make-music.mjs already reads them), EricaCopies from the 2026-12-01 probe, Core's
  Audio by hand. A module that is not in the table gets `in 3`, `out 0` and medium `value`. Step 2's plugin may fill
  names Rack has; for Erica it will not, because the plugin declares none.

## 5. What the page's bay draws

- **Inside `m1:rack`**, one node per module group: node id `m1:rack-<moduleId>` (one segment after the site, as the
  bay requires), kind `engine`, label the model's display name, `place` the Mac's room. A run of modules of the same
  model whose cables go to the same places collapses into one node `9 x Black WaveTable VCO`, which is the Erica
  patch's whole bottom row. cvOSCcv is drawn as the existing `m1:rack` entry point (the page's CV arrives there) and
  Core's Audio as the existing `audio-out`, so the links the pages already make still land.
- **One link per cable**, collapsed per node pair and medium, labelled with the port names. Medium by the jack table:
  an audio jack draws `audio`, a pitch, gate or CV jack draws `value`. Rack's cable colours are not media (the make
  scripts use a red, green, blue, purple habit, but a person's patch can be anything), so colour is not used.
- **Where the picture comes from**: the page, from the `rack.patch` reply, through `bay.addNode`, `addPort` and
  `bay.link`, so the wire format does not change. A site graph has no links today; putting the cables into `macGraph`
  is a `GRAPH_V` change for every reader and is left until a second page wants it.
- **What it says when it cannot**: `dialog` draws the one `m1:rack` node with *"Rack is waiting for a click on the
  Mac"*; `stale` and `closed` draw the last chain greyed with its age.
- The pages that would use it first: `/remote/vcv/` (https://positron.studio/remote/vcv/) and `/remote/dance/`
  (https://positron.studio/remote/dance/), both of which draw Rack by hand today.

## 6. What stays uncertain, and how to measure it on the M1

Each needs the owner's say so, because each restarts Rack or needs the screen, and somebody else is using that
machine.

1. **Does the autosave really tick every 15 s** with the window in front, behind another window, minimised, and with
   the screen locked? `stat -f %Sm` on `patch.json` every 5 s for two minutes in each case. Source says yes (§2.1);
   macOS throttling of a hidden GL window says maybe not.
2. **The dialog**: is `no "Running window" line` a sound test for it, and does appending `END` to `log.txt` after a
   kill really start Rack straight into the patch? One deliberate `kill -9` with the owner watching, the repair,
   a start, and a look at the screen.
3. **Quit while `unsaved` is true** (a patch started from a file, then one knob turned): does
   `quit app` still quit without a prompt? The brief's clean quit was on today's state.
4. **`open -a` on a running Rack** with a `.vcv`: ignored, loaded, or asked? The source suggests ignored.
5. **The plugin** (step 2): install the MCP Server zip, add it to a copy of cv-erica.vcv, then `GET /modules` and
   `GET /cables` timings, a ten minute soak with cvOSCcv receiving the dance page's rate, a param set at 1, 5 and 20
   a second, and whether it starts at all on Rack Free 2.6.6 (unsigned dylib from GitHub; Gatekeeper may want the
   quarantine flag cleared). If it crashes Rack once, Roomi Fields next, the same tests.
6. **The current dialog** (§2.4): confirming it means looking at the screen, which was not done.
7. **The size of the cost**: a restart's silence, from `rack.restart` to the tap's first non silent frame.

## 7. Steps

1. Read only: `rack.patch` and the `rack` field in `board.alive`, the jack table, the fingerprint. Tested with
   `node rig/board/ask.mjs`-style asks against the running agent, no Rack restart needed. Half a day.
2. The page: `/remote/vcv/` draws the chain from `rack.patch`; one `node demo/verify.mjs remote/vcv` and one shot.
3. `rack.restart` and `rack.load`, signed, after measurements 2 to 4. The owner present for the first run.
4. Only if a page needs a knob into Rack: the plugin trial (measurement 5), then `rack.param`.

## 8. Not in this plan

Editing a patch from a page (adding modules or cables), which both plugins could do and which turns the agent into a
remote patch editor on somebody's desk; clicking any dialog on the M1; anything about the Circuit or Live.
