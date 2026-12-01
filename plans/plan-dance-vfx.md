# /remote/dance/: two physical tube effects that answer the playing

Asked 2026-12-01: *"plan hot to add 1-2 epressive vfx what brings the play to other level? thin real analogue pshyocal
effects?"*. Page: `demo/remote/dance/index.html` (https://positron.studio/remote/dance/). Written from reading the page
and from how a tube works; nothing below has been built or looked at yet.

## 0. Verdict

Two effects, both things a real cathode ray tube does, and both driven by the playing rather than running on their own:

1. **The finger is a magnet on the tube** (Nam June Paik, *Magnet TV*, 1965). Each fingertip bends the beam around it, so
   the camera picture and the strings pull towards the finger, and a string visibly stretches under the hand until it
   is crossed and springs back. The gesture becomes something you see the instrument feel.
2. **The sound loads the tube's power supply.** Loud playing sags the high voltage: the picture blooms (brighter, softer
   spot) and grows slightly, then recovers, and the phosphor's afterglow lasts as long as the notes ring. A low drone
   leaves your movement hanging in the glass; a high pluck leaves almost nothing.

Both run in the existing WebGL pass. Build 1 first: it is the one that changes how playing feels.

## 1. The magnet (Paik's Magnet TV)

**What is real.** A magnet held to a black and white tube deflects the electron beam, so the picture swirls and pinches
around it; Paik's 1965 piece put a large magnet on a TV and let visitors move it. On a colour tube it also stains the
colour, which this page does not need: the picture is already one blue ramp.

**What a visitor sees.** Near each fingertip the picture is pulled inward and twisted a little, like a lens with a
swirl. The strings are drawn before the warp, so a string near a finger bows towards it. When the finger crosses it,
the string plucks, and the bow lets go as the shiver starts.

**How hard to press.** Closeness to the camera is how strong the magnet is: MediaPipe gives a hand's size in the
picture (wrist to middle knuckle), and a hand twice as large is a magnet about three times as strong. A hand far from
the camera barely touches the picture; a hand close to it wrenches it.

**Build.** Fragment shader uniform `mag[10]` (x, y, strength) from the pointers each frame. Per pixel, for each magnet:
`d = uv - m.xy; f = m.z * exp(-dot(d,d) / r2)`; offset `uv` by `-d * f * pull + rot90(d) * f * twist`. Ten magnets
is ten exponentials per pixel, nothing for any GPU this page runs on. Strength eased (about 80 ms) so a hand that
appears does not snap the picture.

**Risk.** A strong warp moves where a string LOOKS without moving where it IS for the pluck (pointers are read before
the warp). Kept small near the strings' line (pull capped so a string moves at most about a third of the gap to the
next one), or the hand misses what it sees.

## 2. The supply sags under the sound (bloom, size, persistence)

**What is real.** A tube's high voltage comes from a supply that cannot hold up under a bright picture: the beam
current rises, the voltage drops, the beam gets less stiff, so the picture grows ("blooming", "breathing") and the
spot spreads. And the phosphor keeps glowing after the beam has passed; long persistence phosphors (radar, the P7 on
old scopes) leave a trail that fades over a second or more.

**What a visitor sees.**
- Loudness (an `AnalyserNode` on the harp bus, RMS smoothed with about 40 ms attack, 400 ms release) sets the sag:
  the picture grows by up to about 2 per cent and softens and brightens a little, and settles as the sound dies.
  This replaces the timed 7 s breathe added earlier today: the breathe then comes from the playing, not a clock.
- The low end of the sound (energy under about 150 Hz, which is what the new lower octaves put there) sets how long
  the phosphor holds. Playing low, your body and the strings' movement smear and hang for a second or two. Playing
  high, the picture is crisp. The image's memory follows the drone.

**Build.** A second texture and two framebuffers, ping-pong: `out = max(cur, prev * decay)` in the bulged picture,
with `decay` from the low band (0.80 crisp to about 0.97 held, per frame at 60 fps). Size and bloom are two more
uniforms on the existing pass (scale `s` about the centre; a small blur mixed by sag). WebGL 1 renders to an RGBA
texture without extensions.

## 3. Refused

- **More faults from `demo/shell/video-fault.mjs`** (tear, roll, echo, hum). They are a broken signal, not a tube
  answering a player, and the ballet went through a day of them with the owner unhappy with every version
  (`plans/plan-ballet.md` §11). The hum bar added today stays as it is.
- **Sparks, particles, glow sprites.** Nothing analogue makes them, and they read as a screensaver.
- **Colour (chroma shift, rainbows).** The picture is the film's blues; a second hue fights it.

## 4. Not settled, and what would settle it

- Whether the magnet makes strings harder to hit. Settled only by playing it with real hands; the harness has no
  camera with hands in it.
- How strong the sag should be. Probably smaller than first guessed: a 2 per cent size change is visible on a big
  screen and easy to overdo. Set by ear and eye with the owner, one session.
- Hand size as closeness is noisy when a hand turns sideways. If it jitters, use the palm's area (wrist, index and
  little knuckles) instead.

## 5. Stages and cost

1. The magnet: shader uniforms, strength from hand size, capped pull. About an hour; looked at in the owner's browser.
2. The sag and the persistence: analyser, ping-pong buffers, the breathe moved onto loudness. About an hour.

No new files outside the page, no network, nothing on anybody's server. GPU cost: one extra full screen pass and ten
exponentials per pixel.

## 6. Built, 2026-12-01 (on the owner's "go")

Both stages, in `demo/remote/dance/index.html`, uncommitted until the owner has looked:
- The magnet: `mag[10]` in the beam shader, Gaussian radius 0.08 of the picture, pull 0.6, twist 0.25; strength from
  the hand's size (wrist to middle knuckle) as `((size - 0.08) / 0.22) ** 1.5`, eased over 80 ms; movement and other
  people's pointers at 0.5 unless they send their own (`m` in the room message).
- The sag and the phosphor: two analysers after the compressor (all, and under 150 Hz); sag eased 40 ms up and 400 ms
  down, grows the picture up to 2 %, brightens up to 12 % and blurs up to 0.0035; the phosphor is a ping-pong pair of
  framebuffers, `max(now, last * decay)`, decay 0.80 to 0.97 a frame from the lows (900 ms release). The timed 7 s
  breathe is gone.
- LOOKED, headless on the real GPU, no camera, one pointer at strength 0.5: no WebGL errors, the strings either side
  bow towards the pointer and the one under it pinches. The sag and the trail need sound and were not seen.
- Gathered fingers and waving, 2026-12-01 (asked *"concentraton of fingers makes mager tronger or otehr fx? waving?"*,
  then *"go both"*). Gathering: the five tips' mean distance from their centre over the hand's size (wrist to middle
  knuckle), `gat = (0.55 - spread) / 0.35` clamped, eased 80 ms; the magnet is `base * (1 + 2 * gat)` (up to three
  times) with its Gaussian radius squared `0.0064 * (1 - 0.6 * gat)`; the pluck bend 90 cents open to 180 gathered;
  the soft tone's low-pass Q 0.7 to 8 and about 3 dB louder. Waving: a pointer faster than 0.35 drops a ripple (at most
  every 150 ms, eight kept) that spreads at 0.35 of the picture a second, dies in about a second and moves the beam at
  most 0.004 of the picture; each string has an induction voice (sine plus a quiet triangle an octave up) whose gain,
  up to 0.06, follows the speed of pointers within one string gap, 0.05 s up and about 0.8 s down. Remote pointers
  send `m` (strength before gathering) and `g`.
- LOOKED, headless on the real GPU, no camera, no sound: no WebGL errors, strings bow near a slow pointer and shiver
  after a fast sweep. The ripples were not distinguishable in a still; the gathering, the hum and the tone were not
  seen or heard (they need real hands and sound).
