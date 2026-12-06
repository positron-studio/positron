// rig/vis/pass-feed.mjs: a pass list and its frames on stdout for rig/vis/passes.c, made by the SAME modules the
// browser runs (demo/shell/pass-list.mjs, demo/shell/passes-glsl.mjs, the weak model).
//   node rig/vis/pass-feed.mjs figure 60 [w h] [--float 0] | ./passes > frames.rgba
//   node rig/vis/pass-feed.mjs weak 60 [w h] | ./passes > frames.rgba
//   node rig/vis/pass-feed.mjs cloud 60 [w h] | ./passes > frames.rgba     /glow/'s gold cloud on a synthetic spectrum
//   node rig/vis/pass-feed.mjs mirror 70 [w h] | ./passes > frames.rgba    the base figure folded, the seven modes in turn
//   node rig/vis/pass-feed.mjs slot 60 [w h] | ./passes > frames.rgba      /shader/mirror/'s list; a body that does not
//     compile is sent at a third of the way (PROGRAM-REFUSED, the last good one goes on), another that does at two thirds
// `--float 0` when passes --caps says half float is not drawn (feedback decays a little faster on 8 bit, as in the browser).
import { GLSL, MIRROR_SOURCE } from '../../demo/shell/passes-glsl.mjs';
import { PROGRAMS, figureFeedbackList, figureFeedbackFrame, weakList, weakFrames, cloudList, cloudFrames, mirrorList, mirrorFrame, MIRROR_MODES,
  mirrorSourceList, mirrorSourceFrame } from '../../demo/shell/pass-list.mjs';

const args = process.argv.slice(2), fi = args.indexOf('--float');
const float = fi < 0 || args[fi + 1] !== '0';
if (fi >= 0) args.splice(fi, 2);
const [which = 'figure', n = '60', w = '640', h = '360'] = args;
const size = { w: +w, h: +h };

/** The list as passes.c reads it: the list plus the GLSL body of every program it names. */
export function wire(list) {
  const programs = {};
  for (const s of list.steps) {
    // a slot's fragment body is on its step; the list carries only the vertex body every slot runs over
    if (s.program === 'slot') { programs.slot = { vert: GLSL.fullVert, attrs: { a: 0 } }; continue; }
    const p = PROGRAMS[s.program]; programs[s.program] = { vert: GLSL[p.vert], frag: GLSL[p.frag], attrs: p.attrs };
  }
  return JSON.stringify({ ...list, programs }) + '\n';
}
/** One frame: a JSON header line, then each data array's bytes in the header's order. */
export function wireFrame(f) {
  const d = Object.entries(f.data || {}).map(([k, a]) => [k, Buffer.from(a.buffer, a.byteOffset, a.byteLength)]);
  const head = JSON.stringify({ u: f.uniforms, d: d.map(([k, b]) => (f.row?.[k] != null ? [k, b.length, f.row[k]] : [k, b.length])), n: f.count || {}, off: f.off || [] }) + '\n';
  return Buffer.concat([Buffer.from(head), ...d.map(([, b]) => b)]);
}

const out = process.stdout;
const write = (b) => new Promise((r) => (out.write(b) ? r() : out.once('drain', r)));
if (which === 'figure') {
  const list = figureFeedbackList(size);
  await write(wire(list));
  for (let i = 0; i < +n; i++) await write(wireFrame(figureFeedbackFrame(list, i, { float })));
} else if (which === 'weak') {
  const list = weakList(size), next = weakFrames(list);
  await write(wire(list));
  for (let i = 0; i < +n; i++) await write(wireFrame(next()));
} else if (which === 'cloud') {
  const list = cloudList(size), next = cloudFrames(list);
  await write(wire(list));
  for (let i = 0; i < +n; i++) await write(wireFrame(next()));
} else if (which === 'mirror') {
  const list = mirrorList(size), mode = (i) => Math.min(MIRROR_MODES.length - 1, Math.floor(i * MIRROR_MODES.length / +n));
  await write(wire(list));
  for (let i = 0; i < +n; i++) await write(wireFrame(mirrorFrame(list, i, { mode, segments: 6, turn: 0.06 })));
} else if (which === 'slot') {
  const list = mirrorSourceList(size), b64 = (t) => Buffer.from(t).toString('base64');
  const bad = MIRROR_SOURCE.replace('out vec4 o;', 'out vec4 o; float broken = ;');
  const other = MIRROR_SOURCE.replace('vec3(0.0, 0.33, 0.67) * hue', 'vec3(0.0, 0.33, 0.67) * hue * 0.4');
  if (other === MIRROR_SOURCE) throw new Error('pass-feed: the second body is the same as the first');
  await write(wire(list));
  for (let i = 0; i < +n; i++) {
    if (i === Math.floor(+n / 3)) await write(`program 0 ${b64(bad)}\n`);
    if (i === Math.floor(2 * +n / 3)) await write(`program 0 ${b64(other)}\n`);
    await write(wireFrame(mirrorSourceFrame(list, i, { segments: 8 })));
  }
} else { console.error(`pass-feed: no list called ${which}`); process.exit(2); }
await write('\n');
