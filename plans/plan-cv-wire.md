# plan-cv-wire: one CV wire format for positron and v2in

2026-12-05. A plan, nothing changed in either repository for it. Asked: *"We have two protocols currently to send CV
over network. We have our positron JSON based stuff via durable objects, and we have some binary stuff in v2.in.
Compare and contrast them, and should we pick one? What's the future? We need to have interop, etc. Maybe have some
plan of reconciliation or whatever. Don't want to drift both technologies apart. Hard to maintain."*

Read: `demo/remote/cv-send.mjs`, `demo/shell/wire.mjs`, `workers/relay/src/index.js`, `rig/m1/studio-agent.mjs` (`case
'cv'`), the Videoharp 1981 path (`demo/videoharp/index.html`, `synth-1981.mjs`), `research/cv-over-network-2026-11.md`,
`plans/plan-cv-app.md`; in v2in `web/cvtest/frame.mjs`, `tools/cvtest/`, `plans/plan-cv-relay-test.md`.

## 1. The two, side by side

| | positron | v2in |
| --- | --- | --- |
| encoding | JSON text: `{ type: 'cv', node, cv: rows }` inside the wire envelope (`id`, `from`, `sent`, `seq`) | binary, little endian: a 16 byte head (type, channels, sender id, u32 seq, f64 clock in µs), then float32 values |
| samples | rows `[t, ch1..ch4]`, 10 to a message (100 messages a second at 1 kHz); `null` for a channel nobody linked; Videoharp's 1981 sends its own shape, `[t, pitch[], gate[], height, gathering]` for 15 voices | `DATA` (one sample, up to 8 channels) or `BATCH` (up to 32 samples, each with an i32 µs offset) |
| size, 10 samples of 4 channels | about 450 bytes (INFERRED from the row shape) | 220 bytes (`20 + 10 x (4 + 16)`) |
| clock | the sender page's `performance.now()` in ms; the receiver plays a fixed cushion (100 ms in `synth-1981.mjs`) after it | µs on the sender's clock, plus `PING`, `PONG` and `CLOCK` frames so a receiver puts it on the relay's clock (measured within 0.1 ms on UDP) |
| loss | not detectable in the CV itself (the envelope `seq` is per socket) | a sample `seq`, so a gap is counted and a stale frame is dropped on purpose |
| meaning | named: which node, which channel, volts | anonymous: up to 8 floats; what they mean is agreed outside |
| transports | WebSocket only, to a Cloudflare Durable Object at the edge nearest each end (`ws.positron.studio/room/<room>/ws`) | WebSocket, WebRTC data channel and plain UDP, through one Node relay on the v2in server in Estonia |
| measured | round trips 38 to 55 ms median through Cloudflare, 1 in 10 over 80 (`synth-1981.mjs`) | on emulated lines, p99 per sample at 25 ms and 2 % loss: UDP 42.8 ms, data channel 43.0, WebSocket 121.1; with 5 % loss and 2 s cuts UDP 61.5 against WebSocket 322.3 (`plan-cv-app.md` section 1) |
| who reads it | the studio agent on the M1 (Rack), 1981 rebuilt in the browser | the v2in relay, Node test tools, the planned Rust `cv-core` and the Pi receiver at ECCM |

What each gets right: positron's is readable, carries meaning, and rides the patchbay and the Cloudflare edge from any
browser with no server of ours. v2in's is small, cheap to parse on a Pico or in Rust, carries its own clock and
sequence, and is the only one measured on bad lines, where UDP is the only transport that holds.

What each gets wrong: positron's cannot tell a lost sample from a late one, its clock is the page's own, and it only
rides TCP, which v2in measured to fall apart under loss. v2in's frames say nothing about what a channel is, cap at 8
channels, and have no version field.

## 2. Pick one: v2in's frame for samples, positron's JSON for meaning

The samples are where the drift would hurt, and v2in's frame is the one measured, the one a Pico, the Rust core and a
UDP socket can speak, and it is already the contract in `plan-cv-app.md` (*"the frame format's golden vectors are the
contract"*). So **CV samples travel as v2in frames everywhere**, in both repositories, over every transport.

What positron's JSON does well, saying what the numbers mean, stays JSON but moves out of the sample stream into one
**channel map** message sent when a stream starts and when it changes: which node and port each channel is, its unit,
range and volts per octave. The positron relay already forwards binary frames as they are (`workers/relay/src/index.js`
keeps them apart from text; it does echo them to the sender in ordinary rooms, only keyed `-cam` rooms skip the sender, so a reader ignores its own frames: corrected 2026-12-06 by the voltergeist browser pages), so binary samples and a JSON map can share one
socket on either relay.

The two relays are not merged. Cloudflare's edge is right for browsers anywhere and for everything else positron
sends; v2in's relay is right where UDP is needed (a musician on a bad line, a Pico, the ECCM Pi). One format means a
stream can move between them without being rewritten.

## 3. Reconciliation, in order

1. **Freeze the frame as CV v1** in v2in: a short spec next to `web/cvtest/frame.mjs` and golden vectors (bytes and
   their decoded values) for `DATA`, `BATCH`, `PING`, `PONG`, `CLOCK`. There are no older senders to keep
   working (the owner, 2026-12-06: *"There is no older senders"*), so the head can still change before it is frozen:
   a version byte goes in the head itself, every frame carries it, and nothing has a compatibility path.
2. **One file, two homes.** `frame.mjs` is the source in v2in; positron vendors it as `demo/shell/cv-frame.mjs`, and a
   check in each repository decodes the golden vectors, so a change in one that is not made in the other fails a test
   rather than drifting quietly. The Rust `cv-core` reads the same vectors.
3. **The channel map**, a JSON message type both relays pass through: `{ type: 'cv.map', sender, channels: [{ ch,
   node, port, unit, min, max, voct }] }`. Specified once, in the same spec.
4. **More than 8 channels.** Videoharp's 1981 sends 15 voices of pitch and gate plus two controls (32 values). Raise the
   cap before the freeze (the channel count byte already allows 255, the decoder caps at 8); with no older senders there
   is nothing to break. INFERRED: it costs nothing at 1 kHz.
5. **positron moves over**: `cv-send.mjs` emits `BATCH` frames plus a `cv.map`; the studio agent's `case 'cv'` and
   `synth-1981.mjs` decode them, and the JSON rows go in the same change: nothing else sends them. The page clock maps onto the
   frame clock through positron's shared clock (`plans/plan-jam.md`).
6. **The patchbay names the transport**, as it already can (`LIGHT_VIA`): a CV link rides the Cloudflare relay by
   default and v2in's UDP relay when a device at either end asks for it.

## 4. Portable: another studio sets up the same (added 2026-12-06)

Asked: *"Note that ither studios would want to set up similar stuff so its need to be portable"*. So the wire is not
positron's or v2in's: it is a thing a third studio picks up with neither repository.

1. **The spec lives on its own**, not inside either app: a small repository (for example `positron-studio/cv-wire`)
   holding the spec, the golden vectors and the reference `frame.mjs`, under a permissive licence. Both apps vendor
   it, as section 3 step 2 says, and so does anybody else. Where it lives is the owner's call.
2. **Implementations come from the vectors**, not from each other: JavaScript (browser and node), the Rust `cv-core`, C
   for a Pico. A studio in another language checks itself against the same bytes.
3. **No address of ours is baked in.** positron already takes the relay as a setting (`DEFAULT_RELAY` with
   `?relay=` in `demo/shell/wire.mjs`, `--relay` on `rig/m1/studio-agent.mjs`, READ 2026-12-06). v2in's tools and
   relay must do the same (not checked today).
4. **Either relay stands up from scratch.** The Cloudflare relay already has a guide for a stranger
   (`.claude/skills/positron-studio-start/`); it gets a CV section once step 5 lands. v2in's UDP relay ships as one
   container with one command for any server that takes UDP.
5. **Names are the studio's.** The channel map carries whatever node and port names a studio uses; nothing in the
   frame or the map assumes positron's sites (`pi-1`, `m1`) or rooms. Sender ids are per relay, so two studios on
   two relays cannot collide; two studios on one relay pick rooms.
6. **Cross studio is a test, not a hope**: one stream from a positron page through a v2in relay into a third, minimal
   receiver written only from the spec.

## 5. Is the frame good enough to freeze? (added 2026-12-06)

Asked: *"Is our binary tngi good? How it scales? More ch, mag tyoes, metadata, vrersioning? Exisitingspecs?"*, then
*"See also related research on v2in"*. Read: v2in `web/cvtest/frame.mjs` (115 lines), `plans/plan-cv-relay-test.md`,
`plans/plan-play-my-synth.md`, `plans/plan-relay.md` section 5; positron `research/cv-over-network-2026-11.md`.

**Verdict: a good test instrument, not yet a spec.** It measured what it was built to measure (timing and loss on bad
lines, a clock within 0.1 ms on UDP). Freezing it as it is would freeze six choices made for a test.

| | today | why it does not scale | v1 |
| --- | --- | --- | --- |
| version | none | nothing to branch on | 4 bits of version and 4 of flags in byte 0 |
| type space | data and the relay's own control (PING, PONG, HELLO, ECHO, CLOCK) share one byte | a third relay or a Pico must implement our relay's control to read a sample | data frames only in the spec; relay control is the relay's own layer |
| who | u16 sender id | one sender cannot send two streams (1981's voices and its controls) | a stream id, separate from who sent it |
| time | f64 µs of the first sample plus an i32 µs offset per sample | at 1 channel the offsets are half the bytes (COMPUTED: k 10 is 100 bytes, 40 of them values) | the rate is declared in the map; offsets only when a flag says the stream is irregular |
| values | float32 only, at most 8 channels (n is u8, the decoder caps at 8) | 32 channels of float32 at 1 kHz is 1 Mbit/s (COMPUTED) | the sample format in the map (f32, i16, i24); up to 255 channels |
| gates and triggers | sampled like any value | a 0.5 ms trigger between two 1 kHz samples is lost, and every edge lands on a 1 ms grid | an event frame: µs offset, channel, kind (gate, trigger, note), value |
| meaning | none in the frame | a receiver with a stale map reads the wrong channels | a map id in the head; a frame whose id does not match the receiver's map is held until the map arrives |
| loss | counted by seq, then interpolated or held | at 2 % loss each lost frame takes 10 samples | optional redundancy: a frame may repeat the previous frame's last samples (as RFC 2198 does for audio) |

### Existing specs (READ 2026-12-06: RFC 3550, RFC 2198 and OSC 1.0 read in full today, links below)

| spec | what it gets right for us | why not adopt it whole |
| --- | --- | --- |
| **RTP** (RFC 3550) | a 12 byte head: version (2 bits), padding, extension, CSRC count, marker, payload type (7 bits), sequence (16 bits, random start), timestamp (32 bits, *"the sampling instant of the first octet"*, in the payload's own clock rate, random start), SSRC (32 bits, one per stream: *"each MUST be identified as a different SSRC"*); a header extension with a 16 bit profile id and a length in 32 bit words; RTCP sender reports pair an NTP time with an RTP timestamp, receiver reports carry fraction lost (8 bits), cumulative lost (24), extended highest sequence (32), interarrival jitter, LSR and DLSR; RTCP held to 5 % of the session bandwidth. RFC 2198 redundancy: a primary block plus earlier blocks, each with a 14 bit timestamp offset and a 10 bit length, *"MUST NOT be higher bandwidth than the primary"*. RFC 6295 (RTP-MIDI) adds a recovery journal (not read today) | big endian (network order, ours is little); one RTP session per medium (*"Separate audio and video streams SHOULD NOT be carried in a single RTP session"*), so a studio's CV and its gates would be two sessions on two ports; RTCP is a second protocol to run. Its head is still the model, and RTP framing would bring Wireshark and existing libraries |
| **OSC 1.0** | int32, float32, padded strings and blobs, all big endian; optional types include 64 bit float (`d`), a 4 byte MIDI message (`m`) and arrays; a bundle is `#bundle`, a 64 bit NTP timetag (1 means *"immediately"*) and sized elements, and a server *"must store the OSC Bundle until the specified time"*; a blob can carry any bytes, so one of our frames could ride inside an OSC message to a tool that only speaks OSC; and every music tool speaks it (Max, Pure Data, TouchDesigner, VCV via trowaSoft cvOSCcv, named in v2in's plan-play-my-synth). OSCQuery (discovery and metadata) is a separate document, not part of 1.0 | every message repeats its address as a padded string; transport is two sentences (a UDP datagram, or an int32 size prefix on TCP); *"OSC does not provide any mechanism for clock synchronization"*, and there is no sequence number, no versioning, no discovery in 1.0. Fine for knobs and as the bridge, heavy at 1 kHz on many channels |
| **MIDI 2.0 UMP** and **Network MIDI 2.0 (UDP)**, spec M2-124 released 2024-11-06 | 32-bit controllers, per-note controllers, jitter reduction timestamps, sessions and discovery over UDP, Property Exchange for JSON metadata | built for events, not continuous sampled signals; no vintage synth speaks it, so it ends at our converter anyway (`research/cv-over-network-2026-11.md` section 3) |
| sACN, Art-Net | lighting universes | 8 bit at about 44 Hz: wrong for CV |
| AES67, Dante, JackTrip | CV as audio, 24 bit at 48 kHz | the fallback for audio-rate CV, already chosen as such in the research; not for a browser |

**Recommendation.** Keep our own frame, because no spec carries continuous sampled CV, a declared rate, a shared clock
and a browser together. Shape its head on RTP's, and take the rest from existing work: events with µs timestamps
(UMP's idea), metadata as JSON on its own channel (OSCQuery's and Property Exchange's idea), redundancy as RFC 2198.
**Bridges carry it to other studios' tools:** an OSC out at every receiver (Max, Pure Data, TouchDesigner, VCV), and
Network MIDI 2.0 for note and gate streams later. A studio that already runs OSC joins without writing our frame.

Sources: [RFC 3550](https://www.rfc-editor.org/rfc/rfc3550), [RFC 2198](https://www.rfc-editor.org/rfc/rfc2198),
[RFC 6295](https://www.rfc-editor.org/rfc/rfc6295), [OSC 1.0](https://opensoundcontrol.stanford.edu/spec-1_0.html),
[Network MIDI 2.0 (UDP)](https://midi.org/network-midi-2-0-udp-overview), [M2-124 v1.0](https://www.synthfood.fr/wp-content/uploads/2025/02/M2-124-UM_v1-0_Network-MIDI-2-0-UDP.pdf),
[UMP v1.1.2](https://amei-music.github.io/midi2.0-docs/amei-pdf/M2-104-UM_v1-1-2_UMP_and_MIDI_2-0_Protocol_Specification.pdf).
RFC 3550, RFC 2198 and OSC 1.0 were read on 2026-12-06; RFC 6295 and OSCQuery were not; the Network MIDI 2.0 date was checked the same day.

## 6. Its home and its name, and what the spec reading changed (added 2026-12-06)

**Name: voltergeist** (poltergeist plus volt: an invisible force moving knobs from somewhere else). Chosen 2026-12-06 after *"resume"* (a joke on CV, but an everyday word, taken on npm, and `.resume()` is in our code). Free on npm, one GitHub repository with the word; a dub-techno producer (Shaun Dowse) and a Ben 10 creature share it, no software does. **Home: `~/personal/voltergeist`**, a
repository of its own, neither positron nor v2in, so another studio takes it without either app (section 4). Local
only for now: no GitHub repository until the owner asks. It holds the spec (draft v1), the golden vectors, a reference
library in JavaScript for Node and the browser, `node --test` tests, and a minimal kit that needs nothing of ours:
`send` and `receive` over UDP (receive answers pings, so no server), an optional WebSocket to UDP `bridge` for a
browser page, a `measure` tool, and an OSC out at the receiver. The README tests in three stages: one machine over
loopback, laptop to a Pi on one network with no relay, then across the internet where positron's and v2in's relays
are adapters, not requirements.

What reading RFC 3550, RFC 2198 and OSC 1.0 changed in v1 (section 5):
- **Little endian stays.** RTP and OSC are big endian, which matters only if RTP framing were used literally; every
  machine in play is little endian and v2in is measured that way.
- **An extension flag and a length in 32-bit words** after the head (RTP's X bit), so most additions need no version.
- **Events on their own stream id**, on the same socket and clock (RTP: one SSRC per stream, separate media not mixed).
- **A receiver report** (fraction lost, cumulative lost, extended highest seq, jitter), so a sender can raise batching
  or redundancy (RTCP's receiver report).
- **Redundancy as "the first r samples repeat"**, simpler than RFC 2198's per-block headers because samples are
  numbered one by one; never more bandwidth than the new samples (RFC 2198's rule).
- **The meaning travels as a MAP frame inside the binary protocol**: map id plus UTF-8 JSON. positron's JSON rows and
  its per-message envelope go for CV; one socket, one parser, and it works on UDP.
- **OSC is the bridge, not the wire**: OSC has no clock sync and no sequence, so the receiver plays out on the shared
  clock and sends plain OSC locally at a lower rate per channel.

## 7. What this does not settle

- Whether the v2in relay later moves to Cloudflare (a Worker cannot take UDP; Durable Objects take WebSocket only), so
  UDP keeps a server of its own.
- Which side owns the spec if the ECCM project (Tarmo's team) takes the relay over: then the spec moves with it and both
  repositories vendor it.
- Nothing here was measured anew; the numbers are the two repositories' own, on emulated lines.
