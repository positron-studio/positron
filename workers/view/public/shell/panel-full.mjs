// demo/shell/panel-full.mjs: full view for an instrument page, from the kit's own parts. On a desk it is the slide
// (view.mjs's full view, drawn by createPresentLayout) with the panel as its picture and the play row as its line; on a
// phone, which view.mjs never gives a slide, the panel and the play row fill the screen (fullscreen.mjs), play row
// first, with the kit's way out inside. One button (the kit icon button) for both.
// why: lessons/kit-panel.md#full

import { el } from './shell.mjs';
import { createPresentLayout } from './present-layout.mjs';
import { createIconButton } from './icon-button.mjs';
import { toggle, watch, createFullscreenExit } from './fullscreen.mjs';

/**
 * @param {object} o
 * @param {{ view:()=>string, toggle:()=>void, setFull:(on:boolean)=>void }} o.views  the page's createViewChooser
 * @param {Element} o.panel  the panel's box; @param {Element} o.play  the play row and keys
 * @param {string} o.title   @param {string} [o.desc]  How it works, technical (present-layout)
 * @param {() => string} [o.aspect]  the panel's shape as a CSS ratio, read when the slide opens
 * @param {() => void} [o.onChange]  after any change of view (a page rewrites its address here)
 * @param {string} [o.sub]  the slide's short line under the title (the card's)
 * @param {Element} [o.keys]  the keyboard inside `play`: given, the slide is wide (the panel across it, the title, the
 *   play row and the settings left under it, the keys right) and the full view button stands beside How it works
 * @param {Element[]} [o.settings]  controls of the play row that the wide slide puts on a row of their own
 * @param {{ el: Element, refresh?: () => void }} [o.patch]  the page's patchbay block, lent to How it works
 * @returns {{ el: Element, button: HTMLButtonElement, full: () => Promise<void>, slide: (on:boolean) => void,
 *   readonly slid: boolean, readonly covered: boolean }}
 */
export function createPanelFull({ views, panel, play, title, desc = '', aspect = () => '16 / 9', onChange = () => {},
  sub = '', keys = null, settings = [], patch = null }) {
  const wrap = el('div', 'pnl-full');
  wrap.append(panel, play);
  const btn = createIconButton({ icon: 'fullscreen', label: 'full view', onPress: () => full() });
  btn.el.classList.add('pos-lg', 'pnl-fullbtn');
  const face = (on) => btn.set(on ? 'fullscreen-exit' : 'fullscreen', on ? 'regular view' : 'full view');
  const exit = createFullscreenExit(wrap, { onExit: () => cover(false) });
  watch(wrap, (on) => { if (!on) cover(false); exit.sync(); });

  // The cover goes to body while it is up: the page column contains its layout, so a fixed child of it is held to the
  // column's width rather than the screen's (measured: 343 px of 375).
  const spot = document.createComment('full view');
  function cover(on) {
    if (on && !spot.isConnected) { wrap.replaceWith(spot); document.body.append(wrap); wrap.prepend(play); }
    if (!on && spot.isConnected) { spot.replaceWith(wrap); wrap.append(play); }
    face(on);
    onChange();
  }

  let layout = null, back = [];
  /** A part lent to the slide leaves a mark where it stood, and goes back to it when the slide closes. */
  const lend = (node) => { if (!node?.isConnected) return node; const mark = document.createComment('lent'); node.replaceWith(mark); back.push(() => mark.replaceWith(node)); return node; };
  /** The slide: the page column steps aside and the layout holds the panel and the play row; back, both return. */
  function slide(on) {
    if (on && !layout) {
      const wide = !!keys;
      let row = null;
      if (wide) {
        lend(keys); lend(btn.el);
        row = el('div', 'pnl-settings');
        row.append(...settings.map(lend));
        play.append(row);
        back.push(() => row.remove());
      }
      const pb = patch ? lend(patch.el) : null;
      layout = createPresentLayout({ title, sub: wide ? sub : '', desc, main: panel, line: play, aspect: aspect(), wide, side: wide ? keys : null,
        toolsEnd: wide ? [btn.el] : [], patch: pb, onHow: (open) => { if (open) patch?.refresh?.(); } });
      document.body.classList.add('pnl-slide');
    } else if (!on && layout) {
      wrap.append(panel, play);
      layout.destroy();
      layout = null;
      for (const f of back.reverse()) f();
      back = [];
      document.body.classList.remove('pnl-slide');
    }
    face(on);
    onChange();
  }

  async function full() {
    if (views.view() !== 'mobile') { views.toggle(); return; }
    const going = !wrap.classList.contains('pos-full');
    if (going) cover(true);
    const r = await toggle(wrap);
    if (r === 'exit' || !going) cover(false);
    exit.sync();
    exit.wake();
  }

  return { el: wrap, button: btn.el, full, slide, get slid() { return !!layout; }, get covered() { return wrap.classList.contains('pos-full'); } };
}
