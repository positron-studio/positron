# DIMI-O, the sound and the written sources (2026-11-29)

Asked: *"https://www.youtube.com/watch?v=d-yHULQ2V5c is better copy and it shows notes are piced only from black bar?
dunno how 90c works. also latter rbg? do deeper analysis."* This file is the audio and documents half; the picture,
frame by frame, is another agent's. The audio was downloaded to the session scratchpad only, never into the repository.

Labels: MEASURED (numbers and timestamps, this film's audio, ffmpeg plus node STFT, 4096-point window at 22.05 kHz, hop
23 ms), READ (source and page), INFERRED (reasoned, untested).

## 1. What the film's sound is, section by section (MEASURED)

| time | what it is | evidence |
| --- | --- | --- |
| 0:00 to 2:28 | narration, speech | formant glides and syllable onsets in the spectrogram, ET concentration R 0.12 to 0.32 (no locked grid) |
| 2:29 to 4:00 | stacked chords, held, pulsed | horizontal partials, R 0.66 to 0.71, offset +30 to +40 cents |
| 4:00 to 6:00 | mixed, fewer clear notes, pulsing chord at 4:28 | R 0.07 to 0.59 |
| 6:15 to 6:40 | a few notes, high register | R 0.59 to 0.65 |
| 6:45 to 7:45 | a separate take, tuning offset jumps to about -32 cents | R 0.37 to 0.60 |
| 7:25 to 9:15 | dense chromatic clusters | 15 to 19 semitones at once |
| 9:15 to 10:15 | the -35 cent take again, notes entering one by one upward | R 0.29 to 0.56 |
| 10:15 | silence, the end | -48 dB |

**The pitches sit on a 12-tone equal tempered grid, shifted as a block.** MEASURED at 9:28 to 9:31: seven notes entering
in turn read -2.34, -1.35, -0.38, 1.65, 3.63, 4.60, 6.66 semitones from A440. The fractional part holds within 0.03 of a
semitone across all seven, so the steps are equal semitones and the whole is about 35 cents flat. The 2:29 to 3:45 music
is about +36 cents sharp by the same measure (the earlier chord pass found +16 cents with a different window). Two takes
roughly 0.7 semitone apart: INFERRED as different tape or film transfer speeds, not a tuning of the instrument.

**Range heard:** F2 (about 87 Hz at the shifted tuning) to about B6 (about 1.9 kHz); most notes F3 to F5. The DIMI-O's
four octaves (48 notes, READ, thesis p. 166) fit this.

**Polyphony, two clearly different kinds (MEASURED, semitones held for at least 60 % of a 0.5 s window, 3rd and 5th
harmonics removed):**

- **Chords** in 2:30 to 3:20: 2:30 `F3 A3 C4 D#4 F4` (5), 2:45 the same doubled up to F5 (8), 2:50 `F G# A# D` stacked (9),
  3:05 and 3:20 13 to 14 notes, still triad-shaped across three octaves. The earlier file's chord sequence F, B flat,
  D flat, C, B flat, A flat, G belongs here.
- **Clusters** in 7:50 to 9:20: 7:50 18 notes F3 to G#5, 8:20 19 notes F3 to F5 with every semitone from A3 to D#5 present,
  9:05 18 notes, 9:20 19 notes D4 to C6, chromatic. This is a large lit area on a 1-bit grid where every row is a
  semitone: no stored harmony filtering it.
- INFERRED: the first is the logical product mode (a stored harmony, the picture picking from it), the second is the
  camera mode (the picture is the memory). The film appears to show both modes.

**Notes switch, they do not swell.** Chord changes at 2:43.6, 2:47, 2:50, 2:53.6 and 2:57 are vertical edges in the
spectrogram, about 3.3 to 3.6 s apart there (MEASURED). Held notes are amplitude-pulsed at the step rate, each step
re-gating the same note (visible as vertical striations on unchanged partials).

**Step rate (MEASURED by autocorrelating spectral flux in 10 s windows; only the strong ones are trusted):**

| at | period | strength | read as |
| --- | --- | --- | --- |
| 4:30 to 4:40 | 0.163 s (6.1 steps/s), harmonics 0.348, 0.511 | 0.65 | fast steps over a held 9-note chord (zoom 4:28 shows about 12 pulses in 2 s) |
| 3:40 to 3:50 | 0.348 s | 0.36 | |
| 7:30 to 7:50 | 0.325 to 0.372 s | 0.29 to 0.32 | a single note near 450 Hz pulsing, about 9 pulses in 2.9 s at 7:34 |
| 2:40 | about 0.35 s | 0.12 | weak |
| 3:00 | 0.975 s | 0.22 | slow |

So at least two clearly different rates, about 0.16 s and about 0.35 s, a ratio near 2.1, and possibly a third near 1 s.
INFERRED: these are two (perhaps three) of the five speeds, and the speeds may be spaced by about an octave. A 32-step
sweep would then last about 5.2 s at the fast rate and about 11 s at the 0.35 s rate. Not settled: the flux of a dense
cluster is noisy, and the rate inside the narration-free gaps is the only clean reading.

**Two pitch glides that are not on the grid (MEASURED):** 2:40 to 2:44, one partial slides smoothly from 12.4 to 7.2
semitones above A4 (about 900 to 670 Hz) in about 2 s, with a second partial following higher; continuous, no steps.
INFERRED: either the continuous transpose (thesis: "transposed either by semitones or continuously when the memory
content runs upwards or downwards") or a tone generator swept by hand. The 9:28 "rising fan" is NOT a glide: it is notes
added one at a time on the semitone grid.

## 2. How the DIMI-O picked notes, from the documents

- READ, Ojanen 2020 p. 166: keyboard (four octaves, chromatic), video camera, video monitor, a **32-step sequencer with
  full 48-note polyphony**, a control panel. Memory 1,536 bits (32 x 48). Sequencer runs both directions at five speeds,
  or the pointer is stepped by hand. Memory written from keyboard, camera, or "a combination of their data according to
  different logical conditions"; product mode: "any particular tone is heard only if the corresponding note is present
  both in the memory and in the video signal". Content can be transposed by semitones or run upward or downward.
  "The video-camera image is converted into black and white areas. Depending on the control-panel selection (e.g.
  luminance threshold and black or white dial), either light or dark areas of the image trigger the signal."
- READ, p. 166: two operators; documentary footage usually does not show the one at the panel, so analysis from the
  dancer alone is "a simplified description" (citing Niemelä 2019, 109 to 110). The transpose and mode changes heard in
  section 1 are this hidden operator.
- READ, p. 141: the camera and monitor were added "to enhance the readability of the memory content"; first idea was to
  "use a camera to read the graphic notation and then convert it into music"; Hannu Viitasalo designed much of the video
  technology. p. 204: the luminance threshold "trigger (bang-bang) circuit"; Ruohomäki and Vesterinen pointed the camera
  at moving clouds to trigger notes stochastically. p. 204 to 205: Koivistoinen used it as "a real-time programmable
  barrel organ", and "not all the added notes fit the 32-step resolution".
- READ, Wikipedia (Erkki Kurenniemi) and 120years.net: 1-bit video input, 32 (time) by 48 (pitch). No source found today
  describes the scan circuit, the monitor's orientation, or colour.

**Is there a reading line, and do only the cells under it sound?** INFERRED, strongly: yes. A 32-step sequencer plays
one column at a time; the pointer is the address of that column. So "notes picked only from the black bar" is the
sequencer reading one column, and the bar on the monitor is the pointer's column made visible. The black or white dial
decides whether dark or light picture areas count as a note; it does not choose the bar. The audio agrees: chords held
and re-gated at a steady step rate, not the whole picture sounding at once.

**Why the monitor is turned 90 degrees.** INFERRED, not found in any source: a TV raster draws horizontal lines top to
bottom. Cutting a line into cells by a counter is the cheap axis, so one natural design samples 48 pitch cells along
each line and takes the 32 steps from the line count (or the reverse). With a landscape camera and monitor that puts
time down the screen and pitch across it. Turning the camera and the monitor 90 degrees puts time left to right and
pitch bottom to top, like a score, which is what p. 141 says the monitor was for ("readability of the memory content").
The picture agent's frame counts (lines per cell, which way the bar moves) can confirm or kill this.

**Colour and the later RGB look.** READ: the image is "converted into black and white areas" and the memory is 1 bit
per cell; nothing in the thesis or the web sources mentions colour. INFERRED: the RGB shapes near 9:40 are a video
effect of the film or the broadcast (a colouriser or keyer on the monitor feed, or a colour camera filming the screen),
not the instrument reading colour. The instrument went on in Lundsten's Andromeda studio until 2014 (READ p. 145), so a
later colour monitor is possible; undocumented.

## 3. dimi.mjs today against the original

| point | today (dimi.mjs) | verdict |
| --- | --- | --- |
| memory 32 x 48, row a semitone | `O_STEPS 32`, `O_NOTES 48`, MIDI 90 down to 43 | same |
| one column sounds at a time, all its lit rows together | `organColumn`, `columnTargets` | same |
| black or white dial and threshold | `organBits(lum, level, invert)` | same |
| modes camera, keyboard, product | `createMemory` modes, `cell` ANDs stored with live in product | same |
| both directions, five speeds, manual step | `tick(dir)`, `SPEEDS_MS` 500, 250, 167, 125, 62.5 ms | same in kind, rates INFERRED; film shows about 163 and 350 ms, the 350 ms one is not among the page's five |
| transpose by semitones | `transpose` | same |
| run up or down | rotates one row every `RUN_EVERY` 4 pulses, stepwise | different if the 2:40 glide is the run: the film's slide is smooth; unsettled |
| equal temperament | `mtof` from MIDI | same (film is ET, shifted as a block by tape speed) |
| switched notes, square through low-pass | `O_ATTACK` 4 ms, `O_RELEASE` 90 ms, cutoff 1.75 x | same in kind; the film re-gates a held note on every step, check the page does not merely hold it |
| stored chords for product mode | one C major triad in every column, film sequence as transposes | same as the film's 2:30 to 4:00; the clusters of 7:50 to 9:20 are camera mode, which the page also has |
| camera image to grid | person mask averaged into cells (`maskToOrgan`), or luminance | different: the original thresholded the raw video luminance, no segmentation |
| monitor turned 90 degrees, time across, pitch up | page draws time across, row 0 highest at top | same orientation as the turned monitor; the turning itself is missing (and unexplained) |
| colour | none read; the screen is a blue mono look | same as the instrument; the film's RGB is not modelled, and should not be as an input |
| two operators | one person at the page | missing; the page could give the panel (mode, transpose, speed) its own hands |

## Open, and what would settle it

- The five step rates: count bar movement per second in the picture at 4:30 and 7:34 (the picture agent's frames) and
  match to 0.163 s and 0.35 s here.
- Whether the 2:40 glide is the run: see whether the monitor's lit cells drift vertically at 2:40 in the picture.
- The scan axis behind the 90 degree turn: the DIMI-O documentation copy in the UHMRL archive (thesis Figures 74 and
  75, block diagram and control panel) is the source that would say; not seen.
