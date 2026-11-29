# The DIMI-O's picture in the 1971 film: what the screen shows and how it is read

Status (2026-11-29): a frame analysis of the Yle demonstration film, for /devices/dimi/. Asked: *"it shows notes are
piced only from black bar? dunno how 90c works. also latter rbg? do deeper analysis."*

Source: youtube `d-yHULQ2V5c`, "Erkki Kurenniemi DIMI Ballet (Dimi O showcase & performance)", 10:26, 640x480 25 fps.
Downloaded to the session scratchpad only, never committed or hosted. The older reference `-k1vEyIPB5o` is THE SAME
FILM (626.4 s against 626.4 s, identical contact sheets) at 480x360, so everything below uses the better copy and the
timestamps hold for both.

SEEN = in a frame looked at (timestamp given), MEASURED = pixel numbers from the frames, READ = a repo file and line,
INFERRED = reasoned, untested.

## What the film is

- READ `research/ojanen-ekis-thesis.md:8476-8479`: recorded at Yle on 1971-09-22, **three parts**: "Kurenniemi's
  introduction to the key features of the DIMI-O, the so-called Dimi ballet with dancer Riitta Vainio, and experiments
  with optical feedback". `:8481-8486`: the crew "did not manage to solve the problems that arose in the video
  synchronization"; Oramo called it "a demonstration, not as a program or a work of art". `:11868-11876`: the operator
  is hidden in the ballet, "in fact a trio", and footnote 426 cites this exact YouTube id.

## Timeline (scene cuts MEASURED with ffmpeg's scene filter: 0:01, 0:50, 1:26, 1:45, 1:53, 2:26, 3:22, 3:49, 4:22, 4:37, 5:02, 5:44, 6:42)

| time | what | tag |
| --- | --- | --- |
| 0:00 to 2:25 | Part 1. Kurenniemi seated at the instrument: white keyboard on top, green control panel with a row of coloured knobs/buttons below, a SONY monitor landscape on top, the camera on a tripod beside it. Cut-ins of the monitor close up (0:50 to 1:26, 1:45 to 1:53) with his hand on the panel | SEEN 0:05, 0:50, 1:15, 1:30 |
| 2:25 to 3:22 | Part 2 begins. White ground, the dancer in black, filmed directly, hands and head as silhouettes | SEEN 2:30 to 3:20 |
| 3:22 to 3:49 | The monitor landscape again, the dancer's shadow on the picture, a still vertical pointer | SEEN 3:25 to 3:48 |
| 3:49 to 4:22 | The dancer in black against white again | SEEN |
| 4:22 to 4:37 | A second costume and set: blue body suit on a grey lit floor, black backdrop, a short white tape line on the floor | SEEN 4:20 to 4:35 |
| 4:37 to 5:02 | **The rotated monitor**: SONY label vertical, eight light vertical lines, one dark horizontal bar near the bottom | SEEN 4:40 to 5:00 |
| 5:02 to 5:25 | The dancer on the floor, along the tape line | SEEN 5:05 to 5:25 |
| 5:25 to 5:44 | The rotated monitor again, the dancer lying across the bar | SEEN 5:25 to 5:44 |
| 5:44 to 6:42 | The dancer on the floor, then standing | SEEN |
| 6:42 to 10:26 | Part 3, colour: horizontal lines in green and red, then arcs, rings, blocks and shapes in time-shifted colour copies on dark blue, the dancer's face superimposed near 9:50 | SEEN 6:43, 6:56, 7:00, 9:40, 9:50 |

## 1. The screen's marks (part 1, landscape monitor)

- SEEN 1:15: a dark **vertical** line, the pointer, about 4/5 of the picture's height and short of both ends. Light
  short **horizontal dashes** are the stored notes, in a staircase (a rising run of single notes, one per column).
- MEASURED 1:13 to 1:20, the pointer's column per frame: it moves **left to right in steps of about 7 px every 0.2 s**,
  and at 1:17.6 wraps from the right end (x 418) to the left end (x 190). From 1:13.3 to 1:17.4, 21 steps in 4.08 s:
  **0.19 s a step, about 5 steps a second, one sweep of 32 steps in about 6.2 s.** The sweep spans 235 px at 7 px a step
  = **33 to 34 steps, read as 32** (the camera zooms slightly during the shot). It jumps a step at a time, no glide;
  one blended frame at each step.
- So in native orientation: **time is horizontal (32 columns, left to right), pitch is vertical (48 rows along the
  pointer)**. A held note is a horizontal line. SEEN + MEASURED.

## 2. Is the dark bar a playhead or a reading line? Do notes come only from it?

- **Both, and yes.** The dark line is the pointer: the one column being played. MEASURED 1:13 to 1:20 it travels as a
  playhead. During the dance it **does not move**: MEASURED 3:29 to 3:45, pointer x 343 to 355 (hand-held camera jitter
  only); MEASURED 4:39 to 4:59, bar row y 343 to 346 for 20 s; SEEN 5:25 to 5:44, same place. So in the ballet the
  sequencer is stopped and the pointer parked on one column, and the bar is a **fixed reading line**. INFERRED: parked
  by hand (READ thesis `:9324-9327`: "the user can step up the pointer manually").
- SEEN 3:40 (and every frame 3:25 to 3:48 where a hand crosses it): **light rungs appear on the pointer only where the
  dancer's dark shadow overlaps it**, and nowhere else on the hand. So the notes heard are where the picture crosses the
  line. The rungs are spaced, not every row: MEASURED at 3:40 down the pointer, rungs at y 221, 232, 248, 264, 286, 297,
  314, 331. The pointer is 255 px long; 286 - 221 = 65 px repeats the pattern, which is 12 rows if the pointer spans 48
  rows (5.3 px a row). In rows: 0, 2, 5, 8, 12, 14, 17, 20.7, an octave-repeating set. INFERRED: a stored chord (product
  mode: memory AND picture), and the set {0, 2, 5, 8} downward is ascending 4, 3, 3, 2 semitones, **a dominant
  seventh**, not a plain triad. Low confidence: perspective and the CRT curve move rungs by a pixel or two.
- Dark triggers, not light. SEEN 3:40 (dark hand, rungs) and 4:40 (marks over the dark backdrop and the blue suit).
  READ thesis `:9338-9341`: a "black or white dial" picks which.

## 3. The 90 degree monitor: what it means

- SEEN 4:40: the SONY control strip and label run vertically on the left, so the monitor sits turned a quarter
  clockwise as filmed. The **room on it is upright** (floor at the bottom, the dancer standing). The marks are turned:
  the pointer, vertical at 1:15, is the horizontal bar; held notes, horizontal at 1:15, are the vertical lines.
- INFERRED (robust): the marks are turned relative to the room whichever object was turned, so **the DIMI-O's camera
  lay on its side**. Its raster's horizontal axis, the 32 time columns, points **up and down in the room**, and its
  48 pitch rows run **across the stage**. The monitor was turned the same way so the room looks upright.
- So the parked pointer is one **horizontal line across the room**, near the floor. SEEN 4:22 to 4:35 and 5:05 to 5:25:
  a white tape line on the floor; SEEN 5:31 to 5:44 the dancer lies along the bar. INFERRED: the tape marks where the
  reading line falls, so she knows where to put a foot, a knee or her body to sound a note. **Pitch is where across
  the stage she touches the line; when is when she touches it.** The time axis (vertical) is not used as time at all.
- INFERRED: with a clockwise turn, column 0 (left in native) is at the top. MEASURED 4:40: the lines start at y about
  105 and the bar is at 345; a 32 step memory at the scale of this shot (bar 194 px = 48 rows, so about 7.3 px a step)
  is about 233 px, so the bar sits at about the **last column**. Low confidence.
- SEEN 4:40: **eight** light vertical lines. MEASURED at 4:40.5 across the backdrop band: each is a cluster of two or
  three sub-lines about 4 px apart, centres about x 296, 321, 350, 380, 409, 435, 456, 479 (spacing 29, 29, 30, 29, 26,
  21, 23 px, the right end squeezed by the tube's curve). At 4 px a row that is a cluster of 2 to 3 adjacent rows every
  about 7 rows. INFERRED and weak: it does not resolve to a clean chord; it may be one stored chord with interlace
  doubling each line.
- **The lines are the product, not the memory.** MEASURED 4:40.5: across the dark backdrop band each line peaks 40 to
  90 levels over its ground (ground 41 to 110, peaks 85 to 161); across the bright floor band (ground 159 to 190) the
  profile is perfectly smooth, **no line at all**, although a white mark would still show there. SEEN 4:49 and 4:56 (zoom):
  where her legs or body are dark the lines continue down **through and past the bar**; SEEN 5:25 to 5:30, with nobody on
  the floor, every line stops at the floor's edge, and 5:31 to 5:44 with her lying there short segments appear over her
  body. So the screen draws, **in every column at once**, a light mark where a stored row meets a dark picture, and the
  bar picks one column of that to sound. INFERRED: the memory holds the chord in all 32 columns.
- In part 1 (SEEN 3:40) the marks appear only on the pointer, not over the whole hand. INFERRED: there the memory held
  notes only in the parked column, or a different display setting. Not settled.

## 4. The colour part (6:42 to 10:26)

- SEEN 6:43: about **eight horizontal lines**, each in green with a red copy shifted down and right, plus faint
  diagonal copies: the same eight-line memory as 4:40, now in native orientation (held notes horizontal). SEEN 6:56: a
  ring of blobs in blue, red and green that trails. SEEN 7:00 to 7:10: blocky fields of short dashes, the grid's cells.
  SEEN 9:00 to 10:20: solid shapes in red, yellow, green, pink, cyan, each the **same outline offset** a little, on dark
  blue; 9:50 the dancer's face over them.
- READ thesis `:8479`: the third part is "experiments with optical feedback". INFERRED: the rings and the offset colour
  copies are **video feedback** (a camera seeing its own monitor, each pass shifted and tinted), not the DIMI-O's
  reading. The DIMI-O is 1 bit per cell (READ thesis `:9329-9331`, 1,536 bits) and turns the picture "into black and
  white areas" (`:9337-9338`); nothing in the thesis gives it colour. Colour carries **no voice or memory plane** that
  the film shows: the same shape repeats in every colour, displaced in time or space. The face at 9:50 is a film
  superimposition. Whether the colour is from Yle's mixer, a colouriser or the film print is not settled.
- **The green stacked marks.** SEEN 9:40: a short vertical column of about ten short green horizontal dashes at lower
  left (x about 258, y 320 to 420). INFERRED: **the pointer's rungs**, the notes being sounded, as at 3:40, now tinted
  green and with the dark pointer itself lost against the dark ground. So the DIMI-O's overlay was still in the signal
  inside the feedback.

## 5. Keyboard, panel, operator, dancer

- SEEN 0:05 to 2:25: one operator (Kurenniemi), a white four-octave style keyboard at his left, the green panel with
  about a dozen coloured knobs or buttons in a row, monitor on top, camera on a tripod. SEEN 0:50 to 1:26: a hand
  turning panel knobs while the screen changes. No mode label is legible at 640x480.
- SEEN 2:30 to 3:48: dancer in black on white (silhouettes, mostly hands). SEEN 4:22 onward: dancer in a blue suit on
  a lit floor. READ thesis `:8479`: Riitta Vainio. The operator is not seen in part 2 (READ `:11865-11871`).
- MEASURED in `research/kurenniemi-sound-2026-11-29.md`: the chords change slowly (F, B flat, D flat, C, B flat, A flat,
  G, held 5 to 18 s, 2:29 to 4:00). With the pointer parked, that change has to come from the memory or a transpose, by
  the operator. Consistent with the picture. INFERRED.

## 6. Against /devices/dimi/ today (`demo/devices/dimi/dimi.mjs`, `index.html`)

| finding | page | verdict |
| --- | --- | --- |
| 32 columns x 48 rows | `dimi.mjs:246` O_STEPS 32, O_NOTES 48 | same |
| time horizontal, pitch vertical, pointer a vertical dark line | `index.html:779-786` pointer full height, dashes along time | same (film's pointer stops short of the ends; page runs full height on purpose, `index.html:783-784`) |
| pointer moves left to right in steps, wraps, about 0.19 s a step | `dimi.mjs:341-343` SPEEDS_MS 500, 250, 167, 125, 62.5 | different: 190 ms sits between 250 and 167; no speed matches the film |
| during the dance the pointer is parked on one column for 20 s and more | sequencer runs; manual step exists (`dimi.mjs:321`) | missing as the default way to play the ballet: a parked reading line |
| notes only where the picture crosses the pointer, as light rungs | `index.html:779-781` rungs across the pointer from the column cable | same |
| dark areas trigger | dark dial, `invert` (`index.html:932-933`) | same, if the dial defaults to dark (not checked) |
| product marks drawn in every column, light over dark picture, absent over bright | `index.html:787-800` in product mode `mem.cell` is stored AND live, drawn per column | same in principle |
| camera turned 90 degrees: time axis vertical in the room, pitch across the stage | camera is landscape, mirrored, columns = x (`index.html:403-405`) | missing: no rotate option |
| a floor line marking the reading line | none | missing (a guide line in the room; the page could show where the parked column falls) |
| stored chord of eight lines (or a seventh at 3:40) in every column | `dimi.mjs:266-268` one C major triad in every column, film transposes | partly same: one chord in every column matches; a seventh at 3:40 is weak evidence |
| colour part: video feedback with offset colour copies | none | missing, and INFERRED not the DIMI-O; a separate effect if wanted |
| green rungs in the colour part | none | missing, follows from the previous line |
| monitor colours: bright light blue ground, dark navy shapes, light marks | `index.html:917-923` sampled off the film | same |

## Not settled

- Which way pitch runs (high at top in native, so to the right on the turned monitor, or the reverse): the frames give no
  pitch; it needs the audio at 4:40 to 5:44 lined up against where she touches the bar.
- The exact chord at 4:40: the eight clusters do not resolve to clean intervals at this resolution.
- Why part 1 at 3:40 shows rungs only on the pointer while 4:40 shows marks in every column.
- Who or what made the colour. A better scan of Yle's master (MEDIA_2014_00760531, READ thesis `:8508-8510`) would.
