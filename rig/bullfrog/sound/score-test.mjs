// The score format and the .mid round trip. Nothing is played and no MIDI port is opened.
// Run: node rig/bullfrog/sound/score-test.mjs

import { SCORE_FORMAT, takeName, parseTakeName, validateScore, timeline, encodeSmf, parseSmf, vlq } from './score.mjs';
import { visitScores, TUNING_NOTES } from './scores.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) pass++; else fail++;
  console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ' | ' + detail : ''}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('\n== take names ==');
ok('the plan\'s example builds and parses', takeName({ date: '20261215', take: 42, block: 'F', variant: 'cut3-res2' }) === 'bf-20261215-t042-F-cut3-res2'
  && same(parseTakeName('bf-20261215-t042-F-cut3-res2'), { date: '20261215', take: 42, block: 'F', variant: 'cut3-res2' }));
ok('NEGATIVE CONTROL: a wrong block letter, an upper case variant and a 4 digit take do not parse',
  !parseTakeName('bf-20261215-t042-X-cut3') && !parseTakeName('bf-20261215-t042-F-Cut3') && !parseTakeName('bf-20261215-t0042-F-cut3'));

console.log('\n== the visit ==');
const all = visitScores();
const errs = all.flatMap((s) => validateScore(s).map((e) => `${s.block}-${s.variant}: ${e}`));
ok(`all ${all.length} scores validate`, !errs.length, errs.slice(0, 3).join('; '));
ok('every block and variant is unique', new Set(all.map((s) => `${s.block}-${s.variant}`)).size === all.length);
const minutes = all.reduce((m, s) => m + s.durationMs, 0) / 60000;
ok('the visit is under an hour of MIDI', minutes < 60, `${all.length} takes, ${minutes.toFixed(1)} minutes`);
const v = all.find((s) => s.variant === 'tuning');
ok('tuning plays 9 notes across the range, 2 s each', same(v.events.filter((e) => e.note !== undefined).map((e) => e.note), TUNING_NOTES) && TUNING_NOTES.length === 9);
const p = all.find((s) => s.variant === 'p2');
ok('NEGATIVE CONTROL: a patch phrase with its legato mark removed fails validation',
  validateScore({ ...p, events: p.events.map((e) => ({ ...e, legato: undefined })) }).some((e) => e.includes('overlaps')));

console.log('\n== the timeline ==');
{
  const s = { format: SCORE_FORMAT, block: 'V', variant: 'x', durationMs: 3000, events: [
    { t: 100, note: 60, gate: 500 }, { t: 600, note: 60, gate: 500 }, { t: 700, bend: 8191 }, { t: 800, mod: 64 }] };
  const tl = timeline(s), at600 = tl.filter((m) => m.t === 600 && m.track === 1).map((m) => m.bytes[0]);
  ok('a note off and the next note on at one instant go off first', same(at600, [0x80, 0x90]));
  ok('bend 8191 is E0 7F 7F, mod wheel is CC 1, each note clicks on channel 10',
    same(tl.find((m) => m.t === 700).bytes, [0xE0, 0x7F, 0x7F]) && same(tl.find((m) => m.t === 800).bytes, [0xB0, 1, 64]) && same(tl.find((m) => m.track === 2).bytes, [0x99, 37, 127]));
}

console.log('\n== Standard MIDI File ==');
ok('variable length quantities match the SMF spec\'s examples', same(vlq(0), [0]) && same(vlq(0x7F), [0x7F]) && same(vlq(0x80), [0x81, 0])
  && same(vlq(0x2000), [0xC0, 0]) && same(vlq(0x3FFF), [0xFF, 0x7F]) && same(vlq(0x0FFFFFFF), [0xFF, 0xFF, 0xFF, 0x7F]));
{
  // Written by hand from the spec: 96 ticks per quarter, 1 s per quarter, running status.
  const hand = Buffer.from([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4D, 0x54, 0x72, 0x6B, 0, 0, 0, 26,
    0, 0xFF, 0x51, 3, 0x0F, 0x42, 0x40, 0, 0x90, 60, 100, 0x60, 62, 100, 0x60, 0x80, 60, 0, 0, 0x80, 62, 0, 0, 0xFF, 0x2F, 0]);
  const m = parseSmf(hand).messages;
  ok('a hand built file reads: the second note at 1000 ms by running status', m.length === 4 && m[1].t === 1000 && same(m[1].bytes, [0x90, 62, 100]));
}
let bad = '';
for (const s of all) {
  const want = timeline(s), got = parseSmf(encodeSmf(s)).messages;
  for (const tr of [0, 1, 2]) {
    const a = want.filter((m) => m.track === tr), b = got.filter((m) => m.track === tr);
    if (a.length !== b.length || a.some((m, i) => m.t !== b[i].t || !same(m.bytes, b[i].bytes) || m.marker !== b[i].marker)) bad ||= `${s.variant} track ${tr}`;
  }
}
ok(`all ${all.length} scores write a .mid that reads back to the same messages at the same times`, !bad, bad);
const buf = encodeSmf(v), flipped = Buffer.from(buf);
flipped[buf.indexOf('MTrk', 23) + 28] ^= 1;
let differs;
try { differs = !same(parseSmf(flipped).messages, parseSmf(buf).messages); } catch { differs = true; }
ok('NEGATIVE CONTROL: one flipped bit in the Bullfrog track is noticed', differs);

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
