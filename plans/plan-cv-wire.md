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
keeps them apart from text and does not echo them to the sender), so binary samples and a JSON map can share one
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

## 5. Portable: another studio sets up the same (added 2026-12-06)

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

## 4. What this does not settle

- Whether the v2in relay later moves to Cloudflare (a Worker cannot take UDP; Durable Objects take WebSocket only), so
  UDP keeps a server of its own.
- Which side owns the spec if the ECCM project (Tarmo's team) takes the relay over: then the spec moves with it and both
  repositories vendor it.
- Nothing here was measured anew; the numbers are the two repositories' own, on emulated lines.
