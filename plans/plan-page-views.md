# plan: one page data, three views (desktop, slide, mobile)

Status (2026-12-01): PLAN ONLY. Nothing in `demo/` was edited, nothing committed or deployed, no browser
was started. Line numbers are as read at commit `0c6c6596` (another session edited `demo/seaside/` while
this was written; it moved 2 lines and dropped West Seattle).

Asked 2026-12-01, verbatim: *"I was thinking maybe we just have desktop view, a slide view and a mobile
view, and all of them can have different control types and layouts, but they have some kind of page data
which they can render differently. And also, how could we not expose it in the URL? It feels like there is
no point to do a mobile layout for the regular layout and the slide layout. There maybe should be just one
mobile layout optimized to this page data structure, which is common on all."*

The trigger: https://positron.studio/seaside/ on an iPhone was *"not useful"*. BACKLOG line 6 records the
ask and says *"The phone knob sizing waits on it."*

Marks used below: **READ** (from a file, with the line), **COUNTED** (a command, run today), **COMPUTED**
(arithmetic on read values, not seen on a screen), **INFERRED** (reasoned, nobody measured it).

## Verdict

1. **Yes, and most of the pieces exist.** The bay already holds a third of "page data" (the patch: nodes,
   ports, links, media, consent). What is missing is a small list beside it: the page's **params** (range,
   default, unit, what they mean), its **sources**, its **actions** and its **words**. `plan-device-layouts.md`
   already named this split on 2026-09-20 as MAP, LAYOUT and STATE (its 5.1). Page data is the map; a view
   is a layout; the live values are state.
2. **Renderers build the controls; the page builds the pictures.** That one division is what lets a knob on
   the desk be a slider on a phone: a view reads `{ min, max, def }` and picks its own widget. Pictures
   (Seaside's map and spectrogram, the dance page's tube) stay page code and are handed over by role.
3. **Three renderers:** `desktop` (the concept column, kit sizes, chrome, patchbay at the foot), `slide`
   (today's `createPresentLayout`, unchanged in look), `mobile` (ONE renderer for every page: picture on
   top, then the primary action, then one full width slider per param, sources as a list, How it works
   folded). A page does not write phone CSS any more.
4. **No URL parameter.** Mobile is a fact about the device, so it is chosen by a media query and follows a
   rotation live. Slide is an intent, so it is carried in `sessionStorage` for the tab: the deck sets it
   when it walks to a page, a key toggles it on any page, the front page clears it. A link someone copies
   is always the clean `/<group>/<slug>/` and opens in the recipient's own view.
5. **Mobile wins over slide.** A phone in a deck gets the mobile view, which is the owner's point about one
   mobile layout.
6. **First page: Seaside**, then `/present/hydro/` is deleted (its only differences are two titles and a
   path, section 4.1), then `/videoharp/` folds into `/remote/dance/` (one owner decision on the room name
   first). The harness learns a view dimension, so phone layouts are graded for the first time.

## 0. What the earlier plans already decided or built

| plan | decided | built? | what this plan takes from it |
| --- | --- | --- | --- |
| `plan-slide-layout.md` (2026-11-11) | Copies cost a real defect (a raid fix on the copies only, `a6dfa98e`). First design: `page.mjs` plus two thin HTML shells and `d.place({ concept, present })`. Superseded the same evening by the owner's *"simpler?"*: **layouts by name** (`?layout=<name>`, one module per layout in `demo/shell/layouts/<name>.mjs` exporting `place(parts, page)`, parts given ROLES: picture, controls, line, patch), `d.layout` for the rare one-view behaviour, and a deck of **stops** (page + layout + state) with coherent prev and next | Only ad hoc: `/remote/dance/` reads `?layout=present` (`demo/remote/dance/index.html:120`) and branches at its foot (`:988` to `:1001`). `demo/shell/layouts/` does not exist; no `d.layout`, `d.place` or `d.role` anywhere (COUNTED, grep) | Roles, `demo/shell/layouts/`, stops, the rule "a difference that improves the instrument goes to both views; one that exists because a room is watching is a named option". **Drops** the `?layout=` switch, which the owner now asks to be gone |
| `plan-device-layouts.md` (2026-09-20) | Types first, layouts second. A control is what it MEANS (T1 continuous, T2 bipolar, T3 enum, T7 momentary or latching...), not what it looks like; a vertical slider where hardware has a knob is wanted. Three levels: MAP (id, range, default), LAYOUT (which, in what order, `as` which widget), STATE. A layout row refers into the map by id and may narrow (`enum` as `choice` or `picker`) but not contradict | The types are cited in `bay.mjs` and `circuit-cc.mjs` (its status line) | The whole model. Page data is a page's MAP; each view is a LAYOUT; `as` narrows per view |
| `plan-links-view-phone.md` | On a phone the bay picture stacks, ports on the right, wires in a gutter | Built: `bay-view.mjs`, `STACK_BELOW` 480 | The mobile renderer needs nothing new for the patch: hand it the same `pb.el`, the host is under 480 |
| `plan-tutorial-layout.md` | A slide frame on a phone is a small 16:9 box; full screen held upright turns into rows (build, words, band). Scaling one fixed frame (`fitBox`) gave every kit control at 0.54 to 0.67 size | Built, now archived at `demo/archive/tutorial-slide/` | The lesson that **scaling the desk into the phone fails**: controls shrink with it. The mobile view lays out at real size instead |
| `plan-slides.md` | A slide is a headline over evidence; *"A slide on a phone is a preview, not a talk"*; `deck.css` hides the full screen exit under `(hover: hover) and (pointer: fine)` | Built (`slide.mjs`, `/slides/`) | Precedent for choosing by pointer media, not by width alone (`slide.mjs:669` asks `(hover: none)`) |
| `plan-live-slides.md` | A slide's `start()` is a step and opens nothing; the press loads the engine | Built (`slide-synth.mjs`) | The same rule binds every view: choosing or switching a view opens nothing |
| `plan-panel-layouts.md` | Where controls physically sit on four devices | Reference only | Nothing for this plan |

Also read: `positron-compose` P (*"the hero's bay is a different patch on a phone, not the desk patch
squeezed"*, `hero.mjs` holds two patches), compose 6 (*"a component asks its own box, never the window"*),
`positron-ui` line 832 (*"`demo/verify.mjs` runs at 756 px with no viewport override, so every assert on a
page passes without ever entering its media query"*), `positron-concepts` (*"linear, and only the knobs
leave the line"*; *"a knob is a value-out on a node"*).

## 1. What "page data" is

### 1.1 What the bay holds today, and what it does not

READ, `demo/shell/bay.mjs:787` and `:852`. `addNode` takes `id, kind, label, place, net, consent`;
`addPort` takes `id, label, dir, medium, shape, accepts, emits, deliver, transports, heldBy`. So the bay
knows **topology, media, consent and transport**. It does not know:

- a control's **range, step, default, unit or meaning** (those are arguments to `createKnob`, e.g.
  `demo/seaside/index.html:570`, `:583`, `:585`);
- the **sources** a page can open and their metadata (Seaside's `ORCAS` with lat and lon, `:88`);
- the **words** (`sub`, `desc`, the hint, which live in the `createPresentLayout` call, `:647`, and a DOM
  patch after it, `:654`);
- the **pictures** and which one is the main picture and which the ground.

COUNTED by line ranges in Seaside (664 lines): style 55, patch 50 (`:104` to `:154`), engine (audio graph,
streams, levelling, granulator, moods) about 330, map and lights about 90, spectrogram about 35, the three
knobs and start about 25, layout and words about 25, `window.__demo` 8. So the bay is about 8 per cent of
the file and about a third of what a view needs to know; the params, sources and words are the other two
thirds and are about 40 lines.

### 1.2 The proposed shape

One plain object per page, beside the page's own code (in the page's `index.html` script, or a `page.mjs`
when a second HTML needs it; no file has to move for the first migration).

```js
const PAGE = {
  id: 'seaside',                          // the slug; the address is never stored
  words: { title, sub, hint, desc },      // desc is How it works; sub the slide line; card `say` stays in concept-list.mjs
  sources: [{ id, label, kind, consent: true, at: { lat, lon }, on }],   // things a press opens; consent always
  actions: [{ id: 'start', kind: 'latch', icon: ['play', 'stop'], primary: true }],
  params: [{ id, label, type: 'abs', min, max, step, def, unit, format, title, port }],
  picks: [{ id, of: 'sources', multi: true, solo: true }],               // a choice over a list in the data
  patch: (bay) => { /* addNode, addPort, link: exactly today's code */ },
  parts: { ground: 'spectrogram', main: 'map', marks: 'grains' },        // role -> a page-made element
  views: { slide: { knob: 'large' }, desktop: 'slide' },                 // per-view narrowing, section 2
};
```

Rules, each borrowed rather than invented:

- **`type` is a `plan-device-layouts` type**, so far only `abs` (T1), `bi` (T2), `enum` (T3), `latch` and
  `momentary` (T7). A renderer may narrow (`as`), never contradict; it throws on an `enum` drawn as a
  slider, the way `addPort` throws on an unknown medium.
- **`port` ties a param to the bay.** A param is the value-out of a control node, so the How it works
  picture and the control are the same thing (`positron-concepts`: *"everything a page shows should arrive
  on a link"*). Seaside today has one node `web:controls` for start and all three knobs (`:114`); the data
  would let each knob be its own node with no extra typing.
- **The engine is not data.** The granulator's 330 lines stay code. The page gives the renderer one
  callback, `set(id, value)`, and one for actions, `act(id)`. Turning engines into declarations is refused
  (section 5.2).
- **Pictures are not data either.** A canvas the page draws is handed over by role. The renderer decides
  where it goes and how big, never what it draws.

### 1.3 Seaside written in that shape (the worked example)

Values copied from the file as read at `0c6c6596`.

```js
const PAGE = {
  id: 'seaside',
  words: {
    title: 'Seaside',
    sub: 'Underwater microphones and a shortwave radio on the coast between Seattle and Vancouver, granulated live.',
    hint: 'Click stations on the map to add them together, shift+click to hear one alone.',
    desc: 'orca:hydrophone comes in as HLS over HTTPS into web:ring, the last 8 s. ...',   // :650, unchanged
  },
  sources: [
    { id: 'h0', label: 'Port Townsend', kind: 'hls', node: 'rpi_port_townsend', at: { lat: 48.1357, lon: -122.7606 } },
    { id: 'h1', label: 'Beach Camp at Sunset Bay', kind: 'hls', node: 'rpi_sunset_bay', at: { lat: 47.865, lon: -122.3339 } },
    { id: 'h2', label: 'Andrews Bay', kind: 'hls', node: 'rpi_andrews_bay', at: { lat: 48.5467, lon: -123.1664 } },
    { id: 'h3', label: 'Orcasound Lab', kind: 'hls', node: 'rpi_orcasound_lab', at: { lat: 48.5583, lon: -123.1736 }, on: true },
    { id: 'h4', label: 'Bush Point', kind: 'hls', node: 'rpi_bush_point', at: { lat: 48.0337, lon: -122.604 } },
    { id: 'h5', label: 'North San Juan Channel', kind: 'hls', node: 'rpi_north_sjc', at: { lat: 48.5913, lon: -123.0588 } },
    { id: 'h6', label: 'Point Robinson', kind: 'hls', node: 'rpi_point_robinson', at: { lat: 47.388383, lon: -122.37267 } },
    { id: 'k0', label: 'Lynnwood radio', kind: 'kiwi', rx: '21762', at: { lat: 47.85, lon: -122.31 } },
  ].map((s) => ({ consent: true, ...s })),
  actions: [{ id: 'start', kind: 'latch', icon: ['play', 'stop'], label: ['start', 'stop'], primary: true }],
  params: [
    { id: 'freq', label: 'freq', type: 'abs', min: 0, max: 100, step: 1, def: 100,
      format: (n) => hz(60 * (8000 / 60) ** (n / 100)), title: 'where the band sits, 60 Hz to 8 kHz', port: 'web:filter-freq:value-out' },
    { id: 'width', label: 'width', type: 'abs', min: 0, max: 100, step: 1, def: 0, unit: '%',
      title: 'no filter at 0, a narrower band turned up', port: 'web:filter-width:value-out' },
    { id: 'gran', label: 'granulator', type: 'abs', min: 0, max: 100, step: 1, def: 0, unit: '%',
      title: 'off at 0, sparse and slow up to a fast swarm', port: 'web:gran-amount:value-out' },
  ],
  picks: [{ id: 'stations', of: 'sources', multi: true, solo: true }],
  patch: buildPatch,                       // :104 to :154 as it is, one node per knob added
  parts: { ground: spectrogramCanvas, main: mapCanvas, over: lightsCanvas, marks: grainsCanvas },
  views: { desktop: 'slide' },             // Seaside has no concept column today (section 2.4)
};
```

What this exposes that the file hides: `knobs` (density, size, reach, pitch, tempo, `:462`), `granT` and
`rhyT` (two toggles), `knobRow`, `stage`, `RATES`, `KEYS` and six imports (`createKeyboard`, `createBar`,
`barButton`, `createGlue`, `createIconButton`, `setIcon`) are made or imported and never placed (COUNTED:
each name occurs once outside comments, `stage` and `knobRow` only at their declaration). They came from
the hydro page's earlier keyboard and five-knob versions. Writing the data is the moment they go, because
the data lists what is shown and nothing else.

## 2. The three renderers

### 2.1 What each owns

| | desktop | slide | mobile |
| --- | --- | --- | --- |
| module | `demo/shell/layouts/desktop.mjs`, wraps `d.stack.add` | `demo/shell/layouts/slide.mjs`, wraps `createPresentLayout` (no change to its look) | `demo/shell/layouts/mobile.mjs`, new |
| chrome | shell header, `conceptNav`, readout and log as the page asks | none (`chrome: false`), the POSITRON.STUDIO eyebrow, How it works, deck arrows | a one line header: the eyebrow link home and the title. No log, no readout unless the page's readout is its subject |
| order | picture, knob row, code box, keys, patchbay (`positron-concepts`) | words left, picture top right, actions under the words, How it works rising from the foot | picture, primary action, params, picks, How it works (folded) |
| `abs` param | kit knob, 50.6 px (`--knob-w` = `--ctl-w` 46 x 1.1, `shell.css:55`, `:60`), in a `createKnobGrid` row that scrolls | large knob, 101.2 px (`--ctl-w` x 2.2, `present-layout.mjs:67`) | **horizontal `createSlider`, full width, one per row**, label and value on the line above. A thumb's whole width is the travel |
| `enum` param | `createChoice` segments | the same, large | `createChoice` if it fits one row at its own size, else a native `<select>` |
| `latch` action | kit button | large button, 72 px on Seaside (`:21`) | one full width button, `--ctl-lg` 44 px tall at least |
| picks over sources | the page's picture (a map click) plus a list | the picture only (a room is looking at the map) | **a list** with one toggle per row; the picture still shows what is on |
| keys | the page's, plus nothing | arrows walk the deck, 1 2 3 volume, Esc, `r` raid (`present-keys.mjs`), a slide toggle key (section 3) | none. No hover, no shift+click: what needs a modifier on a desk is a row action on the phone (Seaside's solo becomes a long press or a "solo" item in the row) |
| patchbay | `createPatchbay` block at the foot | inside How it works, zoom 1.5 | inside a folded How it works, the bay stacks itself (host under 480, `STACK_BELOW`) |
| words | `what` under the h1, `desc` not shown (open question in `plan-slide-layout.md` 5.4) | `sub` under the title, `desc` in How it works | `sub` under the title, `hint` dropped (it is about clicks), `desc` in How it works |

**Shared, written once:** the page data validator; the engine and its `set` and `act`; the pictures; the
bay and `pb`; the `__demo` contract (section 4.3); the AudioContext and the slide volume gain (the
`AudioNode.prototype.connect` wrapper in `present-layout.mjs:19` to `:34` moves to a module every view
loads, or a phone in a deck plays at a different level than the projector).

### 2.2 One mobile renderer, built on the data

It reads only `PAGE`, so it is the same file for Seaside, the dance page and any concept page that writes
its data. Its whole layout, at an iPhone mini (375 x 812, the width `demo/shot.mjs` uses):

```
POSITRON.STUDIO                         (eyebrow, home)
Seaside                                 (title)
Underwater microphones and a short... (sub, 2 to 3 lines)
+-----------------------------------+
|  main picture, full width,        |  at most 45svh; the ground (spectrogram)
|  the map with its lights          |  stays fixed under everything, dimmed
+-----------------------------------+
[            start              ]       primary action, full width
freq                          8.0 kHz
[==================================o]   one slider per param, 44 px rows
width                              0 %
[o==================================]
granulator                         0 %
[o==================================]
STATIONS
[x] Orcasound Lab                 solo
[ ] Port Townsend                 solo
...
How it works                       v    folded; opens desc and the stacked bay
```

COMPUTED budget at 812: header and words about 150, picture 365 (45svh), start 56, three sliders 3 x 68 =
204, so the controls end near 775 and the station list starts below the fold, which is right: the
instrument is above, the list scrolls.

What it replaces on Seaside, COMPUTED from the CSS: the slide's phone branch puts the row of start plus
three 101 px knobs (72 + 3 x 101.2 + 3 x 16 gap = 423.6 px) in a 343 px column (375 less 2 x 16, `--pr-m`
at 375 is `clamp(16px, 4vw, 48px)` = 16), so 81 px scrolls sideways (`seaside:19`), and the map starts at
`max(42vh, 440px)` = 440 px and gets the 372 px left under it (`seaside:47`). That is the *"knobs too big,
map squeezed"* report, in numbers.

### 2.3 Per-view narrowing, and what is not allowed

`views` in the data narrows per view (`{ slide: { params: ['gran', 'width', 'freq'] } }` reorders,
`{ mobile: { hide: ['tempo'] } }` drops one). The `plan-slide-layout.md` 4.1 rule holds: a difference that
improves the instrument goes to all views; a difference because a room is watching is a named option in
`views.slide`. **A view may not add a node to the patch** (that plan's section 3: the patch is the claim
about what runs). It may hide a param, never invent one.

### 2.4 A page that has no desktop view yet

Seaside, `/videoharp/` and every `/present/<name>/` page are slides only (`chrome: false`, READ). For them
`views.desktop: 'slide'` means the desk shows the slide, as today. The desktop column for them can come
later or never; it is not needed to fix the phone. The dance page is the opposite: it has both, which is
why it is the second migration.

## 3. Choosing the view with nothing in the URL

### 3.1 The options

| trigger | gives | against |
| --- | --- | --- |
| width media, `(max-width: 560px)` | mobile, live on rotate and resize | a phone in landscape is 812 wide and would get the desk; the site has two phone widths today (section 3.3) |
| pointer media, `(hover: none) and (pointer: coarse)` | touch devices | an iPad (1024 wide) is coarse and has room for the desk or the slide; a touch laptop reports `pointer: fine` as primary |
| entering from the deck (`sessionStorage`) | slide, for this tab | a link opened in a new tab starts outside the deck, which is correct |
| a key (toggle) | slide on any page, by hand | a phone has no keyboard, which is fine since mobile wins there |
| full screen (Fullscreen API) | slide when presenting | an iPhone has no element full screen; F11 and a projector's own full screen do not fire the API (INFERRED from the API's definition, not measured here); a slide must also work windowed |
| user agent | nothing reliable | iPadOS reports a desktop Safari agent; refused |
| a path (`/present/<slug>/` served from the page) | slide | still an address per view, which is what is being removed; needs aliases in `build.mjs` and `server.mjs` (`plan-slide-layout.md` 2b) |

### 3.2 The recommendation

```js
// demo/shell/view.mjs, the one place the choice is made
export const PHONE = '(max-width: 560px), (pointer: coarse) and (max-height: 500px)';
export function currentView(page) {
  if (matchMedia(PHONE).matches) return 'mobile';                      // a device fact, live
  if (readSession()?.view === 'slide') return 'slide';                 // an intent, per tab
  return page.views?.desktop === 'slide' ? 'slide' : 'desktop';
}
```

- **Mobile by media**, the two clauses together: narrow, or a touch screen too short for the desk (a phone
  held sideways, 375 tall). An iPad keeps the desk or the slide. The page re-renders on `change` of the
  media query, which the renderers can do because the controls are built from data; the engine, the bay
  and the pictures are not rebuilt, only placed again. INFERRED that this is cheap; it is the property the
  data split buys and has not been tried.
- **Slide by session.** `sessionStorage['positron-view'] = { view: 'slide', deck: 'roundtable', at: 2 }`.
  It survives a reload and the back button in that tab (the projector's tab), and dies with the tab.
  `sessionStorage` reads go in `try` as `present-layout.mjs:17` already does for `localStorage`.
- **A key toggles it**, so any page can be shown as a slide by hand and put back. Proposed `p`; to be
  checked against every page's own key handler before it is chosen (section 5.3). Esc stays How it works'.
- **The front page clears it.** The eyebrow link goes home and home is not a slide.
- **Why this split is right and not arbitrary:** what device you hold is a fact the page can read; whether a
  room is watching is not, so it must be said once, and saying it by walking into the deck is the natural
  place. Neither is a property of the link, so neither belongs in the link.
- **compose 6 still holds inside a view.** *"A component asks its own box, never the window"* is about
  components. The view is a page-level choice and the viewport is the honest input for it; every
  component inside a renderer still sizes from its own box.

### 3.3 One phone width for the site

COUNTED (`grep -rhoE '@media \((max|min)-width: [0-9]+px\)' demo`): `max-width: 560px` 42 times (the kit,
`shell.css` 7 of them), `max-width: 760px` 8 times and `min-width: 761px` 6 (`present-layout.mjs` and the
pages copied from it). The view chooser makes one of them the definition, and 560 is the one the kit
already speaks. The 760 blocks become the mobile renderer's job and are deleted with the copies.

INFERRED, and worth one look before trusting any slide's green run: the harness runs at 756 px
(`positron-ui:832`), which is under 760, so `demo/verify.mjs` has been grading every `createPresentLayout`
page in its PHONE arrangement and never the desk one. Not measured here.

### 3.4 How the deck reaches its slide view

`ROUNDTABLE` (`present-layout.mjs:41`) is `['/present/positron/', '/present/hydro/',
'/remote/dance/?layout=present']`. It becomes a list of stops in the shape `plan-slide-layout.md` already
drew, with the per-deck title that today forces a copy:

```js
export const ROUNDTABLE = [
  { page: '/present/positron/' },
  { page: '/seaside/', title: 'Experiment #1' },
  { page: '/remote/dance/', title: 'Experiment #2', gain: 0.45 },
];
```

`go(by)` writes the session (`{ view: 'slide', deck: 'roundtable', at }`) and then sets `location.href`.
The landing page reads the session, finds its stop by `location.pathname` (no query to match any more,
which removes `present-layout.mjs:206` to `:208`'s two-step match), and takes the stop's `title`. The deck
title `Experiment #1` and the page title `Seaside` are then one page with one data object and a stop that
renames it, instead of two files.

## 4. Migration

### 4.1 Seaside first, and `/present/hydro/` deleted

READ, `diff demo/seaside/index.html demo/present/hydro/index.html`: **3 lines differ** of 664. The mount
name (`Seaside` against `Hydrophones, played live`, `:73`), the coastline path (`/seaside/salish.json`
against `/present/hydro/map/salish.json`, `:385`), and the slide title (`Seaside` against `Experiment #1`,
`:648`). `kiwi.mjs`, `morse.mjs`, `land.json` and `lights.json` are byte for byte the same (`cmp`), about
1 MB per folder. COUNTED from `git log`: Seaside has 7 commits, 6 of which also touched hydro. That is the
cost being paid: every Seaside change is made twice by hand, today.

Steps for Seaside:

1. Write `PAGE` for Seaside (1.3), with one node per knob.
2. Delete what is never shown (1.3's list).
3. Place through the view chooser: `mobile` or `slide` (Seaside's desktop is its slide).
4. Point `ROUNDTABLE`'s second stop at `/seaside/` with `title: 'Experiment #1'`.
5. Delete `demo/present/hydro/`. Its address becomes a 404, which is this project's rule for moved
   addresses (concepts, 2026-10-13); a 302 is the alternative and is the owner's call.

### 4.2 `/videoharp/` into `/remote/dance/`

READ, `diff demo/remote/dance/index.html demo/videoharp/index.html`: **6 places** of 1020 lines. The
`<title>`; the default room (`dance` against `videoballet`, `:78`); `PRESENT` from `?layout=present`
against always (`:120`); the mount name; the relay wire key (`dance-${ROOM}` against
`videoballet-${ROOM}`, `:519`); the slide title (`Experiment #2` against `Videoharp`, `:989`).

Two of those are not layout. **The room and the wire key put the two pages' players in different relay
rooms**, so merging is a choice of which audience is kept, and it is the owner's. Also READ:
`/videoharp/` still calls `conceptNav('remote/dance')` (`:122`), a copy artefact on a page that hides its
chrome.

After the room is decided: `/remote/dance/` writes its data, `?layout=present` and the `PRESENT` branch go
(the `if (PRESENT)` at `:988` becomes the slide renderer, the `else d.stack.add(...)` at `:1001` the desktop
renderer), and `/videoharp/` is deleted or kept as the front page's address for the same page (a
manifest row `videoharp` and a concept row `remote/dance` both carry a card today, `concept-list.mjs:34`
and `:135`). Which URL survives is the owner's.

### 4.3 What the harnesses need

READ: `/seaside/` and `/videoharp/` are manifest rows (`built: true`), so `demo/verify.mjs` grades them;
`/remote/dance/` is a concept page and no harness runs it (`verify.mjs` has no reference to concept pages,
COUNTED by grep). All three have **0 page asserts** (COUNTED, `grep -c "d.check|d.assert|assert("`). So
today the three pages are graded by the shell's own asserts only.

Proposed, in this order:

1. **`__demo.view`** answers `'desktop' | 'slide' | 'mobile'`, set by the chooser. Every assert below reads
   it first, so a run can never claim a view it did not render.
2. **`demo/verify.mjs` takes a view.** `DEMO_VIEW=mobile` (or a manifest row's `views: [...]`) sets
   `Emulation.setDeviceMetricsOverride` to 375 x 812, `mobile: true`, touch on, the exact calls
   `demo/shot.mjs:63` to `:68` already make. `DEMO_VIEW=slide` writes the session before load with
   `Page.addScriptToEvaluateOnNewDocument`, so the harness reaches the slide the way the deck does, with no
   URL parameter. Desktop pins 1280 x 900, which also ends the accident of grading at 756.
3. **Selfcheck asserts that only data makes possible**, behind `SELFCHECK` like every other:
   - every param in `PAGE.params` not hidden by the view has exactly one control in the DOM, and that
     control's `min`, `max` and value equal the data's;
   - on mobile, every control's box is at least 44 px tall and the document does not scroll sideways
     (`scrollWidth <= innerWidth`);
   - on mobile, the main picture is at least 40 per cent of the viewport height;
   - **a negative control**: a sabotage that drops one param from the renderer turns the first assert red
     (the project's rule that a check must be shown to fail).
4. **Shots for the eye**: `node demo/shot.mjs seaside 375 1280` before and after, the slide by the same
   session script. `pgrep -fl "Google Chrome.*--headless"` prints nothing after.

Cost to the suite: migrated pages run once per view they declare, so two or three runs each instead of
one; unmigrated pages run as today.

## 5. Steps, what was refused, what is open, the cost

### 5.1 Steps

Sizes are estimates, not measured: S under 2 hours, M half a day, L a day or more.

| # | step | size | depends on |
| --- | --- | --- | --- |
| 1 | `demo/shell/view.mjs`: `PHONE`, `currentView`, the session read and write, the toggle key, the `change` listener | S | owner: the key (5.3) |
| 2 | `demo/shell/page-data.mjs`: validate `PAGE` (types, `port` exists in the bay, `def` in range), throw in words like `bay.mjs` | S | 1 |
| 3 | `layouts/slide.mjs`: `createPresentLayout` fed from `PAGE`; stops with `title` and `gain`; volume wrapper moved to a shared module | S | 2 |
| 4 | `layouts/mobile.mjs`: the renderer in 2.2, sliders, list picks, folded How it works | L | 2 |
| 5 | Seaside: data, dead code out, through the chooser (4.1 steps 1 to 3) | M | 3, 4 |
| 6 | `ROUNDTABLE` as stops, `/present/hydro/` deleted | S | 5, owner: 404 or 302 |
| 7 | harness: `__demo.view`, `DEMO_VIEW`, the four selfchecks with a sabotage | M | 5 |
| 8 | `layouts/desktop.mjs`: `d.stack.add` from roles plus a knob grid built from params | S | 2 |
| 9 | `/remote/dance/` and `/videoharp/` merged (4.2) | M | 3, 4, 8, owner: room and URL |
| 10 | the other ten `/present/<name>/` copies, in `plan-slide-layout.md` 4.2's order, typist first | S to L each | 9 |

Each of steps 5, 6 and 9 is deployed and handed over as a URL to open on a phone
(https://positron.studio/seaside/) before the next starts, per the "confirm on one example" rule.

### 5.2 Refused, and why

- **A view in the URL** (`?layout=`, `?view=`, `/m/`, `/present/<slug>/` for the same page). Asked for gone.
  `?how=1` and `?raid=1` are states, not views, and are left alone.
- **A mobile layout per view, or per page.** The owner: one mobile layout. A page can only narrow it
  through `views.mobile`.
- **Scaling the desk or the slide into the phone** (`fitBox`). `plan-tutorial-layout.md` measured controls
  at 0.54 to 0.67 of their size that way.
- **The engine as data.** Seaside's granulator and the dance page's hand tracking are code, and declaring
  them would be a rewrite of hundreds of lines for no view's benefit. Data stops at what a view reads.
- **User agent sniffing.** iPadOS reports a desktop agent.
- **Full screen as the slide trigger.** No element full screen on an iPhone, and a slide must work in a
  window. It stays what it is: a way to fill the screen in any view.
- **A framework or a templating layer.** The kit's `create*` functions are the widgets; the renderers are
  plain modules calling them.

### 5.3 What could not be settled

1. **The phone test.** 560 plus "coarse and under 500 tall" is a proposal. Whether an iPad in portrait
   (768 wide, coarse) should get mobile was not decided; it gets the desk here.
2. **The toggle key.** `p` was not checked against every page's handlers (the pi slide plays `a s d f`
   and `z x`, the floor walks on arrows; `plan-slide-layout.md` 4.4). One grep per page before choosing.
3. **The dance room.** `dance` or `videoballet` as the merged default room, and which of `/videoharp/` and
   `/remote/dance/` stays the address. Owner.
4. **Seaside on the desk.** Whether it ever gets a concept column of its own, or the slide stays its desk
   view. Not needed for the phone.
5. **The 756 px inference** (3.3). Read from two numbers, not run. One `shot.mjs` at 756 would settle it.
6. **Re-placing on rotate.** Moving the same controls between renderers without rebuilding the engine is
   the claim the data split rests on, and it has not been tried. If a kit control cannot be re-parented
   cleanly, the fallback is rebuilding the controls (cheap, they are data driven) and keeping the engine.
7. **The hero precedent.** `hero.mjs` draws a different, smaller patch on a phone. Whether a page's mobile
   view may draw a simpler patch than its desk was not decided; the stacked bay may make it unnecessary.
8. **Whether How it works' `desc` shows on the desktop concept column**, still open from
   `plan-slide-layout.md` 5.4.

### 5.4 Cost

Estimated, not measured: steps 1 to 7, the part that fixes Seaside on a phone, deletes one copy and grades
phones for the first time, about two to three days of work, step 4 being half of it. Steps 8 and 9 about a
day more after the owner's two answers. Step 10 is the existing `plan-slide-layout.md` estimate (an hour to
a few hours per copy), smaller now because each copy only needs a `PAGE` and a stop. The saving is the
hand-kept pairs: 6 of Seaside's 7 commits today were made twice.
