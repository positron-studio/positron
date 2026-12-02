// A JSON value as a tree of <details>, for debugging a page's data and state. `set(value)` redraws in place and keeps
// every branch that was open open (keyed by path), so a live value can be watched without the tree snapping shut.
// Functions show as `fn`, so a page object with callbacks in it can be handed over as it is.

const CSS = `
.pos-jt { font: 12px/1.55 var(--mono); color: var(--fg); background: var(--card); border: 1px solid var(--line);
  border-radius: 4px; padding: 10px 12px; overflow: auto; max-height: var(--jt-h, 420px); }
/* one step: the marker, its air, and every indent, so a leaf's key sits under its parent's keys */
.pos-jt { --jt-step: 2.6ch; }
.pos-jt details { margin-left: var(--jt-step); }
.pos-jt > details { margin-left: 0; }
.pos-jt summary { cursor: pointer; list-style: none; white-space: nowrap; }
.pos-jt summary::-webkit-details-marker { display: none; }
.pos-jt summary::before { content: '+'; display: inline-block; width: 1.6ch; margin-right: 1ch; text-align: center; color: var(--dim); }
.pos-jt details[open] > summary::before { content: '-'; }
.pos-jt .jt-row { margin-left: var(--jt-step); white-space: nowrap; }
.pos-jt .jt-k { color: var(--dim); }
.pos-jt .jt-n { color: #9ad16b; }
.pos-jt .jt-s { color: #ee9a4d; }
.pos-jt .jt-b { color: #6fb8e8; }
.pos-jt .jt-x { color: var(--dim2); }
`;
let styled = false;

/**
 * @param {object} [o]
 * @param {unknown} [o.value]
 * @param {number} [o.open]   branches open to this depth on the first draw
 * @param {string} [o.label]  the root's name
 */
export function createJsonTree({ value, open = 1, label = 'root' } = {}) {
  if (!styled) { document.head.append(Object.assign(document.createElement('style'), { textContent: CSS })); styled = true; }
  const el = document.createElement('div');
  el.className = 'pos-jt';
  const opened = new Set();
  let first = true;

  const leaf = (v) => {
    const s = document.createElement('span');
    if (typeof v === 'function') { s.className = 'jt-x'; s.textContent = 'fn'; }
    else if (v === null || v === undefined) { s.className = 'jt-x'; s.textContent = String(v); }
    else if (typeof v === 'number') { s.className = 'jt-n'; s.textContent = Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/0+$/, ''); }
    else if (typeof v === 'boolean') { s.className = 'jt-b'; s.textContent = String(v); }
    else { s.className = 'jt-s'; s.textContent = JSON.stringify(String(v)); }
    return s;
  };
  const key = (k) => { const s = document.createElement('span'); s.className = 'jt-k'; s.textContent = `${k}: `; return s; };

  function node(k, v, path, depth) {
    if (v === null || typeof v !== 'object' || v instanceof Element) {
      const row = document.createElement('div'); row.className = 'jt-row';
      row.append(key(k), v instanceof Element ? leaf(`<${v.tagName.toLowerCase()}>`) : leaf(v));
      return row;
    }
    const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v);
    const d = document.createElement('details');
    if (first ? depth < open : opened.has(path)) { d.open = true; opened.add(path); }
    d.addEventListener('toggle', () => { if (d.open) opened.add(path); else opened.delete(path); });
    const sum = document.createElement('summary');
    const n = document.createElement('span'); n.className = 'jt-x';
    n.textContent = Array.isArray(v) ? ` [${v.length}]` : ` {${entries.length}}`;
    sum.append(key(k), n);
    d.append(sum);
    // children are built only while open, so a large object costs nothing folded
    const fill = () => { if (d.childElementCount > 1) return; for (const [ck, cv] of entries) d.append(node(ck, cv, `${path}.${ck}`, depth + 1)); };
    if (d.open) fill();
    d.addEventListener('toggle', () => { if (d.open) fill(); });
    return d;
  }

  function set(v) {
    const scroll = el.scrollTop;
    el.replaceChildren(node(label, v, label, 0));
    if (v !== undefined) first = false;
    el.scrollTop = scroll;
  }
  // the first draw of real data is the one that opens branches to `open`
  if (value !== undefined) set(value);
  return { el, set };
}
