# DIMI-O, how the floor ballet sounds, against /devices/ballet/ (2026-11-29)

Asked: *"ballet still does not sound like ballet video"*. Source: the 1971 Yle film (youtube `d-yHULQ2V5c`), audio in the
session scratchpad only, never in the repository. Section measured: the floor ballet, 4:37 to 6:42. Builds on
`research/dimi-o-notes-2026-11-29.md` (the stored chord, which way pitch runs), `research/dimi-o-sound-2026-11-29.md`
and `research/kurenniemi-sound-2026-11-29.md` (square through a low-pass, measured on 2:30 to 3:52).

Method: ffmpeg to mono 48 kHz, node only. Welch spectra of 16384 points (2.9 Hz bins), broadband envelopes at 1 to 5 ms
hops, single partials by complex demodulation, the modulation spectrum of the envelope, and pitch tracks with an 85 ms
window. The page was rendered by a node re-implementation of its own organ (Chrome's band-limited square, the WebAudio
lowpass with Q in dB, `setTargetAtTime` gains, the bus) on the same notes, and the changed page was run once in headless
Chrome with a fake camera and its real output tapped. Pitches corrected for the take: about -8 cents at 5:36 to 5:40, about
+45 cents at 4:42 to 4:44. Film levels read through `ffmpeg -ac 1` are 3 dB above the per-channel figures (L+R); only
differences are quoted. Scripts and WAVs: the session scratchpad, `ballet-sound/`.

Labels: MEASURED (numbers with timestamps), INFERRED (reasoned, untested).

## The film, item by item

**Notes are held, not re-struck.** MEASURED. A single D#5 at 4:43.0 to 4:44.0, demodulated at 639.6 Hz with a 4 ms window,
has no dip deeper than 6 dB for the whole second, and the broadband envelope of the floor section has 0.4 to 2.5 dips of
12 dB or more per second at irregular intervals (4:42 to 4:52: 25 dips in 10 s, no two intervals alike; 5:34 to 5:46:
12 in 12 s). The modulation spectrum of the envelope has no line near 5.3 Hz (a 190 ms step) anywhere in 4:28 to 6:41,
and its strongest lines are 7.7 to 8.2 Hz (m 0.11 to 0.12, at 4:28 and 4:50) and 13.5 to 14.0 Hz (m 0.07 to 0.12, at
5:34 to 5:42 and 6:25 to 6:41). Those are beats between adjacent semitones of the stored chord: A#3 and B3 are 13.9 Hz
apart, C3 and C#3 7.8 Hz. So a note sounds for as long as its cell stays lit.

**Onset.** MEASURED. From the floor (-38 dB) to the note in 2 to 3 ms at 4:41.93 and 4:44.49. Switched, no attack.

**Release.** MEASURED. Twelve falls of 20 dB or more between 4:37 and 6:42 take 264 to 604 ms, median 512 ms, smooth on a
dB scale. INFERRED, the tone and not a room: during the fall at 6:24.4 the beat between neighbours keeps its full 6 to
8 dB depth all the way down to -24 dB, which a reverberant tail would smear.

**Timbre of one held note.** MEASURED, D#5 at 4:43 (639.6 Hz): harmonics 2, 3, 5, 7 and 9 at -36.7, -9.5, -11.3, -19.0
and -26.4 dB re the fundamental. A raw square is none, -9.5, -14.0, -16.9 and -19.1. So the odd harmonics are a raw
square's up to about 4 kHz and fall off above (the 9th, at 5.8 kHz, is 7 dB under raw). Low notes are bright too: at
4:49 the 3rd harmonic of F2 (269 Hz) is -7 dB and the 5th of B2 (633 Hz) -7 dB re their fundamentals. INFERRED: the
filter is one fixed band edge near 5 kHz (the instrument's output, the tape or the broadcast), not a filter that follows
each pitch. This differs from the 2:30 part measured in `research/kurenniemi-sound-2026-11-29.md` (3rd harmonics at -16
to -29 dB), so the two parts were set or recorded differently.

**Level by pitch.** MEASURED. In the full stack at 5:38 to 5:40 the fundamentals of A#2 E3 A#3 B3 F4 F#4 C#5 G5 G#5 D6
A6 read -1 -6 -2 -2 0 -6 -6 -4 -19 -19 -23 dB, a least squares slope of -5.4 dB an octave. A high touch is quiet: D#5
alone at 4:43 is 17.8 dB under the four low lines at 5:36 to 5:37.5, and the high group at 5:34 to 5:35.5 is 16.2 dB
under the full stack. INFERRED, cause unknown: the top three tones may simply not all be lit at 5:38, which would make
the slope smaller than it reads.

**Loudness against the number of notes.** MEASURED. It grows: one high note -22.2, two -17.7 and -11.4, four to six low
and middle notes -5.0 and -4.4, the full stack -4.5 (dBFS through the mono fold). The loud windows are clipped: about 1 %
of samples sit at full scale at 4:49 and 5:38, crest 7.4 dB. INFERRED: the YouTube transfer or a broadcast limiter, not
the instrument.

**Noise floor and hum.** MEASURED in the quiet at 4:38.5 to 4:41.5 and 5:31 to 5:33.5: -42.7 dBFS, 38.5 dB under the
loud passages, with mains hum at 50.0 Hz and every harmonic to 350 Hz (100 at -5 to -6 dB, 150 at -6 to -14, 200 at -11
to -16, 250 at -11 to -15, 300 at -16 to -19, 350 at -18 to -19 re the 50 Hz line), over broadband hiss.

**Band limits.** MEASURED. No hard edge. The full stack, re its 80 Hz to 2 kHz band: 2 to 4 kHz -18.0, 4 to 8 -19.3, 8 to
12 -25.0, 12 to 16 -29.1, 16 to 20 -36.8 dB. INFERRED: the energy above 8 kHz in the loud windows is mostly the clipping
and the hiss, since the single note (no clipping) has its harmonics falling away above 5 kHz.

**Pitch stability.** MEASURED. D#5 at 4:42.4 to 4:44.6 wanders 636 to 647 Hz (about 10 cents either way) at a few Hz,
no regular vibrato. INFERRED: tape flutter.

**Stereo.** MEASURED. L-R is about 31.5 dB under L+R (-35.5 against -4.0 dBFS) over 4:37 to 6:42: mono.

## Page against film, before and after

Rendered on the film's notes: one held D#5, D#5 and G#5, the four low lines A#2 E3 A#3 B3, the full 11-note stack, and
four lines switching on and off for the release. "Before" is the page at commit `0c918a51`.

| item | film | before | after |
| --- | --- | --- | --- |
| D#5 harmonics 3, 5, 7, 9 (dB re H1) | -9.5, -11.3, -19.0, -26.4 | -18.2, -32.3, -41.9, -49.7 | -8.9, -13.6, -18.2, -23.4 |
| D#5, 2 to 4 kHz and 4 to 8 kHz bands | -11.8, -15.5 | -33.2, -41.6 | -15.0, -17.5 |
| stack, 2-4, 4-8, 8-12, 12-16 kHz | -18.0, -19.3, -25.0, -29.1 | -24.5, -29.5, -44.7, -56.1 | -16.6, -22.8, -35.8, -47.3 |
| stack spectral centroid | 574 Hz | 614 Hz | 395 Hz |
| level slope across the stack | -5.4 dB/oct | 0 | -5 dB/oct |
| four low lines over one D#5 | +17.8 dB | +0.1 dB | +15.6 dB |
| dips of 12 dB or more, D#5 and G#5 | 0.4/s, irregular | 2.9/s, every 190 ms, 67 dB deep | 0 |
| dips, full stack | 0.5/s | 5.0/s | 1.0/s (render), 0.5/s (Chrome) |
| envelope line at the step rate | none (strongest 14 Hz beat, m 0.12) | 5.25 Hz m 0.11 to 0.17 | none (13.9 Hz beat, m 0.10) |
| time to fall 20 dB | 512 ms (median of 12) | 54 ms | 504 to 530 ms |
| onset | 2 to 3 ms | 4 ms | 4 ms |
| floor under the loud passages | -38.5 dB, 50 Hz hum and hiss | digital silence | -38.4 dB, 50 Hz hum and hiss |
| clipping in loud windows | about 1 % of samples | none | none |

## What changed in `demo/devices/ballet/index.html`

- A note is sent and switched only when its cell changes: on in `O_ATTACK`, held while lit, off with a 0.3 s time
  constant (the film's 512 ms to fall 20 dB). The re-gate every 190 ms is gone. The pick flash now marks a note starting.
- The per-pitch low-pass at 1.75 times each note is gone; the bus goes through one 5 kHz low-pass, so a note keeps a raw
  square's harmonics up to the band edge.
- Each note is 5 dB an octave softer than the one below it (0 dB at A#3), and the bus is fixed at 0.8 instead of
  `0.5 / sqrt(n)`, so more notes are louder, as in the film. The full stack peaks at -3.5 dBFS in the render.
- A 50 Hz hum with the film's harmonics and a looped hiss sit 38 dB under a full chord, only while the page runs.

MEASURED in headless Chrome with a fake camera after the change: 11 notes sounding through 4 s, output -12.5 dBFS (the
render predicts -12.6), 0.5 dips a second.

## Still different, or not settled

- The film's loud passages are clipped; the page is not. Not modelled, INFERRED as the transfer rather than the
  instrument.
- Above 8 kHz the film's stack has 10 to 18 dB more energy than the page, from that clipping and the hiss.
- The page's stack is darker (centroid 395 Hz against 574 Hz): the 5 dB an octave tilt is fitted to a slope that may be
  smaller if the top tones at 5:38 are unlit, and the film's mid tones (C#5, G5) read only 4 to 6 dB down.
- Flutter of about 10 cents is not modelled.
- Whether the slow fall is the DIMI-O's own output stage, the speaker in the studio or something in the chain: the
  persisting beat depth says it is the tone, not a room; what makes the tone fall is not known.
- The tilt and the band edge are fitted to two windows of one section; the 2:30 part of the film is duller and was not
  re-measured here.

Cost: one agent, about 15 minutes of measuring, one headless Chrome run (closed), no external fetch.
