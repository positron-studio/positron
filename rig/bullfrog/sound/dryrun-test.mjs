// The dry run on a short visit (every block, about 75 s of MIDI), then each sabotage, which must take its own measure
// red. Most checks are NEGATIVE CONTROLS: a pipeline that passed whatever it was shown would pass the first section.
// Nothing is played and no device is opened; WAVs go to a temporary folder that is removed on the way out.
// Run: node rig/bullfrog/sound/dryrun-test.mjs

import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SCORE_FORMAT, encodeSmf, parseSmf, timeline, validateScore } from './score.mjs';
import { PHRASE } from './scores.mjs';
import { encodeWav, parseWav } from './wav.mjs';
import { midiEvents, renderBlocks, BLOCK } from './player.mjs';
import { findClicks, align, harmonicRows } from './takes.mjs';
import { compareHarmonics, compareResponse, harmonics, measureF0, noteHz } from './analyse.mjs';
import { ROOM } from './standin.mjs';
import { runDryRun, instrument, MEASURES } from './dryrun.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) pass++; else fail++;
  console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ' | ' + detail : ''}`);
};
const dir = mkdtempSync(join(tmpdir(), 'bullfrog-dryrun-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

// The short visit: the same blocks and variants as scores.mjs, fewer notes and shorter noise.
function take(block, variant, fill) {
  const events = [{ t: 0, marker: `${block}-${variant}`, click: true }, { t: 200, click: true }, { t: 400, click: true }];
  let t = 1000;
  fill({ note: (note, gate, gap = 500) => { events.push({ t, note, gate }); t += gate + gap; }, push: (e) => events.push({ t, ...e }), rest: (ms) => { t += ms; } });
  events.sort((a, b) => a.t - b.t);
  return { format: SCORE_FORMAT, block, variant, title: variant, knobs: '', durationMs: Math.max(t, ...events.map((e) => e.t + (e.gate ?? 0))) + 1000, events };
}
const TUNE = [36, 60, 96, 108];
const repeat = (n) => take('R', `repeat${n}`, (s) => { for (const n of TUNE) s.note(n, 2000); s.push({ marker: 'noise', click: true }); s.rest(5000); });
const SHORT = [repeat(1), take('V', 'tuning', (s) => { for (const n of TUNE) s.note(n, 2000); }), take('S', 'shape-12', (s) => { s.note(48, 2000); s.note(72, 2000); }),
  take('N', 'noise', (s) => s.note(48, 12000)), take('F', 'bypass', (s) => s.note(48, 8000)), take('F', 'cut2-res2', (s) => s.note(48, 8000)),
  take('P', 'p1', (s) => { for (const [dt, note, gate, extra] of PHRASE) s.push({ t: 1000 + dt, note, gate, ...(extra ?? {}) }); s.rest(13000); }), repeat(2)];

console.log('\n== the pieces ==');
{
  ok('the short visit is valid scores', SHORT.every((s) => validateScore(s).length === 0), SHORT.map((s) => validateScore(s).join('; ')).filter(Boolean).join(' / '));
  const x = Float64Array.from({ length: 1000 }, (_, i) => Math.sin(i / 7) * 0.9);
  const back = parseWav(encodeWav([x], 48000).buf).channels[0];
  ok('a 24 bit WAV round trips within half a step', back.every((v, i) => Math.abs(v - x[i]) <= 0.5 / 8388608 + 1e-12));
  const loud = encodeWav([Float64Array.from([0.5, 1.5, -2])], 48000);
  ok('NEGATIVE CONTROL: samples over full scale are clipped and counted, not wrapped', loud.clipped === 2 && parseWav(loud.buf).channels[0][2] === -1, `${loud.clipped} clipped`);
  const p = midiEvents(parseSmf(encodeSmf(SHORT[1])));
  const want = timeline(SHORT[1]).filter((m) => m.track === 2 && (m.bytes[0] & 0xF0) === 0x90).length;
  ok('the player reads the .mid back: 4 notes on and off for the instrument, every click on channel 10', p.events.filter((e) => e.kind === 'on').length === 4
    && p.events.filter((e) => e.kind === 'off').length === 4 && p.clicks.length === want && want === 7, `${p.events.length} events, ${p.clicks.length} clicks`);
  const { proc } = await instrument();
  let threw = false;
  try { renderBlocks(proc, BLOCK + 3); } catch { threw = true; }
  ok('NEGATIVE CONTROL: a render off the 16 frame grid is refused (faustwasm would drop the samples silently)', threw);
  const c = new Float64Array(48000);
  for (const ms of [100, 300, 500, 800]) c.fill(0.5, ms * 48, ms * 48 + 480);
  const found = findClicks(c, 48000);
  ok('four clicks are found to the sample', found.length === 4 && found.every((t, i) => Math.abs(t - [100, 300, 500, 800][i]) < 0.03), found.map((t) => t.toFixed(3)).join(' '));
  const a = align(found, [0, 200, 400, 700]);
  ok('they align at 100 ms with no residual', a.ok && Math.abs(a.offsetMs - 100) < 0.03 && a.worstMs < 0.03, `offset ${a.offsetMs?.toFixed(3)}`);
  ok('NEGATIVE CONTROL: a score with a click the file lacks is not aligned', !align(found, [0, 200, 400, 700, 900]).ok);
  ok('NEGATIVE CONTROL: and neither is a file with a click the score lacks', !align(found, [0, 200, 400]).ok);
  ok('NEGATIVE CONTROL: a file whose first three clicks are 200 and 300 ms apart finds no start', !align(findClicks(c, 48000).filter((t) => t !== 300), [0, 200, 400]).ok);
  const sq = Array.from({ length: 6 }, (_, i) => ({ k: i + 1, db: i % 2 ? -110 + i : -20 * Math.log10(i + 1) }));
  const sq2 = sq.map((h) => (h.k % 2 === 0 ? { ...h, db: h.db - 9 } : h));
  ok('harmonics under -60 dB on both sides agree (noise against noise)', compareHarmonics(sq, sq2, { floorDb: -60 }));
  ok('NEGATIVE CONTROL: without the floor the same pair fails', !compareHarmonics(sq, sq2));
  ok('NEGATIVE CONTROL: an even harmonic at -50 dB in the model against noise in the unit still fails', !compareHarmonics(sq, sq.map((h) => (h.k === 2 ? { ...h, db: -50 } : h)), { floorDb: -60 }));
  // A square at note 108 gliding 4 cents over the second it is read: the 3rd harmonic is -9.54 dB.
  const f = noteHz(108), sqw = new Float64Array(2 * 48000);
  let ph = 0;
  for (let i = 0; i < sqw.length; i++) { ph += (f * 2 ** ((4 * i) / 48000 / 2 / 1200)) / 48000; sqw[i] = Math.sin(2 * Math.PI * ph) + Math.sin(6 * Math.PI * ph) / 3; }
  const framed = harmonicRows(sqw, 48000, -1000, { events: [{ t: 1000, note: 108, gate: 2000 }] })[0].h[2].db;
  const one = sqw.subarray(24000, 72000), whole = harmonics(one, 48000, measureF0(one, 48000, { expect: f }))[2].db;
  ok('a gliding note\'s 3rd harmonic reads within 0.2 dB in 100 ms frames', Math.abs(framed + 9.54) < 0.2, `${framed.toFixed(2)} dB`);
  ok('NEGATIVE CONTROL: one 1 s window over the same glide reads it more than 1 dB low (why the frames)', whole < -10.54, `${whole.toFixed(2)} dB`);
  const resp = [0, 0, -3, -12, -36, -60].map((db, i) => ({ nominal: i, db }));
  ok('a response is compared down to -30 dB only', compareResponse(resp, resp.map((b) => (b.db < -30 ? { ...b, db: b.db - 20 } : b))).pass);
  ok('NEGATIVE CONTROL: 1.5 dB off at -12 dB fails', !compareResponse(resp, resp.map((b) => (b.db === -12 ? { ...b, db: -13.5 } : b))).pass);
}

console.log('\n== the short visit, unit (stand-in) against model ==');
const t0 = performance.now();
const base = await runDryRun({ scores: SHORT, out: join(dir, 'base') });
const V = base.v;
ok(`it runs end to end in ${((performance.now() - t0) / 1000).toFixed(0)} s and every measure reads`, MEASURES.every((k) => k in V) && !base.rep.problems.length, base.rep.problems.join('; '));
for (const k of MEASURES) ok(`${k} passes the emulation against itself`, V[k]);
const al = base.rep.align;
ok('alignment finds score zero within 0.5 ms of where the stand-in put it, in every take', al.every((a) => Math.abs(a.errMs) < 0.5), al.map((a) => a.errMs.toFixed(3)).join(' '));
ok('the lag reads the room\'s MIDI lag less the click\'s latency within 1 ms', Math.abs(V.lagMedianMs - (ROOM.midiLagMs - ROOM.clickLatencyMs)) < 1, `${V.lagMedianMs.toFixed(2)} ms, truth ${ROOM.midiLagMs - ROOM.clickLatencyMs}`);
const tuneCents = 1200 * Math.log2(ROOM.tune / 261.63);
ok('TUNE set flat by hand reads so at note 60 within the 3 cent drift, and anchoring takes it out', Math.abs(base.rep.tuning.tuneCents - tuneCents) < 3, `${base.rep.tuning.tuneCents.toFixed(2)} cents, set ${tuneCents.toFixed(2)}`);
const lag10 = await runDryRun({ scores: SHORT.slice(0, 2), out: join(dir, 'lag'), room: { ...ROOM, midiLagMs: 10 } });
ok('NEGATIVE CONTROL: a 10 ms MIDI lag in the room reads 4 ms, not the 2 ms room\'s -4', Math.abs(lag10.v.lagMedianMs - 4) < 1, `${lag10.v.lagMedianMs.toFixed(2)} ms`);

console.log('\n== sabotage: each one takes its own measure red ==');
const own = { stretch: 'tuning', shape: 'harmonics', noise: 'noise', cutoff: 'filter', volume: 'loudness', calibration: 'noise' };
for (const [s, k] of Object.entries(own)) {
  const r = await runDryRun({ scores: SHORT, out: join(dir, 'base'), sabotage: s, keepUnit: true });
  const red = MEASURES.filter((m) => !r.v[m]);
  ok(`NEGATIVE CONTROL: ${s} turns ${k} red`, !r.v[k], `red: ${red.join(' ') || 'none'}`);
}
{
  const r = await runDryRun({ scores: SHORT, out: join(dir, 'noclick'), sabotage: 'clicks' });
  ok('NEGATIVE CONTROL: no click cable: no take aligns and nothing is measured (no measure passes by default)',
    !r.v.align && MEASURES.every((m) => !r.v[m]) && r.rep.problems.length === SHORT.length, `${r.rep.problems.length} problems, first: ${r.rep.problems[0]}`);
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
