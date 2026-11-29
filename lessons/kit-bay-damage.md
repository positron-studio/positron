# Kit lessons: bay-damage.mjs

The reasons behind `demo/shell/bay-damage.mjs` and the `damage` option of `createPatchbay`. The code points here with `// why: lessons/kit-bay-damage.md#<anchor>`.

<a id="header"></a>

## bay-damage.mjs, file header

Asked 2026-11-29: the patchbay's own wires should look broken when a cable is broken. Until then a broken cable on
/devices/cable/ looked identical to a healthy one in the patchbay block, so the picture said the patch was fine while
the page above it showed it failing. The owner said "go" to this design, animated but gentle (slow waves, brief
flashes, no strobing), readable in a shared Zoom tab:

| fault | drawn as |
| --- | --- |
| drop | the wire breaks into dashes, the gap grows with drop (2 to 16 px); a gap flashes red for 450 ms when `lost` rises |
| delayMs | the wire sags, up to 30 px (and never more than 0.4 of the wire's length) at 2000 ms; flow marks crawl slower |
| flip | white specks along the wire, one per counted `flipped` bit, at most 2 a frame and 24 alive; a rate when nothing is counted |
| freeze | grey, still, cut in the middle with the two halves drooping apart, no marks |
| hold | small fast sideways jitter, 10 px chunks of the wire each offset up to 3 px, eased between steps every 90 ms |
| roll | a 5 px wave, 56 px long, travelling outlet to inlet every 2.6 s |
| dropout | short 12 px stretches drawn twice, 4 px to one side, hopping to new places every 1.4 s |
| miss, double, wobble | the flow marks skip, come in pairs, or are spaced unevenly |
| stick | a warn coloured bead held at the inlet end |
| all of it | the colour drifts from the medium colour to amber at severity 0.5 and to red at 1; drop 1 is frayed: cut, with three splayed strands at each loose end |

Built as an overlay rather than by editing the view's paths, because `createBayView.render()` rebuilds the whole
SVG (the cable page calls `refresh()` every 250 ms) and `bay-traffic.mjs` clones each path once when it attaches.
A damaged wire hides its own path and the traffic layer's clones (`traffic.parts()`), and its damaged copy is
drawn in a `g.lv-dmg` right after it, so it stays under the boxes like any wire. When the damage goes back to
nothing, the overlay is removed and `visibility` goes back to `''`, which is what it was.

Cost, measured 2026-11-29 in headless Chrome at 1280: `draw()` with four damaged wires 0.078 ms, with none
0.006 ms. The loop stops when nothing is damaged (and while the page is hidden); `refresh()` and `wake()` start it.
Under `prefers-reduced-motion: reduce` there is no loop: every `wake()` draws the damage still (no motion, specks
at fixed places, no flashes).

<a id="option"></a>

## patchbay.mjs, `createPatchbay()`, the `damage` option

`damage: (link) => null | { drop, delayMs, flip, freeze, hold, roll, dropout, miss, double, wobble, stick, lost, flipped }`.
It is asked for every drawn wire every frame while anything is damaged, with the link the page holds (for a relayed
link, the original, not the hop), so it must be cheap: read the cable's own settings and counts. Fractions are
0..1, `delayMs` is ms, `freeze` is a flag, and `lost` and `flipped` are RUNNING TOTALS (a counter the page already
keeps), because a rise between two frames is what makes a flash or a spark; a fraction alone cannot say a frame was
really lost. Every field is optional. Answer `null`, or all zeros, and the wire is drawn exactly as without the
option: /devices/cable/'s self-check compares every wire's `d`, class and visibility before and after.

Flow marks on a stream wire move while `flowing(link, medium)` says so; on an event wire, for 1.5 s after `sent` rose.

<a id="colour"></a>

## bay-damage.mjs, `DAMAGE_RED`

The drift ends at `#f2453a`, not the kit's `--bad` (`#e0908a`). `--bad` is a salmon that sits next to the video
medium's own `#e07a5f`, so a video wire at full damage drifted back to looking like a healthy video wire. Seen on
the first screenshot of /devices/cable/'s patchbay, 2026-11-29.
