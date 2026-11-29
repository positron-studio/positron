# How Kurenniemi's DIMI-O sounded, 1971: what the page's organ should be

Status (2026-11-29): a reading and a measurement, for /devices/dimi/'s voice. Asked: *"look deeper of kureniemis sounds
at that time, organ is getting to nerves"*. READ = Ojanen 2020 (`research/ojanen-ekis-thesis.md`), MEASURED = the 1971
Yle film's audio (youtube -k1vEyIPB5o, downloaded to the session scratchpad only, never committed or hosted),
INFERRED = reasoned, untested.

## Read

- **Square waves, shaped by filters.** "The waveform of Kurenniemi's instruments was mainly square, and most of them
  included filters. The alteration in sonic character was to be produced with subtractive synthesis via filtering the
  harmonic structure of the sound." (ch. 7.1.6)
- **No envelope generator** on the DIMI-A: "the instrument does not have an envelope generator and thus the dynamic
  alteration has to be programmed" (p. 166 area, ch. 6), "everything should be programmed" (ch. 7). Notes switch.
- **DIMI-A controls** (p. 164): two tone generators, eight octaves, vibrato speed and depth, note bending up or down,
  ring modulator, eight band-pass filter banks switched on or off, volume.
- **DIMI-O** (p. 166): four-octave chromatic keyboard, 32 x 48 memory, memory input from keyboard, camera, or "a
  combination of their data according to different logical conditions"; in the logical product mode "any particular
  tone is heard only if the corresponding note is present both in the memory and in the video signal", so the camera
  "pick[s] the sounds from the air". "The instrument can be preprogrammed with frequency/note data, with different
  melodies or harmonies".

## Measured (the film, strongest spectral peaks, 0.4 s windows)

| at | peaks (relative dB) | read as |
| --- | --- | --- |
| 2:30.2 | 179 (-2), 226 (0), 267 (-2); 354, 448, 533 | a major triad, 1 : 1.26 : 1.49, and the same an octave up |
| 2:45 | 179, 226, 267, 354, 448, 533, 647 all within -7 dB | the triad in two octaves |
| 3:25 | 149 (0), 179 (-2), 237, 299 (-5), 422 (-8) | a different chord |
| 3:52 | 132 (0), 158 (-10), 188 (-4), 316 (-2), 844 (-4) | a minor triad, 1 : 1.2 : 1.42, octaves above |

- **Third harmonics are present but weak:** 3 x 179 = 537, 3 x 226 = 678, 3 x 267 = 801 at -16 to -29 dB. A raw square
  has its third at -9.5 dB. So a **square through a low-pass filter**, as the thesis says.
- The pitches sit between semitones (179 Hz is between F3 and F#3); read as tape or film speed, not a tuning.

## What this means for the page's organ (INFERRED)

- The grating comes from two things the original did not do: **every row a chromatic semitone apart, all sounding at
  once** (a body lights neighbouring semitones, so clusters beat), and **a 1 s swell and release** smearing them.
- The film's chords inside a chromatic 48-note memory fit the product mode: **a preprogrammed harmony in the memory,
  the camera picking from it**. The dancer chooses when and which register, the stored chords choose what.
- So: a square voice through a low-pass (cutoff a few times the fundamental), switched with a few milliseconds of
  ramp and a short tail, and a memory preset of chords that product mode picks from.

## The film's chords, detected (MEASURED 2026-11-29)

Chroma from the 12 strongest peaks (70 to 1400 Hz) in 0.5 s windows across the whole film, matched to the 24 major and
minor triads, after a tuning offset of +16 cents from A440 was taken out; runs of 1 s or more kept, confidence mostly
0.7 to 0.85. The dance, about 2:29 to 4:00:

| time | chord | held |
| --- | --- | --- |
| 2:29 to 2:47 | F | about 16 s |
| 2:47 to 2:51 | B flat | 4 s |
| 2:51 to 3:07 | D flat | about 16 s |
| 3:07 to 3:12 | C | 5 s |
| 3:17 to 3:35 | B flat (one Dm window) | about 18 s |
| 3:43 to 3:58 | A flat | about 15 s |
| 4:00 | G | |

- Only major triads, held 5 to 18 s, sliding by steps and thirds: +5, +3, -1, -2, -2, -1 semitones.
- INFERRED: one major triad stored in every column, the dancer picking from it, the operator moving the DIMI-O's
  semitone transpose by hand. Harmony slow and by hand, rhythm and register from the movement.
- So the page's chords preset should be one major triad held, with the film's sequence F, B flat, D flat, C, B flat,
  A flat, G as transpositions, not a four-chord cycle every 8 steps.
