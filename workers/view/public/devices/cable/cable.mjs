// demo/devices/cable/cable.mjs: the arithmetic of /devices/cable/, no DOM. A test picture at the DIMI-O's 32 x 48,
// and four cables that break on purpose, seeded and counted (plans/plan-bends.md 2 and 4). Every packet's fate is
// decided as it enters, with the point along the cable where it happens, so the page can draw the fault there.
// The picture, clock and column cables follow /devices/dimi/'s createCable, createClockCable and createColumnCable.

import { mulberry32 } from '/shell/seed.mjs';

export const W = 32, H = 48, CELLS = W * H;
/** How long a packet takes along a drawn cable with every knob at 0, ms. Slowed so a packet can be followed. */
export const TRAVEL_MS = 1200;
/** A picture every FRAME_MS, a clock tick every STEP_MS. */
export const FRAME_MS = 250, STEP_MS = 250;

const mod = (a, n) => ((a % n) + n) % n;

/** The test picture, frame n: a disc on a slow loop and a bar that sweeps down. Same n, same bits. */
export function testFrame(n) {
  const t = (n * FRAME_MS) / 1000, bits = new Uint8Array(CELLS);
  const cx = 16 + 9 * Math.sin(t * 0.9), cy = 24 + 14 * Math.sin(t * 0.55 + 1), r = 7;
  const bar = mod(Math.floor(t * 6), H + 8) - 4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const disc = dx * dx + dy * dy < r * r;
    const stripe = y >= bar && y < bar + 3 && x < 24;
    bits[y * W + x] = disc !== stripe ? 1 : 0;
  }
  return bits;
}

/** Bits that differ between two pictures (or columns). */
export function hamming(a, b) { let n = 0; for (let i = 0; i < a.length; i++) if (!!a[i] !== !!b[i]) n++; return n; }
export const same = (a, b) => a.length === b.length && hamming(a, b) === 0;
/** A picture's column c as 48 bits. */
export const columnOf = (bits, c) => { const col = new Uint8Array(H); for (let r = 0; r < H; r++) col[r] = bits[r * W + mod(c, W)]; return col; };

/**
 * A cable as a line packets travel along. `decide(pk, rand)` sets the packet's fate when it enters:
 * `pk.out` (what leaves), `pk.drop` (lost at `pk.at`, 0..1 along), `pk.extra` (more packets born at `pk.at`),
 * `pk.due` (when it leaves). Freeze holds nothing in flight: what enters while frozen piles at the input, counted, and
 * is let go (never delivered) when the freeze lifts.
 */
function createLine({ seed, set, counts, decide, travel = TRAVEL_MS }) {
  let rand = mulberry32(seed), id = 0;
  let flying = [];
  const pile = [];
  const line = {
    set, counts, pile,
    tune(k, v) {
      set[k] = v;
      if (k === 'seed') rand = mulberry32(v);
      if (k === 'freeze' && !v) pile.length = 0;
      line.onTune?.(k, v);
    },
    reset() { rand = mulberry32(set.seed); flying = []; pile.length = 0; for (const k of Object.keys(counts)) counts[k] = 0; id = 0; line.onReset?.(); },
    /** A packet enters at `at` ms; answers it, or null when frozen. */
    put(data, at, meta = {}) {
      counts.in++;
      if (set.freeze) { counts.frozen++; pile.push({ data, t0: at }); if (pile.length > 64) pile.shift(); return null; }
      const nom = at + travel + (set.delayMs || 0);
      const pk = { id: ++id, data, out: data, t0: at, nom, due: nom, at: 0.5, drop: false, extra: [], marks: {}, ...meta };
      pk.at = 0.15 + 0.7 * rand();
      decide(pk, rand);
      flying.push(pk);
      for (const x of pk.extra) flying.push({ ...x, id: ++id, t0: pk.t0, nom: pk.nom, born: pk.at, marks: {}, extra: [] });
      return pk;
    },
    /** The packets due by `now`, in order, after the bends. A lost one leaves the line once its fade is over. */
    take(now) {
      const out = [], keep = [];
      for (const pk of flying) {
        if (pk.drop) { if (now < faultTime(pk) + 300) keep.push(pk); continue; }
        if (pk.due <= now) { line.arrive?.(pk); counts.passed++; out.push(pk); } else keep.push(pk);
      }
      flying = keep;
      return out.sort((a, b) => a.due - b.due);
    },
    /** What is on the line at `now`, each with `x` 0..1 along and `fade` 0..1 (1 is gone). */
    flight(now) {
      const out = [];
      for (const pk of flying) {
        const tf = faultTime(pk);
        if (pk.born != null && now < tf) continue;
        let x, fade = 0;
        if (now < tf) x = ((now - pk.t0) / (pk.nom - pk.t0));
        else if (pk.drop) { x = pk.at; fade = Math.min(1, (now - tf) / 300); }
        else x = pk.at + (1 - pk.at) * Math.min(1, (now - tf) / Math.max(1, pk.due - tf));
        out.push({ pk, x: Math.max(0, Math.min(1, x)), fade, hurt: now >= tf });
      }
      return out;
    },
    pending: () => flying.length,
  };
  const faultTime = (pk) => pk.t0 + pk.at * (pk.nom - pk.t0);
  return line;
}

/**
 * The analog video cable. hold: rows jitter sideways (the line sync lost). roll: the picture slips down a few rows a
 * frame (the frame sync lost). dropout: a line repeats the one above. bars: a band of rows inverted, drifting down.
 * flicker: a whole frame goes dark. snow: single bits flip. Each 0..1.
 */
export function createVideoCable({ seed = 1 } = {}) {
  const set = { hold: 0, roll: 0, dropout: 0, bars: 0, flicker: 0, snow: 0, seed };
  const counts = { in: 0, passed: 0, frozen: 0, held: 0, rolled: 0, repeated: 0, barred: 0, flickered: 0, snowed: 0 };
  let off = 0, bar = 0;
  const line = createLine({ seed, set, counts, decide(pk, rand) {
    const src = pk.data;
    let px = Uint8Array.from(src);
    if (set.roll > 0) {
      off = mod(off + Math.max(1, Math.round(set.roll * 6)), H);
      const r = new Uint8Array(CELLS);
      for (let y = 0; y < H; y++) r.set(px.subarray(mod(y - off, H) * W, mod(y - off, H) * W + W), y * W);
      px = r; counts.rolled++; pk.marks.roll = off;
    }
    if (set.hold > 0) {
      const shifts = new Int8Array(H);
      for (let y = 0; y < H; y++) {
        if (rand() >= set.hold) continue;
        const s = (rand() < 0.5 ? -1 : 1) * (1 + Math.floor(rand() * Math.max(1, Math.round(set.hold * 6))));
        const row = px.slice(y * W, y * W + W);
        for (let x = 0; x < W; x++) px[y * W + x] = row[mod(x - s, W)];
        shifts[y] = s; counts.held++;
      }
      pk.marks.shifts = shifts;
    }
    if (set.dropout > 0) {
      const rep = [];
      for (let y = 1; y < H; y++) if (rand() < set.dropout * 0.5) { px.copyWithin(y * W, (y - 1) * W, y * W); rep.push(y); counts.repeated++; }
      pk.marks.repeated = rep;
    }
    if (set.bars > 0) {
      const h = Math.max(1, Math.round(set.bars * 12));
      bar = mod(bar + 1, H);
      for (let k = 0; k < h; k++) { const y = mod(bar + k, H); for (let x = 0; x < W; x++) px[y * W + x] ^= 1; counts.barred++; }
      pk.marks.bar = [bar, h];
    }
    if (set.flicker > 0 && rand() < set.flicker * 0.5) { px.fill(0); counts.flickered++; pk.marks.flicker = true; }
    if (set.snow > 0) {
      const before = Uint8Array.from(px);
      let n = 0;
      for (let i = 0; i < CELLS; i++) if (rand() < set.snow * 0.25) { px[i] ^= 1; n++; }
      counts.snowed += n; pk.marks.snow = n; pk.marks.beforeSnow = before;
    }
    pk.out = px;
  } });
  line.onReset = () => { off = 0; bar = 0; };
  return line;
}

/** The digital picture cable, as /devices/dimi/: drop loses a picture with p, delayMs holds each, flip flips bits with p, freeze stops. */
export function createPictureCable({ seed = 1 } = {}) {
  const set = { drop: 0, delayMs: 0, flip: 0, freeze: false, seed };
  const counts = { in: 0, passed: 0, dropped: 0, flipped: 0, frozen: 0, lagMs: 0 };
  const line = createLine({ seed, set, counts, decide(pk, rand) {
    if (set.drop > 0 && rand() < set.drop) { pk.drop = true; counts.dropped++; return; }
    if (set.flip > 0) {
      const px = Uint8Array.from(pk.data);
      let n = 0;
      for (let i = 0; i < CELLS; i++) if (rand() < set.flip * 0.1) { px[i] ^= 1; n++; }
      pk.out = px; pk.marks.flipped = n; counts.flipped += n;
    }
  } });
  line.arrive = (pk) => { counts.lagMs = Math.round(pk.due - pk.t0); };
  return line;
}

/** The clock cable: miss loses a tick, double sends one twice (a quarter step apart, to be seen), wobble moves it. */
export function createClockCable({ seed = 1, stepMs = STEP_MS } = {}) {
  const set = { miss: 0, double: 0, wobble: 0, seed };
  const counts = { in: 0, passed: 0, frozen: 0, missed: 0, doubled: 0, wobbled: 0 };
  return createLine({ seed, set, counts, decide(pk, rand) {
    if (set.miss > 0 && rand() < set.miss) { pk.drop = true; counts.missed++; return; }
    if (set.wobble > 0) { pk.due += (rand() * 2 - 1) * Math.min(0.45, set.wobble) * stepMs; counts.wobbled++; }
    if (set.double > 0 && rand() < set.double) { pk.extra.push({ data: pk.data, out: pk.data, due: pk.due + stepMs / 4, at: pk.at, double: true }); counts.doubled++; }
  } });
}

/**
 * The column cable, memory to organ: drop loses each lit note with p, stick holds a released note on with p until its
 * row is lit again, slip hands over a neighbouring column with p. `data` is `{ bits, near: [left, right] }`.
 */
export function createColumnCable({ seed = 1 } = {}) {
  const set = { drop: 0, stick: 0, slip: 0, seed };
  const counts = { in: 0, passed: 0, frozen: 0, dropped: 0, stuck: 0, slipped: 0 };
  let last = new Uint8Array(H);
  const stuck = new Uint8Array(H);
  let srand = mulberry32(seed ^ 0x5bd1);
  const line = createLine({ seed, set, counts, decide(pk, rand) {
    let col = pk.data.bits;
    if (set.slip > 0 && pk.data.near && rand() < set.slip) { const side = rand() < 0.5 ? 0 : 1; col = pk.data.near[side]; pk.marks.slip = side ? 1 : -1; counts.slipped++; }
    const out = Uint8Array.from(col), lost = [];
    if (set.drop > 0) for (let r = 0; r < H; r++) if (out[r] && rand() < set.drop) { out[r] = 0; lost.push(r); counts.dropped++; }
    pk.marks.lost = lost;
    pk.out = out;
  } });
  // Stick is decided where the notes arrive, against what the organ played last.
  line.arrive = (pk) => {
    const out = Uint8Array.from(pk.out), held = [];
    for (let r = 0; r < H; r++) {
      if (out[r]) { stuck[r] = 0; continue; }
      if (stuck[r]) { out[r] = 1; held.push(r); continue; }
      if (last[r] && set.stick > 0 && srand() < set.stick) { stuck[r] = 1; out[r] = 1; held.push(r); counts.stuck++; }
    }
    pk.played = out; pk.marks.held = held; last = out;
  };
  line.onTune = (k, v) => { if (k === 'stick' && !v) stuck.fill(0); };
  line.onReset = () => { last = new Uint8Array(H); stuck.fill(0); srand = mulberry32(set.seed ^ 0x5bd1); };
  line.stuck = stuck;
  return line;
}
