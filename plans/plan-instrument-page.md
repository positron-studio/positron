# Instrument pages on the new layout: SuperCollider first, keys at the foot, the wave as ground

Asked 2026-12-03: *"Archive dance ballet etc. Port like supercollider code. Propose others. Is keyboard a bottom
panel. Is wave a bg (upper part of screen, moving title bit below? Plan"*, then *"I mean plan how to port
supercollider"*.

Written from reading the code, not from a running port. Line counts and greps were run 2026-12-03; every layout
number below is a proposal to be looked at in `demo/shot.mjs`, not a measurement.

## 1. Archive the camera ballet pages

| page | why | fact or judgement |
| --- | --- | --- |
| /remote/dance/ | `/videoharp/` is a fork of it (same head comment, same plan), and the worker already 301s `/video/videoballet` to `/videoharp` | fact |
| /devices/ballet/ | the same 1971 film and idea, a DIMI-O barrel organ over the camera, needs VCV Rack on the studio Mac | judgement |
| /devices/dimi/ | the plain DIMI-O camera page (1562 lines); same family, but the only one that is the instrument itself | judgement: ask, proposed to keep |

Steps, as the last archive commits did them (292703b2, 7c50f5df): `git mv demo/<group>/<slug>/ demo/archive/<name>/`,
the CONCEPTS row removed, a card added in `demo/archive/index.html`, no redirect (an old concept address 404s), a
build commit.

**Before dance moves, uncouple Videoharp from it**: `demo/videoharp/index.html` still calls
`conceptNav('remote/dance')` (line 120) and logs as `page: 'remote/dance'` (lines 395, 397). Moving dance first
breaks Videoharp's pager.

## 2. The SuperCollider page as the template: /code/collide/

Today (197 lines, delegates to `collide-voice.mjs`): `mount()` plus a stack of scope wave (`createWaveShape`, 120 px),
two knobs (`bright`, `decay`), the keyboard (`createKeyboard`, 21 keys from C3), the sclang code box that recompiles
600 ms after the last key, and the patchbay. It is the same set of parts as every "instrument in code" page, so the
port is a template, not one page.

### 2.1 What page data gains (page-data.mjs, page-views.mjs)

| new | what | why not an existing field |
| --- | --- | --- |
| `keys: { from: 48, count: 21 }` | a keys panel the view places; the page hands its `createKeyboard` element in as `ctx.parts.keys` | keys are a control surface, not a picture (`layers`) and not a param |
| `code: { language: 'sclang' }` | a code panel; the page hands its `createCodeBox` element in as `ctx.parts.code` | the code is what the page is about, so it is placed by the view like main, not buried in How it works |
| layer `slide: 'band'` on `ground` | the ground draws in the upper part of the screen, not the whole of it | today ground always fills the slide (Seaside's spectrogram), which stays the default |

The page keeps its engine, its bay and its `__demo` contract; only `d.stack.add(...)` and the `mount` header go.

### 2.2 Where each part sits

**Yes, the keyboard is a bottom panel**, and **yes, the wave is the ground in the upper part, with the title
moved below it**:

```
slide (1280 x 800)                         desk (1280)                    phone (375 x 812)
+--------------------------------------+   POSITRON.STUDIO         [] [x]   POSITRON.STUDIO
| POSITRON.STUDIO              (i) [x] |   ~~~~~~~~ wave band ~~~~~~~~~~    ~~~~ wave band ~~~~
| ~~~~~~~~~~~ wave, ground ~~~~~~~~~~~ |   Collide synth                    Collide synth
| ~~~~~~~~~~~ about 35 % ~~~~~~~~~~~~~ |   Play a small SuperCollider ...   Play a small ...
|                                      |   (bright) (decay)                 bright  ======o===
| Collide synth          +-----------+ |   +---------- code ----------+     decay   ===o======
| Play a small Super...  |   code    | |   |                           |     > code (folded)
| (bright) (decay)       |   box     | |   +---------------------------+     How it works  v
|                        +-----------+ |   [ keys, full width          ]    +-----------------+
| [ keys, full width, about 18 %     ] |   How it works            v       | keys, one octave|
+--------------------------------------+                                    +-----------------+
```

| | slide | desk | phone |
| --- | --- | --- | --- |
| wave | ground, `band`: the top 35 % of the screen, full bleed, dims under How it works as Seaside's does | a full width band under the header, about 120 px (today's height) | a band under the header, about 96 px |
| title and sub | below the band, left | below the band | below the band |
| knobs | large knobs under the words | kit knob row | one slider per knob |
| code | the main box at the right, where Seaside's map sits | full width under the knobs | folded under a `code` row: typing sclang on a phone is a poor first thing to meet |
| keys | fixed to the bottom edge, full width, about 18 % of the height | the last control block, full width, in the flow (not sticky) | fixed to the bottom edge, one octave (8 white keys at the kit's 44 px minimum on 375) |
| patchbay | inside How it works | How it works fold | How it works fold |

A fixed panel at the foot takes the room How it works rises from on the slide; How it works opens above the keys.

### 2.3 Cost

- page-data `keys` and `code`, the `band` ground, and the three renderers placing them: one change, medium.
- `/code/collide/` itself: small, it mostly deletes layout code.
- Verify: the concept pages have no harness rows (`node demo/verify.mjs synth/recorder` answers "nothing for this
  harness to verify"), so each port is checked with `demo/shot.mjs` at 375 and 1280 plus an `--eval` on
  `window.__demo` (notes in, a compile, the wave moving), and the slide view by its `#`.

## 3. Then, in this order

Same template (keys, a wave, knobs, a code box or not), no hardware needed:

1. /code/faust/ (keys, scope, knobs, code)
2. /code/plaits/ (keys, scope, ten knobs, no code)
3. /synth/sound/ (keys, `rt-scope`, knobs)
4. /code/wish/ (keys, wave, code; needs the model, so its port is the same but its check is lighter)

Keys only (no wave): /synth/keyboard/, /synth/recorder/, /synth/timeline/; they take the keys panel and have no
ground. /radio/key/ (keys lit by a live stream's key, plus a grain scope) fits after them.

Later, because each needs a Pi, the relay or the Mac to be up for anything but a look: /remote/collide/,
/remote/plaits/, /remote/piano/, /remote/live/, /remote/circuit/, /devices/usb/.

## 4. Open

- /devices/dimi/: archive with dance and ballet, or keep as the DIMI-O page? (proposed: keep)
- "SuperCollider" as an archive reason would take the drums group and the Pi drums too (they play through sclang);
  this plan reads the request as porting the sclang code page, not archiving it.
- The keys panel's height on the slide (18 %) and the band's (35 %) are guesses until looked at on the projector.
- Near-duplicates seen on the way, not proposed for anything yet: /devices/split/, /devices/control/,
  /devices/knobs/ (three Pi screen layouts); /devices/drums/ and /devices/beat/ (one 25 line shell over
  `pi-seq.mjs`); /room/obs/, /room/replay/, /room/stage/.

## 5. Next, after /code/collide/ (written 2026-12-03, after it shipped)

Read from the four pages' code today; nothing below is built.

### 5.1 Two shared pieces first, because every next page needs them

| piece | why | where |
| --- | --- | --- |
| a wave band module: the canvas scope scaled to its own peak, fed by any AnalyserNode | /code/collide/ has it inline; Faust, Plaits and Sound design would each copy it | `demo/shell/wave-band.mjs`, collide moves onto it |
| params that change after load: `view.setParams(list)` re-renders the knobs | Faust rebuilds its knobs on every compile (a new `nentry` in the code is a new knob); collide's knob set is fixed at load today, so a renamed `\bright` silently drives nothing | page-views.mjs, page-data.mjs |

### 5.2 The ports, in order

| page | what it has | what it needs from the views | size |
| --- | --- | --- | --- |
| /code/faust/ (325 lines) | keys, scope, knobs rebuilt per compile, Faust code | the two pieces above; otherwise collide's template exactly | small |
| /code/plaits/ (157 + plaits-voice.mjs) | keys, scope inside the voice module, ten knobs, a patch picker, no code | the voice exposing its analyser; ten knobs with no code: on the slide they go in the right box where the code sits (a knobs panel), the patch picker as an enum param | medium |
| /synth/sound/ (89 + module-page.mjs, rt-scope) | keys, scope, filter, envelope and LFO knobs | the module-page frame ported once; it may carry other pages with it | medium, check who else uses module-page.mjs |
| /code/wish/ (301) | keys, collide's code box, a wish bar (type or say a sentence), no knobs | a new control kind: a prompt (text field plus a button, the mic optional) | medium, and its check is lighter since it calls the model |

### 5.3 Then the keys-only pages

/synth/keyboard/, /synth/recorder/, /synth/timeline/: no wave, so no band; the keys at the foot, the recorder's
table or the timeline as main. /synth/timeline/ already has a transport bar, so a bar kind in page data may be
needed there.

### 5.4 Open

- On the slide, the left column under the words is empty on a code page now that the knobs moved to the code; a
  short line of what to try (the `hint`) or a readout (the note playing, the compile time) could stand there.
- The band before the first note is a flat line. Options: hold the last wave played, or make the band shorter
  until something sounds. Nothing invented.
- The concept pages have no harness rows. Each port is checked by shot and an `--eval` that presses a key and reads
  `notesIn` and the level; worth turning into a small reusable script with the first port after this one.
