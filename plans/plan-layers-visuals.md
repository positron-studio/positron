# plan-layers-visuals: a picture for /ambient/layers/ from the building blocks, sine against noise

2026-12-05. A plan, nothing built for it. Asked: *"plan layers visuals with your building blocks. consider you sine vs
noise"*. Read: `demo/ambient/layers/index.html`, `demo/shell/gestures.mjs`, `demo/shell/layer-voices.mjs`,
`demo/shell/passes.mjs` and `pass-list.mjs`, `demo/ambient/below/index.html`, `plans/plan-building-blocks.md` sections
3.2, 10 and 11.3.

## 1. The idea: every layer is a ring, and the noise knob is how much the ring dissolves

The picture tells the player what each layer is, without illustrating anything:

- **A sine against itself a moment later draws a clean ellipse**, its shape set by its pitch. **Noise against itself
  draws a cloud**, as `/ambient/below/` shows. So the one knob that changes the sound most, **noise**, is also the
  one that changes the picture most: at 0 every layer is a thin ring, at 100 a ring of grain, in between a ring that
  frays.
- **Mod** (the mod wheel), which turns a still whistle into moving air, makes the rings breathe: the grain drifts
  and flickers faster and the ring's edge wanders.
- **The pitch wheel**, which bends layers apart (some up, some down), pulls the rings apart the same way: the layers
  bending up turn one way and grow, the ones bending down turn the other way and shrink, and they close again as the
  wheel springs back.
- **The gestures** read as they sound:
  - a tap is a ring that flashes and fades in about half a second;
  - a held key that sinks grows a larger, slower ring under its own (an octave below is twice the radius);
  - a key pressed again adds a ring at its layer's ratio (sharp copy just outside, fifth at 1.5 times, octave at
    twice).
- **The echoes** come back as faint ghosts of the ring 4.3 seconds later on the left and 6.7 seconds later on the
  right, so the picture repeats as the sound does.
- **The chord**, which moves every 20 seconds, shifts the colour slowly within one muted palette, as Below is muted.

## 2. Drawn from what the page knows, not from the speakers

Two ways to get the figure, and the first is recommended:

| | from the layers' parameters (recommended) | from the sound (the meter) |
| --- | --- | --- |
| what is drawn | each layer's ring from its pitch, ratio, noise share, envelope, bend and mod, all known to the page | the mixed output against itself, as Below does |
| sine against noise | exact per layer: a ring frays by its own noise share | the mix: a few loud noise layers turn everything into one cloud |
| layers told apart | yes, one ring each | no, one knot for the whole chord |
| on the Pi | plain JS from the gesture events, which node already runs (`plan-building-blocks.md` section 10.2) | needs the audio analysed on the Pi as well |
| honesty | it is the model of the sound, not the sound | it is the sound |

The parameters are the right default because the point is to see the layers apart; the mix version stays a choice
for later, and is what `/ambient/below/` already is.

## 3. The blocks it uses, all existing

- **trace**, `lines` kind: it draws any list of points, not only audio. The figure generator hands it up to 2048
  points a frame, shared among the rings sounding (6 layers about 340 points each).
- **feedback**: the memory, long enough that a ring leaves a trail as it turns, and calm (the drift and spin options
  Below uses).
- **present**: the screen.
- No new pass. Grain is points scattered off the ring by the noise share, so the noise knob costs nothing on the GPU.

The one new piece is plain JS: **a figure generator** (`demo/shell/rings.mjs`), layers in, points out. A layer's state
comes from the same events the voices get: start, layer, sink and release from `gestures.mjs`, with pitch, ratio,
noise, mod and bend from the page. The envelope is estimated from the attack and release times the page sends;
nothing is read back from SuperCollider.

## 4. Where it sits on the page

The picture becomes the page's main layer: the whole background on the slide behind the words (as Below), a 16:9 box
on the desk and the phone, above the keys. The wave band across the top goes, since the rings now show the sound.

## 5. Order, one step at a time, each looked at before the next

1. `rings.mjs` with a node test: layers in, points out, a sine layer as a ring, noise as scatter, a negative control.
   Added to `/kit/video/` as its own block.
2. Layers gets the picture: rings, feedback, present, the wave band gone.
3. Gestures in the picture: the tap flash, the sink ring, the added rings.
4. The wheels: mod breathing, bend pulling the rings apart.
5. Echo ghosts at 4.3 and 6.7 seconds.
6. Chord colour.

## 6. Not known

- Whether rings read as the sound to the owner's eye: the reason for adding one step at a time.
- The envelope is estimated, not measured; a layer may look louder or quieter than it sounds. The meter's level
  could scale the whole picture if that shows.
- How many layers a player builds in practice; beyond about 12 rings each gets fewer than 170 points and fine noise
  scatter may thin out.
- Nothing has been drawn yet.
