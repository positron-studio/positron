// Which view draws a page: mobile on a phone (a fact about the device, asked of the screen), otherwise full (the slide)
// or regular (the desktop page), toggled by the full screen button and remembered for the site in localStorage.
// A bare # at the end of the address opens the slide, so a slide can be shared; the button keeps the address in step,
// and a phone ignores it. A lone # leaves location.hash empty, so the address itself is read. why: plans/plan-page-views.md section 3 (the URL was kept empty until 2026-12-02: hard to share)
// An iPad in portrait is a desk: 768 px holds the knobs at their own size.

export const PHONE = '(max-width: 560px), (pointer: coarse) and (max-height: 500px)';
const KEY = 'positron-full';
const hashSays = () => location.href.endsWith('#');
/** The address says #slide while the slide shows, and nothing otherwise; replaceState, so no history entry per press. */
function writeHash(on) {
  if (on === hashSays()) return;
  try { history.replaceState(history.state, '', location.pathname + location.search + (on ? '#' : '')); } catch { /* sandboxed */ }
}

const readFull = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const writeFull = (on) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode: not remembered */ } };

/**
 * @param {(view: 'desktop' | 'slide' | 'mobile') => void} onChange  called when the view changes, not on creation
 */
export function createViewChooser(onChange = () => {}) {
  const mq = matchMedia(PHONE);
  let full = hashSays() || readFull();
  if (hashSays()) writeFull(true);
  const view = () => (mq.matches ? 'mobile' : full ? 'slide' : 'desktop');
  let last = view();
  const changed = () => { const v = view(); if (!mq.matches) writeHash(v === 'slide'); if (v !== last) { last = v; onChange(v); } };
  mq.addEventListener('change', changed);
  // a typed or pasted #slide on a page already open
  addEventListener('hashchange', () => { if (hashSays() !== full) { full = hashSays(); writeFull(full); changed(); } });
  if (!mq.matches) writeHash(full);
  return {
    view,
    full: () => full,
    /** Full (the slide) or regular (the desktop page); remembered. */
    setFull(on) { full = !!on; writeFull(full); changed(); },
    toggle() { this.setFull(!full); },
  };
}
