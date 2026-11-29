# DIMI-O, the notes and structure of the 1971 Yle film (2026-11-29)

Asked: *"can you not analyze audio to detect its notes / structure?"* Source: youtube `d-yHULQ2V5c`, audio and video in
the session scratchpad only, never in the repository. Builds on `research/dimi-o-sound-2026-11-29.md` (sections, cents
offsets, step rates) and `research/dimi-o-picture-2026-11-29.md` (parked pointer, rotated monitor, eight lines).

Method: ffmpeg to mono 22.05 kHz, node FFT, 8192-point Hann window (2.7 Hz bins, 0.37 s long), hop 20 ms. Spectral peaks
with parabolic interpolation, corrected per 5 s window by the measured take offset, snapped to the nearest semitone
within 30 cents. A note counts when it is within 14 dB of the frame's loudest peak and is not a 3rd harmonic (a note 19
semitones lower and 8 dB louder) or a 5th (28 lower, 12 dB louder), held in 3 of 5 neighbouring frames. Tables list
notes present in at least half the frames of each window. Scripts and PNG piano rolls (`p1.png` to `p4.png`, 2:25 to
10:25) are in the session scratchpad `notes/`, not here.

Labels: MEASURED (numbers from the audio or pixels), SEEN (a frame looked at, time given), INFERRED (reasoned).

## Tuning offset per 5 s window (MEASURED)

ET concentration R (1 = every peak on one grid) and the offset of that grid from A440:

| time | offset | R | reading |
| --- | --- | --- | --- |
| 2:30 to 3:50 | +40 drifting to +26 c | 0.4 to 0.8 | one take, the tape slowing slightly |
| 4:00 to 4:10, 5:00 to 5:20, 5:55 to 6:10 | none | under 0.1 | off the grid: glides or noise, no stable notes |
| 4:15 to 4:55 | +33 to +45 c | 0.3 to 0.7 | |
| 5:25 | about -7 c | 0.63 | the same notes as 6:29 shifted 0.45 semitone (MEASURED raw peaks): another speed |
| 6:15 to 6:35 | +35 c | 0.5 to 0.7 | |
| 6:40 to 8:00 | -30 to -35 c | 0.4 to 0.7 | |
| 8:05 to 9:15 | none | under 0.07 | the "clusters" are not on any semitone grid: noise-like or continuously gliding |
| 9:20 to 10:05 | -35 c | 0.4 to 0.7 | |

Correction to the earlier file: the 7:50 to 9:20 clusters read as 18 to 19 semitones because a broad band lights every
semitone bin; with R near 0 they are not chromatic chords of discrete notes. MEASURED. INFERRED: a noise or feedback
texture, or many gliding tones (the colour part is "experiments with optical feedback").

## 1. Piano roll, 2:29 to 4:05 (MEASURED, 2 s windows, offset-corrected)

| time | notes | chord |
| --- | --- | --- |
| 2:29 to 2:46 | F3 A3 C4 F4 (Eb4 at 2:35, A5 to C7 at 2:37 to 2:40) | F, F7 once |
| 2:47 to 2:50 | F3 G#3 A#3 D4 F4 G#4 A#4 | Bb7 |
| 2:51 to 3:06 | F3 G#3 B3 C#4 up to C#7 (16 notes at 2:51 and 2:57) | Db7 |
| 3:07 to 3:12 | E3 G3 A#3 C4 E4 up to C6 | C7 |
| 3:13 to 3:16 | F#3 A3 B3 D#4 F#4 A4 | B7 |
| 3:17 to 3:22 | 12 notes, two sevenths overlapping (D D# F F# A B) | a change in progress |
| 3:23 to 3:34 | D3 F3 G#3 A#3 D4 F4 G#4 A#4 | Bb7 |
| 3:35 to 3:38 | 20 notes, C3 to C6 | a smear |
| 3:39 to 3:46 | C3 D#3 F#3 G#3 C4 D#4 F#4 G#4 | Ab7 |
| 3:47 to 3:50 | E3 G3 A3 C#4 E4 G4 A4 C#5 E5 | A7 |
| 3:51 to 3:58 | C3 D#3 F#3 G#3 up to D#6 | Ab7 |
| 3:59 | B2 D3 F3 G3 B3 G4 | G7 |
| 4:01 to 4:12 | 11 to 16 notes, R under 0.1 | off grid |
| 4:17 to 4:21 | F3 G#3 B3 C#4 up to B6 | Db7 again |

**Every chord from 2:29 to 4:21 is one shape, a dominant seventh (0, 4, 7, 10), moved whole.** MEASURED, 11 of 11 clean
windows fit it (F7 only at 2:35; the first 17 s is F A C). Roots in order: F, Bb, Db, C, B, Bb, Ab, A, Ab, G, Db.
Changes, to 2 s: 2:47, 2:51, 3:07, 3:13, 3:23, 3:39, 3:47, 3:51, 3:59, 4:17 (the earlier file's edges at 2:43.6, 2:47,
2:50, 2:53.6 and 2:57 are finer). Each chord is voiced in every octave from F3 up, with the root not always lowest.
INFERRED: one stored chord, every octave of it lit, and the hidden operator transposing by semitones (product mode
through a dark silhouette would add and drop octaves, which is what the note counts 4 to 17 do).

## 2. Piano roll, 4:22 to 6:45 (MEASURED, 2 s windows unless marked)

| time | notes | character |
| --- | --- | --- |
| 4:25 to 4:39 | F2 to B6, 4 to 13 notes, changing every 2 s | mixed, the 0.16 s pulsing chord |
| 4:42 to 4:44.5 | D#5 G#5 (A#6) | a foot at the right end of the bar (SEEN below) |
| 4:44.5 to 4:47 | D4 with G#5 or A5 | |
| 4:47.5 to 4:52 | B2 C3 F2 G3 F#3 C#3 | low, feet at the left |
| 4:53 to 5:01 | F2 C3 C#3 G3 G#3 C4 C#4 | low pairs a semitone apart |
| 5:03 to 5:08 | F2 C3 A4 E5 A5 | sparse |
| 5:09 to 5:20 | 16 to 23 notes, R 0.01 | off grid (the shot of the floor, no monitor) |
| 5:23 to 5:45 | from A#2 D#3 E3 A#3 B3 F4 F#4 C#5 G5 G#5 D6 G6 | the stacked lines, below |
| 5:49 to 6:01 | A#2 D3 E3 F3 A3 A#3 B3 | |
| 6:03 to 6:15 | 9 to 20 notes | smear |
| 6:17 to 6:21 | G#5 C#6 D6 A6 | high only |
| 6:25 to 6:43 | F3 A#3 B3 F4 F#4 C5 (C#5 G#5 D6 A6) | the 5:23 material, 0.45 semitone higher |

**The ballet's stored chord on the floor (4:37 to 6:42) is not a seventh. It is a stack of pairs a fifth apart.**
MEASURED at 5:38 to 5:39.5, when her body lies across the whole bar (SEEN), the sounding set is A#2, E3, A#3 B3, F4 F#4,
C#5, G5 G#5, D6: groups 6 to 7 semitones apart, each group one or two adjacent semitones. The same set returns at 5:43.5
to 5:45 and, transposed by the take, at 6:25 to 6:43. This matches the picture: eight light lines, each two or three
sub-lines about 4 px apart, centres 26 to 30 px apart on a bar of 194 px for 48 rows (MEASURED in the picture file),
which is 1 row per sub-line and 7.2 rows per line. **Picture and sound agree: eight stored groups a fifth apart, each two
or three adjacent semitones wide, spread over the whole 48 rows.** INFERRED: the interlace doubling the picture file
suggested is real in the sound as well, or the memory holds two adjacent rows per line.

**Does it change in the ballet?** Between 2:29 and 4:21 yes, ten transposes of one seventh shape. From 4:37 to 6:42 the
eight lines are SEEN unchanged on every monitor shot (4:37 to 5:02, 5:25 to 5:44), and the sound shows the same groups
at 5:23, 5:38, 5:44 and 6:29. MEASURED: no change in the floor section, apart from the take's speed.

## 3. Which way pitch runs across the stage: LEFT LOW, RIGHT HIGH

Lined up on the rotated monitor as filmed (bar near the bottom, the eight lines above it), frames at 2 fps against
0.5 s note windows:

| time | SEEN on the monitor | MEASURED notes |
| --- | --- | --- |
| 4:42 to 4:42.5 | a foot at the bar's right end | D#5 G#5 A#6 |
| 4:43 to 4:44 | feet right of centre, one line to the bar | D#5 alone |
| 4:47.5 to 4:51.5 | legs left of centre, lines reaching the bar at the left | B2 C3 F2 G3, nothing above G3 |
| 5:34 to 5:35.5 | head and arm at the bar's right end, nothing else on it | F6 F#6 G6 G#6, nothing below F6 |
| 5:36 to 5:37.5 | kneeling at the left, the left three or four lines through her to the bar | A#2 D#3 E3 A#3 B3 F4 (F#4), nothing above A#4 |
| 5:38 to 5:39.5 | lying across the whole bar, every line reaching it | A#2 up to D6, the full stack |
| 5:42.5 to 5:44 | lying over the bar | the full stack again |

Four independent touches agree: the right end gives D#5 to G#6, the left gives A#2 to F4, the whole bar gives all of it.
**On the monitor as filmed (turned, SONY label on the left), low pitch is at the left and high at the right.** MEASURED
pairs, SEEN frames. Caveat, INFERRED: the film's sound may be laid on after the picture (the thesis notes the crew's sync
problems); at 5:30 to 5:33 notes sound (B3 to B6) while nothing visible touches the bar, so the sync is good only to
about a second. The direction holds because four touches a second or more apart all agree.

## 4. Against /devices/ballet/ (`demo/devices/ballet/index.html`)

| page | film | verdict |
| --- | --- | --- |
| `CHORD = [5, 9, 0, 3]`, F7 in every octave | 2:29 to 4:21: a dominant seventh moved whole, F (F7 once) first; 4:37 to 6:42, the floor ballet: eight groups a fifth apart, about A#2 E3 A#3/B3 F4/F#4 C#5 G5/G#5 D6 G6/A6 | F7 is right in shape for the black-on-white part (and only as its first chord); it is wrong for the floor and monitor part the page shows, where the store is a stack of fifths |
| `LOW = 41`, F2 at the left, 48 notes to E6 | left low is right (MEASURED above); the floor stack runs A#2 to about A6 (46 to 93, 47 semitones), plus F2 to E2 in a few windows that may be rumble | left low: right. F2 as the lowest row: not supported; A#2 (46) or A2 fits the eight lines better. INFERRED, low confidence, because the take's speed moves every reading by up to half a semitone and the lowest row may simply be unlit |
| `STEP_MS = 190` | onset autocorrelation: 0.17 to 0.19 s at 2:30 to 2:45 (r 0.43); 0.16 s at 4:42 to 4:52 (r 0.35, with 0.25 s r 0.34 close behind); the floor shots below r 0.22 | 190 ms is within what the film shows, not proven for the floor section. In part 1 the moving pointer measured 0.19 s (picture file); in the ballet the pointer is parked, so the step is only the re-gate rate |

Suggested change for the page (INFERRED, the owner's call): a store of eight groups a fifth apart over the 48 rows,
starting near A#2, as an option beside F7; or F7 kept and described as the 2:30 chord, not the ballet's.

## Not settled

- The exact rows of the eight groups: each group reads as one or two adjacent semitones, and the half-semitone speed
  shift between takes (5:25 against 6:29) means the absolute names are good to a semitone, not better.
- Whether the 8:05 to 9:15 texture is noise, glides or feedback tones: off the grid, so not notes in this sense.
- The step rate in the floor section: too sparse for the envelope to lock.
- Audio to picture sync better than about a second.

Cost: one agent, about 35 minutes, no browser, no external fetch (the media were already in the scratchpad).
