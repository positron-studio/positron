// The visit on disk: one .mid per MIDI driven take, its score beside it as JSON, and the take sheet.
// make-mid.mjs writes it for the studio; dryrun.mjs writes the same files and plays them back.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeSmf, takeName, validateScore } from './score.mjs';

export const SHEET_HEAD = ['take', 'block', 'variant', 'what', 'set by hand', 'before this take', 'midi seconds', 'minutes since power on', 'L-12 folder', 'notes'];
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
export const csvLine = (r) => r.map(q).join(',');

/** CSV as written by csvLine: every field quoted, "" for a quote. */
export function parseCsv(text) {
  const rows = [];
  for (const line of text.split('\n').filter(Boolean)) {
    const row = [];
    for (let i = 0; i < line.length;) {
      if (line[i] === ',') { i++; continue; }
      if (line[i] !== '"') { const j = line.indexOf(',', i); row.push(line.slice(i, j < 0 ? undefined : j)); i = j < 0 ? line.length : j; continue; }
      let s = '', j = i + 1;
      for (; j < line.length; j++) {
        if (line[j] === '"' && line[j + 1] === '"') { s += '"'; j++; } else if (line[j] === '"') break; else s += line[j];
      }
      row.push(s); i = j + 1;
    }
    rows.push(row);
  }
  return rows;
}

/** Writes `scores` to `out`; returns `{ takes: [{ name, score, mid, json }], sheet, bad }`. */
export function writeVisit(scores, out, { date, first = 1 } = {}) {
  mkdirSync(out, { recursive: true });
  const csv = [SHEET_HEAD], takes = [], bad = [];
  scores.forEach((score, i) => {
    const errs = validateScore(score);
    if (errs.length) { bad.push(`${score.block}-${score.variant}: ${errs.join('; ')}`); return; }
    const name = takeName({ date, take: first + i, block: score.block, variant: score.variant });
    const mid = join(out, `${name}.mid`), json = join(out, `${name}.json`);
    writeFileSync(mid, encodeSmf(score, { name }));
    writeFileSync(json, JSON.stringify({ take: name, score }, null, 1));
    csv.push([name, score.block, score.variant, score.title, score.knobs, score.before ?? '', (score.durationMs / 1000).toFixed(1), '', '', '']);
    takes.push({ name, score, mid, json });
  });
  const sheet = join(out, `take-sheet-${date}.csv`);
  writeFileSync(sheet, csv.map(csvLine).join('\n') + '\n');
  return { takes, sheet, bad };
}
