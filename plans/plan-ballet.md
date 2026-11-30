# plan-ballet: /devices/ballet/ from the DIMI-O to something video-playable

Asked 2026-11-30: *"rethink and plan the ballet. autotranspose? patern editor/selector? be true to kureniemi but
gradually grow out of his sfx and to our modular stuff to get somethign video-playable. currently many video controls do
nada and we do not use them properly"*, then *"do lot of listening. use browser"*.

Marks: MEASURED (numbers from runs made for this plan, or quoted with their file), READ (a file and line), INFERRED
(reasoned, not tried). Nothing was built, committed or deployed for this plan.

## 0. Verdict

The faults do change what the line reads, a lot, and the organ throws almost all of it away. With the film's own floor
shot as the camera, every fault raises the notes switching on and off from 8 a second (clean) to 12 to 36 a second
(MEASURED, page note list), but the sound changes far less (7 to 16 a second by ear-model, MEASURED on the recording),
the envelope gains no rhythm at any setting (the strongest modulation stays at 1.0 to 2.1 Hz with 0.5 to 0.9 % of the
modulation energy), and the level moves by 3 dB at most. Two causes, both by design: the film-true 0.3 s release smears
any flip faster than about two a second into a sustained chord, and only 11 fixed chord tones can sound, so a fault can
only make the same chord thinner (hold, roll, hum) or thicker (echo, memory).

So the faults should stop flickering cells and instead **drive the DIMI-O's own panel**: the controls Kurenniemi's
hidden operator played (transpose, run, pointer speed, the stored pattern), each given a video face. That stays true to
the instrument (every control is one the DIMI-O had, READ below) and makes each knob do one audible thing. Then the same
panel goes out as CV to Rack and, later, to the Elektor Formant.

## 1. What the DIMI-O did (READ, from the research files)

- A 32 by 48 one-bit memory, 32 steps by 48 semitones; a sequencer both ways at five speeds or stepped by hand; memory
  written from keyboard, camera, or "a combination of their data according to different logical conditions"; product
  mode: a tone sounds only if present both in the memory and in the video signal; content transposed by semitones or run
  up or down. `research/dimi-o-sound-2026-11-29.md:71-75`, citing Ojanen 2020 p. 166.
- A luminance threshold with a black or white dial decides whether dark or light areas trigger. Same file, `:76-77`.
- Two operators: the documentary rarely shows the one at the panel; "the transpose and mode changes heard ... are this
  hidden operator". `:78-80`.
- In the ballet the pointer is parked: one line across the room, crossed by the dancer.
  `plans/plan-dimi-o-gradual.md:16-18`.
- The film's 2:29 to 4:00 chords as transposes of one stored chord: F, B flat, D flat, C, B flat, A flat, G, held 5 to
  18 s. `demo/devices/dimi/dimi.mjs:268-270` (`FILM_CHORDS`).
- The floor scene's stored chord: 46 52 58 59 65 66 73 79 80 86 93 (eight groups about a fifth apart).
  `demo/devices/ballet/index.html` (`CHORD_ROWS`), `research/dimi-o-notes-2026-11-29.md`.
- Notes held, switched in 2 to 3 ms, falling 20 dB in a median 512 ms; 0.4 to 2.5 broadband dips of 12 dB a second;
  10 cents of slow flutter. `research/dimi-o-ballet-sound-2026-11-29.md:20-62`.
- `/devices/dimi/` already has the memory, the three modes, transpose, run, five speeds, both directions and keyboard
  writing (`createMemory`, `demo/devices/dimi/dimi.mjs:352-397`). Reuse it; do not rebuild it.

## 2. The listening (MEASURED, 2026-11-30)

**How.** The Yle film was downloaded once (yt-dlp, 640 by 480, kept in the session scratchpad only). The input is the
long static floor shot 5:44.2 to 6:41.7 (57.5 s, the dancer on the floor), preceded by 2 s of the empty floor made as
the per-pixel median of 29 frames of that shot, so the page learns the room before she appears. It was fed to headless
Chrome as the camera (`--use-file-for-fake-video-capture`, grey, 320 by 240, 25 fps), the reading line on the floor tape
(0.675 of the height). Every node connected to the destination was tapped to a ScriptProcessor and recorded as PCM; the
page's own `sounding()` was read every 100 ms. 15 runs of 30 s plus two short checks, three Chromes at a time, every one
closed. The same estimator (the 11 chord tones, a note on when within 14 dB of the loudest tone and lit in 2 of 3
frames of 50 ms) ran on the film's audio over the same 57.5 s and on each recording. On the page it reads 6.7 changes a
second and 6.4 notes where the page's own list says 8.0 and 5.7, so it is a fair ear-model, a little slow.

**Page clean against the film.**

| measure | film 5:44 to 6:42 | page, clean |
| --- | --- | --- |
| notes sounding at once | 5.9 | 6.4 (ear-model), 5.7 (page list) |
| notes changing a second | 10.9 | 6.7 (ear-model), 8.0 (page list) |
| median time a note stays lit | 0.45 s | 1.3 s (ear-model), 1.0 s (page list) |
| distinct chords per 10 s | 34 | 27 (ear-model), 23 (page list) |
| lowest and highest lit (rows from A#2) | 5.1, 33.7 | 6.0, 35.3 |
| strongest envelope modulation, 1 to 9.5 Hz | 1.04 Hz, 0.4 % | 1.29 Hz, 0.5 % |

The clean page is in the film's range on polyphony and register. The film's 10.9 changes a second and 0.45 s holds
include the beating of adjacent semitones (A#3 and B3 beat at 13.9 Hz, the research file) that the estimator reads as
flicker; the earlier broadband count of 0.4 to 2.5 dips a second is the better measure of how the film moves. INFERRED:
the page is now slightly steadier than the film, not busier.

**Every control, alone, on the same input** (page list first, then the ear-model on the recording; each 30 s):

| control | notes changing /s | notes at once | median lit | chords /10 s | low, high row | heard (ear-model changes /s, level) | verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 8.0 | 5.7 | 1.0 s | 23 | 10, 37 | 6.7, -18.1 dB | |
| hold 0.4 | 9.6 | 2.2 | 0.4 s | 17 | 20, 29 | 8.7, -22.3 dB | thins the chord; repurpose |
| hold 0.8 | 16.2 | 2.4 | 0.2 s | 21 | 17, 34 | 13.7, -20.3 dB | |
| tear 0.4, rate 0.5 | 10.9 | 5.5 | 0.7 s | 27 | 12, 37 | 13.0, -18.3 dB | small; repurpose |
| tear 0.8, rate 0.5 | 11.9 | 5.5 | 0.6 s | 27 | 11, 38 | 15.5, -17.9 dB | |
| roll 0.4 | 21.2 | 4.3 | 0.4 s | 30 | 13, 35 | 11.0, -17.7 dB | flicker, smeared; repurpose |
| roll 0.8 | 26.0 | 4.3 | 0.2 s | 27 | 12, 35 | 12.4, -16.8 dB | |
| echo 0.4, reps 0.5 | 4.8 | 8.1 | 2.2 s | 10 | 9, 47 | 5.4, -17.2 dB | works: thicker, higher; keep |
| echo 0.8, reps 0.5 | 6.9 | 7.1 | 1.5 s | 19 | 10, 46 | 7.1, -17.7 dB | |
| hum 0.4, beat 0.5 | 13.1 | 5.1 | 0.4 s | 26 | 12, 36 | 8.0, -17.6 dB | no rhythm heard; repurpose |
| hum 0.8, beat 0.5 | 26.1 | 3.5 | 0.2 s | 27 | 13, 34 | 9.2, -17.1 dB | |
| flutter 0.4 | 13.6 | 5.6 | 0.5 s | 30 | 11, 38 | 9.6, -18.1 dB | flicker plus a wow; keep the wow only |
| flutter 0.8 | 16.8 | 5.1 | 0.4 s | 30 | 12, 38 | 11.5, -18.7 dB | |
| memory on, keep 0.8 | 5.7 | 8.5 | 2.0 s | 15 | 5, 44 | 5.8, -15.7 dB | works: fuller, longer; keep |
| the owner's screenshot: roll 1, echo 0.13, reps 0.68, hum 1, beat 0.92, flutter 0.88, rate 0.41 | 35.5 | 4.4 | 0.2 s | 26 | 11, 37 | 11.4, -14.8 dB | busy cells, same-sounding chord |

The strongest envelope modulation stayed between 1.0 and 2.1 Hz with 0.5 to 0.9 % of the energy in every run, against
0.5 % clean: no control produced a rhythm the ear-model can find, hum with beat included. Keep was not swept (it is not
reachable from `window.__demo`); memory ran at its default 0.8.

**What that means.** Roll, hum, flutter and hold make the cells flicker 2 to 4 times faster than clean, and the 0.3 s
release (film-true) turns that flicker back into a held, slightly thinner chord. Echo and memory are the two that change
what is heard, because they change WHICH notes sound and for how long. Tear is the smallest. Nothing in the page today
gives a beat, a melody or a harmonic change.

## 3. Autotranspose

Yes, as the hidden operator: a node `operator` on the page with three modes.

- **film**: steps through `FILM_CHORDS` (F, B flat, D flat, C, B flat, A flat, G) as transposes of the stored chord, about
  12 s each as on `/devices/dimi/`. True to the film's 2:29 to 4:00 (READ above). Listen for: the same movement playing a
  new chord every 12 s, the way the film changes harmony while the dancer does not.
- **follow**: the body's centre along the line picks the transpose (left third, middle, right third to three of the
  progression's chords), so walking across the room changes key. INFERRED: the dancer becomes the operator.
- **off**: today.

Recommended: film first (stage 1), follow as the first video-driven step (stage 2, tied to tear below).

## 4. Pattern editor or selector

A selector first, an editor later, both on `createMemory` from `demo/devices/dimi/dimi.mjs`.

- **Selector** of stored patterns, each a 48-row column pattern the line ANDs with (product mode): the floor chord
  (today's 11 rows), the 2:30 dominant seventh stack (F3 A3 C4 D#4 F4 doubled to F5, `research/dimi-o-sound-2026-11-29.md:31-32`),
  a whole-tone and a chromatic cluster (camera mode, 7:50 to 9:20 in the film: 15 to 19 adjacent semitones,
  `:37-40`), and the owner's own.
- **Editor**: tap rows on the monitor's 48 marks to toggle them, as the DIMI-O's keyboard wrote at the pointer
  (`m.key(note)`). The monitor already draws the stored rows, so no new view is needed.
- Camera mode (every row is a semitone, no stored chord) is the cluster sound of the film's later part; it is one choice
  in the selector, not a separate page.

## 5. The faults as the DIMI-O's panel (each knob, one audible thing)

| knob | today | becomes | DIMI-O control it plays | listen for |
| --- | --- | --- | --- | --- |
| hold | shears the picture, thins the chord | the pointer unparks and scans the 32 columns at the speed the stripe drifts: a slipping horizontal hold is a moving pointer | sequencer speed (five speeds, both ways) | the chord turns into a 32-step pattern, faster as the knob rises |
| roll | slides the picture, smeared flicker | the memory runs up or down one row each time the frame rolls past | run up or down (the 2:40 glide) | the whole chord climbing or falling a semitone at a time |
| tear | throws lines, small | a tear jolts the transpose to the next chord of the operator's progression and back | transpose (the hidden operator) | sudden key changes at the tear rate |
| hum, beat | bands, no rhythm heard | the hum bars gate the organ at the beat rate with a short release while hum is up | (a video face for re-gating; the film re-gates held notes at the step rate, 2:43 to 2:57) | a pulse at the beat, from 0.1 to 10 a second |
| flutter | flicker plus wow | the wow only (pitch, 5.5 Hz), no geometric jitter into the reading | (tape, the film's 10 cents) | the chord wavering, not changing notes |
| echo, reps | works | keep | (the memory's logical combinations) | a parallel interval |
| memory, keep | works | keep, and expose keep to checks | the memory | a phrase coming back 6 s later |

INFERRED for every row: none of these is built or heard. Target to check each against, with the same harness: hum at
beat 0.5 must show an envelope line at its rate with more than 5 % of the modulation energy (today 0.6 %); hold must
show a 32-step period at the pointer speed; roll must move the low and high rows together by whole semitones; tear must
add distinct chords per 10 s without raising the changes per second.

## 6. Stages, each shippable on its own

0. **The DIMI-O as the film shows it** (today, kept): parked line, stored floor chord, product mode, the organ as
   measured. Plus: expose `keep` and the release to `window.__demo` so a check can sweep them.
1. **The hidden operator**: `operator` node, film mode, `FILM_CHORDS`. One control (off, film, follow).
2. **The pattern selector**, on `createMemory`: floor chord, F7 stack, cluster, own; tap rows on the monitor to edit.
3. **Faults to panel controls**, one per release, each with its listening check from section 5, in this order: hum to
   gate (the missing rhythm), hold to pointer speed, roll to run, tear to transpose, flutter to wow only.
4. **Rack**: the panel as CV, not only the notes: ch5 and ch6 the voices (today's arpeggio), ch7 density, and ch8 the
   pointer clock from hum's beat or hold's speed, so Rack's own sequencer or envelopes follow the video. Transpose stays
   on the page (it moves the pitches sent). `rig/m1/vcv/make-music.mjs`, `rig/m1/update-rack.sh`.
5. **The board into the Elektor Formant** (HANDOFF session 98, `plans/plan-cv-demo.md`): four MCP4728 channels, 0 to
   10 V or plus minus 10 V, 1 V/oct: pitch of the arpeggio note to a VCO's ECV, gate to an ADSR's GATE IN, density to a
   VCF's KOV CV, hum's beat to a VCA or an LFO. One voice, so the arpeggio is the line's melody; the chord stays in the
   browser organ.

## 7. Refused

- More faults: the listening shows the problem is what the faults drive, not how many there are.
- A shorter organ release to make flicker audible: it would undo the film's measured 512 ms fall. The rhythm comes from
  hum gating instead (stage 3), which is a deliberate, named exception.
- Colour or RGB as notes: the DIMI-O is one bit (`plans/plan-dimi-o-gradual.md`, Refused).
- Rebuilding the memory, modes or transpose on the ballet: `/devices/dimi/` has them.

## 8. Not settled, and what would settle it

- The camera on its side: only the upright film frame was tried. The film's documentary camera is not the DIMI-O's
  camera; a phone on its side in a room, crossing the tape line, would settle which way pitch runs.
- The film's own changes per second: the ear-model reads 10.9, the broadband dips 0.4 to 2.5. A note-by-note reading
  that cancels adjacent-semitone beats (two notes 13.9 Hz apart read as one held pair) would settle it.
- Keep at 0.5 and 0.95: not reachable from the page's checks today (stage 0 fixes that).
- Whether the hum gate reads as rhythm or as tremolo to the owner: only listening settles it.
- The 2:25 to 4:00 part (pointer moving, chords transposed) was not fed in: it is mostly monitor shots, which the page
  would read as a lit room.

## 9. Cost

One download (the 10:26 film, 52 MB, session scratchpad only). 18 headless Chrome runs (one hung at 20 s and was
killed: a single 7 MB return over the DevTools socket; recordings are now fetched in 1 MB pieces), every one closed. About
40 minutes of wall time. Scripts in the session scratchpad: `ballet-listen/listen.mjs` (capture), `analyze.mjs`
(measures), `sweep.sh`.

## 10. Built, 2026-11-30 (on the owner's "start")

- **Stage 1, the operator**: a choice off, film, follow under the monitor; a chord cell in the monitor's footer. film
  steps FILM_CHORDS as transposes of the floor chord (nearest within a tritone, F first), 12 s each; follow: the body's
  centre in the left, middle or right third picks F, B flat or C. MEASURED on the floor shot, 40 s: F, B flat, D flat in
  order; 4.6 changes a second, 4.5 notes at once (6.9 and 6.4 off).
- **Stage 3, hum to gate**: the organ bus switched between 1 minus hum and 1 at the bars' rate (0.1 plus 9.9 beat squared
  a second), a square with its 3rd and 5th. MEASURED, hum 0.8, beat 0.5: envelope peak 2.58 Hz (the beat), 2.7 % of the
  modulation energy, against 0.5 % with hum off. Under the 5 % target in section 5: deeper or with a sharper edge if the
  owner hears tremolo rather than rhythm.
- **Hum gate removed the same day.** The owner: *"hum should only change video"*. Hum is picture only now (its bands
  still change what the line reads); the gate and the louder mains hum are gone. The missing rhythm in section 5 needs
  another face.
- **The cluster, the same day.** The owner: *"unilisteable nonmoving cluser of ntoes"*. The stored chord is now the 2:30
  dominant seventh (F A C E flat over four octaves, 16 rows), at most 4 notes sound at once (lowest, highest, two
  between), and hold is the pointer (section 5), on by default at 35: the line scans down the room in 32 steps at about
  2.8 a second. MEASURED, floor shot, 30 s: at most 4 notes, 2.2 on average, 80 distinct note sets, silent 40 % of the
  time (page list).
- **The line heard (scan), the same day.** The owner, of the organ: *"still fail so hear intereting sound"*, *"i mean
  non-rack"*, and on a choice of direction *"tell me"*. A drone whose waveform is the faulted picture along the reading
  line (40 harmonics on F2, redrawn every step, following the operator), level by how much the line varies, a scan knob.
  MEASURED, floor shot, 20 s: centroid 1955 Hz clean, 1357 Hz with hum 0.8 (+8 dB), 1630 Hz with roll 0.6, tear 0.9
  raises frame-to-frame spectral change from 0.13 to 0.22; echo barely changes it (it acts on the body only). No
  rhythm line appears (envelope peak 1.0 Hz, 1.0 to 1.5 %).

## 11. The rethink, 2026-11-30 (built)

The owner: *"i am lost in the organ sound and behavour ... listen what you produce and figure out what to do and reting
the whole thing"*, then *"if needed, strip whole thign down to minimal ui / fucnationy"*. Listening to the page as it
was (floor shot fed as the camera): about -29 dB against the film's -13, silent 40 to 52 % of the time, about 2 notes
held, nothing repeating, and a dozen controls whose effect was not heard. The parked line was a reading of one scene;
the DIMI-O itself was a camera-written 32-step barrel organ.

The page is rewritten minimal (the previous one is commit 23c4a58a):
- the bar steps down the room through 32 rows at one of the film's speeds (1 s, 350, 190, 163 ms); each step it reads
  where a body crosses its row, writes that into the step's memory column (what was there survives at keep), and plays
  the column struck for 60 % of the step (the film's running part re-gates every step);
- the stored chord is the film's 2:30 dominant seventh; at most 4 notes a step; the operator moves the chord once a loop
  through the film's progression (or holds F);
- three faults only, acting on the body before the bar reads it: tear, roll, echo;
- the stored loop is drawn on the monitor as dots on the chord lines, so what will play is visible;
- Rack plays the same struck notes (ch5 to ch7);
- a compressor in place of the film's limiter.

MEASURED, floor shot, 20 to 30 s: RMS -13.8 dB, peak 0.91, no clipping; about 2 notes a step, rests about 30 to 40 %
of the steps (rows with no body), rows 14 to 42 of 48; tear, roll and echo each move the range (roll down to 13.8,
echo up to 42.5). With the film's moving dancer about 20 % of steps repeat one loop later; a still body repeats.
NOT heard by the owner yet.
- **Made an instrument, the same day** (*"just listen the sounds you are generating and figure out how to make a musical
  instrument out of it"*, then *"yes"*). Listening to 12 s on the film: 60 % silence, lone A6s, chords spanning 16
  semitones. Built: a soft root pedal (F2, moving with the chord), notes folded into C4 to C6 in close voicing, a note
  rings until the bar replaces it (2 s of nothing lets the voicing go), only the chord's own tones play. MEASURED, film,
  30 s: silent 9 % of moments, top note moves a median 3 semitones, 4 octave leaps, span 10.4 semitones, RMS -9.2 dB,
  peak 0.92, no semitone clash in 265 voicings. Rack gets the same folded pitches and held gates.
