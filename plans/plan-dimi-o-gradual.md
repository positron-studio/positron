# /devices/dimi/ closer to the DIMI-O, in gradual pieces (2026-11-29)

Asked: *"https://www.youtube.com/watch?v=d-yHULQ2V5c is better copy and it shows notes are piced only from black bar?
dunno how 90c works. also latter rbg? do deeper analysis. we need to split it up into gradual pieces. archive "broken
cables" work, we might return to it"*.

Built on `research/dimi-o-picture-2026-11-29.md` (frames) and `research/dimi-o-sound-2026-11-29.md` (audio and
documents). Both YouTube links are the same Yle film of 1971-09-22, 626.4 s, in three parts (thesis
`research/ojanen-ekis-thesis.md:8476-8479`): introduction 0:00 to 2:25, ballet with Riitta Vainio 2:25 to 6:42,
optical feedback experiments 6:42 to the end. The broken-cable work is archived first (step 0).

## What the film settles

| question | answer | how sure |
| --- | --- | --- |
| notes only from the black bar? | yes: the dark line is the pointer, one column sounds at a time | SEEN (rungs only where the dark hand covers it, 3:40) and MEASURED (held chords re-gated at a steady step rate, the whole picture never sounds at once) |
| does the bar move? | in the introduction it runs left to right, about 7 px every 0.19 s, wrapping at 1:17.6 (32 steps in about 6.2 s); in the ballet it is PARKED (still 3:29 to 3:45, 4:39 to 4:59, 5:25 to 5:44) | SEEN, tracked frame by frame |
| how does 90 degrees work? | the DIMI-O's camera lay on its side: time columns run up and down in the room, pitch rows across the stage, and the parked pointer is one line across the room near the floor, marked by a white tape line she touches and at 5:31 lies along. Pitch is where across the stage, timing is when | SEEN (room upright on a sideways monitor at 4:40, tape 4:22 to 4:35, 5:05 to 5:25); WHY the hardware wanted it is INFERRED (a TV raster cuts lines into cells one way, counts lines the other) |
| which picture plays? | dark areas trigger | SEEN |
| what is stored? | a chord in every column; the picture masks it (product mode). Audio at 2:30: F A C Eb, a dominant seventh, and the rung pattern repeats every 12 rows with gaps that fit one | MEASURED (audio) and SEEN (rungs), agreeing |
| the 8 vertical lines | drawn only where a stored note meets a dark part of the picture, in every column at once | SEEN (flat over the bright floor, bright over backdrop and body) |
| later RGB? | the third part, optical feedback added on the video, not the instrument: shifted coloured copies of one shape, the dancer's face superimposed at 9:50; the green dashes at 9:40 are the pointer's rungs tinted | SEEN; that the DIMI-O itself has no colour is READ (1-bit memory) |
| step rates | about 190 ms (intro), 163 ms (4:30), 330 to 370 ms (3:40, 7:30), a weak about 1 s (3:00) | MEASURED |
| tuning | 12-tone equal temperament, each take shifted whole (+36 and -35 cents): two transfer speeds, not the instrument | MEASURED |
| range | F2 to B6, mostly F3 to F5 | MEASURED |
| clusters | 7:50 to 9:20: 15 to 19 adjacent semitones at once | MEASURED; that this is camera mode (a lit area, every row a semitone) is INFERRED |
| the glide 2:40 to 2:44 | one partial slides 900 to 670 Hz smoothly | MEASURED; whether it is the run transpose is OPEN |

## Against the page today

Same: 32 by 48 grid, time across and pitch up, one column per step, rungs only where the picture crosses the pointer,
product marks in every column, dark triggers, black or white dial, camera, keyboard and product modes, both directions,
transpose by semitones, equal temperament, a switched square through a low-pass, the monitor's colours.

Different or missing, each one a step below:
1. The page reads a person-segmentation mask (`maskToOrgan`); the original thresholded raw brightness.
2. The pointer always runs; the ballet is played with a PARKED pointer.
3. No camera on its side, and nothing shows where the reading line falls in the room.
4. The stored chord is C major (`CHORDS`); the film's is a dominant seventh.
5. Speeds `SPEEDS_MS = [500, 250, 166.7, 125, 62.5]` are guesses; measured are about 1000, 350, 190, 163.
6. Whether a held note is re-gated on every step is not checked in the code.
7. The run moves one row every 4 pulses in steps; the film may glide.
8. The feedback colour part does not exist (and is not the organ).

## The steps, each one shippable on its own

Each step: one change, `node demo/check-html.mjs`, one targeted look (`node demo/shot.mjs devices/dimi 375 1280`), the
page's own node checks, deploy, and a line saying what to listen or look for at https://positron.studio/devices/dimi/.

0. **Archive the broken cables.** In progress (an agent): /devices/cable/ to the archive, the cable faults out of
   /devices/dimi/, the removed code verbatim in `archive/dimi-cables/` with the commit to return to. The shared
   `bay-damage.mjs` stays.
1. **Re-gate on every step (check first).** Read the organ voice: if a note held across two columns does not retrigger,
   make it. Small, audible, no UI. This is what makes a held chord sound like the film (hard edges, MEASURED at 2:43.6,
   2:47, 2:50, 2:53.6, 2:57).
2. **The stored chord is the film's.** Default `CHORDS` to a dominant seventh (F7 voicing over the 48 rows), the
   `FILM_CHORDS` progression kept. No UI change.
3. **Measured speeds.** `SPEEDS_MS` to about 1000, 350, 190, 163 and one faster (80, INFERRED, the fifth is not heard).
   The speed control's labels follow. One assert per speed in the page's checks.
4. **Park the pointer.** A control on the sequencer node: run or park; parked, the pointer stays on the column the
   person sets (drag on the monitor or arrow keys, the thesis's manual step). Parked is how the ballet is played.
5. **Raw brightness reading.** A reading choice: brightness (the original, a threshold on luminance with the black or
   white dial) or person (today's mask, kept because it reads a body against a busy room). Default brightness on a plain
   background, person otherwise; ask the owner which is the default.
6. **Camera on its side.** A toggle that turns the camera 90 degrees before the reading, as the 1971 camera lay. With
   the pointer parked this makes one line across the room: pitch is where across the frame a hand or body crosses it.
   The camera view (not the memory) draws that line over the room so a person can find it, the tape line on the stage.
7. **The run, smooth or stepped.** Only after listening again to 2:40 to 2:44 against the frames (do the lit cells drift
   vertically?). Open until settled; nothing built on a guess.
8. **Feedback colour, separate.** If wanted, a video effect node after the monitor (shifted coloured copies, a trail),
   never part of the organ's reading. Its own step, its own question to the owner.

For the UHMRL roundtable (Tue 2026-12-01 15:45): steps 1 to 4 and 6 make the ballet playable in a room with a phone
camera on its side and a person crossing one line. That is the order to build in.

## Refused

- Colour as notes: the DIMI-O stores one bit per cell; nothing in the film or the documents says colour carries meaning.
- Reproducing the take's +36 or -35 cents: that is tape or transfer speed, not the instrument.

## Open

- Which way pitch runs across the stage: line up the audio 4:40 to 5:44 against where she touches the bar.
- Why at 3:40 marks show only on the pointer and at 4:40 in every column (a display switch on the instrument?).
- The exact chord in the eight lines, and whether the chord changes during the ballet.
- The thesis block diagrams (Figures 74 and 75, UHMRL archive) would settle the 90 degrees and the display.
- Default reading (step 5) and whether step 8 is wanted: the owner's call.

Cost: two agents, about 12 minutes of wall time, two downloads of one 10:26 video kept in the session scratchpad only.
