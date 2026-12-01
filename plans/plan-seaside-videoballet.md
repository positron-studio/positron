# Seaside and Videoballet: the two experiments as pages of their own

Asked 2026-12-01, after the roundtable: *"i need to copy the hydrophones and ballet (rename to videoballet) to separaet
pages. i am not happy layout is in the url for them. can we keep all vcv work but make videballet local-only (you need to
emulate 1981 rack im browser). how multiuser works? hydrophones rename to seaside. get more am radop and actually test
they have signal (not music/talk). plan first"*

Read from the code and the public KiwiSDR list on 2026-12-01. Nothing below is built. The radio section names what has to
be measured before any frequency goes on the page.

## 0. Verdict

Two new concept pages, each a copy that then goes its own way, both in the slide layout with nothing in the URL:

| new page | from | group | why that group |
| --- | --- | --- | --- |
| https://positron.studio/radio/seaside/ | `/present/hydro/` | `radio` | hydrophones and AM receivers are both listening stations, which is what `radio` already holds |
| https://positron.studio/video/videoballet/ | `/remote/dance/?layout=present` | `video` | a camera picture played as an instrument; `devices` already has `ballet` and `dimi`, and a third ballet there reads as a duplicate |

The originals stay as they are: `/present/hydro/` and `/remote/dance/` keep every line of the VCV Rack work (MIDI over
IAC, the Erica patches, the screen eye). The roundtable deck (`ROUNDTABLE` in `demo/shell/present-layout.mjs`) points at
the two new pages.

Videoballet runs entirely in the browser: 1981 becomes a Web Audio copy of the Rack patch that ran on 2026-12-01, so
nothing depends on the Mac, the relay to it, or Rack staying up.

## 1. Seaside (`demo/radio/seaside/`)

- A copy of `demo/present/hydro/index.html` plus `kiwi.mjs`, `map/salish.json` and `sunset.mp3`. Title "Seaside", the same
  description line, the same controls (start, FREQ, WIDTH, GRANULATOR), every station a switch on the map.
- Slide layout always (`createPresentLayout`), no query.
- `/present/hydro/` stays where it is, since the deck history and the talk link to it.

## 2. Videoballet (`demo/video/videoballet/`)

- A copy of `demo/remote/dance/index.html` with `PRESENT` always on and the non-slide branch removed.
- Title "Videoballet"; the sub line stays "From video synth ballet to the banks of Daugava." with the film link.
- What goes: `createBoard` to the Mac, `toRack`, `midiTick`'s sending, the Rack screen eye, the VCV nodes in the
  patchbay, `rig/m1` anything.
- What stays: 1971 | 1981, start, landscape | portrait, the tube and every effect, the room.

### 2.1 1981 in the browser: the patch as it ran, rebuilt in Web Audio

The patch loaded on the M1 on 2026-12-01 is `cv-erica-massive.vcv` (`rig/m1/vcv/make-erica-euro.mjs`). Per held string:

| Rack module | Web Audio |
| --- | --- |
| Erica Black WaveTable VCO | two `OscillatorNode`s with `PeriodicWave`s (a bright and a hollow table), crossfaded by height, the Erica sub as a sine an octave down |
| 2 detuned saws and a sub | two `sawtooth` oscillators at ±7 cents, one sine at -12 |
| ADSR (A 25 ms, D 600, S 0.9, R 1200) | a `GainNode` envelope with the same four numbers |
| VCF (cutoff from CC 22, res and drive from CC 20) | `BiquadFilterNode` lowpass, height to cutoff (200 Hz to 6 kHz), gathering to Q (0.7 to 14) and to a `WaveShaperNode` drive |
| Fusion Delay (ensemble) | a modulated `DelayNode` pair (chorus) into a short feedback delay with soft saturation |

The note decisions already exist and stay as they are: `midiTick()` decides which strings are held (a finger resting on
a string), the bloom (+12 above g 0.3, +19 above g 0.6 on the three highest held), height and gathering. Today it sends
MIDI. The change is a second receiver with the same three calls, `noteOn(n)`, `noteOff(n)`, `cc(n, v)`, so the browser
engine hears exactly what Rack heard.

Cost: one voice is about 8 nodes; nine strings plus bloom is about 12 voices, about 100 nodes, which any laptop runs.

### 2.2 How multiuser works today (the answer to *"how multiuser works?"*)

- Every page joins a room on the relay: `openWire('dance-<room>')`, where the room is `?room=` and defaults to `dance`.
- Each browser sends its own fingertips 20 times a second (`x`, `y`, touching or not, magnet strength `m`, gathering `g`).
- Every browser draws everybody's fingertips and works out everybody's plucks from them itself, so each person hears
  the whole room played by their own browser. No sound travels between people.
- The charge (two gathered hands for 10 s) counts any two hands in the room, one each of two people included.
- Rack was the exception: one Mac, so only the browser that started 1981 sent MIDI to it.

In Videoballet each browser plays 1981 itself, so 1981 becomes multiuser the way 1971 already is. The room keeps the
`?room=` parameter (a room is a choice, not a layout); the default room becomes `videoballet`, so the two pages do not
hear each other's players.

## 3. More AM radio, tested for signal before it goes on the map

### 3.1 What *"signal (not music/talk)"* is taken to mean

The radio becomes signals: beacons, time stations, data. Not a broadcaster's programme. Proposed targets, each a thing a
sea listener would really hear:

| kind | example | what it sounds like |
| --- | --- | --- |
| aviation non-directional beacons (190 to 535 kHz) | the beacons around Puget Sound and Victoria, frequencies to be found | a steady tone keying its three-letter Morse identity |
| time stations | WWV 5, 10, 15 MHz (Colorado), CHU 3330 and 7850 kHz (Ottawa) | ticks every second, tones, a voice at the minute |
| marine weather fax | NOJ Kodiak 2054, 4298 kHz; NMC Point Reyes 4346, 8682 kHz | a scraping, rhythmic carrier |
| the empty band | between stations, at night | static, whistles, fading |

⚠️ If *"not music/talk"* meant something else (the opposite: check that stations carry programme), this section changes.
That is the one question this plan needs answered.

### 3.2 Receivers (the public list, rx.linkfanel.net, read 2026-12-01)

16 receivers in the Pacific Northwest. Usable for this page (near the water, room for listeners, AM band covered):

| receiver | listeners | antenna | note |
| --- | --- | --- | --- |
| West Seattle | 8 | DX Engineering RF-Pro-1B loop | answered with audio once, then refused this machine (see 3.4) |
| Lynnwood | 8 | dipole | covers 10 kHz up |
| Lake Merwin, WA | 8 | MLA-30+ active loop | lower Columbia |
| Battleground, WA | 8 | mini-whip | near Portland |
| Burnaby, BC | 8 | four YouLoops | Vancouver |
| Metchosin, BC | 2 | 15 m loop | on the strait, too few slots for a room |

The rest are inland (Wenatchee, Winthrop, College Place) or have one slot.

### 3.3 The test (a script, `rig/radio/kiwi-survey.mjs`, run with the owner listening)

1. **Waterfall first, not audio.** One `W/F` connection per receiver reads the spectrum of 0 to 30 MHz in a few seconds.
   That finds every carrier above the noise in one go, without opening an audio slot per frequency.
2. **Then 5 s of audio per candidate**, one connection at a time, with a 10 s pause between, at most about 20 in all.
   The script records the S-meter (it comes in every `SND` frame) and saves a WAV of each.
3. **Graded by measurement:**
   - signal: S-meter at least 10 dB over the band's floor
   - keyed Morse: an on/off envelope at 5 to 20 Hz
   - time ticks: energy every 1.000 s
   - fax: a steady tone near 1.9 kHz with a rhythm
   - programme: the speech and music band shape, flagged and dropped
4. **The owner listens to the WAVs** before any frequency goes on the page. A survey decides nothing alone.

### 3.4 What blocks the radio, measured today

- **The receivers answer only plain `ws://` on port 8073** (MEASURED: `21088.proxy.kiwisdr.com` redirects to
  `21088.proxy2.kiwisdr.com:8073`, port 443 refuses). An https page (positron.studio) may not open that, so the radio
  works only from `http://127.0.0.1:8890` today.
- **A Cloudflare Worker cannot simply fetch port 8073**: Workers reach a fixed list of HTTP ports, and 8073 is not on it.
  The way through is Workers' TCP `connect()`, which takes any port, with the WebSocket handshake and framing written by
  hand (about 150 lines). Not built, not measured.
- **The receiver stopped answering this machine** after about six test connections in twenty minutes: first audio, then
  every open refused, from Node and from Chrome alike. A per-address limit is the likely reason (not confirmed; it could
  equally be the receiver busy or down). So the survey spaces its connections, and the page opens one connection per
  station, never more.

## 4. Order and cost

1. Copy both pages, rename, deck order (no behaviour change). About 30 minutes.
2. Videoballet's 1981 engine in Web Audio behind the existing `midiTick`. About 2 hours, then the owner listens against
   a recording of the Rack version.
3. The receiver survey script, then one run with the owner listening. About 1 hour plus the run.
4. The https relay for the radio (Worker TCP). About 2 hours, only if the radio must work on positron.studio.

## 5. Not settled

- What *"not music/talk"* means (3.1).
- Whether "local-only" meant *in the browser, no Mac* (this plan) or *served only from this laptop, not deployed*.
- Whether the browser 1981 is close enough to the Rack one, settled only by listening side by side.
- Which NDB beacons are on the air near the Sound. The survey's waterfall will show them; no list was read.
