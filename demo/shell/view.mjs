// Which view draws a page: mobile on a phone (a fact about the device, asked of the screen), otherwise full (the slide)
// or regular (the desktop page), toggled by the full screen button and remembered for the site in localStorage.
// Nothing about the view is ever in the URL. why: plans/plan-page-views.md section 3
// An iPad in portrait is a desk: 768 px holds the knobs at their own size.

export const PHONE = '(max-width: 560px), (pointer: coarse) and (max-height: 500px)';
const KEY = 'positron-full';

const readFull = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const writeFull = (on) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode: not remembered */ } };

/**
 * @param {(view: 'desktop' | 'slide' | 'mobile') => void} onChange  called when the view changes, not on creation
 */
export function createViewChooser(onChange = () => {}) {
  const mq = matchMedia(PHONE);
  let full = readFull();
  const view = () => (mq.matches ? 'mobile' : full ? 'slide' : 'desktop');
  let last = view();
  const changed = () => { const v = view(); if (v !== last) { last = v; onChange(v); } };
  mq.addEventListener('change', changed);
  return {
    view,
    full: () => full,
    /** Full (the slide) or regular (the desktop page); remembered. */
    setFull(on) { full = !!on; writeFull(full); changed(); },
    toggle() { this.setFull(!full); },
  };
}
