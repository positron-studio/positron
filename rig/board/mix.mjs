// A level and a mute per instrument on the board, each applied at that engine's own last stage
// (plans/plan-pi-multi.md 2.1), and the one list audio.status answers (2.5). Pure: the engines are
// adapters board.mjs builds, so test.mjs grades this with fakes.

/** Every source the board can sound, in the order a list shows them. */
export const MIX_SOURCES = Object.freeze(['sampler', 'collide', 'glow', 'plaits']);
/** Unity is the most a level may be: each last stage already has a limiter or a trim behind it. */
export const LEVEL_MAX = 1;

/** One mix state: `{ level, mute }`, with what an engine applies. */
export const effective = ({ level = 1, mute = false } = {}) => (mute ? 0 : level);

/** `mix.set`'s message checked. Returns `{ ok, level?, mute? }` (only the fields it carried) or a reason. */
export function checkMix(msg = {}) {
  const out = {};
  if (msg.level !== undefined) {
    if (typeof msg.level !== 'number' || !Number.isFinite(msg.level)) return { ok: false, reason: 'level is a number from 0 to 1' };
    if (msg.level < 0 || msg.level > LEVEL_MAX) return { ok: false, reason: `level is from 0 to ${LEVEL_MAX}, and ${msg.level} is not` };
    out.level = msg.level;
  }
  if (msg.mute !== undefined) {
    if (typeof msg.mute !== 'boolean') return { ok: false, reason: 'mute is true or false' };
    out.mute = msg.mute;
  }
  if (!('level' in out) && !('mute' in out)) return { ok: false, reason: 'say a level, a mute, or both' };
  return { ok: true, ...out };
}

// A process's own CPU, per cent of one core, from /proc/<pid>/stat between two reads. scsynth's /status
// average under JACK is the whole graph's DSP load, the same for every server (MEASURED 2026-12-06).
const TICKS = 100;   // USER_HZ on Linux
const seen = new Map();
export async function procCpu(pid, { read = (f) => import('node:fs').then((m) => m.readFileSync(f, 'utf8')), now = () => performance.now(), gapMs = 250 } = {}) {
  if (!pid) return null;
  const ticks = async () => { const t = (await read(`/proc/${pid}/stat`)).split(') ').pop().split(' '); return Number(t[11]) + Number(t[12]); };
  try {
    let last = seen.get(pid);
    if (!last) { last = { ticks: await ticks(), at: now() }; await new Promise((r) => setTimeout(r, gapMs)); }
    const cur = { ticks: await ticks(), at: now() };
    seen.set(pid, cur);
    const ms = cur.at - last.at;
    return ms > 0 ? Math.round(((cur.ticks - last.ticks) / TICKS) * 1000 / ms * 1000) / 10 : null;
  } catch { return null; }
}

// The verbs over adapters: name -> { supported, why?, mix(): {level, mute}, setMix({level, mute}): result,
// up(): bool, info(): { holder, voices }, cpu?(): Promise<number|null> }.
export function createMixer({ engines }) {
  const names = () => MIX_SOURCES.filter((n) => engines[n]);
  function set(msg = {}) {
    const e = engines[msg.source];
    if (!e) return { ok: false, source: msg.source ?? null, reason: `say which source: ${names().join(', ')}` };
    if (!e.supported) return { ok: false, source: msg.source, supported: false, reason: e.why || `${msg.source} has no level yet` };
    const c = checkMix(msg);
    if (!c.ok) return { ok: false, source: msg.source, reason: c.reason };
    const next = { ...e.mix(), ...('level' in c ? { level: c.level } : {}), ...('mute' in c ? { mute: c.mute } : {}) };
    const r = e.setMix(next) || {};
    return { ok: r.ok !== false, source: msg.source, ...e.mix(), applied: !!e.up(), ...(r.reason ? { reason: r.reason } : {}) };
  }
  function get() {
    return { ok: true, sources: names().map((n) => ({ source: n, supported: !!engines[n].supported, running: !!engines[n].up(),
      ...(engines[n].supported ? engines[n].mix() : { level: null, mute: null }) })) };
  }
  /** audio.status's list: every source, running or not, its holder, level, mute, voices and cpu. */
  async function list({ cpuMs = 600 } = {}) {
    const cap = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), cpuMs).unref?.())]);
    return Promise.all(names().map(async (n) => {
      const e = engines[n], running = !!e.up();
      const info = e.info?.() ?? {};
      const cpu = running && e.cpu ? await cap(Promise.resolve(e.cpu()).catch(() => null)) : null;
      return { source: n, running, holder: info.holder ?? null, ...(e.supported ? e.mix() : { level: null, mute: null }),
        voices: running ? (info.voices ?? null) : 0, cpu: cpu ?? null };
    }));
  }
  return { set, get, list };
}

/** The adapter for a collide service instance (collide or glow): level on its limiter's fold. */
export const collideAdapter = (svc, { holder = () => null } = {}) => ({
  supported: true, mix: () => svc.mix(), setMix: (m) => svc.setMix(m), up: () => !!svc.core(),
  info: () => ({ holder: holder(), voices: svc.core()?.stats().live ?? null }),
  cpu: () => procCpu(svc.status?.().pid),
});
/** The adapter for the Plaits service: level times the patch trim, in posplaits' own gain. */
export const plaitsAdapter = (svc, { holder = () => null } = {}) => ({
  supported: true, mix: () => svc.mix(), setMix: (m) => svc.setMix(m), up: () => !!svc.core(),
  info: () => ({ holder: holder(), voices: svc.core()?.stats().held ?? null }),
  cpu: () => procCpu(svc.status?.().pid),
});
// The adapter for the sampler, which board.mjs starts and stops itself: `get()` is the running
// sampler or null. The state lives here, so a level set while it is down is put on at its start.
export function samplerAdapter(get, { holder = () => null } = {}) {
  let mix = { level: 1, mute: false };
  return {
    supported: true, mix: () => ({ ...mix }), up: () => !!get(),
    setMix(m) { mix = { level: m.level, mute: m.mute }; return get() ? get().setLevel(effective(mix)) : { ok: true }; },
    /** Called once the sampler is up. */
    started() { if (effective(mix) !== 1) get()?.setLevel(effective(mix)); },
    info: () => ({ holder: holder(), voices: get()?.status().voices ?? null }),
    cpu: () => procCpu(get()?.status?.().pid),
  };
}
