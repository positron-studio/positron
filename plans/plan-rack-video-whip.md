# plan-rack-video-whip: VCV Rack's picture and sound from the studio Mac onto a page, through OBS and WHIP

Status (2026-12-04): plan only. Nothing on the M1 was touched, no ssh, no OBS, no Rack, no Cloudflare call, no
browser. Asked 2026-12-04: get the VCV Rack video (the Video Research Unit plugin, VRU) from the studio Mac onto a
positron page as real video with Rack's sound, through OBS and WHIP.

Tags: **MEASURED** (a number an earlier session measured, with the file it is written in), **READ** (code or a
document in this repo, path given), **COMPUTED** (arithmetic on the above), **GUESS** (general knowledge of OBS and
macOS, not checked in this repo and not checked on macOS 26.6.2).

## 0. The answer

Almost all of the chain exists and has carried OBS from this Mac to phones since 2026-10-22. What is missing is an
OBS scene that holds Rack's window (or VRU's Syphon Out) and Rack's sound, and a page that shows it next to Rack's
controls. The first proof needs no code: a `rack` scene in OBS, picked and started from
https://positron.studio/room/obs/ with the studio key. Then /remote/vcv/ gains a video panel that replaces its
4 fps JPEG frames and its tap sound while the owner has OBS live.

Two corrections to the brief, both READ:

- **It is not Cloudflare Stream.** OBS's WHIP goes to `positron-sfu` (Cloudflare Realtime SFU, `sfu.positron.studio`),
  and the page pulls the tracks from the SFU as WebRTC. No Stream input, no WHEP, no LL-HLS. So the bill is SFU
  egress in GB, not Stream minutes.
- **The tap does not reach OBS.** `audiotap` pipes Rack's PCM to the agent, which sends it over the relay to the page.
  OBS needs its own capture of Rack's sound.

## 1. What exists today, end to end

| piece | what it does | source | tag |
| --- | --- | --- | --- |
| VRU 2.5.0 in Rack 2 on the M1 | installed in `Rack2/plugins-mac-arm64`; demo patch `3 - Feedback Tunnel` ran at 28.4 fps; demos in `~/positron-studio/rig/m1/vcv/vru/` | BACKLOG.md, 2026-12-04 | MEASURED |
| VRU Display and Syphon Out | Display can go full screen; Syphon Out publishes the picture; the README says Syphon was not checked with OBS | research/video-research-unit-2026-12-03.md | READ (the README, not run) |
| OBS 32.2.2 on the M1, obs-websocket on 4455 | password read by the agent from `plugin_config/obs-websocket/config.json` | rig/m1/studio-agent.mjs `obsCall` | READ |
| the agent's `obs.start <room>` | opens OBS if closed; reads `GET https://sfu.positron.studio/room/<room>/live` for the room's WHIP URL; switches to profile `positron-whip`; writes `streamEncoder.json` `{ CBR, 3000 kbit/s, keyint 2 s, no B-frames, main }`; Output Advanced, encoder `com.apple.videotoolbox.videoencoder.ave.avc`; stream service `whip_custom` with `server: <whip>?site=m1`, bearer empty; `StartStream`; live when `outputActive` | studio-agent.mjs lines 201 to 243 | READ |
| `obs.stop` | `StopStream`, puts the owner's profile back | studio-agent.mjs `obsStop` | READ |
| `obs.scenes`, `obs.scene <name>` | read the owner's scene collection; switch the program scene (signed over the name) | studio-agent.mjs | READ |
| signing | `sig = HMAC-SHA256(studio key, type\nt\nwhat)`, `t` within 30 s; `obs.start` signed over the room, `obs.stop` over `stop`; key in `~/.positron/studio-key` on the Mac and localStorage in the owner's browser (`demo/shell/studio-key.mjs`, `?key=` once) | studio-agent.mjs `signedOk`, HANDOFF.md | READ |
| one room at a time | a start into another room stops the first ("Start moves it here") | studio-agent.mjs `obsStart`, video-room.mjs `m1Show` | READ |
| empty-room stop | every 15 s while live, the agent reads the relay's `GET /room/<room>/stats`; 0 sockets for 60 s stops OBS (`nobody was in the room for a minute`); a stream the agent did not start is never touched | studio-agent.mjs lines 270 to 284, lessons/rig-m1.md#obs-cleanup | READ; MEASURED 2026-10-23: stopped 95 s after a start into an empty room |
| the WHIP route | `POST /whip/<room>/<key>`, key = `HMAC(SFU_PROOF_KEY, "whip\n" + room)` cut to 24; one audio and one video `m=` line published as `live-<tag>-sound` and `live-<tag>-video`; `Live` Durable Object per room; `DELETE` on the Location ends it; a sender gone without DELETE is dropped 15 s after the last check | workers/sfu/worker.mjs, lessons/workers-sfu.md | READ |
| the player | every tab in a video room reads `/room/<room>/live` every 5 s and pulls the tracks with `createSfu().live(pub)`; plays muted and asks for a tap when the browser refuses sound | demo/room/video-room.mjs `readLive`, demo/room/sfu.mjs `live()`, lessons/kit-participant.md#live-input | READ |
| pages that start OBS today | /room/obs/, /room/replay/, /room/stage/: Start OBS, the scene picker, the WHIP URL with Copy | demo/room/video-room.mjs, demo/shell/concept-list.mjs | READ |
| OBS's scenes on the M1 | `Scene`, `positron-src`, `positron-lag` (the last holds demo/room/stage/clock.html, the barcode the lag readout reads) | lessons/kit-participant.md#obs-scene | MEASURED 2026-10-23 |
| /remote/vcv/ | four CVs into Rack, Rack's sound back through `audiotap Rack`, Rack's window as JPEG frames (`screen-rack.mjs`: 4 fps, 960 px wide, quality 25 to 70, at most 1 MB/s base64), all in relay room `m1-1` | demo/remote/vcv/index.html, rig/m1/screen-rack.mjs | READ; one 960 x 602 frame of 116 KB MEASURED 2026-12-04 (BACKLOG) |

## 2. The chain, proposed

```
Rack + VRU patch (CV from the page drives it)
  -> VRU Display window  (or VRU Syphon Out)
  -> OBS scene `rack`: macOS Screen Capture, window mode, Rack's window   (or Syphon Client source)
                       + macOS Audio Capture, application mode, Rack       (Rack's sound)
  -> profile `positron-whip`: Apple VT H.264 hardware, CBR 3000 kbit/s, keyframe 2 s, main, no B-frames;
     Opus audio (OBS's WHIP output); 1280x720 at 30 fps
  -> WHIP POST https://sfu.positron.studio/whip/<room>/<key>?site=m1
  -> Cloudflare Realtime SFU, room <room>
  -> the page pulls `live-*-video` and `live-*-sound` as WebRTC, through TURN when it must
```

### 2.1 Picture: window capture first, Syphon second

- **Window capture of Rack (or of the VRU Display window).** OBS 30 and later on macOS has the "macOS Screen
  Capture" source (ScreenCaptureKit) with display, window and application modes (GUESS). The Screen Recording grant
  for OBS is listed as needed and the `positron-src` scene already captures something on this Mac (READ
  plan-m1-rig.md line 45; MEASURED scene list), so the grant is probably there (GUESS). A window capture keeps
  working when the window is behind another one but not when it is minimised (GUESS). It includes Rack's own
  chrome unless VRU's Display window is the one captured, or the source is cropped.
- **Never display capture.** The laptop is somebody's desk; a whole-screen capture would send notifications,
  dialogs and other apps to every viewer. `screen-rack.mjs` already holds the same rule ("Never the whole screen,
  only Rack's window", READ). This also rules out "Display full screen" as the source unless it is captured as a
  window: VRU full screen on the laptop's only display would take the owner's screen away while it streams (GUESS
  about how VRU's full screen behaves; not read).
- **Syphon Out into OBS's Syphon Client source.** OBS has shipped a "Syphon Client" source on macOS for years
  (`mac-syphon`), and it is GUESS, not verified, that it is still built into OBS 32.2.2 on Apple silicon and works on
  macOS 26.6.2. VRU's README says Syphon was not checked with OBS (READ). If it works it is the better picture: the
  VRU frame at its own resolution, no window chrome, no dependence on the window being on screen. Settle at the Mac
  (§8).

### 2.2 Sound

- OBS 30 and later has a "macOS Audio Capture" source with an application mode, and the Screen Capture source can
  carry the captured app's audio, both on macOS 13 or later (GUESS). The scene takes Rack's process audio there.
- The tap and OBS's capture would both read Rack at once. Two process taps of one app at the same time are GUESS to
  coexist; settle at the Mac.
- While the WHIP stream is live, the page plays the WHIP sound and stops asking for the tap (`audio.stop`): two copies
  of the same sound arriving 200 ms or more apart would comb, and the WebRTC sound is in sync with the picture where
  the tap is not (INFERRED).
- A closed lid gave the tap 0 bytes (MEASURED 2026-11-30, plan-m1-rig.md line 75) because the tap is clocked by the
  default output. Whether ScreenCaptureKit audio stops the same way is unknown: the lid stays open (GUESS that it
  matters).

### 2.3 Encoder

The agent already sets what WebRTC needs (READ): hardware H.264, CBR 3000, keyframe every 2 s, no B-frames. It does
**not** set the canvas or output resolution or the frame rate (READ: it writes only `streamEncoder.json`,
`Output.Mode` and `AdvOut.Encoder`), so those are whatever the `positron-whip` profile holds; the stage played
1280x720 (MEASURED 2026-10-22). VRU ran at 28.4 fps (MEASURED), so 30 fps output is enough. VRU feedback patterns are
noise-like and may smear at 3 Mbit/s (GUESS); raising the bitrate is one number in `streamEncoder.json` and doubles
the egress cost with it (§6).

## 3. Which page: /remote/vcv/ gains a video panel (recommended)

| option | for | against |
| --- | --- | --- |
| **/remote/vcv/ gains a video panel** (recommended) | the page already plays Rack: its four CVs drive the VRU patch, so the visitor moves a slider and sees the picture move. The JPEG frames (4 fps, 960 px) are the stand-in for exactly this picture, and the card already promises "its window come back" (READ concept-list.mjs). One page, one Rack, one agent | the page lives in relay room `m1-1`, where the agent itself holds a socket, so the empty-room stop would never fire there (§5); needs an SFU client on a page that has none |
| a new concept page, e.g. /remote/vru/ | a clean page about the picture | duplicates the CV controls, or shows a picture nobody can play; two pages fight over one Rack and one OBS |
| /room/obs/ only | works today with no code | a video room, not Rack: no CV, the visitor watches and cannot play |

/room/obs/ is the proof (§7 step 1), /remote/vcv/ is the home.

### 3.1 What the panel does

- A room of its own for the WHIP input, **not `m1-1`**. Recommended: a fresh random room code per Start, chosen by the
  page and sent in the signed `obs.start`. Every /remote/vcv/ tab learns it from the agent's heartbeat
  (`board.alive` carries `obs: { state, room }`, READ studio-agent.mjs line 326), so nobody types it.
- While the agent says `obs.state: live` with a room, each tab: holds one relay socket in that room (presence, so the
  empty-room stop counts it), reads `GET /room/<room>/live` every 5 s and pulls the tracks with
  `createSfu({ ... }).live(pub)` as video-room.mjs does, shows the picture in the existing video panel in place of the
  JPEG frames, plays the WHIP sound and stops the tap and the screen frames.
- With the studio key, a **Start video** / **Stop video** control: `obs.scene rack` then `obs.start <room>`, both
  signed, both verbs exist today. Without the key the panel shows the live picture when the owner has started it,
  and the JPEG frames otherwise.
- Patchbay: `m1:encoder` `video-out` and `audio-out` (transport `whip`, `sfu`) into the tab's screen and speaker
  through the `cf-sfu:<room>` box, as /room/stage/ draws it (READ lessons/kit-participant.md#live-input). The
  catalogue already has `encoder` (READ plan-room-obs.md §5).
- The page's `what`, card `say` and readout keys change in the same commit (CLAUDE.md), and the readout gains
  `lag` from the barcode if the `rack` scene carries the clock strip (§4).

## 4. Latency, with sources

| path | figure | source | tag |
| --- | --- | --- | --- |
| OBS on the M1 to SFU to a browser, frame age on the glass | **211 to 233 ms median**, same LAN, both in TLL, through the edge clock | lessons/kit-participant.md#stage-lag, 2026-10-23 | MEASURED |
| press Start to a 1280x720 picture | 8.0 s (OBS live 6 s after the ask) | lessons/kit-participant.md#start-m1 | MEASURED |
| a late joiner's first picture | 3.7 to 7.2 s with a 2 s keyframe; 12.2 s with OBS's default | lessons/kit-participant.md#live-input | MEASURED |
| Stop to an empty stage | 3 s (Start m1 path), 4.5 s (ssh path) | same | MEASURED |
| OBS WebRTC connect | 285 ms | lessons/workers-sfu.md | MEASURED |
| WHEP glass to glass (Stream, burned pixels, a different sender) | p50 67.0, p95 76.9 ms | plans/plan-stage-live.md line 62 | MEASURED, not comparable to OBS |
| LL-HLS from Cloudflare | 2 to 8 s per viewer; 3.49 s in one ladder run | plans/plan-routing-time.md line 105, PROGRESS.md line 4851 | MEASURED |
| Rack and VRU render, plus window capture | one to three frames at 30 fps, 33 to 100 ms | none | GUESS |
| the JPEG frames today | 4 fps; latency never measured | rig/m1/screen-rack.mjs | READ |

Expectation (INFERRED): a slider moved on the page shows on the picture after the CV path one way plus about 250 to
330 ms. LL-HLS (seconds) is unfit for playing Rack; the SFU path is the only one that is.

## 5. Start, stop, and the empty room

- **Who starts:** only a browser holding the studio key (signed `obs.scene`, `obs.start`). A visitor cannot make the
  Mac stream or the account spend (READ signedOk).
- **Stop:** Stop video sends signed `obs.stop`. A tab that closes without it is covered by the empty-room stop: the
  agent reads `/room/<room>/stats`, and 0 sockets for 60 s stops OBS (MEASURED 95 s end to end).
- **Why not `m1-1` as the WHIP room:** the agent holds a socket in `m1-1` (READ `ROOM = arg('room', MAC_ROOM)`), and
  the empty-room stop counts every socket (READ, OBS itself holds none), so `m1-1` would never read 0 and the stream
  would run for as long as the Mac is up. That is the 2026-10-23 failure again. A room of its own, held only by
  viewers, keeps the existing stop working with no agent change.
- **The hole that stays:** one forgotten background tab keeps the room at 1 socket and the stream alive (INFERRED
  from the code). Cheap at one viewer (§6), but not zero. An optional later guard: the agent stops after N hours
  live regardless (new, not proposed for the first steps).
- **Anyone can stream into a known room:** `GET /room/<room>/live` is public and hands out the WHIP URL (READ
  worker.mjs line 106); `?site=m1` is whatever the sender writes. A random room code per Start, learned from the
  agent's heartbeat in the tokenless `m1-1`, is as exposed as any video room link, which is this project's existing
  rule (READ plan-room-obs.md §4). A fixed name like `vcv-1` would be worse: a stranger's OBS would show on the vcv
  page. Hence the random code.
- **Contention:** one room at a time (READ). Start video while OBS is live into a video room moves it, and the video
  room's stage goes dark. The panel says where OBS is streaming, as video-room.mjs does.

## 6. Cost

- **Realtime SFU, not Stream.** $0.05 per GB of egress, the first 1,000 GB a month free per account (shared with TURN
  and every other room), ingress free (READ plans/plan-video-room.md lines 174, 194).
- One viewer at 3000 kbit/s video plus Opus (about 3.1 Mbit/s) is **about 1.4 GB an hour** (COMPUTED). The free
  allowance covers about 700 viewer-hours a month; past it, about **$0.07 per viewer-hour** (COMPUTED). 10 viewers for
  an hour is about 14 GB, as plan-room-obs.md §9 computed (13.5 GB at 3 Mbit/s).
- OBS streaming into a room with no viewer costs no egress (READ: ingress free), only the Mac's encoder and the
  empty-room minute.
- For comparison only: Stream bills $1 per 1,000 minutes delivered, WebRTC included since 2026-10-15, about $0.06 per
  viewer-hour (READ plans/plan-cam-llhls.md line 59). Not used here.
- Raising the bitrate to 6000 for VRU's noise doubles the GB (COMPUTED).

## 7. The first three small steps

1. **The proof, no code (at the Mac, the owner or a session asked first).** In the owner's scene collection add scene
   `rack`: macOS Screen Capture, window mode, the Rack window (or VRU Display's own window), cropped to the picture;
   macOS Audio Capture, application Rack; optionally the clock.html browser source as a strip so the lag readout
   works. Then open https://positron.studio/room/obs/ with the key, New room, Join, pick scene `rack`, Start OBS, and
   watch it on a phone. Record: picture, sound, the `lag` cell, OBS's CPU and dropped frames, VRU's fps with OBS
   encoding.
2. **The Syphon trial (at the Mac).** Put VRU Syphon Out in the patch; in OBS look for the Syphon Client source.
   Record: whether it exists in OBS 32.2.2 on macOS 26.6.2, whether frames arrive, their size and rate, and whether
   Rack's window can then be hidden. Pick window or Syphon for the `rack` scene on that result.
3. **The panel on /remote/vcv/.** As §3.1: a random room per Start, presence socket, `/live` poll, SFU pull, Start
   video / Stop video signed with the existing verbs, tap and JPEG frames stopped while live, patchbay links, `what`
   and card updated. No agent change. Verify economically: `node demo/check-html.mjs demo/remote/vcv/index.html`,
   then one `node demo/verify.mjs remote/vcv` against the assert count it reads today, then the owner presses Start
   video from a phone. Deploy and hand over https://positron.studio/remote/vcv/.

Later, only if wanted: `obs.start` taking an optional scene (one signed command instead of two); a cap on hours
live.

## 8. What can only be settled at the Mac

- Whether OBS 32.2.2 on macOS 26.6.2 has a working Syphon Client source, and whether VRU's Syphon Out feeds it.
- Whether OBS's Screen Recording grant is in place and covers window capture of Rack (the `positron-src` scene
  suggests a grant; what it captures was not read).
- What VRU's Display full screen does to the laptop's one display, and whether its window can be captured on its own.
- Whether ScreenCaptureKit application audio and `audiotap` can read Rack at once, and whether a closed lid silences
  OBS's capture as it silences the tap.
- VRU's frame rate with OBS capturing and encoding beside it, on 16 GB shared with Live, the Visualia pool and
  Ollama (plan-m1-rig.md: no measurement of contention exists).
- The `positron-whip` profile's canvas and output size and frame rate (the agent does not set them).
- Whether 3000 kbit/s H.264 holds VRU's feedback textures or smears them.
- Whether Rack is up and not waiting on a dialog: on 2026-12-04 it was restarted cleanly into the Feedback Tunnel
  patch (BACKLOG), but two days earlier it sat 46 hours at a startup dialog. No Rack restart without asking.
- The network: a tunnel that drops UDP passes the WHIP handshake and loses the media (CLAUDE.md). The M1's route is
  not known from here.
