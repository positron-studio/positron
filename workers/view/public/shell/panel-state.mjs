// demo/shell/panel-state.mjs: one state for an instrument panel, read and written by every skin, so a value lives in
// one place: knob travel (0 to 1), switch positions, cables and the jack waiting for its other end. Pure: no DOM.
// The address is the one /devices/bullfrog/'s engine reads: #patch=from-to,...&knobs=id:travel,...&switches=id:STATE.
// plan-panel-abstraction §2.4.
// why: lessons/kit-panel.md#state

/** Every part by id with its section, front and back. */
export function partsIn(desc) {
  const all = new Map();
  for (const s of desc.sections ?? []) for (const p of s.parts) all.set(p.id, { ...p, section: s.id });
  for (const p of desc.back ?? []) all.set(p.id, { ...p, section: 'back' });
  return all;
}

/**
 * @param {object} desc  an instrument description (sections, back, patching: 'any' | 'like')
 * @param {object} [o]
 * @param {Map<string,object>} [o.jacks]  more jacks a cable may use (another module beside the instrument)
 * @param {(from:string,to:string)=>string|null} [o.refuse]  a page's own reason to refuse a cable, or null
 */
export function createPanelState(desc, { jacks: more = new Map(), refuse = () => null } = {}) {
  const parts = partsIn(desc);
  const jacks = new Map([...[...parts].filter(([, p]) => p.is === 'jack' && p.dir), ...more]);
  let knobs = {}, switches = {}, cables = [], armed = null;
  // What a hand changed since the last load: the address carries only these, over whatever the load was.
  const touched = { knobs: new Set(), switches: new Set() };
  const views = new Set();
  const tell = (what) => { for (const f of views) f(what); };

  /** Why a cable may not go from `a` to `b`, or null. Answers in words, because the page logs it. */
  function why(a, b) {
    const A = jacks.get(a), B = jacks.get(b);
    if (!A || !B) return `${!A ? a : b} is not a jack on this panel`;
    if (a === b) return 'a cable needs two ends';
    if (A.dir === B.dir) return `both are ${A.dir === 'out' ? 'outputs' : 'inputs'}, so a cable between them carries nothing`;
    const [from, to] = A.dir === 'out' ? [a, b] : [b, a];
    if (desc.patching === 'like' && jacks.get(from).kind !== jacks.get(to).kind) return `${jacks.get(from).kind} cannot go into ${jacks.get(to).kind} on this instrument`;
    return refuse(from, to);
  }

  const api = {
    parts, jacks,
    knob: (id) => knobs[id] ?? 0,
    switch: (id) => switches[id] ?? parts.get(id)?.states?.at(-1),
    get cables() { return cables.slice(); },
    get armed() { return armed; },
    touched: () => ({ knobs: [...touched.knobs], switches: [...touched.switches] }),
    why,
    /** A hand turned a knob. */
    turn(id, t) {
      if (parts.get(id)?.is !== 'knob') throw new Error(`${id} is not a knob`);
      knobs[id] = Math.min(1, Math.max(0, Number(t) || 0));
      touched.knobs.add(id);
      tell({ knob: id });
    },
    /** A hand stepped a switch to its next state, or to `to`. */
    flip(id, to) {
      const states = parts.get(id)?.states;
      if (!states) throw new Error(`${id} is not a switch`);
      switches[id] = to ?? states[(states.indexOf(api.switch(id)) + 1) % states.length];
      touched.switches.add(id);
      tell({ switch: id });
    },
    /**
     * A press on a jack: the first arms it, the second plugs a cable or says why not. An input holds one plug, so a
     * new cable into it takes the old one's place. Answers { armed } | { plugged: {from,to} } | { refused: why } | {}.
     */
    press(id) {
      if (!jacks.has(id)) return { refused: `${id} is not a jack on this panel` };
      if (!armed) { armed = id; tell({ armed }); return { armed }; }
      const first = armed;
      armed = null;
      if (first === id) { tell({ armed }); return {}; }
      const no = why(first, id);
      if (no) { tell({ armed }); return { refused: no }; }
      const [from, to] = jacks.get(first).dir === 'out' ? [first, id] : [id, first];
      cables = [...cables.filter((c) => c.to !== to), { from, to }];
      tell({ cables });
      return { plugged: { from, to } };
    },
    disarm() { if (armed) { armed = null; tell({ armed }); } },
    unplug(c) { cables = cables.filter((x) => !(x.from === c.from && x.to === c.to)); tell({ cables }); },
    /** Replace the cables; any that could not be plugged are left out, and answered. */
    setCables(list) {
      const kept = [], dropped = [];
      for (const c of list) {
        if (why(c.from, c.to) || jacks.get(c.from).dir !== 'out' || kept.some((k) => k.to === c.to)) dropped.push(c);
        else kept.push({ from: c.from, to: c.to });
      }
      cables = kept;
      tell({ cables });
      return dropped;
    },
    /** A preset or an address: knobs as travel, switches by name. Clears what the hand had changed. */
    load({ knobs: k = {}, switches: s = {}, cables: c } = {}) {
      knobs = {}; switches = {};
      for (const [id, t] of Object.entries(k)) if (parts.get(id)?.is === 'knob') knobs[id] = Math.min(1, Math.max(0, t));
      for (const [id, v] of Object.entries(s)) if (parts.get(id)?.states?.includes(v)) switches[id] = v;
      touched.knobs.clear(); touched.switches.clear();
      if (c) api.setCables(c);
      tell({ load: true });
    },
    /** The address: the cables, and only the knobs and switches a hand changed. */
    toAddress() {
      const out = [];
      if (cables.length) out.push(`patch=${cables.map((c) => `${c.from}-${c.to}`).join(',')}`);
      const k = [...touched.knobs].map((id) => `${id}:${+knobs[id].toFixed(4)}`);
      if (k.length) out.push(`knobs=${k.join(',')}`);
      const s = [...touched.switches].map((id) => `${id}:${switches[id]}`);
      if (s.length) out.push(`switches=${s.join(',')}`);
      return out.length ? `#${out.join('&')}` : '';
    },
    /** The other way, applied as a hand's changes over what is loaded. Answers whether the address held a patch. */
    fromAddress(hash) {
      const field = (k) => new RegExp(`[#&]${k}=([^&]*)`).exec(hash ?? '')?.[1];
      const patch = field('patch');
      if (patch !== undefined) api.setCables(patch.split(',').filter(Boolean).map((c) => { const [from, to] = c.split('-'); return { from, to }; }));
      for (const kv of (field('knobs') ?? '').split(',').filter(Boolean)) {
        const [id, n] = kv.split(':');
        if (parts.get(id)?.is === 'knob' && Number.isFinite(Number(n))) { knobs[id] = Math.min(1, Math.max(0, Number(n))); touched.knobs.add(id); }
      }
      for (const kv of (field('switches') ?? '').split(',').filter(Boolean)) {
        const [id, v] = kv.split(':');
        if (parts.get(id)?.states?.includes(v)) { switches[id] = v; touched.switches.add(id); }
      }
      tell({ load: true });
      return patch !== undefined;
    },
    /** A view: called with what changed. Answers a function that stops it. */
    on(f) { views.add(f); return () => views.delete(f); },
  };
  return api;
}
