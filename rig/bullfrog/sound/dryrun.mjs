// The dry run of plan 7 step 2, offline: the visit's .mid files played through the Faust Bullfrog as if it were
// the unit, recorded by a stand-in L-12 (one folder of TRACKnn.WAV per take, the click on input 6), the same
// scores rendered by the emulation as the model, then every measure of analyse.mjs read off both and judged.
// Nothing is played: no audio device, no MIDI port. WAVs go to --out, never into the repository.
// Run: node rig/bullfrog/sound/dryrun.mjs --out <dir> [--sabotage=stretch|shape|noise|cutoff|volume|calibration|clicks]

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { compileDsp } from '../faust/faust-node.mjs';
import { createBullfrogFaust } from '../../../demo/devices/bullfrog/faust/bullfrog-faust.mjs';
import { parseSmf } from './score.mjs';
import { visitScores } from './scores.mjs';
import { writeVisit, parseCsv, csvLine } from './visit.mjs';
import { SR, BLOCK, midiEvents, playOffline, renderBlocks, allOff, clickWave, rng } from './player.mjs';
import { takePatch, probePatch, TRACKS, ROOM, l12Track, calibration, VOLTS_PER_UNIT } from './standin.mjs';
import { encodeWav, parseWav } from './wav.mjs';
import { findClicks, align, toVolts, tuning, harmonicRows, bandsOf, lufsOf, noteLag } from './takes.mjs';
import { anchoredCents, judge, compareHarmonics, compareBands, compareResponse, responseDb } from './analyse.mjs';
import { matchGainDb } from './loudness.mjs';

export const SABOTAGES = {
  stretch: 'the model tracks 1 cent per semitone wide (12 cents an octave)',
  shape: 'the model\'s SHAPE sits 0.05 off every mark',
  noise: 'the model\'s NOISE LVL is 0.8, about 2 dB quiet',
  cutoff: 'the model\'s CUTOFF sits 0.05 above every mark',
  volume: 'the model\'s VOLUME is 0.6, not the patch\'s 0.7',
  calibration: 'the calibration file reads 2 dB high on input 4',
  clicks: 'the click cable into input 6 was never plugged',
};

const KINDS = ['audio', 'sineout', 'pulseout', 'noiseout'];
const trackOf = (kind) => Number(Object.keys(TRACKS).find((t) => TRACKS[t] === kind));
const kindsOf = (tracks) => tracks.filter((t) => t !== 6).map((t) => TRACKS[t]);

let compiled = null;
export async function instrument() {
  compiled ??= await compileDsp();
  const proc = await compiled.gen.createOfflineProcessor(SR, BLOCK), dsp = proc.fDSPCode;
  return { proc, engine: createBullfrogFaust({ paths: dsp.getParams(), send: (p, v) => dsp.setParamValue(p, v) }) };
}

const blocks = (ms) => Math.ceil((ms * SR) / 1000 / BLOCK) * BLOCK;
const readTake = (t) => ({ ...t, parsed: midiEvents(parseSmf(readFileSync(t.mid))) });

/**
 * The unit: one instrument per jack, each running the whole visit in order, so drift and noise carry from take to
 * take as on one unit (one seeded program, the same MIDI: the four are one instrument heard at four jacks). Per take a
 * stretch of knob changing, then record pressed, a pre-roll, the player, a tail. Writes PRJnnn folders and a take
 * sheet with the L-12 folder filled in, the calibration, and what the stand-in knows that the analysis must find.
 */
export async function standInUnit(takes, dir, { room = ROOM, clicks = true, seed = 7, log = () => {} } = {}) {
  mkdirSync(dir, { recursive: true });
  const inst = {};
  for (const k of KINDS) inst[k] = await instrument();
  const r = rng(seed), truth = {}, rows = [];
  for (const [i, t] of takes.map(readTake).entries()) {
    const { patch, tracks } = takePatch(t.score), unitPatch = { ...patch, knobs: { ...patch.knobs, tune: room.tune } };
    const pre = blocks(room.prerollMs[0] + r() * (room.prerollMs[1] - room.prerollMs[0])), tail = blocks(300);
    const folder = `PRJ${String(i + 1).padStart(3, '0')}`;
    mkdirSync(join(dir, folder), { recursive: true });
    for (const k of KINDS) {
      const { proc, engine } = inst[k];
      engine.apply(probePatch(unitPatch, k));
      renderBlocks(proc, blocks(2000));
      const head = renderBlocks(proc, pre);
      const body = playOffline(inst[k], t.parsed.events, t.score.durationMs, { lagMs: room.midiLagMs, jitterMs: room.midiJitterMs, seed: seed + i });
      allOff(engine);
      const end = renderBlocks(proc, tail), n = head.length + body.length + end.length;
      if (!tracks.includes(trackOf(k))) continue;
      const v = new Float64Array(n);
      v.set(head); v.set(body, head.length); v.set(end, head.length + body.length);
      for (let j = 0; j < n; j++) v[j] *= VOLTS_PER_UNIT;
      const y = l12Track(v, room.gainDb[trackOf(k)], { seed: seed * 100 + i * 10 + trackOf(k), floorDbfs: room.floorDbfs, hpfHz: room.hpfHz });
      writeFileSync(join(dir, folder, `TRACK0${trackOf(k)}.WAV`), encodeWav([y], SR).buf);
    }
    const n = pre + blocks(t.score.durationMs) + tail, c = new Float64Array(n), w = clickWave();
    if (clicks) for (const ms of t.parsed.clicks) { const s = Math.round(((pre / SR) * 1000 + room.clickLatencyMs + ms) * SR / 1000); c.set(w.subarray(0, Math.max(0, n - s)), s); }
    writeFileSync(join(dir, folder, 'TRACK06.WAV'), encodeWav([l12Track(c, room.gainDb[6], { scale: 1, seed: seed * 100 + i * 10 + 6, floorDbfs: room.floorDbfs, hpfHz: room.hpfHz })], SR).buf);
    truth[t.name] = { offsetMs: (pre / SR) * 1000 + room.clickLatencyMs, lagMs: room.midiLagMs - room.clickLatencyMs };
    rows.push({ name: t.name, folder });
    log(`  unit  ${t.name}  ${folder}  ${(t.score.durationMs / 1000).toFixed(1)} s, tracks ${tracks.join(' ')}`);
  }
  writeFileSync(join(dir, 'l12-calibration.json'), JSON.stringify({ dbfsPerVoltRms: calibration(room.gainDb) }, null, 1));
  writeFileSync(join(dir, 'standin-truth.json'), JSON.stringify({ room, truth }, null, 1));
  return rows;
}

/** The sheet as the person hands it back: the L-12 folder column filled in. */
export function fillSheet(sheet, rows, out) {
  const csv = parseCsv(readFileSync(sheet, 'utf8')), col = csv[0].indexOf('L-12 folder');
  for (const r of csv.slice(1)) r[col] = rows.find((x) => x.name === r[0])?.folder ?? '';
  writeFileSync(out, csv.map(csvLine).join('\n') + '\n');
  return out;
}

/** The model: a fresh emulation per take and jack, the score at its own times, no room. Float WAVs, 1.0 is 5 V. */
/**
 * TUNE as the unit's tuning take measured it at note 60, for the model (plan 4.1: a model parameter is set from what
 * a take measured). Without it the model plays 18 cents away and harmonics near the top read differently on the two
 * sides for that reason alone (two of three seeds failed harmonics at notes 96 and 108 before this).
 */
export function measuredTune({ visitDir, unitDir, sheet }) {
  const csv = parseCsv(readFileSync(sheet, 'utf8')), col = csv[0].indexOf('L-12 folder');
  const row = csv.slice(1).find((r) => r[1] === 'V');
  if (!row) return null;
  const cal = JSON.parse(readFileSync(join(unitDir, 'l12-calibration.json'), 'utf8')).dbfsPerVoltRms;
  const { score } = JSON.parse(readFileSync(join(visitDir, `${row[0]}.json`), 'utf8'));
  const a = align(findClicks(parseWav(readFileSync(join(unitDir, row[col], 'TRACK06.WAV'))).channels[0], SR), midiEvents(parseSmf(readFileSync(join(visitDir, `${row[0]}.mid`)))).clicks);
  if (!a.ok) return null;
  const at60 = tuning(toVolts(parseWav(readFileSync(join(unitDir, row[col], 'TRACK02.WAV'))).channels[0], cal[2]), SR, a.offsetMs, score).find((x) => x.note === 60);
  return at60 ? 261.63 * 2 ** (at60.cents / 1200) : null;
}

export async function renderModel(takes, dir, { sabotage = null, tune = null, log = () => {} } = {}) {
  mkdirSync(dir, { recursive: true });
  for (const t of takes.map(readTake)) {
    const { patch, tracks } = takePatch(t.score), knobs = { ...patch.knobs, ...(tune ? { tune } : {}) };
    if (sabotage === 'shape' && knobs.shape !== undefined) knobs.shape += 0.05;
    if (sabotage === 'noise' && knobs.noiselvl) knobs.noiselvl = 0.8;
    if (sabotage === 'cutoff' && knobs.cutoff !== undefined && t.score.block === 'F') knobs.cutoff += 0.05;
    if (sabotage === 'volume' && knobs.volume !== undefined) knobs.volume = 0.6;
    for (const k of kindsOf(tracks)) {
      const r = await instrument();
      r.engine.start(probePatch({ ...patch, knobs }, k));
      const y = playOffline(r, t.parsed.events, t.score.durationMs, { stretchCents: sabotage === 'stretch' ? 1 : 0 });
      writeFileSync(join(dir, `${t.name}-TRACK0${trackOf(k)}.wav`), encodeWav([y], SR, { float: true }).buf);
    }
    log(`  model ${t.name}`);
  }
}

const MODEL_CAL = calibration({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });

/** Every take read against its score on both sides and judged. Returns the report as data. */
export function analyseVisit({ visitDir, unitDir, modelDir, sheet, sabotage = null }) {
  const csv = parseCsv(readFileSync(sheet, 'utf8')), head = csv[0];
  const cal = JSON.parse(readFileSync(join(unitDir, 'l12-calibration.json'), 'utf8')).dbfsPerVoltRms;
  if (sabotage === 'calibration') cal[4] += 2;
  const truth = existsSync(join(unitDir, 'standin-truth.json')) ? JSON.parse(readFileSync(join(unitDir, 'standin-truth.json'), 'utf8')).truth : {};
  const rep = { align: [], tuning: {}, lag: [], harmonics: [], noise: {}, filter: [], loudness: [], abx: [], problems: [] };
  const takes = csv.slice(1).map((r) => {
    const name = r[0], folder = r[head.indexOf('L-12 folder')];
    const { score } = JSON.parse(readFileSync(join(visitDir, `${name}.json`), 'utf8'));
    const clicks = midiEvents(parseSmf(readFileSync(join(visitDir, `${name}.mid`)))).clicks;
    return { name, folder, score, clicks };
  });
  const unitTrack = (t, n) => toVolts(parseWav(readFileSync(join(unitDir, t.folder, `TRACK0${n}.WAV`))).channels[0], cal[n]);
  const modelTrack = (t, n) => toVolts(parseWav(readFileSync(join(modelDir, `${t.name}-TRACK0${n}.wav`))).channels[0], MODEL_CAL[n]);
  const at = {};
  for (const t of takes) {
    if (!t.folder) { rep.problems.push(`${t.name}: no L-12 folder on the take sheet`); continue; }
    const click = parseWav(readFileSync(join(unitDir, t.folder, 'TRACK06.WAV'))).channels[0];
    const a = align(findClicks(click, SR), t.clicks);
    const tr = truth[t.name];
    rep.align.push({ take: t.name, ...a, errMs: a.ok && tr ? a.offsetMs - tr.offsetMs : null });
    if (!a.ok) { rep.problems.push(`${t.name}: not aligned (${a.why ?? `${a.missing} missing, ${a.extra} extra clicks`}), not measured`); continue; }
    at[t.name] = { ...t, off: a.offsetMs };
  }
  const by = (b) => Object.values(at).filter((t) => t.score.block === b);
  const R = by('R');

  // Tuning: anchored at note 60; the limit per note is twice the unit's spread between the two repeat takes.
  const tun = (t, side) => anchoredCents(side === 'unit' ? tuning(unitTrack(t, 2), SR, t.off, t.score) : tuning(modelTrack(t, 2), SR, 0, t.score), 60);
  const r1 = R[0] && tun(R[0], 'unit'), r2 = R[1] && tun(R[1], 'unit');
  for (const t of by('V')) {
    const u = tun(t, 'unit'), m = tun(t, 'model');
    rep.tuning = {
      take: t.name, tuneCents: u.find((x) => x.note === 60).cents,
      rows: u.map((x, i) => {
        const spread = r1 && r2 ? Math.abs(r1[i].anchored - r2[i].anchored) : 0;
        return { note: x.note, unit: x.anchored, model: m[i].anchored, spread, ...judge('cents', x.anchored, m[i].anchored, { spread }) };
      }),
    };
    rep.lag.push(...noteLag(unitTrack(t, 2), SR, t.off, t.score).map((x) => ({ take: t.name, ...x, truth: truth[t.name]?.lagMs })));
  }
  for (const t of R) rep.lag.push(...noteLag(unitTrack(t, 2), SR, t.off, t.score).map((x) => ({ take: t.name, ...x, truth: truth[t.name]?.lagMs })));

  // Harmonics on SINE OUT and PULSE OUT, under -60 dB on both sides counts as agreeing.
  for (const t of by('S')) for (const n of [2, 3]) {
    const u = harmonicRows(unitTrack(t, n), SR, t.off, t.score), m = harmonicRows(modelTrack(t, n), SR, 0, t.score);
    u.forEach((x, i) => {
      const above = x.h.filter((h, j) => h.db >= -60 || m[i].h[j].db >= -60);
      const worst = Math.max(0, ...above.map((h) => Math.abs(h.db - m[i].h[h.k - 1].db)));
      rep.harmonics.push({ take: t.name, track: n, note: x.note, compared: above.length, worst, pass: compareHarmonics(x.h, m[i].h, { floorDb: -60 }) });
    });
  }

  // Noise: third octave bands of NOISE OUT, the limit from the two repeat takes' 10 s of noise.
  const noiseSpan = (s) => { const e = s.events.find((x) => x.marker === 'noise'); return e ? [e.t + 500, s.durationMs - 1000] : [1500, s.durationMs - 1500]; };
  const rn = R.map((t) => bandsOf(unitTrack(t, 4), SR, t.off, ...noiseSpan(t.score)));
  const noiseSpread = rn.length === 2 ? rn[0].map((b, i) => (Number.isNaN(b.db) ? 0 : Math.abs(b.db - rn[1][i].db))) : 0;
  for (const t of by('N')) {
    const u = bandsOf(unitTrack(t, 4), SR, t.off, ...noiseSpan(t.score)), m = bandsOf(modelTrack(t, 4), SR, 0, ...noiseSpan(t.score));
    rep.noise = { take: t.name, spreadMax: Array.isArray(noiseSpread) ? Math.max(...noiseSpread) : 0, levelUnit: u.find((b) => b.nominal === 1000).db, levelModel: m.find((b) => b.nominal === 1000).db, ...compareBands(u, m, { spread: noiseSpread }) };
  }

  // Filter: each mark against the bypass take, both sides de-embedded, compared down to -30 dB.
  const F = by('F'), bypass = F.find((t) => t.score.variant === 'bypass');
  if (bypass) {
    const span = [1500, bypass.score.durationMs - 1500];
    const ub = bandsOf(unitTrack(bypass, 1), SR, bypass.off, ...span), mb = bandsOf(modelTrack(bypass, 1), SR, 0, ...span);
    for (const t of F.filter((x) => x !== bypass)) {
      const ur = responseDb(bandsOf(unitTrack(t, 1), SR, t.off, ...span), ub), mr = responseDb(bandsOf(modelTrack(t, 1), SR, 0, ...span), mb);
      const peak = ur.reduce((p, b) => (b.db > p.db ? b : p), { db: -Infinity });
      rep.filter.push({ take: t.name, peakAt: peak.nominal, peakDb: peak.db, ...compareResponse(ur, mr) });
    }
  } else if (F.length) rep.problems.push('no bypass take, so no filter response');

  // Loudness of each reference patch, and the gain the ABX page applies to the model's file.
  for (const t of by('P')) {
    const end = t.score.durationMs, u = lufsOf(unitTrack(t, 1), SR, t.off, 1000, end), m = lufsOf(modelTrack(t, 1), SR, 0, 1000, end);
    rep.loudness.push({ take: t.name, unit: u, model: m, ...judge('loudnessLu', u, m) });
    const raw = parseWav(readFileSync(join(unitDir, t.folder, 'TRACK01.WAV'))).channels[0], s0 = Math.round(((t.off + 1000) * SR) / 1000);
    const mraw = parseWav(readFileSync(join(modelDir, `${t.name}-TRACK01.wav`))).channels[0];
    rep.abx.push({ take: t.name, gainDb: matchGainDb([raw.subarray(s0, s0 + mraw.length - Math.round(SR))], [mraw.subarray(Math.round(SR))], SR) });
  }
  return rep;
}

export function verdicts(rep) {
  const lags = rep.lag.map((x) => x.ms).sort((a, b) => a - b), med = lags.length ? lags[lags.length >> 1] : NaN;
  const truthLag = rep.lag[0]?.truth;
  return {
    align: rep.align.length > 0 && rep.align.every((a) => a.ok && (a.errMs === null || Math.abs(a.errMs) < 0.5)),
    lag: lags.length > 0 && (truthLag === undefined || Math.abs(med - truthLag) < 1),
    tuning: !!rep.tuning.rows?.length && rep.tuning.rows.every((r) => r.pass),
    harmonics: rep.harmonics.length > 0 && rep.harmonics.every((h) => h.pass),
    noise: rep.noise.pass === true,
    filter: rep.filter.length > 0 && rep.filter.every((f) => f.pass),
    loudness: rep.loudness.length > 0 && rep.loudness.every((l) => l.pass),
    lagMedianMs: med,
  };
}

const f = (v, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? '-' : Number(v).toFixed(d));
export function printReport(rep, v = verdicts(rep)) {
  const say = (k, s) => console.log(`${v[k] ? 'PASS' : 'FAIL'} ${k.padEnd(9)} ${s}`);
  const worstAlign = Math.max(0, ...rep.align.filter((a) => a.ok).map((a) => a.worstMs)), worstErr = Math.max(0, ...rep.align.filter((a) => a.errMs !== null).map((a) => Math.abs(a.errMs)));
  say('align', `${rep.align.filter((a) => a.ok).length} of ${rep.align.length} takes aligned on their clicks, ${rep.align.reduce((s, a) => s + (a.clicks ?? 0), 0)} clicks, worst residual ${f(worstAlign, 3)} ms, offset ${f(worstErr, 3)} ms from the stand-in's truth`);
  say('lag', `MIDI to sound less click latency, median ${f(v.lagMedianMs)} ms over ${rep.lag.length} high notes (truth ${f(rep.lag[0]?.truth)} ms), range ${f(Math.min(...rep.lag.map((x) => x.ms)))} to ${f(Math.max(...rep.lag.map((x) => x.ms)))}`);
  const tr = rep.tuning.rows ?? [];
  say('tuning', `TUNE read ${f(rep.tuning.tuneCents)} cents at note 60; anchored there, unit against model per note (limit max(5, 2 x repeat spread)):`);
  for (const r of tr) console.log(`           note ${String(r.note).padStart(3)}  unit ${f(r.unit).padStart(7)}  model ${f(r.model).padStart(7)}  diff ${f(r.diff).padStart(6)}  spread ${f(r.spread)}  limit ${f(r.limit)}${r.pass ? '' : '  FAIL'}`);
  const hw = rep.harmonics.reduce((w, h) => (h.worst > w.worst ? h : w), { worst: 0 });
  say('harmonics', `${rep.harmonics.filter((h) => h.pass).length} of ${rep.harmonics.length} notes within 1 dB (3 dB under -30), worst ${f(hw.worst)} dB at note ${hw.note} track ${hw.track} (${hw.take ?? '-'}), ${f(rep.harmonics.reduce((s, h) => s + h.compared, 0) / Math.max(1, rep.harmonics.length), 1)} harmonics compared per note`);
  say('noise', `NOISE OUT bands worst ${f(rep.noise.worst)} dB at ${rep.noise.at} Hz (its band's limit ${f(rep.noise.limit)}, max(1, 2 x the repeat takes' spread in that band); the widest spread ${f(rep.noise.spreadMax)} dB), 1 kHz band ${f(rep.noise.levelUnit)} against ${f(rep.noise.levelModel)} dB re 1 V`);
  say('filter', `${rep.filter.filter((x) => x.pass).length} of ${rep.filter.length} marks within 1 dB down to -30 dB:`);
  for (const x of rep.filter) console.log(`           ${x.take}  peak ${x.peakAt} Hz ${f(x.peakDb, 1)} dB, ${x.bands} bands, worst ${f(x.worst)} dB at ${x.at} Hz${x.pass ? '' : '  FAIL'}`);
  say('loudness', rep.loudness.map((l) => `${l.take.split('-').pop()} ${f(l.unit)}/${f(l.model)} LUFS`).join(', ') + ' (unit/model, re 5 V)');
  console.log(`     abx       gain on the model's file to match the unit's: ${rep.abx.map((a) => `${a.take.split('-').pop()} ${f(a.gainDb)} dB`).join(', ')}`);
  for (const p of rep.problems) console.log(`     problem   ${p}`);
}

/** The whole dry run on `scores`: write the visit, the unit records it (or `keepUnit` reuses its folders), the model renders, the analysis reads. */
export async function runDryRun({ scores = visitScores(), out, date = '20261215', sabotage = null, room = ROOM, seed = 7, keepUnit = false, log = () => {} }) {
  const visitDir = join(out, 'visit'), unitDir = join(out, 'l12'), modelDir = join(out, 'model');
  const { takes, sheet, bad } = writeVisit(scores, visitDir, { date });
  if (bad.length) throw new Error(bad.join('\n'));
  const filled = join(unitDir, `take-sheet-${date}-filled.csv`);
  if (!(keepUnit && existsSync(filled))) {
    log(`${takes.length} takes; the unit (stand-in) records them:`);
    fillSheet(sheet, await standInUnit(takes, unitDir, { room, seed, clicks: sabotage !== 'clicks', log }), filled);
  } else log(`${takes.length} takes; the unit's recordings kept from ${unitDir}`);
  log('the model renders them:');
  const tune = measuredTune({ visitDir, unitDir, sheet: filled });
  log(`the model's TUNE from the unit's tuning take: ${tune ? tune.toFixed(2) + ' Hz' : 'not measured, left at 261.63'}`);
  await renderModel(takes, modelDir, { sabotage, tune, log });
  const rep = analyseVisit({ visitDir, unitDir, modelDir, sheet: filled, sabotage });
  rep.modelTune = tune;
  writeFileSync(join(out, 'report.json'), JSON.stringify(rep, null, 1));
  return { rep, v: verdicts(rep) };
}

export const MEASURES = ['align', 'lag', 'tuning', 'harmonics', 'noise', 'filter', 'loudness'];

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a === '--out' ? ['out', all[i + 1]] : a.replace(/^--/, '').split('='))).filter(([k]) => k && k.length));
  if (!args.out || (args.sabotage && !SABOTAGES[args.sabotage])) {
    console.log(`usage: node dryrun.mjs --out <dir> [--date=yyyymmdd] [--seed=7] [--keep-unit] [--sabotage=${Object.keys(SABOTAGES).join('|')}]`);
    process.exit(2);
  }
  const t0 = performance.now();
  if (args.sabotage) console.log(`SABOTAGE: ${SABOTAGES[args.sabotage]}`);
  const { rep, v } = await runDryRun({ out: args.out, date: args.date, sabotage: args.sabotage ?? null, seed: Number(args.seed ?? 7),
    keepUnit: 'keep-unit' in args && args.sabotage !== 'clicks', log: (s) => console.log(s) });
  console.log(`\nREPORT`);
  printReport(rep, v);
  console.log(`\n${((performance.now() - t0) / 1000).toFixed(0)} s, files in ${args.out}`);
  process.exit(MEASURES.every((k) => v[k]) ? 0 : 1);
}
