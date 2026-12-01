# Rack as a second instrument beside the organ, not a copy of it

Asked 2026-12-01: *"plan for making rack more distinct from the organ?"*. Page: `demo/remote/dance/index.html`
(https://positron.studio/remote/dance/), patch: `rig/m1/vcv/make-erica.mjs` writes `cv-erica.vcv`. Written from the
code and from the Erica plugin binary's strings; nothing here has been heard.

## 0. Verdict

Today Rack REPLACES the organ (with `rack.sound` on, `pluck()` returns early) and plays the same notes, the same
plucks, the same register, through a similar chain. However the filter is tuned, a listener hears "the same harp, a
bit different". Distinct needs a different JOB, not a different tone:

**The organ plucks, Rack holds.** Both play at once. The organ stays the harp: short plucks, the soft tone, the
browser. Rack becomes the drone underneath: a string sounds in Rack for as long as a finger rests on it, an octave
lower, its wavetable scanned by the finger's height and crushed by gathering the fingers. Moving plays the organ;
staying still plays Rack. Two instruments a listener can point at.

## 1. What makes it Erica rather than another synth (read from the binary, not measured)

The Black WaveTable VCO's saved data carries `CV_mode`, `sub_mode`, `bank_number`, `coarse_value`, `fine_value`,
`knob_mode`, `phase_lock`, and its right-click menu routes the CV IN jack (input 0) to one of **Crush, Bank, FM, VCA**.
So one CV per string can drive the bitcrusher, which no browser voice here has. The panel also has a SUB switch and a
SUB OUT (output 1), a WAVE knob and a WAVE CV input (1, today fed by the Octasource), BITCRUSH and CV LEVEL knobs.
The Fusion Delay's panel is DELAY / FLANGER / VINTAGE ENSEMBLE with OVERDRIVE and COLOUR: a tube chorus is the
character the organ's clean 375 ms delay is not.

## 2. The mapping

| gesture | organ (unchanged) | Rack (new) |
| --- | --- | --- |
| a finger crosses a string | plucks it | nothing |
| a finger RESTS on a string | the slide sweep | gate held while it rests, the string an octave down (pitch CV -1 V) |
| finger height | brightness, drone length | wavetable position (ch7 to WAVE CV instead of the Octasource) |
| fingers gathered | resonance, bend | bitcrush (ch8 to CV IN with `CV_mode` = Crush) |
| both hands gathered | doubles the effects | doubles the crush |
| the roll (landscape sweep) | filter sweep | Fusion Delay's ensemble depth, if a CV reaches it |

The Fundamental VCF stays but opens wide (no squelch), so the colour comes from the wavetable and the crush rather
than from a filter both instruments share.

## 3. Page changes (`demo/remote/dance/index.html`)

1. With rack on, the organ keeps playing (drop the `rack.sound` early return in `pluck`, `steer`, `induce`).
2. Gates (ch6): high while any pointer rests within a third of a gap of the string and is still (speed under a
   threshold), not 90 ms per pluck. Pitch (ch5): `pitchOf(s) - 12` semitones.
3. ch7: the resting finger's height, 0 to 10 V. ch8: its hand's gathering times `both.k`, 0 to 10 V.
4. Keep the 2 cent / 0.1 V quantising (the cvOSCcv crash rate).

## 4. Patch changes (`make-erica.mjs`)

1. Each VCO: `data: { CV_mode: <Crush> }`, ch8 to input 0, ch7 to input 1 (WAVE CV), the Octasource to the Fusion
   Delay instead (slow ensemble movement).
2. ADSR: attack about 300 ms, sustain 0.8, release about 2 s (a drone, not a pluck); ch8 no longer on decay.
3. VCF: cutoff high, resonance low, drive low.
4. Sum stays at 0.25 (the clipping fix); Fusion Delay set to ensemble with some overdrive.

## 5. Not settled, and how to settle it

- **Which number is Crush in `CV_mode`.** The menu order (Crush, Bank, FM, VCA) suggests 0, but the saved value is not
  known. Settled by the owner choosing "CV to Crush" on one VCO by hand: the next autosave (15 s) shows the number.
- **The Erica knobs' parameter numbers** (WAVE, BITCRUSH, CV LEVEL, SUB, BANK). Same method: turn each once, read the
  autosave diff. Until then they stay at their defaults.
- **The Fusion Delay's knob order**, same method.
- **Whether "resting" reads well with real hands.** A hand never holds perfectly still; the speed threshold needs
  setting by playing.
- **Loudness of the two together.** The organ was written to play alone; with Rack under it both may need about
  -3 dB.

## 6. Cost and order

1. The owner turns the Erica knobs once on the M1 (two minutes) so the numbers are known.
2. Page changes, about an hour, testable without Rack (the CV shows in `?debug=1`).
3. One patch rebuild and ONE Rack restart, asked for first (a restart left the crash dialog several times on
   2026-12-01; `plans/plan-rack-agent.md` has the safe sequence).
