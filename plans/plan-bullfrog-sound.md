# plan-bullfrog-sound: a Bullfrog in SuperCollider, and how we know it sounds like the one in the studio

2026-12-09. A plan. Nothing was built, changed, committed or deployed for it; the only file written is this one.

Asked: *"Plan sound for bullfrog. How we know its sounds as original?"*, then during the writing *"Ideally sample
it?"* (section 5) and *"Emulate DSP? We know hardware?"* (section 3).

Marks used on every claim: **READ** (from a file or page, named), **MEASURED** (done today with the command named),
**INFERRED** (reasoned here, not tried), **MEMORY** (known to the writer but not fetched today; check before relying
on it). Manual pages are PDF page numbers of `~/personal/v2in/research/studio/manuals/bullfrog-user-manual-en.pdf`
(the printed number is one lower). The jack, normalling and range tables are not repeated here: they are in
`~/personal/v2in/research/studio/manuals.md`, Bullfrog section.

The patch data, the panel drawing and how a cable reaches the synth (one SynthDef per section, inputs as bus
controls, patching as `n_set`) are `plans/plan-panel-abstraction.md` section 6, not this plan. This plan is what is
inside each section's SynthDef and how it is judged.

## 0. The short answer

1. **We know it sounds like the original only by measuring the original, the same way, with the same stimuli.** One
   studio visit with a laptop sending MIDI into the Bullfrog and the Zoom L-12 recording its outputs gives a set of
   recordings that are three things at once: the targets the model is fitted to, the references it is graded
   against, and a sample set (section 5). Then the same stimuli go through the emulation, the same `.mjs` analysis
   reads both, and each section passes or fails on numbers set in section 4 before anybody listens. Listening is a
   blind ABX page, 16 trials per listener per patch and 100 pooled trials per patch (section 4.6).
2. **The unit is not a fixed target.** It drifts while it warms up, its knobs are not calibrated, and it is one unit
   of a production run nobody has measured. So the first thing recorded, and recorded again at the middle and the
   end of the visit, is the unit against itself. No threshold is tighter than the unit's own repeatability.
3. **Approach per section** (section 3): the parts that are digital are ported, not modelled (MIDI to CV, the
   Sampler/Looper card, both on the RP2040). The filter is a grey box: the chip is known (AS3109, Alfa's copy of
   Roland's IR3109, four OTA stages), the circuit around it is not, so the topology comes from the datasheet and the
   numbers from measurement. Everything else (VCO core, VCA, delay, envelopes, S&H, divider) is a black box fitted to
   measurements, because Erica has published no Bullfrog schematic (checked: section 3.1).
4. **Engine**: SuperCollider, core UGens only, so the tab (SuperSonic wasm) and the Pi (native scsynth) make the same
   sound. The wasm has no sc3-plugins filters (MEASURED, section 2.0), so the filter starts as `MoogFF` plus
   saturation and is replaced by a hand-built OTA cascade only if it fails its thresholds.
5. **Sampling** (the owner's second question): sampling alone gives a player of the patches that were recorded, not
   a Bullfrog, because the instrument is played by turning knobs and patching. The capture session yields a sample
   set anyway, so a sampled "reference patch player" on the existing sampler is the cheapest first thing to hear, and
   it is the A side of every ABX. The model is the instrument.
6. **First step**: VCO plus VCF on one reference patch (pulse into the filter, resonance at about 1 PM, the manual's
   VCF patch 2, PDF p.39), driven over MIDI only, so nothing needs the DAC that is not wired yet.
7. **Cost**: about 75 to 95 hours of work plus one studio visit of 4 hours, a second visit of 2 hours once the GP8413
   DAC is wired, and about 30 EUR of cables. Section 8.

## 1. What is known before anything is measured

### 1.1 From the manual (READ)

| section | what the manual states | page |
| --- | --- | --- |
| VCO | sine and pulse; TUNE 20 Hz to 10 kHz; 1V/oct; tracks 8 octaves; SHAPE moves the sine from inverted sharkfin (CCW) through pure sine (centre) to sharkfin (CW) and the pulse from 10 % through square to 90 %; SINE SH CV and PWM CV separate, one SHAPE CV attenuator for both; FM IN with FM attenuator, "typically vibrato" | p.28, p.4 |
| noise | white noise, "all audio frequencies at equal amplitudes" | p.29 |
| mixer | three level knobs, IN 1 to 3 replace sine, pulse, noise when patched | p.29 |
| VCF | "classical lowpass 24 dB/oct resonant"; self-oscillates above about 2 PM and "produces a pure sine wave"; tracks 1V/oct; CV1 (attenuated) and CV2 add to CUTOFF; the MIDI mod wheel is a hidden cutoff CV | p.37, p.39 |
| VCA/DELAY | OFFSET fully CW passes the signal unaltered; CV1 and CV2 add to OFFSET; delay 30 ms to 340 ms; FEEDBACK fully CW repeats do not decay and "the delay starts generating sound on its own"; DRY/WET out and WET OUT | p.42 |
| envelopes | ASR: 0 to +5 V, attack, sustain while the gate is high, release; times "from milliseconds to tens of seconds"; LOOP mode cycles attack and release with no sustain, a gate during the loop holds sustain; BP OUT is the same shape at -2.5 to +2.5 V; EG 1 has ATTACK CV and RELEASE CV, more positive is longer | p.47 to p.49, p.53 |
| S&H | FREE (internal clock at RATE) or GATED (each gate samples); PULSE OUT is the clock | p.58 |
| divider | /2 /4 /8 /16 of anything over +3 V; the Electric Organ card feeds it the pulse wave at audio rate | p.65, p.73 |
| MIDI | one note, highest note priority, note, gate, pitch wheel, mod wheel to cutoff; MIDI note is added to external CV | p.74 |
| voice cards | Acid Bassline, Sequencer (5 steps), Sampler/Looper (10 s, MIC or SYNTH, speed and direction, ring mod with the VCO sine, 4 voice MIDI playback), Highpass VCF, Electric Organ, Wind and Stars, DIY | p.70 to p.73 |

Two things the manual does not have that matter for this plan:

- **No velocity.** p.74 lists note, gate, pitch wheel and mod wheel. So a sample set has no velocity layers, and a
  MIDI stimulus needs no velocity sweep.
- **`manuals.md` says "two configurable CCs" and cites p.74; p.74 does not say that** (READ today, the whole page).
  Where the claim came from is not settled; it should be fixed in v2in's notes or sourced. The plan assumes only
  note, gate, pitch wheel and mod wheel are scriptable over MIDI.

### 1.2 From other sources

| claim | source | mark |
| --- | --- | --- |
| VCF is AS3109 based | retailer and press copy (search summaries of https://synthanatomy.com/2023/08/erica-synths-bullfrog-edu-semi-modular-synth-with-swappable-voice-cards.html and https://vintageking.com/erica-synths-bullfrog) and v2in's press notes | READ, second hand |
| AS3109 is Alfa's modern IR3109: four OTA stages with buffers, exponential converter, over 15 octaves of control, no on-chip resonance, so the resonance loop is external circuitry | https://electricdruid.net/roland-filter-designs-with-the-ir3109-or-as3109/ (fetched), datasheet https://www.alfatriode.lv/eng/sc/AS3109.pdf (not fetched) | READ |
| the IR3109 is the filter of the SH-101, Juno-6/60/106, Jupiter-8; resonance is soft-clipped in the feedback path so self-oscillation is "a nice sine wave"; the SH-101 compensates by raising output level, the Juno by feeding the input into the resonance VCA | Electric Druid, same page | READ |
| Erica's own 3109 Eurorack module: 24 dB/oct low pass with "volume drop compensation", 10 Vpp audio, cutoff CV -5 to +5 V | https://www.ericasynths.lv/media/3109_VCFVCA_manual.pdf (search summary, not fetched) | READ, second hand; the closest relative of the Bullfrog's filter, not the same circuit |
| VCO is "analog, 8-octave tracking, voltage-controlled waveshapes and PWM"; VCA is "logarithmic"; "fully analog design" | retailer copy (search summaries, as above) and https://bullfrog.ericasynths.lv/bullfrog/ ("Logarithmic VCA with delay effect", fetched) | READ |
| delay is an "integrated analogue delay", "not voltage-controllable" | https://www.soundonsound.com/reviews/erica-synths-x-richie-hawtin-bullfrog (fetched) | READ |
| RP2040 "takes care of MIDI implementation and in a Sampler/Looper voice card" | https://magazine.raspberrypi.com/articles/bullfrog-synthesizer-review (fetched) | READ |
| the delay chip is a PT2399 | 30 to 340 ms is the PT2399 datasheet's delay range at its clock extremes (about 31 ms to 342 ms) | **INFERRED** from the numbers, and the datasheet numbers are **MEMORY**. A PT2399 stores the signal digitally (an on-chip ADC, DAC and RAM) between analogue filters, which is consistent with "analogue delay" in press copy that means "no DSP". Settle it with a photo of the board or one question to Erica |

## 2. Each section, as hardware and as DSP

### 2.0 What the engines have (MEASURED today)

- **The tab**: `demo/shell/vendor/scsynth-nrt.wasm` (SuperSonic, 1,701,983 bytes). `strings` over it finds the core
  names this plan needs: `MoogFF`, `VarSaw`, `LFPulse`, `Latch`, `PulseDivider`, `ToggleFF`, `Schmidt`, `LagUD`,
  `Sweep`, `Integrator`, `OnePole`, `SOS`, `FOS`, `BLowPass`, `BPeakEQ`, `LeakDC`, `LFNoise2`, `PinkNoise`,
  `WhiteNoise`, `VOsc`, `COsc`, `IndexL`, `LocalIn`, `LocalOut`, `DelayC`, `Pitch`, `Amplitude`. It finds none of the
  sc3-plugins filters: no `MoogLadder`, `BMoog`, `RLPFD`, `DFM1`, `LPF18`, `VADiodeFilter`, `VAKorg35`. A string
  search is weak evidence for presence and decent evidence for absence. `supersonic.js` has no plugin loading call
  (grep for `plugin`, MEASURED), so a new UGen in the tab means rebuilding SuperSonic's wasm (INFERRED; not tried).
- **The Pi**: native scsynth with `sc3-plugins 3.13.0` installed (READ, `plans/plan-plaits-on-pi.md` line 134,
  `rig/board/packages.txt` line 39). So `DFM1` would sound on the Pi and fail in the tab. **Rule for this plan: core
  UGens only**, so a patch sounds the same on both ends and one render can stand for both.
- **The compiler**: the tab and the Pi both compile SynthDef text with `demo/shell/sclang-lite.mjs`, which knows 38
  UGens (READ, `plan-panel-abstraction.md` 6.2). Every UGen below that is not in it is an addition to its `UGENS`
  table with a case in `sclang-lite-test.mjs`. The panel plan already counts `InFeedback`, `Latch`, `PulseDivider`,
  `MoogFF`, an envelope that loops, and `Out` to a control bus. This plan adds `VOsc` (or `COsc`), `ToggleFF`,
  `Schmidt`, `LagUD`, `OnePole`, `SOS`, `LeakDC`, `Sweep`, `LFNoise2`: about 15 in all.

### 2.1 VCO

**Hardware.** Analogue, core not documented (READ: no schematic, section 3.1). Sine to sharkfin shaping on the sine
and 10 % to 90 % on the pulse. A sine that bends into a sharkfin and its inverse is what a triangle core with a
shaper does (INFERRED). FM IN: linear or exponential is not stated; "vibrato" suggests exponential into the pitch
summer (INFERRED, measure). Analogue drift: unknown.

**DSP.**
- Pitch: `freq = f0 * 2.pow(volts + midiNote/12 + bend)` then a **tracking correction**: a per-octave cents table
  fitted from the capture (section 4.2), interpolated, applied as a multiplier. Drift: `LFNoise2` at a rate and depth
  fitted from the repeatability takes (a few cents at most, INFERRED).
- Pulse: `Pulse.ar(freq, width)` is band-limited; width from SHAPE plus PWM CV, clipped to 0.1 to 0.9. A captured
  pulse will not have vertical edges or flat tops (slew and coupling); a `OnePole` low pass and a `LeakDC` high pass
  fitted to the capture give the edge and the tilt.
- Sine and sharkfin: **wavetables from the capture**, `VOsc` across about 11 tables (one per marked SHAPE position,
  section 6), each table one cycle extracted at a mid pitch and resynthesised band-limited. `VOsc` interpolates
  between neighbouring tables, which is what turning the knob does. If high notes change shape (slew), a second set
  of tables per octave band is selected by pitch. The hand-built alternative, a phase warp into `SinOsc`, is the
  fallback if the tables cannot be captured cleanly.
- FM: `freq * 2.pow(fmIn * fmAmount)` if exponential, `freq + fmIn * k` if linear: decided by measurement (needs a
  CV source: the DAC, or EG 2 into FM IN with a marked FM knob).

### 2.2 Noise

**Hardware.** "White" per the manual. An analogue noise source is never flat: a transistor junction's spectrum, an
amplifier's roll off, an output coupling cap (INFERRED). **DSP.** `WhiteNoise.ar` through a fitted `SOS` or two
`BPeakEQ`/`BLowPass` stages so its third-octave spectrum matches the capture within 1 dB (section 4.4). If the capture
shows pink tilt, `PinkNoise` mixed in.

### 2.3 Mixer

**Hardware.** Three level knobs and a sum. **DSP.** Gains with a taper fitted from 5 marked positions per knob (the
knob law is measured, not assumed linear or log), sum, and a `tanh` soft clip whose drive is fitted from the "all
three at full" take, because a passive or op-amp sum at full may or may not clip into the VCF (unknown, measured).

### 2.4 VCF

**Hardware.** AS3109: four OTA integrator stages with buffers and an exponential converter, a 4 pole, 24 dB/oct low
pass (READ, Electric Druid and the manual). Resonance is a feedback path outside the chip, and its soft clipping is
what makes the self-oscillation a sine (READ, Electric Druid, about Roland's circuits). The Bullfrog's own resonance
loop, its volume drop compensation (Erica's 3109 module has one, READ second hand), its input attenuation and its CV
summing are **not known**. Self-oscillation from about 2 PM to 3 PM; tracks 1V/oct; mod wheel to cutoff (READ).

The character to expect from that family (INFERRED from the topology, to be measured): the passband loses level as
resonance rises unless compensated; OTA stages saturate softly (each stage's input is a tanh); cutoff tracks
exponentially over a wide range; self-oscillation amplitude is set by the clipping in the loop and sags at the
extremes of the range.

**DSP, in two steps.**
1. **`MoogFF.ar(in, freq, gain)`**, in the wasm and on the Pi, is a 4 pole low pass with per sample feedback inside
   the UGen (a ladder model, not an OTA cascade). Wrap it: input drive with `tanh` before it, a resonance to `gain`
   curve fitted from the capture, a compensation gain after it fitted from the passband level at each resonance
   setting. This may pass the magnitude response thresholds; it will likely miss the self-oscillation level and the
   way resonance clips (INFERRED).
2. **If it fails**: an OTA cascade, four one pole stages each `tanh` on its input, zero delay feedback (the TPT
   method, Zavalishin, *The Art of VA Filter Design*,
   https://www.native-instruments.com/fileadmin/ni_media/downloads/pdf/VAFilterDesign_2.1.0.pdf, MEMORY URL), with
   the resonance loop's clipper as a fitted `tanh`. This cannot be built from UGens in a graph: `LocalIn` feeds back a
   block late (128 samples, 2.7 ms at 48 kHz), which is a delay line, not a filter. It must be a UGen: written once in
   Faust (`faust2supercollider` makes the UGen for the Pi; the repo has `demo/code/faust/`) and compiled into a
   rebuilt SuperSonic wasm for the tab. Open implementations to read first (READ in search results, code not
   opened): chimera's SH-101 TPT 4 pole OTA (https://github.com/joegiralt/chimera/issues/125), slab's Juniper-8 "four
   tanh OTA poles" from Roland's service notes (https://github.com/nooga/slab/pull/19), algo-synth's IR3109 stage
   (https://github.com/iheitlager/algo-synth/issues/305), Jupiter Sound Systems' VCV IR3109 SVF
   (https://jupitersoundsystems.replit.app/). Each models a Roland circuit, not the Bullfrog's; the topology carries
   over, the numbers do not.

### 2.5 VCA

**Hardware.** "Logarithmic VCA" (READ, Erica's page), OFFSET plus CV1 (attenuated) plus CV2. **DSP.** `in *
gainLaw(offset + cv1 * lvl + cv2)`, the law a fitted curve (exponential in volts with a floor, INFERRED shape),
plus a measured bleed when closed (an analogue VCA leaks; the capture says by how much), plus `LeakDC` for the
output coupling.

### 2.6 Delay

**Hardware.** 30 to 340 ms, feedback to self-oscillation, DRY/WET and WET OUT, time not voltage controlled (READ).
PT2399 (INFERRED, section 1.2). A PT2399's tell: bandwidth falls and noise and grit rise as the delay gets longer,
because the same RAM is clocked slower; turning the time knob glides the pitch of the repeats.

**DSP.** `DelayC` with `LocalIn`/`LocalOut` feedback (a block of extra delay is harmless here: the shortest delay is
30 ms against 2.7 ms, and the block is subtracted from the set time). In the loop: a `OnePole` or `BLowPass` whose
corner is fitted per delay time, a `tanh` for the runaway at full feedback, and a noise floor scaled with delay time.
DELAY TIME through `Lag` so turning it glides like the clock change. All numbers from section 4.5.

### 2.7 Envelopes (two, AR with LOOP)

**Hardware.** Analogue (INFERRED from "fully analog" copy), 0 to +5 V and a -2.5 to +2.5 V copy, ASR on a gate, AR
cycling in LOOP, a gate in LOOP holds sustain (READ). Curve shape not stated; an RC envelope charges exponentially
(INFERRED, measure).

**DSP.** Not `EnvGen` with a loop node, because the gate holding the loop at sustain and the CV-modulated times are
awkward there. A slewed target instead: a state (attacking or releasing) set by the gate, and in LOOP by the output
crossing its top and bottom (`Schmidt`), the output a one pole approach to the target (`LagUD`, attack and release
times as its two times, overshoot target if the capture shows a curved attack). The loop's state feedback through
`LocalIn` is a block late: at long times this is invisible, at fast loops (audio rate LFO) it adds 2.7 ms per
segment. If the fastest loop measured is under about 50 ms, the loop is instead a `Sweep` phase driven shape with no
feedback (INFERRED). ATTACK CV and RELEASE CV scale the times on EG 1 only.

### 2.8 Sample and hold

**DSP.** `Latch.ar(in, clock)`, clock `LFPulse` at RATE (range measured) in FREE, the gate in GATED. PULSE OUT is the
clock. Analogue droop during the hold is measured and only modelled if it is audible on a slow S&H to pitch patch.

### 2.9 Divider

**Hardware.** Advances above +3 V (READ); /2 /4 /8 /16 are presumably square waves from a binary counter (INFERRED).
**DSP.** `Schmidt(in, 2.9, 3.1)` then a chain of `ToggleFF`, each output a square at half the rate of the one
before, scaled to the measured output level. At audio rate (the organ card) these squares alias; at the organ's
pitches that is a measured question (section 4.3), and the cure is band-limited squares from `Pulse.ar` at the
divided frequency when the input is the VCO pulse (a special case the patch can know).

### 2.10 Voice cards

| card | what it is | in scope |
| --- | --- | --- |
| Acid Bassline, Electric Organ, Wind and Stars, DIY | internal connections only, plus the organ's four faders | **yes, free**: they are patches (normalling presets), the panel plan's data |
| Sequencer | 5 step CV and gate, clocked by S&H RATE or a gate | yes, later: a small `Stepper` graph |
| Highpass VCF | a second filter before the low pass | later; same grey box method as 2.4, the chip unknown |
| Sampler/Looper | digital on the RP2040: 10 s buffer, speed and direction, ring mod with the VCO sine, 4 notes over MIDI | **port, not model**, and out of the first scope; positron has `demo/shell/looper.mjs` and the samplers (section 5.3). Its firmware is not public |

Which cards the studio's unit has is not known: one photo on the visit.

## 3. Modelling from the circuit: do we know the hardware?

### 3.1 What Erica has published (checked today)

- **GitHub `erica-synths`** (MEASURED, `gh api users/erica-synths/repos`): five repositories, `diy-bom`,
  `diy-eurorack`, `lxr-desktop-app`, `lxr-desktop-bootloader`, `lxr-eurorack-app`. **No Bullfrog.** `diy-eurorack`
  (opened 2020, CC BY-SA 3.0, READ its README) holds schematics and Gerbers for 12 legacy modules: Bassline, BBD
  delay/flanger (V3205), Delay (tape and digital), Dual VCA (AS3360), Envelope (Polivoks EG with loop), MIDI-CV,
  Mixer, Modulator (LFO, noise, S&H), Output, Polivoks VCF, Swamp, VCO3. These are Erica's design habits, not the
  Bullfrog's circuits; the Envelope with loop and the Modulator's S&H are the nearest relatives and are worth one
  read when the envelope and S&H are built.
- **Erica's Bullfrog page and the learning site** https://bullfrog.ericasynths.lv/bullfrog/ (fetched): marketing and
  manuals, no schematic, no firmware source.
- **Forums**: no teardown found in one search; the Mod Wiggler Bullfrog thread answered 403 to the fetch and was not
  read.
- **Firmware**: downloadable as an update file (manual p.74), not as source.

So: **no schematic of this unit exists in public.** Two honest ways to get more than the datasheets: ask Erica
Synths (an educational product, a maker that open-sourced its DIY range; a request for the VCF and delay
schematics is reasonable and may be refused), and read the **DIY voice card's connection points** (p.73: it "mimics
the connection points" and carries power), which expose internal nodes whose levels the studio's scope and voltmeter
can read without opening the case.

### 3.2 What is digital already, so ported

| part | digital? | evidence | approach |
| --- | --- | --- | --- |
| MIDI to pitch CV, gate, mod wheel CV | yes, RP2040 plus a DAC (INFERRED that a DAC exists) | RPi magazine (READ) | port the behaviour (highest note priority, one note, bend range); the DAC's step and calibration are inside the measured tracking curve |
| Sampler/Looper card | yes, RP2040 | RPi magazine, manual p.71 | port the behaviour, later |
| delay | storage digital if PT2399, filters analogue | INFERRED | grey box: the PT2399 architecture from its datasheet, the filters fitted |
| envelopes, S&H, divider | not known; press says "fully analog" | READ, second hand | behavioural model, fitted |

### 3.3 Per section: port, white box, grey box, black box

| section | approach | what the model takes from paper | what it takes from measurement |
| --- | --- | --- | --- |
| MIDI | port | manual p.74 | bend range, note to volts table, MIDI to sound latency |
| VCO | black box | manual ranges | tracking curve, wavetables per SHAPE, pulse edges, drift, FM law |
| noise | black box | none | spectrum, level |
| mixer | black box | normalling (READ) | knob laws, clipping |
| VCF | grey box | AS3109 datasheet: 4 OTA poles, exponential converter; Electric Druid: resonance outside the chip, soft clipped | cutoff law, resonance law, passband loss, compensation, saturation, self-oscillation level and tracking |
| VCA | black box | "logarithmic" | CV law, bleed |
| delay | grey box if PT2399 is confirmed | the chip's architecture | time per knob position, loop filter per time, noise per time, runaway |
| envelopes | black box (behaviour from the manual) | ASR, LOOP, 0 to 5 V | curve shape, time ranges, CV scaling |
| S&H, divider | behavioural | manual | levels, rate range, threshold, droop |

**What a datasheet gives and what it does not.** The AS3109 datasheet gives the chip's topology, its exponential
converter's scale and its buffers. It does not give the gain staging into the chip, the resonance loop and its
clipper, the compensation, how CV1, CV2, the mod wheel and the knob are summed and scaled, or the output stage. Those
set most of what the filter sounds like. So even the grey box is mostly fitted, and **the measurement protocol
validates all three approaches the same way**: a ported part, a grey box and a black box each pass or fail on the
same numbers against the same captures. A white box claim only buys a better starting point for the fit.

## 4. Fidelity: the measurement protocol

### 4.1 Principles

- **Same stimulus, both sides.** Every test is a score: MIDI events with times, and the knob state written down.
  The score drives the Bullfrog at the studio and the emulation at the desk. The emulation is rendered offline from
  the same score (section 4.8), never played live into a recorder.
- **Measure results, not knobs.** Knob positions are not calibrated and are read off a photo to about 5 degrees
  (INFERRED). So a model parameter is set from what the take measured (a fitted cutoff in Hz, a fitted time constant
  in ms), never from "the knob was at 1 PM". Knob position only maps a model's knob to a measured value, and only
  the extremes and 12 o'clock are trusted as repeatable.
- **The unit against itself first.** A **repeatability block** (section 6, block R) is recorded at the start, after
  30 minutes of warm-up, at the middle and at the end: the same 9 notes, one noise burst, one filter sweep. The spread
  across those four gives each measure's noise floor. **Every threshold below is the larger of the stated number and
  twice the unit's own spread.**
- **One unit is one unit.** Unit to unit spread is unknown and stays unknown until a second Bullfrog is measured.
  The model targets the studio's unit and says so.
- **The analysis is checked before it is believed** (the project's rule: a check that cannot fail is the worst
  control). Every analysis script runs first on synthetic signals with known answers (a sine at a known cent offset,
  a filter with known fc and Q, an envelope with known time constants), including negative controls that must fail.

### 4.2 VCO: tuning, tracking, shape

| measure | stimulus | how | pass |
| --- | --- | --- | --- |
| tracking | MIDI notes every 3 semitones over the whole range (8 octaves, about 33 notes), held 2 s, sine only, SHAPE at 12 | frequency of each note by fitting a sinusoid's phase slope over the middle 1 s (resolution well under 0.1 cent on a clean tone); cents error against equal temperament after anchoring one note | model within **5 cents** of the unit at every note after the same anchor (pitch discrimination for steady tones is a few cents at mid frequencies; MEMORY, general psychoacoustics) |
| drift | block R notes at four times | cents change per note between blocks | modelled drift depth within a factor of 2 |
| shape | each of 11 marked SHAPE positions, one note per octave, SINE OUT and PULSE OUT on separate L-12 channels at once | harmonic amplitudes 1 to 20 by FFT on whole cycles; pulse duty from the zero crossings | harmonics within 30 dB of the fundamental: **within 1 dB**; weaker ones within 3 dB; duty within 1 percentage point |
| bend | pitch wheel full up and down on one note | cents | within 5 cents |

### 4.3 VCF: response, resonance, self-oscillation

| measure | stimulus | how | pass |
| --- | --- | --- | --- |
| magnitude response | (a) internal noise (NOISE LVL only, MIX OUT into VCF) at 5 CUTOFF positions x 4 RESONANCE positions; (b) where the level can be set safely, an exponential sine sweep from the L-12's output into VCF AUDIO IN at two levels | (a) averaged output spectrum divided by the averaged spectrum of the same noise recorded with the VCF bypassed (noise straight into the VCA): the path de-embedded; (b) Farina deconvolution, which also separates harmonic distortion from the linear response | fit a 4 pole model's fc and resonance; model within **1 dB** from the passband down to -30 dB, peak frequency within **2 %** (about 35 cents), peak height within **1.5 dB**, slope one octave above fc within **2 dB** of the unit's |
| passband loss | same takes | level at 50 Hz against resonance | within 1 dB at each resonance |
| self-oscillation and cutoff law | no audio in, resonance past 3 PM, mod wheel CC 1 stepped 0 to 127 in 16 steps, 2 s each | frequency and level per step | frequency within **10 cents** per step after anchoring one; level within 1.5 dB |
| 1V/oct tracking | needs a CV source into CV2 IN: the GP8413 (second visit) | frequency per volt | octave spacing within 10 cents over 5 octaves |
| saturation | the sweep at two levels | THD per frequency | within 3 dB of the unit's THD per band |

### 4.4 Noise, mixer, VCA, envelopes, S&H, divider

| section | stimulus | how | pass |
| --- | --- | --- | --- |
| noise | 60 s of NOISE OUT | third-octave spectrum 31.5 Hz to 16 kHz, amplitude histogram | each band within **1 dB**; crest factor within 1 dB |
| mixer | each level knob at 5 marked positions, a held note | RMS per position | law within 1 dB at each position; clipping onset within 2 dB |
| VCA law | EG 1 OUT into VCA CV1 (CV1 LVL full, OFFSET full CCW) on a steady sine, slow attack and release | output envelope against the EG shape captured on its own (below) | gain law within 1 dB over the top 40 dB |
| VCA bleed | OFFSET full CCW, no CV, loud input | level | within 3 dB |
| envelopes | MIDI gates of 50 ms, 500 ms, 3 s at 5 ATTACK x 5 RELEASE marked positions; LOOP at the same 25 | the EG through the VCA on a steady sine (above), corrected by the measured VCA law; or EG 1 OUT straight into an L-12 input with the input's high pass (a first order corner, measured with a step) inverted for segments under about 1 s | each segment's time constant within **10 %** (a duration difference under about 10 % is hard to hear, MEMORY, Weber fraction for duration), curve residual under 3 % of full scale, loop period within 5 % |
| S&H | NOISE OUT into S&H CV IN, S&H OUT into VCO 1V/OCT, RATE at 5 positions | step rate, step distribution, droop over a hold | rate within 5 %; droop modelled only if over 5 cents per second |
| divider | VCO pulse into IN at 4 pitches, /2 to /16 into the mixer via IN 1 to 3 | frequencies, duty, levels, aliasing | exact ratios; level within 1 dB; alias components below -60 dB relative to the fundamental or as low as the unit's |

### 4.5 Delay

| measure | stimulus | how | pass |
| --- | --- | --- | --- |
| time | a 5 ms click (MIDI gate with zero attack and release) at 6 marked DELAY TIME positions, DRY/WET full wet | onset times of repeats | within **2 %** |
| feedback | 4 FEEDBACK positions at 2 times | dB lost per repeat, spectrum of each repeat | per repeat loss within **0.5 dB**; the low pass corner of the 5th repeat within 10 % |
| noise and colour per time | WET OUT, no input, at 6 times | noise spectrum | within 3 dB per band |
| runaway | FEEDBACK full CW, 20 s | level and spectrum of the self-sustained sound | level within 2 dB; character to the ABX |
| time change | the knob turned by hand during a held note | pitch glide of the repeats | to the ABX only (a hand turn is not repeatable) |

### 4.6 The whole voice, and listening

**Reference patches** (section 6, block P): 8 patches built from the manual's own patch pages so anyone with a
Bullfrog can rebuild them, each played by the same 20 s MIDI phrase.

**Numbers on the whole voice**: integrated loudness per phrase with `ffmpeg -af ebur128` as the cast does
(`.claude/skills/positron-cast/SKILL.md` section 9), **within 1 LU**; a band envelope distance (third-octave bands,
50 ms frames, time aligned per note onset) **under 2 dB mean and 6 dB at the 95th percentile**. These are proposals
to be tightened once the unit's repeatability is known.

**Listening: a blind ABX page.** A is the Bullfrog recording, B the emulation's render of the same score, X one of
them at random. Both loudness matched to 0.1 LU before the test, because louder reads as different. Listener plays
A, B and X as often as wanted, answers, no feedback until the end. Results are kept per listener, per patch, per
model version (where they are kept is the page's build, not this plan; `demo/radio/cast/votes-2026-10-18.json` is
the precedent for keeping listening judgements in the repo).

How many trials (MEASURED with a binomial tail in `node` today):

| trials | correct needed | chance of passing by guessing | chance a listener who is right 70 % of the time is caught | 80 % |
| --- | --- | --- | --- | --- |
| 16 | 12 | 3.8 % | 45 % | 80 % |
| 25 | 18 | 2.2 % | 51 % | 89 % |
| 30 | 20 | 4.9 % | 73 % | 97 % |

- **One listener, one patch: 16 trials, 12 or more correct means they hear a difference.** 16 trials is about 10
  minutes with 6 s clips (INFERRED), short enough not to tire.
- **A patch passes ("not reliably told apart") only when pooled over listeners it reaches at least 100 trials with 58
  or fewer correct.** 59 of 100 is already significant at 4.4 %; 58 of 100 bounds the true rate at about 68 % (95 %
  upper limit), which is the honest sentence: listeners were right at most about two times in three. A failure to
  reject on 16 trials is not a pass; it is too few trials.
- Listeners: the owner, the studio's people, anyone at a desk with headphones. Studio monitors and headphones both,
  recorded per trial.

### 4.7 Tools (all `.mjs`, no Python)

| tool | does | exists? |
| --- | --- | --- |
| a WAV reader and writer (24 bit, multichannel) | files in and out | to write, small |
| FFT (float magnitudes) | spectra | `demo/shell/spectrum.mjs` is an AnalyserNode clone returning bytes; reuse its window, add a float output |
| sinusoid frequency fit | cents per note | to write |
| sweep deconvolution | filter response and distortion | to write |
| noise transfer by averaged spectra | filter response from noise | to write |
| model fitting (Nelder-Mead) | fc, Q, time constants, laws | to write |
| loudness | LUFS, LRA | `ffmpeg ebur128`, as `workers/cast/gate.mjs` uses |
| the report | PASS or FAIL per check per take, JSON plus a page | the shape of `workers/cast/gate.mjs` and `demo/radio/cast/renders/renders.json` |
| the score player | MIDI out with a click on a spare L-12 channel at every stimulus for alignment | to write; Web MIDI in a page or node on the laptop, decided when built |

Where these live is a `LAYOUT.md` question; `rig/bullfrog/` is the likely home (INFERRED).

### 4.8 The emulation side, and the owner's sound discipline

- **Rendering**: the emulation renders the same scores offline. The cast already renders SuperCollider in a
  container (`workers/cast/gate.mjs`, Debian scsynth); the same image renders the Bullfrog scores. Once per model
  version, the same score is also played in headless Chrome (muted, closed after) and nulled against the container
  render: core UGens on both should cancel to under -60 dB (INFERRED), which is the proof that the tab sounds like
  what was measured.
- **The cast's rules apply as they are** (READ, `.claude/skills/positron-cast/SKILL.md`): changes are batched, a
  version is rendered (here: all reference patches and the section scores, about 20 minutes of audio), measured by
  the report, the owner listens, then it deploys. No live sound patching; change only the sound that was asked for.

## 5. Sampling against modelling (*"Ideally sample it?"*)

### 5.1 What sampling can capture

- **Fixed reference patches, multisampled across pitch.** The Bullfrog is monophonic and has **no velocity** (p.74),
  so a patch is pitch times gate length. 8 patches x 25 notes (every 3 semitones over 6 octaves) x 2 gate lengths
  (short, and long enough for sustain and release) x 2 round robins (the drift is part of the sound) = **800
  samples**, about 7 s each with release and gap: **about 95 minutes of recording**, unattended once a patch is set.
  With knob setting and photos, 8 patches take about 2 hours. At 48 kHz, 24 bit, mono, about 8.6 MB a minute: under
  1 GB.
- **Single cycle waveforms per SHAPE position**: 11 positions x 8 octaves, sine and pulse at once on two channels:
  88 takes of 2 s, 3 minutes of audio, 15 to 20 minutes of turning and photographing. These become `VOsc` wavetables.
- **Noise**: 60 s. **The delay's colour**: impulse responses at 6 times x 4 feedbacks, 24 takes, 4 minutes of audio.

### 5.2 What it cannot

- A filter or resonance **sweep**: a sample has the knob where it was.
- **Envelopes reacting to gates**: legato, retrigger mid-release, LOOP held by a gate; a sample has one gate length.
- **Any patch not recorded.** A semi-modular is played by patching; 8 patches of 36 jacks is a small fraction.
- **CV modulation**: S&H into pitch, EG into FM, audio into CV, feedback patches.
- **The interaction** of sections: the same filter setting sounds different with a different mixer level.

### 5.3 The hybrid, and what positron already has for playback

The same visit yields both: the reference recordings are the sample set, the single cycles are the VCO's
wavetables, the filter responses are the VCF's fit, the delay impulses are the delay's fit. The model's signal path is
modelled; some of its building blocks are sampled.

Sample playback already in positron (READ): `demo/code/sampler.mjs` (the `/nola/` core: R2 files under `/media/`,
`nearestIn` note mapping, 64 voices, per instrument note lists), `demo/code/sc-sampler.mjs` (the same sets on wasm
scsynth with the board's `posSampler1/2` SynthDefs, `PlayBuf` plus `EnvGen`, the same defs as
`rig/board/norns/possampler-defs.scd` on the Pi), `demo/shell/rt-sampler.mjs` (the `sampler` node on `/connect/`),
`demo/shell/rt-player.mjs` and `/granulator/` (loops of recordings), `demo/shell/looper.mjs`. A Bullfrog patch set is
a new entry beside `PIANO` and `RHODES` with its own note list, played mono with highest note priority to match the
instrument (p.74). About 4 to 6 hours once the files exist (INFERRED).

### 5.4 Recommendation

**Model first, sample on the same visit.** The sampled player is the quickest thing that sounds exactly like the
Bullfrog, and it is needed anyway as the A side of the ABX; it is built as soon as the recordings exist, before the
model is good. But it is a preset player of 8 patches. What the owner asked for is the Bullfrog, which is the thing
you patch, so the model is the product and the samples are its ground truth and its parts.

## 6. The studio visit: a checklist for one person, one visit

**Who**: one person at the studio (the owner or one of the studio's people), with a laptop prepared at the desk.
**How long**: about 4 hours, including 30 minutes of warm-up.

### 6.1 Bring

- The laptop with the score player and a printed take sheet (take number, block, knob positions as clock times,
  minutes since power on, notes).
- USB-C cable (laptop to the Bullfrog's USB MIDI); a DIN MIDI cable as spare.
- 6 cables 3.5 mm TS to 6.35 mm TS (Bullfrog jacks into L-12 line inputs), 2 cables 3.5 mm TRS to 2 x 6.35 mm (back
  AUDIO OUT, in case it is stereo; not stated), 1 cable from an L-12 output back into an L-12 input (the click).
- The Bullfrog's own patch cables (at least 10), its PSU, every voice card it has.
- Masking tape and a fine pen for knob marks; a phone on a stand or tripod straight above the panel.
- A blank SD card for the L-12 (32 GB or more).

### 6.2 Set the L-12 once, write it down, never touch it again

- 48 kHz, 24 bit, multitrack recording to SD (96 kHz if the L-12 offers it for the channels used; record which).
- Every used channel: EQ flat, LOW CUT off, COMP off, EFX send at zero, pan centre, fader at 0 dB, phantom off.
- Gain: start at minimum. Play the loudest test (all three mixer levels full, filter open, VCA full), raise gain until
  peaks sit near -12 dBFS. **Photograph every gain knob.** A gain changed mid-session breaks every level comparison.
- The front jacks' output levels are not stated anywhere (manuals.md); the voltmeter or the scope reads one before it
  goes into the L-12, and nothing that reads over about 3 V peak goes into a line input at high gain.
- Calibrate once: a steady 100 Hz sine at AUDIO OUT, read in AC volts on the В7-26 and recorded, so dBFS maps to
  volts.

### 6.3 Channels

| L-12 input | from | why |
| --- | --- | --- |
| 1 | back AUDIO OUT | the instrument as heard |
| 2 | SINE OUT | the raw sine, no filter or VCA |
| 3 | PULSE OUT | the raw pulse |
| 4 | NOISE OUT or EG 1 OUT (per block) | noise; or an envelope through an AC input, corrected later |
| 5 | WET OUT or VCF OUT (per block) | the delay alone; the filter alone |
| 6 | click from the laptop via the L-12 output | alignment of every take to the score |

### 6.4 Blocks, in order

| block | what | hands needed | MIDI scripted | about |
| --- | --- | --- | --- | --- |
| 0 | power on, voice card photo, serial and firmware sticker photo, back panel photo; set L-12; warm up 30 min while photographing | yes | no | 30 min |
| R | repeatability: 9 notes, a noise burst, a mod wheel sweep with resonance at self-oscillation | set once | yes | 5 min, repeated 4 times |
| V | VCO tracking (33 notes), bend | no | yes | 5 min |
| S | SHAPE at 11 marked positions (tape marks at full CCW, 8, 9, 10, 11, 12, 1, 2, 3, 4, full CW), photo at each, one note per octave | yes | yes | 20 min |
| N | noise 60 s; mixer knob laws (3 knobs x 5 marks) | yes | yes | 15 min |
| F | VCF: noise through it at 5 cutoff x 4 resonance marks, photo each; self-oscillation by mod wheel; the sweep from the L-12 if levels allow | yes | yes | 40 min |
| E | envelopes: 5 x 5 attack and release marks, three gate lengths, then LOOP; VCA law take | yes | yes | 40 min |
| D | delay: 6 time x 4 feedback marks, clicks; WET OUT noise per time; one runaway; one hand turn | yes | yes | 25 min |
| H | S&H at 5 rates; divider at 4 pitches | yes | yes | 15 min |
| P | 8 reference patches (manual pp.38, 39, 43, 53 and the Acid Bassline, Organ and Wind and Stars cards if present), each photographed, each played by the 20 s phrase and the sample set (section 5.1) | yes | yes | 2 h if the sample set is taken; 30 min without |

**Files**: the L-12 names its own; the take sheet maps each L-12 project folder to a take as
`bf-<yyyymmdd>-t<nnn>-<block>-<variant>` (for example `bf-20261215-t042-F-cut3-res2`), and the laptop's score player
writes the same name and the score it played into a JSON beside it. Every photo has the take sheet's take number in
frame.

### 6.5 What the laptop automates, and what it cannot

- **Over MIDI, today**: note (VCO pitch), gate (both envelopes, S&H in GATED, the sequencer's GATE clock), pitch
  wheel, mod wheel (VCF cutoff). So tracking, self-oscillation against cutoff, envelope gates, clicks for the delay,
  and every reference phrase are scripted and repeatable.
- **Not over MIDI**: SHAPE, resonance, mixer levels, envelope times, delay time and feedback, S&H rate. Each is a
  knob, set by hand at a tape mark and photographed.
- **With the GP8413 wired (second visit, about 2 hours)**: 0 to 10 V into SINE SH CV, PWM CV, FM IN, VCF CV1 and CV2,
  VCA CV, ATTACK CV, RELEASE CV and 1V/OCT turns the hand-set sweeps into scripted ones and measures every CV
  scaling the manual leaves out (manuals.md, "not stated anywhere"). Negative voltages are out of its range.

## 6b. Quirks to listen for at the studio, and which engine models each better

Asked 2026-12-09: *"note what in bullfrog hw testing we can find more quirks. can they be modelleed in faust beter?"*.
An analogue instrument's character is mostly its quirks: what it does wrong, at the edges, and between sections. The
visit (section 6, cut to about an hour) measures the core; these are listened for and noted on the take sheet during
it, with a phone recording when one shows up, and a short extra take only where marked. "Faust" means the one-program
port (one-sample feedback, every section in one graph); "SC" means the SuperCollider engine (block-based, 2.7 ms
between sections). INFERRED from how such circuits usually behave, none measured on this unit.

| section | quirk to listen for | how to hear it at the panel | better in |
| --- | --- | --- | --- |
| VCO | warm-up drift and slow wander | the start and end repeat takes (R) already catch it; note minutes since power on | either (a slow random walk) |
| VCO | tracking error at the extremes | the tuning take (V) catches it | either (a table) |
| VCO | exponential FM shifting the pitch, not only adding sidebands | FM IN from the pulse at FM 12 o'clock, by ear against FM 0 (extra take, 30 s) | Faust: audio-rate FM inside one graph; SC is fine inside one synth only |
| VCO | the pulse's edges and DC: tilt, overshoot, a thump when SHAPE moves | scope on PULSE OUT, a photo | either |
| Mixer | soft clipping when all three levels are up | turn all three to full, by ear | either (a waveshaper) |
| Mixer | bleed: a channel heard with its level at zero | sine at 0, pulse at 0, listen at full volume | either |
| VCF | bass loss as resonance rises (the classic ladder trait) | the F block's band levels show it; also by ear on the p.39 patch | Faust: it comes out of the real resonance loop; SC fakes it with a gain law |
| VCF | self-oscillation: level and pitch against cutoff, how input pulls it, the ping on a gate | p.39 "singing" patch, sweep CUTOFF slowly, then patch MIX OUT in (extra take, 1 min) | Faust: the nonlinear ladder does it; SC only imitates it |
| VCF | input drive: grit when the mixer is hot | all three mixer levels up into the filter, resonance at 0 | Faust (the drive sits inside the loop) |
| VCF | CV feedthrough: a click or thump when an envelope opens the cutoff fast | EG 1 at fastest attack into CV1, VCO levels at 0 | Faust (one sample); SC would land it 2.7 ms late |
| VCA | bleed when closed, and the closed noise floor | VCA OFFSET at 0, volume up | either |
| VCA | thump on fast envelopes (CV feedthrough) | EG at fastest attack and release into CV1, no audio in | Faust |
| Delay | warble and pitch glide while DELAY TIME turns | turn DELAY TIME during a held note (extra take, 30 s) | Faust: a fractional delay with its clock modulated per sample |
| Delay | dark repeats, noise and pumping on the repeats (PT2399 style companding) | feedback at 12 o'clock on a short click | either; the pumping is easier in Faust |
| Delay | runaway at high feedback: how it saturates | feedback full, by ear | Faust (the saturation inside the loop) |
| Envelopes | the curve's shape, retrigger mid-release, the loop's fastest speed | gate by hand quickly; LOOP with both knobs at minimum | either |
| S&H | droop between samples, clock jitter | slow RATE with a fixed CV in, scope | either |
| Divider | double-counting on slow or noisy inputs near +3 V | a slow LFO-like EG loop into IN | either |
| Whole | power or ground interaction: pitch dipping when the VCA opens loud | a held note, VCA opening and closing | Faust (one graph, a shared "supply" signal) |
| Whole | the speaker's own colour (manual: plugging AUDIO OUT mutes it) | out of scope: we record the line out | neither |

Summary: Faust models better every quirk that lives inside a feedback loop or between sections at audio rate (the
filter's resonance, drive and self-oscillation, CV feedthrough thumps, the delay's warble and runaway, FM, supply
interaction). Drift, tracking, curves, bleed and noise are equal in both. The four extra takes marked above add about
3 minutes of recording to the visit; the rest is listening and a note on the take sheet.

## 7. Order of work

1. **Tools first, on synthetic signals** (section 4.7), each with negative controls. No visit until the analysis
   reads a known filter and a known envelope correctly.
2. **The score player and a dry run at the desk** against a stand-in: the emulation's first rough cut played as if
   it were the Bullfrog, recorded through an audio loopback, so the visit is not the first time the pipeline runs.
3. **Visit 1**, MIDI only (section 6).
4. **The sampled reference player** (section 5.3) from block P: the A side, and the first thing the owner hears.
5. **Smallest useful model: VCO plus VCF on reference patch 1** (pulse into the VCF, resonance about 1 PM), with
   `MoogFF` wrapped as in 2.4. Report against 4.2 and 4.3, then the ABX on that one patch.
6. **If the filter fails**: the OTA cascade UGen (Faust, the Pi first, then a rebuilt SuperSonic wasm). This is the
   most uncertain step in cost.
7. **The rest of the voice**: noise, mixer, VCA, envelopes, delay, S&H, divider, the connection-only voice cards,
   each against its rows in section 4, then all 8 reference patches through the ABX.
8. **Visit 2** with the DAC: CV scalings, VCF 1V/oct, scripted SHAPE sweeps; refit.

**Honestly out of reach, or not yet:**
- Exact knob positions: the model maps knobs to measured values at marks; between marks it interpolates.
- Unit to unit spread: one unit.
- Audio-rate feedback patches across sections (VCF OUT into FM IN, mixer into its own inputs): every cable between
  SynthDefs is a block late (2.7 ms), which changes those sounds. A known loop can be built inside one SynthDef; an
  arbitrary patched loop cannot.
- The resonance loop's real circuit and the VCO core: black box unless Erica shares a schematic.
- The Sampler/Looper card's firmware: behaviour only.
- The built-in speaker: out of scope; the line out is the reference.
- Slow envelope shapes without a DC coupled input: the AC correction holds for segments under about 1 s (INFERRED);
  longer ones need the scope by eye or a DC coupled ADC.

## 8. Cost

| item | hours |
| --- | --- |
| analysis tools with synthetic tests and negative controls | 12 to 16 |
| score player, click alignment, take naming, dry run | 5 to 7 |
| visit 1 (one person at the studio) | 4, plus travel |
| sampled reference player | 4 to 6 |
| VCO plus VCF on patch 1, fit and report | 10 to 14 |
| OTA cascade UGen (Faust for the Pi, rebuilt wasm for the tab), only if needed | 15 to 25, least certain |
| the rest of the voice and the connection-only cards | 15 to 20 |
| ABX page and its storage | 5 to 7 |
| listening rounds (owner and studio, 100 pooled trials per patch over 8 patches is about 50 listener-minutes per patch) | spread over weeks |
| visit 2 with the DAC, refit | 2 at the studio, 4 to 6 at the desk |
| **total** | **about 75 to 95**, plus the two visits |

Hardware: none required for visit 1 beyond the studio's own (L-12, scope, voltmeters, counter). About 30 EUR of
3.5 mm to 6.35 mm cables. The GP8413 is already ordered (voltergeist). Optional: a DC coupled ADC for slow envelopes
(an ADS1115 on the Pi, a few EUR, INFERRED adequate at 860 samples a second for segments over 10 ms).

## 9. Not settled

- **The delay chip.** PT2399 is inferred from the 30 to 340 ms range; the datasheet figures are from memory. A photo
  of the board or one question to Erica settles it.
- **Whether `MoogFF` can pass the filter thresholds.** If not, the custom UGen's cost and whether SuperSonic's build
  can take one are untried.
- **`sclang-lite`'s gaps**: about 15 UGens to add, and whether a bus number can be a control into `Out` and
  `InFeedback` (the panel plan's open question).
- **Back AUDIO OUT stereo or mono, output levels, the front jacks' levels**: not in any document; the visit reads
  them.
- **The "two configurable CCs" in `manuals.md`**: not on p.74 as cited.
- **The thresholds**: proposals, argued from general hearing limits (some from memory) and to be raised to twice the
  unit's own spread where that is larger. They are fixed before the first comparison and not moved to make a model
  pass.
- **Which voice cards the studio has**: a photo on the visit.
- **Whether Erica would share the VCF and delay schematics**: not asked.
