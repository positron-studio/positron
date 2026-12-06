// demo/shell/layer-voices.mjs: the sound blocks of /glow/ and /kit/sound/ as sclang-lite programs, one text
// for SuperSonic in the tab and for the Pi's scsynth (plans/plan-building-blocks.md section 10.4): a sine layer, a ring
// a recording loops into (it can freeze), a grain layer reading it, a read head moving through it, two echoes that can
// feed back, and a room after them. bootLayerVoices loads them all.
import { bootScsynth } from './scsynth.mjs';
import { compile } from './sclang-lite.mjs';
import { PROGRAMS, BUF, RING_S, RING_ID, ECHO_ID, SPACE_ID } from './layer-programs.mjs';

export * from './layer-programs.mjs';

/** scsynth up on `ctx` with `input` as its input (a recording goes in there), every program loaded, the ring allocated
 *  and started, the echoes at the tail and the room after them. */
export async function bootLayerVoices({ ctx, input, log = () => {} }) {
  const sc = await bootScsynth({ audioContext: ctx, input, log });
  const alloc = await sc.sendAndWait((m) => (m[0] === '/done' || m[0] === '/fail') && (m[1] === '/b_alloc' || m[1] === '/b_allocPtr'), 5000, '/b_alloc', BUF, RING_S * ctx.sampleRate, 1);
  if (!alloc || alloc[0] !== '/done') log('the ring buffer was not allocated', 'bad');
  for (const [name, p] of Object.entries(PROGRAMS)) {
    const r = compile(p.src, { name, bus: p.bus });
    if (!r.ok) { log(`${name} did not compile: ${r.message}`, 'bad'); continue; }
    const done = await sc.sendAndWait((m) => (m[0] === '/done' && m[1] === '/d_recv') || m[0] === '/fail', 5000, '/d_recv', r.bytes);
    if (!done || done[0] !== '/done') log(`${name} was not taken: ${done?.[2] || 'no answer'}`, 'bad');
  }
  sc.send('/s_new', 'lring', RING_ID, 0, 0);
  sc.send('/s_new', 'lecho', ECHO_ID, 1, 0);
  sc.send('/s_new', 'lspace', SPACE_ID, 3, ECHO_ID);
  return sc;
}
