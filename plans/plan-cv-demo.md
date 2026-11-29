# plan-cv-demo: the smallest CV streaming demo here, with VCV Rack on the M1 as the far end

Asked 2026-11-29: *"read plans on cv streaming (perhaps also on ../v2in), need some sort of demo here (m1 VCV?)"*.
Nothing was installed, built, run or connected for this plan. Marks: **READ** (file:line or URL, opened 2026-11-29),
**MEASURED** (only where a cited file says it was measured), **INFERRED** (reasoned here, not tried).

## 0. The short answer

Build **https://positron.studio/remote/vcv/**: a page that sends two CVs (a pitch ramp and a 2 Hz gate, plus two
sliders) as batched `value` events over the positron relay into room `m1-1`, where the studio agent on the M1 hands
them to **trowaSoft cvOSCcv** in VCV Rack 2 Free over OSC on localhost. A small Rack patch turns them into a VCO
through a VCA; the agent's existing Core Audio tap sends Rack's sound back, and cvOSCcv sends the CVs back as OSC so
the page can time the round trip. A person moves a slider and hears the pitch move from a Mac in another building,
and reads `cv round trip` and `edge to sound` in ms. It reuses what `/remote/live/` already does for Ableton Live, so
the new code is one agent handler, one tap argument and one page (INFERRED).

## 1. What was decided and what was measured

| claim | mark | where |
| --- | --- | --- |
| Send **control data, not audio**: floats at about 1 kHz per channel, timestamped on a shared clock, played out after a fixed delay; CV as audio is the fallback for audio rate | READ | `research/cv-over-network-2026-11.md:12-19` |
| A CV channel is a `value` link in the bay; `value` is light and rides `relay`, `datachannel` or `websocket` | READ | `research/cv-over-network-2026-11.md:132-134`, `demo/shell/bay.mjs:19` (`MEDIA`), `demo/shell/bay.mjs:103` (`LIGHT_VIA`) |
| There is no `cv` medium; `MEDIA` is `midi, audio, clock, value, video, program, file, state` | READ | `demo/shell/bay.mjs:19` |
| Wire format settled: **batches of 10 samples, plain UDP, WebSocket fallback** | READ | `plans/plan-cv-app.md:12-13` |
| UDP batch 10 p99: 30.9 / 42.8 / 61.5 ms on the 17, 25 and 35 ms emulated lines; data channel 31.6 / 43.0 / 437.3; WebSocket 55.5 / 121.1 / 322.3 | MEASURED (netem in OrbStack, one Mac, emulated lines) | `plans/plan-cv-app.md:20-26`, v2in `plans/plan-cv-relay-test.md:298-433` |
| Batching 10 costs 4.5 ms on average, up to 9 ms, and is what makes the data channel usable (SCTP queues at 1,000 messages a second) | MEASURED | `plans/plan-cv-app.md:29-33`, BACKLOG.md:43 |
| A 2 s cut costs UDP 2.2 s; the data channel 4 to 10 s to recover | MEASURED | `plans/plan-cv-app.md:28-31` |
| Frame format: `DATA` type 1, `BATCH` type 7 (16 byte head, k, per sample an i32 clock offset in µs and n float32), 380 bytes at k 10 and 8 channels; max 8 channels | READ | `plans/plan-cv-app.md:50-51`, v2in `web/cvtest/frame.mjs` (`MAXCH`), v2in `plans/plan-play-my-synth.md:63` |
| Option 0 (OSC straight into the v2in relay) built and run 2026-11-16 on the M2 | READ | `plans/plan-cv-app.md:86-113`, BACKLOG.md:40 |
| Gate spread: our frames with a 60 ms playout **1.3 ms**; OSC straight in with playout 10.6 ms and 62 chatters in 12 s | MEASURED (relay in process, 20 ms delay, 0 to 30 ms jitter, emulated) | `plans/plan-cv-app.md:100-113` |
| "Option 0 is for rehearsing on a good line; anything that stamps at the source is what a jittery line needs" | READ | `plans/plan-cv-app.md:112-113` |
| Positron one-way data numbers: 1.0 ms p50 direct data channel, 16.2 ms Cloudflare SFU, 34.5 ms Durable Object relay | MEASURED (quoted) | `research/cv-over-network-2026-11.md:108-112` |
| Positron relay caps: 1000 msg/s, 2000 burst, 128 sockets, 8 MiB/s | READ | `workers/relay/src/index.js` via positron-streaming skill; `research/cv-over-network-2026-11.md:135-137` |
| Laptop to Pi on one LAN: direct 4 ms round trip against 72 by relay; relay legs about 18 ms each way | MEASURED | positron-streaming skill, "Measured numbers" (HANDOFF sessions 56 to 76) |
| Shared clock: 0.69 ms on one Mac, 2.7 ms Mac to Pi | MEASURED | `research/cv-over-network-2026-11.md:138-139` (`plans/plan-jam.md`) |
| VCV Rack on the M1 as a stand-in synth room, the receiver sending OSC to **trowaSoft cvOSCcv** | READ (a plan line, not tried) | v2in `plans/plan-play-my-synth.md:182-183` |
| Tests go through a server: the M1 is reachable over the internet only, not the M2's LAN; the M2 has ThreatLocker (no VCV Rack, no local builds) | READ | v2in `plans/plan-play-my-synth.md:21-31`, BACKLOG.md:40 |
| First DAC picked: **Expert Sleepers NTX-8CV**, 8 DC coupled outputs as USB audio, ±10 V, €172.25 without VAT. **Not bought.** FH-2 the MIDI alternative; LTC2668 build second | READ | v2in `plans/plan-play-my-synth.md:14-19, 70-101, 189-190` |
| NTX-8CV: software ±1.0 is ±10 V, "the VCV Rack convention" | READ | v2in `plans/plan-play-my-synth.md:73-74` |
| MCP4728 (4 x 12 bit, I2C, $7.50) named as a DAC option, about 3 cents a step; **not bought** | READ | `research/cv-over-network-2026-11.md:91, 98`, `plans/plan-cv-app.md:164-165` |
| MCP4725 (1 ch, €10.50) and MCP4822 named for the Pico; not bought; "no CV instrument on the desk" | READ | `research/pico-synths-and-cv-2026-10-04.md:229, 352`, `plans/plan-pico.md:576-578, 670`, HANDOFF.md:1861 |
| First known CV target: the owner's Formanta Polivoks, one CV into the filter pedal input, readings not taken | READ | v2in `plans/plan-play-my-synth.md:133-159` |
| VCV ships no ARM64 Linux build (SDK lin-arm64 404); Mac arm64 SDK 200 | MEASURED (HTTP HEAD, 2026-09-22) | `plans/plan-vcv-modules.md:32, 478, 867` |
| VCV Rack Free is GPLv3; Component Library graphics CC BY-NC 4.0 | READ | `plans/plan-vcv-modules.md:143-153` |
| The M1 has Max 8.5.3, node 24, ffmpeg, cargo (survey 2026-09-12) | MEASURED (read off the machine then) | `plans/plan-rack.md:109-117` |
| VCV Rack on the M1: **nobody has recorded whether it is installed** | INFERRED from absence (grep of plans, research, rig, HANDOFF) | |

`plans/plan-two-more-modules.md` and `plans/plan-sampler-pi-pico.md` say nothing about streaming CV over a network;
their VCV lines are about porting Mutable modules (READ, `plan-two-more-modules.md:133, 791-820`).

## 2. What runs today and what is only planned

**Built and runs (READ):**
- **The positron relay** at `wss://ws.positron.studio`, the `value` medium and `LIGHT_VIA`.
- **The studio agent on the M1**: site `m1`, room `m1-1`, `rig/m1/studio-agent.mjs` as a LaunchAgent; notes and CCs
  into IAC (`midisend`, `case 'cc'` at `rig/m1/studio-agent.mjs:265`), a Core Audio process tap of one named process
  (`spawn(TAP, ['Live'])`, `rig/m1/studio-agent.mjs:77`) sent back as 20 ms PCM frames only while a page asks, a
  direct data channel path (`createMainDirect`), OSC on UDP 11001 for AbletonOSC (`rig/m1/studio-agent.mjs:119-154`),
  and `app.open` for `live` and `obs` signed with the studio key (`APPS`, line 31). HANDOFF.md:482.
- **https://positron.studio/remote/live/**: keys here play Live on the M1, sound back over the relay or direct, with
  `key to sound` and `round trip` readouts (`demo/remote/live/index.html:42`). This is the page the CV demo copies.
- **In v2in, not deployed, not pushed** (`plans/plan-cv-app.md:88`): `server/cvrelay/relay.mjs` (WebSocket, WebRTC,
  UDP, `--osc`), `tools/cvtest/` senders and receivers, the netem rig, `/cvtest/ear` and `/cvtest/line` pages. It runs
  on a laptop only (v2in `plans/plan-play-my-synth.md:30-31`).

**Not built (READ):** no CV page in positron, no `cv` handler in the studio agent, nothing in `demo/`, `rig/` or
`workers/` mentions CV, VCV, Rack modules or a DAC (grep 2026-11-29; the only `cv` hit is a canvas variable in
`rig/obs-pro/source.html:24`). No DAC bought. The Tauri app of `plan-cv-app.md` is not started. The v2in relay is not on
the v2in server (needs Tarmo's team). No run between two real machines, no real line from Ukraine
(`plans/plan-cv-app.md:173`, v2in `plans/plan-cv-relay-test.md:211`).

## 3. The smallest demo

### What carries CV into and out of Rack

| module | what | licence | Rack 2 Free | mark |
| --- | --- | --- | --- | --- |
| **trowaSoft cvOSCcv** (plugin 2.0.9, 2025-03-16) | 8 OSC in to CV and 8 CV to OSC per module, default address `/ch/<n>`, floats, polyphonic up to 16, separate in and out UDP ports; sends at a **Send Frequency, default 100 Hz**, with a change threshold default 0.05 V, both set in the context menu | BSD-3-Clause, free in the VCV Library | yes | READ, [library](https://library.vcvrack.com/trowaSoft/cvOSCcv), [GitHub](https://github.com/j4s0n-c/trowaSoft-VCV) |
| OSC'elot (TheModularMind, 2.0.0) | maps OSC to any module's parameters; its expander gives a CV and a trigger per controller | GPL-3.0, free | yes | READ, [library](https://library.vcvrack.com/OSCelot) |
| VCV Core MIDI-CC to CV, MIDI to CV, CV to MIDI | MIDI in and out; 7 bit CCs, 14 bit pitch bend | part of Rack Free | yes | INFERRED from Rack Free's Core set (not re-read today) |
| VCV Core Audio | any Core Audio device's channels as CV at the audio rate | part of Rack Free | yes | INFERRED |
| a WebSocket module | none found in the VCV Library by one search | | | READ (search, 2026-11-29) |

cvOSCcv is the one: it takes floats both ways, needs no MIDI, and its CV to OSC half gives the echo for timing. Its
100 Hz default and 0.05 V threshold must be raised and lowered for a 1 kHz test, or it will staircase and hide small
moves (INFERRED from the README's defaults). How fast it really reads incoming OSC into CV inside Rack's engine is
not documented (INFERRED: per engine block, so a few ms).

### Option A (recommended): positron relay, studio agent, cvOSCcv

```
page (positron.studio/remote/vcv/)                relay room m1-1              M1, studio agent                 VCV Rack 2 Free
 ramp, 2 Hz gate, 2 sliders ── value events ──► wss://ws.positron.studio ──► playout 60 ms ─ OSC /ch/1..4 ─► cvOSCcv ─► VCO, VCA ─► Audio out
 at 1 kHz, 10 per event      ◄── value echo ─────────────────────────────── stamp ◄─ OSC /ch/1..2 ──── cvOSCcv CV to OSC ◄┘
 speaker                     ◄── PCM 20 ms ─────────────────────────────── audiotap "Rack" ◄─────────────── Rack's sound
```

- **The page** (a concept page, `demo/remote/vcv/`, the `/remote/live/` layout): a `cv` node with four `value-out`
  ports (two sliders, a ramp, a 2 Hz gate), linked to `m1:rack:value-in`; Start sound; readouts `cv round trip`,
  `edge to sound`, `late`, `path`. Each event carries `{ cv: [[t_us, v1..v4] x 10], seq }`, so 100 relay messages a
  second, a tenth of the relay's 1000 msg/s cap (INFERRED from the batch 10 rule, `plans/plan-cv-app.md:12-13`).
  Sending only while a slider moves or the test signal runs keeps an idle page at zero messages.
- **The relay**: the existing one, unchanged. `?path=direct` gives the data channel the Live page already offers.
- **The agent** (`rig/m1/studio-agent.mjs`): `APPS.rack = { proc: 'Rack', open: 'VCV Rack 2 Free' }`, the tap target
  taken from the request (`audio.start` with `source: 'rack'`) instead of the fixed `'Live'`, a `case 'cv'` that puts
  samples into a fixed delay playout (the `/cvtest/ear` logic) and sends `/ch/<n> f` to `127.0.0.1:<in port>`, and a
  UDP listener on cvOSCcv's out port that sends `cv.echo { seq, t }` back. `macGraph` gains a `rack` node. About 80
  lines (INFERRED).
- **What a person sees and hears**: the patchbay drawing page to `m1:rack`, a slider that moves the VCO's pitch on a
  Mac in another building, the 2 Hz gate as a pulse, and the two numbers.
- **Measuring latency**: (1) `cv round trip` on the page clock alone: page time of a gate edge out against the page
  time its echo returns through cvOSCcv's CV to OSC; it includes both relay legs, the playout, Rack's engine and
  cvOSCcv's send rate (at 1 kHz Send Frequency, up to 1 ms). (2) `edge to sound`: the gate edge against the onset in
  the returned PCM, as `/remote/live/`'s `key to sound` does, so the page needs no shared clock. (3) one-way, later,
  from the shared clock the bay already has (2.7 ms agreement, `research/cv-over-network-2026-11.md:138`).
  Expected (INFERRED from the numbers in §1): cv round trip about 70 to 90 ms by relay plus the 60 ms playout; about
  60 to 70 ms direct.
- **Trade-offs**: needs no new server and no v2in; the page opens on any phone. It does NOT test the Play My Synth
  wire (UDP, the binary BATCH frame, the playout of `cv-core`): the relay is WebSocket over TCP, which the netem runs
  showed is the weak transport on a lossy line (`plans/plan-cv-app.md:32`). The `?path=direct` data channel is closer.

### Option B: CV as audio into Rack's Audio module

The page sends CV as a heavy `audio` link (PCM, 48 kHz) the agent plays into a virtual device (BlackHole, which the
hardware skill says the M1 has: *"means BlackHole today"*, READ), and Rack's Audio module reads it as CV.
- Pro: audio-rate CV, FM works, and it is exactly how an NTX-8CV or ES-8 is fed (value = volts / 10, v2in
  `plans/plan-play-my-synth.md:82-83`).
- Con: about 1.5 Mbit/s a channel on a relay built for small messages; a dropout is a step in pitch
  (`research/cv-over-network-2026-11.md:96`); needs a player in the agent (ffmpeg's audiotoolbox output, INFERRED) and
  the Audio module pointed at BlackHole by hand; the research calls it the fallback, not the plan.

### Option C: the zero-code baseline, MIDI CC into VCV Core

The agent already turns `{ type: 'cc' }` into IAC (`rig/m1/studio-agent.mjs:265`). A Rack patch with Core MIDI-CC to
CV on IAC Bus 1 plays today with no agent change; `/remote/live/`'s CC knobs already send CCs.
- Pro: nothing to write, only Rack and a patch.
- Con: 7 bits, about 94 cents a step at 1 V/oct (`research/cv-over-network-2026-11.md:66-68`): the "crude" case the
  project is answering. Live listens on IAC too (track input All Ins, HANDOFF.md:484), so Live must be closed or
  routed off. No echo, so only `edge to sound` can be timed.

### Option D, later: the v2in frame end to end

`tools/cvtest/send.mjs` or the line page here, through `server/cvrelay/relay.mjs` on a reachable host, a receiver on
the M1 sending OSC to cvOSCcv. It is the real Play My Synth wire, but the v2in relay is on no server yet and the M1
takes no inbound connections (v2in `plans/plan-play-my-synth.md:29-31`). It becomes cheap once step 4 of that plan
(the relay on v2in) is done.

### Recommendation

**Option A, with Option C run first as the 7 bit comparison.** A is the smallest thing that streams real float CV
from a browser to a modular-shaped engine and back, it reuses a page and an agent that already work across buildings,
and its two readouts can be checked by anyone in five seconds. C costs nothing and gives the "too crude" baseline to
hear beside it. D follows when the v2in relay has a home; B only when a piece needs audio rate.

Steps (INFERRED costs):
1. Agent: `rack` app, the tap target parameter, `case 'cv'` with the playout, the echo listener; a node test with a
   stand-in OSC listener playing cvOSCcv. Half a day, all on this laptop.
2. Page `demo/remote/vcv/` from `/remote/live/`, the card in `CONCEPTS`, a `fake-board`-style stand-in so
   `verify.mjs remote/vcv` grades it without the M1. Half a day.
3. On the M1: install Rack, cvOSCcv, load the patch (saved in `rig/m1/vcv/cv-demo.vcv`), push the agent. The owner.
4. Measure: 60 s of the ramp and gate by relay and direct, the two readouts, and Option C beside it.

## 4. What the M1 needs, and who

| item | needs the owner? | mark |
| --- | --- | --- |
| VCV Rack 2 Free, macOS arm64 build from vcvrack.com | yes: a download and first launch at the Mac (Gatekeeper, a GUI session) | INFERRED |
| A VCV account login inside Rack, to install Library plugins | yes: a login | INFERRED (Rack installs Library plugins only when logged in) |
| trowaSoft plugin (cvOSCcv) from the Library | yes, after the login; free | READ (free, BSD-3) |
| Local network permission for Rack (macOS asks on first UDP) | yes, a click; localhost may not ask | INFERRED |
| The patch (cvOSCcv, VCO, VCA, Audio to the Mac's speakers) | written here, loaded there | INFERRED |
| The agent update | `rig/m1/push-studio.sh` uses `ssh mbp`, which is LAN only; from elsewhere the owner pulls it at the Mac | READ (`rig/m1/push-studio.sh:5-14`, v2in `plans/plan-play-my-synth.md:29`) |
| Core Audio tap of `Rack` | the grant is keyed to audiotap's path and hash, not to the target, so probably no new prompt; if a prompt comes, a click | READ (`rig/m1/studio-agent.mjs:22`), INFERRED for a new target |
| A licence | none: Rack 2 Free and cvOSCcv are free; Rack Pro ($149) is not needed | READ (`research/uuu-integration-2026-09.md:607`) |

From this laptop, with no install: the agent code and its node test, the page, the stand-in, the patch file as JSON,
the card, the harness run, the deploy of the page. Nothing native: Rack and its plugins stay on the M1 (ThreatLocker,
v2in `plans/plan-play-my-synth.md:26-28`).

## 5. Open questions for the owner

1. Is VCV Rack 2 already on the M1, and do you have (or want) a VCV account for the Library login?
2. Option A as recommended, with C first? Or go straight to the v2in wire (D), which first needs the relay on a server?
3. Can you reach the M1 to install and push, or should the agent update wait for you at the Mac?
4. Slug: `/remote/vcv/` (proposed; `/remote/rack/` collides in meaning with the retired Ableton `/rack/`)?
5. May a page start Rack with the studio key (`app.open`), as Live and OBS can, or do you start it yourself?
6. Close Live while the CV demo runs, or keep Live on IAC and leave Option C out?
7. Should the M1 demo also feed the NTX-8CV once one is bought (Rack's Audio module out to it), so the same page drives
   a real voltage on the Polivoks's pedal input?
