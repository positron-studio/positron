// Writes the visit: one .mid per MIDI driven take, the score beside it as JSON, and a take
// sheet to print. Nothing is played and nothing is sent to a device.
// Run: node rig/bullfrog/sound/make-mid.mjs --out <dir> [--date=20261215] [--first=1]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { visitScores } from './scores.mjs';
import { encodeSmf, takeName, validateScore } from './score.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => {
  if (a === '--out') return ['out', all[i + 1]];
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}).filter(([k]) => k));
if (!args.out || args.out === true) { console.log('usage: node make-mid.mjs --out <dir> [--date=yyyymmdd] [--first=1]'); process.exit(2); }

const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const date = String(args.date ?? today), first = Number(args.first ?? 1);
mkdirSync(args.out, { recursive: true });

const csv = [['take', 'block', 'variant', 'what', 'set by hand', 'before this take', 'midi seconds', 'minutes since power on', 'L-12 folder', 'notes']];
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
let total = 0, bad = 0;
const perBlock = {};
visitScores().forEach((score, i) => {
  const errs = validateScore(score);
  if (errs.length) { bad++; console.log(`FAIL ${score.block}-${score.variant}: ${errs.join('; ')}`); return; }
  const name = takeName({ date, take: first + i, block: score.block, variant: score.variant });
  writeFileSync(join(args.out, `${name}.mid`), encodeSmf(score, { name }));
  writeFileSync(join(args.out, `${name}.json`), JSON.stringify({ take: name, score }, null, 1));
  csv.push([name, score.block, score.variant, score.title, score.knobs, score.before ?? '', (score.durationMs / 1000).toFixed(1), '', '', '']);
  total += score.durationMs;
  perBlock[score.block] = (perBlock[score.block] ?? 0) + score.durationMs;
});
writeFileSync(join(args.out, `take-sheet-${date}.csv`), csv.map((r) => r.map(q).join(',')).join('\n') + '\n');
console.log(`${csv.length - 1} takes written to ${args.out}, ${(total / 60000).toFixed(1)} minutes of MIDI`);
for (const [b, ms] of Object.entries(perBlock)) console.log(`  block ${b}: ${(ms / 60000).toFixed(1)} min`);
process.exit(bad ? 1 : 0);
