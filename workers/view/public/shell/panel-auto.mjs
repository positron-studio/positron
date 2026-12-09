// demo/shell/panel-auto.mjs: an instrument's panel laid out from its description alone, for the positron-drawn (kit)
// skin. Pure: no DOM. It answers the same shape a traced geometry does ({ box, pill, sections, at, ink, sizes }), so
// the renderer, the overlap check and the cables never know which one they got. plan-panel-abstraction §2.2, §3.2.
// why: lessons/kit-panel.md#auto

/** One set of sizes, in px of the container the panel is drawn into. */
export const AUTO = {
  gap: 12,          // between two sections, and between columns
  pad: 12,          // inside a section, round its cells
  head: 28,         // a section's heading row
  twoFrom: 560,     // a container this wide or wider takes two columns
  // One column pitch per card for every kind of part, so knobs, switches and jacks line up down the card: as many
  // columns as fit at this minimum, spread over the card's width.
  cell: 68,
  knob: { h: 82, r: 21, main: 25 },
  control: { h: 82 },
  jack: { h: 54, r: 11 },
  rowGap: 4,
  ink: { label: 10, main: 11, jackLabel: 9, pill: 11, jack: 11, led: 3.5, dots: 1.27 },
  sizes: { switch: { w: 28, h: 40 }, button: { w: 40, h: 30 } },
};

/** How many columns a container of this width takes. Its own width, never the window's. */
export const columnsFor = (width, a = AUTO) => (width >= a.twoFrom ? 2 : 1);

const KNOB = new Set(['knob']), CONTROL = new Set(['switch', 'button']);

/**
 * @param {{ id:string, label?:string, parts:object[] }[]} sections  in reading order; a section with no label continues
 *   the card before it (the Bullfrog's FM pair under its VCO), which is how the panel itself draws it
 * @param {{ width:number, columns?:number }} o
 * @returns {{ box, pill, sections:Record<string,{x,y,w,h}[]>, at:Record<string,{x,y,r?}>, ink, sizes, columns:number,
 *   width:number, height:number, cards:{ id:string, label:string, x:number, y:number, w:number, h:number }[] }}
 */
export function layoutPanel(sections, { width, columns = columnsFor(width), a = AUTO } = {}) {
  if (!(width > 0)) throw new Error(`layoutPanel needs a width, got ${width}`);
  // Cards: an unlabelled section joins the card before it, and keeps its own id so the renderer can find it.
  const cards = [];
  for (const s of sections) {
    if (!s.label && cards.length) cards.at(-1).members.push(s);
    else cards.push({ id: s.id, label: s.label ?? '', members: [s] });
  }
  const colW = (width - a.gap * (columns - 1)) / columns;
  const inner = colW - 2 * a.pad;
  const at = {}, rects = {}, out = [];
  const heights = Array(columns).fill(0);

  for (const card of cards) {
    const parts = card.members.flatMap((s) => s.parts);
    const knobs = parts.filter((p) => KNOB.has(p.is));
    const controls = parts.filter((p) => CONTROL.has(p.is));
    const ins = parts.filter((p) => p.is === 'jack' && p.dir !== 'out');
    const outs = parts.filter((p) => p.is === 'jack' && p.dir === 'out');
    const leds = parts.filter((p) => p.is === 'led');
    // Shortest column first, so the cards keep their order down the page and the columns end near each other.
    const col = heights.indexOf(Math.min(...heights));
    const x0 = col * (colW + a.gap), y0 = heights[col];
    let y = y0 + (card.label ? a.head : a.pad);

    const per = Math.max(1, Math.floor(inner / a.cell)), step = inner / per;
    /** Parts in rows on the card's one lattice, left to right; answers the y under them. */
    const grid = (list, ch, place) => {
      if (!list.length) return;
      list.forEach((p, i) => {
        const cx = x0 + a.pad + step * (i % per) + step / 2, cy = y + Math.floor(i / per) * ch;
        at[p.id] = place(p, cx, cy);
      });
      y += Math.ceil(list.length / per) * ch + a.rowGap;
    };
    // A knob's name sits above its dial; a main knob is drawn larger in the same cell.
    grid(knobs, a.knob.h, (p, cx, cy) => ({ x: cx, y: cy + 20 + a.knob.main + 4, r: p.main ? a.knob.main : a.knob.r }));
    grid(controls, a.control.h, (p, cx, cy) => ({ x: cx, y: cy + a.control.h / 2 + 2 }));
    // Inputs, then the outputs on rows of their own: the panel sets its outs apart, and so does this.
    grid(ins, a.jack.h, (p, cx, cy) => ({ x: cx, y: cy + a.jack.h - a.jack.r - 8 }));
    grid(outs, a.jack.h, (p, cx, cy) => ({ x: cx, y: cy + a.jack.h - a.jack.r - 8 }));
    // A light sits by the part it shows, up and right of a jack's ring, beside a button.
    for (const l of leds) {
      const of = at[l.of];
      if (!of) continue;
      const isJack = parts.find((p) => p.id === l.of)?.is === 'jack';
      at[l.id] = isJack ? { x: of.x + a.jack.r + 7, y: of.y - a.jack.r + 1 } : { x: of.x + a.sizes.button.w / 2 + 9, y: of.y };
    }
    y += a.pad - a.rowGap;
    const rect = { x: x0, y: y0, w: colW, h: y - y0 };
    for (const s of card.members) rects[s.id] = [rect];
    out.push({ id: card.id, label: card.label, ...rect });
    heights[col] = y + a.gap;
  }
  const height = Math.max(...heights) - a.gap;
  return {
    box: { x: 0, y: 0, w: width, h: height },
    pill: { top: 8, h: 14 },
    sections: rects, at, ink: a.ink, sizes: a.sizes, columns, width, height, cards: out,
  };
}
