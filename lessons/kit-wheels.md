# The keyboard's wheels (demo/shell/wheels.mjs, fader.mjs spring and relative)

Asked 2026-12-05: *"add pichbend and mod vert sliders to left to onscreen keyboard (side panel). global feature, to kit
too. behave like real ones"*, then *"Use existing sliders, add features if needed"*.

- Two `createFader`s, not a new control. fader.mjs gained `spring` (a value it returns to when let go, about 90 ms home
  with an ease; no line marks home, asked *"middle line is not needed on pich control"*) and `relative` (a drag moves it from where it is, as a wheel rolls,
  instead of jumping to the finger).
- Pitch springs, mod stays: that is what the two wheels on a hardware keyboard do. The spring home is ordinary moves,
  so a page sees a let-go the way it sees a real wheel snapping back (Glow's spill gesture reads it).
- Values are MIDI's own (pitch -8192 to 8191, mod 0 to 127); onBend gets -1 to 1 and onMod 0 to 1.
- `createKeyboard({ wheels })` is off by default. A page whose sound has nothing to bend would show a control that does
  nothing, which the owner removes on sight. Pages turn it on where a wheel does something (Glow; the kit specimen).
- `kb.wheels.bend(v)` and `.mod(v)` mirror a plugged keyboard's wheels without calling back, marked `from: 'hardware'`
  (the cap turns green, as on any fader).
- An arrow key holds the pitch wheel at its end and it springs home on key up.
- With wheels the keyboard box is a grid (.kbd-wheeled): lanes on row 1 beside the keys, their top and bottom on the
  keys' edges, names on row 2 beside the pad row, the value head hidden, a 1 px line between wheels and keys. The faders
  give up their box (display: contents) so their parts sit on the keyboard's rows (asked *"move + - under keys. align
  slider top and bottom to keys"*, *"add line to sepaarate (like side panel)"*).
