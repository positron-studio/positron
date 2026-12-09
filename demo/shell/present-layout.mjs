// demo/shell/present-layout.mjs: the presentation layout every /present/<slug>/ page is a copy into. The concept
// page it copies stays as it is; the copy hands its own parts (the main picture, the line under it, the patch) to
// this and mounts with `chrome: false`. Keys and the raid view are present-keys.mjs.
// why: lessons/present-layout.md#header

import { el } from './shell.mjs';
import { createButtonGroup } from './button-group.mjs';
import { createPresentKeys } from './present-keys.mjs';

/** How it works as a paragraph: every node name in it (`web:keys`, `pi-1:bullfrog`, `v2in:icecast`) in white monospace. */
const NODE_NAME = /\b([a-z][a-z0-9]*(?:-[a-z0-9]+)*:[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?::[a-z][a-z0-9-]*)?)\b/g;
export function descPara(cls, text) {
  const p = el('p', cls);
  let at = 0;
  for (const m of String(text).matchAll(NODE_NAME)) {
    if (m.index > at) p.append(text.slice(at, m.index));
    p.append(el('span', 'pos-node-name', m[1]));
    at = m.index + m[0].length;
  }
  if (at < text.length) p.append(text.slice(at));
  return p;
}

// One volume for every slide: keys 1, 2 and 3 (3 is full), remembered across slides. Whatever a page connects to its
// speakers goes through one gain per AudioContext, so every engine on every slide obeys it without being told.
const VOLUMES = { 1: 0.06, 2: 0.25, 3: 1 };
let volume = 3, pageGain = 1;   // pageGain: a slide that is louder than the others turns itself down
try { volume = +localStorage.getItem('prl-volume') || 3; } catch { /* no storage */ }
const masters = new Set(), masterOf = new WeakMap();
if (typeof AudioNode !== 'undefined' && !AudioNode.prototype.connect.prlVolume) {
  const connect = AudioNode.prototype.connect, disconnect = AudioNode.prototype.disconnect;
  const master = (dest) => {
    let m = masterOf.get(dest.context);
    if (!m) { m = dest.context.createGain(); m.gain.value = VOLUMES[volume] * pageGain; connect.call(m, dest); masterOf.set(dest.context, m); masters.add(m); }
    return m;
  };
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode) { connect.call(this, master(dest), ...rest); return dest; }
    return connect.call(this, dest, ...rest);
  };
  AudioNode.prototype.connect.prlVolume = true;
  AudioNode.prototype.disconnect = function (dest, ...rest) {
    return disconnect.call(this, dest instanceof AudioDestinationNode ? master(dest) : dest, ...rest);
  };
}
function setVolume(v) {
  volume = v;
  try { localStorage.setItem('prl-volume', String(v)); } catch { /* no storage */ }
  for (const m of masters) m.gain.setTargetAtTime(VOLUMES[v] * pageGain, m.context.currentTime, 0.08);
}


const CSS = `
  :root { --pr-m: clamp(16px, 4vw, 48px); }
  html, body { background: #000; }
  /* the banner: a moving picture of the page again, blurred and dark, under everything (black until it moves) */
  .prl-banner { position: fixed; inset: 0; width: 100vw; height: 100vh; height: 100dvh; z-index: 10; display: block; background: #000;
    filter: blur(32px) brightness(.45) saturate(.7); transform: scale(1.1); transition: filter 1.2s; }
  body.prl-open .prl-banner { filter: blur(32px) brightness(.12) saturate(.7); }
  /* margin 0: the body is the shell's stack, whose rhythm would put a margin on top of a fixed layer and shorten it */
  .prl, .prl-banner { margin: 0; }
  .prl { position: fixed; inset: 0; z-index: 11; box-sizing: border-box; display: grid; gap: 0 var(--pr-m);
    padding: max(var(--pr-m), env(safe-area-inset-top)) max(var(--pr-m), env(safe-area-inset-right)) max(var(--pr-m), env(safe-area-inset-bottom)) max(var(--pr-m), env(safe-area-inset-left));
    grid-template-columns: minmax(16em, 1fr) minmax(0, 2.4fr); grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: "eye top" "head main" "foot foot"; }
  /* the overline shares the top row with the buttons, centred on them; the title and the main picture start one
     margin under that row, on one line, and the line is one margin under the picture */
  .prl-top .pos-bgroup button.pos-lg.prl-howbtn { width: auto; padding: 0 16px; display: inline-flex; align-items: center; gap: 10px; }
  .prl-howword { display: grid; } .prl-howword > span { grid-area: 1 / 1; }
  .prl-howword[data-open="0"] .prl-hw-close, .prl-howword[data-open="1"] .prl-hw-how { visibility: hidden; }
  @media (max-width: 760px) { .prl-top .pos-bgroup button.pos-lg.prl-howbtn { width: var(--ctl-lg); padding: 0; justify-content: center; } .prl-howword { display: none; } }
  .prl-eye { grid-area: eye; align-self: center; color: inherit; text-decoration: none; }
  .prl-head, .prl-main { margin-top: var(--pr-m); }
  /* buttons under the words (a Play), one step under them */
  .prl-acts { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }
  /* knobs under the words are the large ones, 1.8 times the kit's width; the dial and its hand both read --knob-w */
  .prl-acts .pos-knob { --knob-w: calc(var(--ctl-w) * 1.8); --knob-num-h: 20px; }
  /* and their words and hand grow with them: the number, the name, and the hand's button and glyph */
  .prl-acts .pos-knob-v { font-size: 15px; line-height: var(--knob-num-h); }
  .prl-acts .pos-knob-lab { font-size: 13px; }
  .prl-acts .pos-knob-hand { width: 34px; min-width: 34px; height: 34px; font-size: 18px; }
  .prl-foot { margin-top: var(--pr-m); }
  /* the words and controls scroll inside their own row, so on a short screen they never paint over the keys or the
     foot under them; the inset is room for a focus ring at the scroll edge */
  .prl-head { grid-area: head; min-width: 0; min-height: 0; overflow-y: auto; scrollbar-width: thin;
    --prl-ring: 4px; padding: var(--prl-ring); margin-inline: calc(-1 * var(--prl-ring)); }
  /* the box is the ink, so the capitals' tops meet the picture's top edge */
  .prl-head h1 { margin: 0; font: 600 clamp(34px, 4.4vw, 56px)/1.15 var(--mono); letter-spacing: 0; color: var(--fg); text-wrap: balance; text-box: trim-both cap alphabetic; white-space: pre-line; }
  .prl-head p { margin: 1em 0 0; font: 400 clamp(16px, 1.5vw, 20px)/1.45 var(--sans); color: var(--dim); text-wrap: balance; }
  .prl-top { grid-area: top; justify-self: end; display: flex; gap: 12px; align-items: center; }
  .prl-top > .prl-arrows { margin-right: 12px; }
  .prl-top button, .prl-acts button, .prl-foot > .pos-bgroup button { color: var(--fg); }
  /* buttons that stand on the page's ground are see-through with a white outline, so a picture under them shows */
  .prl-top button, .prl-acts .pos-bgroup button, .prl-foot .pos-bgroup button {
    background: transparent; border: 1px solid rgba(255, 255, 255, .7); color: #fff; }
  .prl-top button:hover, .prl-acts .pos-bgroup button:hover, .prl-foot .pos-bgroup button:hover { background: rgba(255, 255, 255, .08); border-color: #fff; }
  .prl-top .pos-bgroup .pos-bgroup-row, .prl-foot > .pos-bgroup .pos-bgroup-row { background: transparent; }
  .prl-top .pos-bgroup button.pos-lg { width: var(--ctl-lg); height: var(--ctl-lg); padding: 0; justify-content: center; }
  .prl-top svg, .prl-acts .pos-bgroup svg, .prl-foot > .pos-bgroup svg { width: 18px; height: 18px; flex: none; }
  .prl-top button.pos-lg, .prl-acts .pos-bgroup button.pos-lg, .prl-foot > .pos-bgroup button.pos-lg { width: var(--ctl-lg); height: var(--ctl-lg); padding: 0; justify-content: center; }
  /* every button under the words is the large one, like the header's, whatever size its page asked for */
  .prl-acts .pos-bgroup, .prl-acts .pos-bgroup-row { height: var(--ctl-lg); }
  .prl-acts .pos-bgroup button { width: var(--ctl-lg); height: var(--ctl-lg); padding: 0; justify-content: center; }
  /* the main picture as large as its shape (--prl-aspect) and its footer (--prl-extra) allow, at the top right */
  .prl-main { grid-area: main; min-height: 0; container-type: size; display: grid; justify-items: end; align-items: start; }
  .prl-main.prl-main > * { width: min(100cqw, calc((100cqh - var(--prl-extra, 0px)) * var(--prl-aspect, 4 / 3))); }
  /* the line holds the bottom row; How it works stands on the same bottom edge and rises over the dimmed picture,
     out of flow so its height never takes the picture's room while it is closed */
  .prl-foot { grid-area: foot; position: relative; min-width: 0; }
  /* edge to edge: the panel and the patch's own scroller reach past the page margin, padded back by the same margin,
     so a wide patch scrolls from screen edge to screen edge while everything sits where it did */
  .prl-vol { position: fixed; left: 50%; bottom: 32px; transform: translateX(-50%); z-index: 200; padding: 8px 16px; border-radius: 4px; background: rgb(0 0 0 / .75); color: var(--fg); font: 600 14px var(--mono); letter-spacing: .12em; text-transform: uppercase; opacity: 0; transition: opacity .4s; pointer-events: none; }
  .prl-vol.on { opacity: 1; transition: opacity .1s; }
  /* z-index: How it works covers whatever the foot row holds (a page's keys or pads), on every slide */
  .prl-how { position: absolute; z-index: 20; left: calc(-1 * var(--pr-m)); right: calc(-1 * var(--pr-m)); bottom: 0; padding-inline: var(--pr-m); background: #000; }
  /* bay-view sets overflow-x inline, so only !important lets a wide patch scroll */
  .prl-how .lv { overflow-x: auto !important; }
  /* the patch's cards half again larger for a room to read; a patch wider than the room scrolls sideways */
  .prl-how .lv { zoom: 1.5; }
  @media (max-width: 760px) { .prl-how .lv { zoom: 1; } }
  /* How it works lays a black veil over whatever a page draws under the layout (a camera, the floor), under the words */
  .prl::before { content: ''; position: fixed; inset: 0; z-index: -1; background: rgba(0, 0, 0, .6); opacity: 0;
    pointer-events: none; transition: opacity .35s; }
  body.prl-open .prl::before { opacity: 1; }
  .prl-main { transition: filter .35s; }
  body.prl-open .prl-main { filter: brightness(.18); }
  .prl-line { transition: opacity .25s .15s, visibility 0s; }
  body.prl-open .prl-line { opacity: 0; visibility: hidden; transition: opacity .15s, visibility 0s .15s; }
  /* its height is all the room under the top bar (measured, fitHow), so the patch is never cut; the title gives way to it */
  .prl-how { opacity: 0; visibility: hidden; transition: opacity .15s, visibility 0s .15s; overflow-y: auto; }
  .prl-head { transition: opacity .25s .15s, visibility 0s; }
  body.prl-open .prl-head { opacity: 0; visibility: hidden; transition: opacity .15s, visibility 0s .15s; }
  /* the words step aside in .15 s and How it works is in by .4 s */
  body.prl-open .prl-how { opacity: 1; visibility: visible; transition: opacity .25s .15s, visibility 0s .15s; }
  /* no "patchbay" heading over the patch here (the owner, 2026-11-11), and no empty row where it was */
  .prl-how .pb-head > .pos-sec-h { display: none; }
  .prl-how .pb-head:not(:has(> :not(.pos-sec-h))) { display: none; }
  /* no picture of its own: the page draws under the whole layout (the floor), and presses on the empty parts reach it */
  .prl.prl-under, .prl-under .prl-head, .prl-under .prl-main { pointer-events: none; }
  .prl-under .prl-eye, .prl-under .prl-top, .prl-under .prl-foot, .prl-under .prl-acts, .prl-under .prl-how { pointer-events: auto; }
  /* a readable measure: about 60 characters a line, however wide the screen */
  /* the heading and the words start where the patch's boxes start (--prl-inset, measured), one margin above the patch */
  .prl-how .prl-how-h, .prl-how .prl-desc { margin-left: var(--prl-inset, 0px); }
  .prl-how .prl-how-h { margin-top: 0; margin-bottom: 12px; font: 600 clamp(22px, 2.4vw, 32px)/1.2 var(--mono); letter-spacing: 0; color: var(--fg); }
  .prl-how .prl-desc { margin-top: 0; margin-bottom: var(--pr-m); max-width: 32em; font: 400 clamp(18px, 1.9vw, 24px)/1.45 var(--sans); color: var(--how-ink); text-wrap: pretty; }
  @media (prefers-reduced-motion: reduce) { .prl-main, .prl-line, .prl-how, body.prl-open .prl-line, body.prl-open .prl-how { transition: none; } }
  /* wide (an instrument's full view): the picture across the whole slide under the top bar, and under it the title,
     its line and the page's play row on the left, the side (the keys) on the right; desk only, a phone is as below */
  @media (min-width: 761px) {
    .prl.prl-wide { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto minmax(0, 1fr) auto;
      grid-template-areas: "eye top" "main main" "foot foot"; }
    .prl-wide .prl-main { justify-items: center; }
    .prl-wide .prl-foot { display: grid; grid-template-columns: minmax(16em, 1fr) minmax(0, 2.4fr); gap: 0 var(--pr-m); align-items: end; }
    .prl-wide .prl-foot > .prl-head { grid-area: auto; margin-top: 0; }
    .prl-wide .prl-foot > .prl-side { min-width: 0; justify-self: end; }
  }
  .prl-wide .prl-head > .prl-line { margin-top: 24px; }
  /* a phone: one column that scrolls, the picture full width under the title */
  @media (max-width: 760px) {
    .prl { position: relative; inset: auto; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto auto auto;
      grid-template-areas: "eye top" "head head" "main main" "foot foot"; }
    .prl-main { margin-top: var(--pr-m); container-type: normal; justify-items: stretch; }
    .prl-main.prl-main > * { width: 100%; }
    /* the page scrolls, so How it works takes the line's place in the flow instead of rising over the picture */
    .prl-how { position: static; max-height: none; display: none; margin-inline: calc(-1 * var(--pr-m)); }
    body.prl-open .prl-head { opacity: 1; visibility: visible; }
    body.prl-open .prl-how { display: block; }
    body.prl-open .prl-line { display: none; }
  }
`;

/**
 * `createPresentLayout({ title, sub, desc, main, line, patch, aspect, extra, banner })`: `desc` is technical, how the patch
 * works: its nodes, which port links to which, the medium on each link and the transport where it leaves the machine.
 * `main` is the picture (a kit video panel, usually; null when the page draws under the whole layout itself), `aspect` its shape as a CSS ratio ('4 / 3') and `extra` the
 * height under the picture inside it (its footer, a CSS length). `line` goes across the bottom, `patch` is the
 * patchbay block How it works shows under `desc`. `pages` is a walk for the arrows, none by default: every page stands alone. `banner`, a video or canvas, is redrawn blurred under everything
 * while `moving()` says it moves; it keeps its last frame until `blank()` says to clear it. `wide` puts the picture across
 * the whole slide and the title, `sub` and `line` under it on the left, with `side` on the right; `toolsEnd` are buttons
 * right of How it works. Answers `{ root, setHow, how, keys, go }`.
 */
export function createPresentLayout({ title, sub = '', desc = '', main, line = null, patch = null, aspect = '4 / 3', extra = '0px',
  banner = null, moving = () => false, blank = () => false, onHow = () => {}, actions = [], tools = [], toolsEnd = [], onRaid = () => {}, pages = [], gain = 1, leave = null,
  wide = false, side = null }) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const volTag = el('div', 'prl-vol');
  document.body.append(volTag);
  const onVol = (e) => {
    if (!(e.key in VOLUMES) || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, [contenteditable]')) return;
    setVolume(+e.key);
    volTag.textContent = `volume ${e.key}`; volTag.classList.add('on'); clearTimeout(volTag.t); volTag.t = setTimeout(() => volTag.classList.remove('on'), 1200);
  };
  addEventListener('keydown', onVol);
  pageGain = gain; setVolume(volume);
  document.title = String(title).replace(/\s*\n\s*/g, ' ');   // the tab reads as the slide does
  // the eyebrow is the way home: a link to the front page
  const eye = el('a', 'pos-hero-eye prl-eye'); eye.href = '/';
  eye.append('POSITRON', el('b', '', '.'), 'STUDIO');
  const head = el('div', 'prl-head');
  head.append(el('h1', '', title), ...(sub ? [el('p', '', sub)] : []));
  if (actions.length) { const acts = el('div', 'prl-acts'); acts.append(...actions); head.append(acts); }

  let how = false;
  const howGroup = createButtonGroup({ buttons: [{ id: 'how', icon: 'info', label: 'How it works', onPress: () => setHow(!how) }] });
  howGroup.button('how').classList.add('pos-lg');
  howGroup.button('how').setAttribute('aria-expanded', 'false');
  howGroup.button('how').classList.add('prl-howbtn');
  // the word beside the icon on a desk screen, the icon alone on a phone; both words are laid out on one cell and
  // only one shows, so the button keeps the longer one's width either way
  const howWord = () => { const b = howGroup.button('how'); let w = b.querySelector('.prl-howword'); if (!w) { w = el('span', 'prl-howword'); w.append(el('span', 'prl-hw-how', 'How it works'), el('span', 'prl-hw-close', 'Go back')); } b.append(w); w.dataset.open = how ? '1' : '0'; };
  howWord();
  function setHow(on) {
    how = !!on;
    document.body.classList.toggle('prl-open', how);
    howGroup.button('how').setAttribute('aria-expanded', String(how));
    howGroup.setIcon('how', how ? 'close' : 'info', how ? 'go back' : 'How it works');
    howWord();
    fitHow();
    onHow(how);
    requestAnimationFrame(alignHow);
  }
  // the patch picture insets its boxes from its own edge: the words take the same inset, so they line up with the boxes
  function alignHow() {
    const svg = howBox.querySelector('svg'), box = svg?.querySelector('rect');
    if (!box) return;
    // from the panel's content edge: its padding is the page margin it bleeds by
    const inset = box.getBoundingClientRect().left - howBox.getBoundingClientRect().left - parseFloat(getComputedStyle(howBox).paddingLeft);
    howBox.style.setProperty('--prl-inset', `${Math.max(0, Math.round(inset))}px`);
  }
  // How it works rises from the bottom edge to one step under the top bar, measured on open and on resize
  function fitHow() {
    if (!how || getComputedStyle(howBox).position !== 'absolute') { howBox.style.maxHeight = ''; return; }
    const room = foot.getBoundingClientRect().bottom - top.getBoundingClientRect().bottom - 24;
    howBox.style.maxHeight = `${Math.max(160, Math.floor(room))}px`;
  }
  const onResize = () => { fitHow(); if (how) requestAnimationFrame(alignHow); };
  addEventListener('resize', onResize);
  // a stop is matched with its query first (/remote/dance/?layout=present), then by its path alone
  const at = location.pathname + location.search;
  const here = pages.includes(at) ? pages.indexOf(at) : pages.indexOf(location.pathname);
  // a page outside the deck (a stand-alone slide such as /seaside/) has no arrows and no arrow keys
  // leave: a page's own way out (a fade) that the arrows wait for, once
  let going = false;
  const go = async (by) => { if (here < 0 || going) return; const to = pages[(here + by + pages.length) % pages.length]; if (to === at) return; going = true; await leave?.(); location.href = to; };
  addEventListener('pageshow', (e) => { if (e.persisted) going = false; });
  const arrows = createButtonGroup({ buttons: [
    { id: 'prev', icon: 'arrow-left', label: 'previous', onPress: () => go(-1) },
    { id: 'next', icon: 'arrow-right', label: 'next', onPress: () => go(1) },
  ] });
  for (const b of arrows.el.querySelectorAll('button')) b.classList.add('pos-lg');
  const top = el('div', 'prl-top');
  // `tools`: a page's own buttons in the top bar, left of How it works (e.g. a camera mode)
  // the deck's arrows first, set apart: moving between slides, then this slide's own buttons
  arrows.el.classList.add('prl-arrows');
  // `toolsEnd`: a page's buttons right of How it works (an instrument's way out of its full view)
  top.append(...(here < 0 ? [] : [arrows.el]), ...tools, howGroup.el, ...toolsEnd);

  const mainBox = el('div', 'prl-main');
  mainBox.style.setProperty('--prl-aspect', aspect);
  mainBox.style.setProperty('--prl-extra', extra);
  if (main) mainBox.append(main);
  const howBox = el('div', 'prl-how');
  howBox.append(el('h2', 'prl-how-h', 'How it works'), ...(desc ? [descPara('prl-desc', desc)] : []), ...(patch ? [patch] : []));
  const foot = el('div', 'prl-foot');
  if (line) line.classList.add('prl-line');
  // wide: the title and the line stand in the foot's left column and `side` in its right; How it works still rises
  // over the whole foot
  if (wide) {
    if (line) head.append(line);
    foot.append(head);
    if (side) { side.classList.add('prl-side', 'prl-line'); foot.append(side); }
  } else if (line) foot.append(line);
  foot.append(howBox);
  const root = el('div', `prl pres-ui pos-out${main ? '' : ' prl-under'}${wide ? ' prl-wide' : ''}`);
  root.append(eye, top, ...(wide ? [] : [head]), mainBox, foot);

  const parts = [root];
  if (banner) parts.unshift(createBanner(banner, moving, blank));
  document.body.append(...parts);
  const keys = createPresentKeys({ prev: () => go(-1), next: () => go(1), escape: () => { if (how) setHow(false); }, onRaid });
  if (new URLSearchParams(location.search).get('how') === '1') setHow(true);
  // destroy: a page that switches views live (view.mjs) takes the slide away and keeps its sound; the volume stays
  const destroy = () => { line?.classList.remove('prl-line'); side?.classList.remove('prl-side', 'prl-line'); removeEventListener('keydown', onVol); removeEventListener('resize', onResize); keys.destroy(); for (const p of parts) p.remove(); volTag.remove(); document.body.classList.remove('prl-open'); };
  return { root, setHow, how: () => how, keys, go, destroy };
}

/** The banner: `src` redrawn at a tenth of the screen's size, ten times a second, only while `moving()`. */
function createBanner(src, moving, blank) {
  const cv = el('canvas', 'prl-banner pos-out');
  const g = cv.getContext('2d');
  let at = 0, on = false;
  const size = () => (src.videoWidth ? [src.videoWidth, src.videoHeight] : [src.width, src.height]);
  (function paint(t) {
    requestAnimationFrame(paint);
    const [sw, sh] = size();
    if (!moving() || !sw || !sh) { if (on && blank()) { g.clearRect(0, 0, cv.width, cv.height); on = false; } return; }
    if (document.hidden || t - at < 100) return;
    at = t;
    const w = Math.max(1, Math.round(innerWidth / 10)), h = Math.max(1, Math.round(innerHeight / 10));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const k = Math.max(w / sw, h / sh);
    try { g.drawImage(src, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k); on = true; } catch { /* not drawable yet */ }
  })(0);
  return cv;
}
