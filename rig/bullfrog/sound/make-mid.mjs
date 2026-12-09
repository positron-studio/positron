// Writes the visit: one .mid per MIDI driven take, the score beside it as JSON, and a take
// sheet to print. Nothing is played and nothing is sent to a device.
// Run: node rig/bullfrog/sound/make-mid.mjs --out <dir> [--date=20261215] [--first=1]

import { visitScores } from './scores.mjs';
import { writeVisit } from './visit.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => {
  if (a === '--out') return ['out', all[i + 1]];
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}).filter(([k]) => k));
if (!args.out || args.out === true) { console.log('usage: node make-mid.mjs --out <dir> [--date=yyyymmdd] [--first=1]'); process.exit(2); }

const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const date = String(args.date ?? today), first = Number(args.first ?? 1);
const { takes, bad } = writeVisit(visitScores(), args.out, { date, first });
for (const b of bad) console.log(`FAIL ${b}`);
const total = takes.reduce((s, t) => s + t.score.durationMs, 0), perBlock = {};
for (const { score } of takes) perBlock[score.block] = (perBlock[score.block] ?? 0) + score.durationMs;
console.log(`${takes.length} takes written to ${args.out}, ${(total / 60000).toFixed(1)} minutes of MIDI`);
for (const [b, ms] of Object.entries(perBlock)) console.log(`  block ${b}: ${(ms / 60000).toFixed(1)} min`);
process.exit(bad.length ? 1 : 0);
