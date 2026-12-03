// What state Rack and Live are in, read from their own files without touching either app. A process existing is not
// the same as an app that plays: Rack waiting on a dialog still has its process, so the agent reported rack: true
// while a page heard nothing (plans/plan-m1-rig.md section 1).
// Rack: closed, running, or stale (running, but its autosave, written every 15 s from its interface loop, has gone much
// longer than that: a modal dialog, or a window macOS stopped drawing). cleanExit says whether log.txt ends in END,
// which a clean exit writes last; without it the next start stops at Rack's crash dialog (READ in Rack's source).
// Live: closed or running, and willAsk when its crash files are there, which stop the next start at a recovery dialog
// (RECORDED 2026-10-22). Nothing here clicks, moves a file or starts anything.

import { readFileSync, statSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const HOME = homedir();
export const RACK_DIR = join(HOME, 'Library', 'Application Support', 'Rack2');
export const LIVE_PREFS = join(HOME, 'Library', 'Preferences', 'Ableton');
/** An autosave this much older than its interval reads as stale: two missed saves and some slack. */
export const STALE_FACTOR = 3;

/** Rack's state from plain facts, so it can be tested without a Mac. */
export function rackState({ running, logTail = '', autosaveAgeS = null, intervalS = 15 }) {
  const cleanExit = logTail.trimEnd().endsWith('END') || logTail.endsWith('Destroying logger\n');
  if (!running) return { state: 'closed', cleanExit };
  if (autosaveAgeS != null && autosaveAgeS > intervalS * STALE_FACTOR) return { state: 'stale', autosaveAgeS: Math.round(autosaveAgeS) };
  return { state: 'running', ...(autosaveAgeS != null ? { autosaveAgeS: Math.round(autosaveAgeS) } : {}) };
}

/** Live's state from plain facts. */
export function liveState({ running, crashFiles = [] }) {
  const willAsk = crashFiles.some((f) => /^Crash(Detection|RecoveryInfo)\.cfg$/.test(f));
  return running ? { state: 'running' } : { state: 'closed', willAsk };
}

const tail = (file, n = 64) => {
  try { const b = readFileSync(file); return b.subarray(Math.max(0, b.length - n)).toString('utf8'); } catch { return ''; }
};
const ageS = (file, now) => { try { return (now - statSync(file).mtimeMs) / 1000; } catch { return null; } };

/** Read Rack's files: the tail of log.txt, the autosave's age and the interval from settings.json (never sent on). */
export function readRack({ running, now = Date.now(), dir = RACK_DIR }) {
  let intervalS = 15;
  try { intervalS = Number(JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')).autosaveInterval) || 15; } catch { /* default */ }
  return rackState({ running, logTail: tail(join(dir, 'log.txt')), autosaveAgeS: ageS(join(dir, 'autosave', 'patch.json'), now), intervalS });
}

/** Read Live's crash files from every Live preferences folder. */
export function readLive({ running, dir = LIVE_PREFS }) {
  let crashFiles = [];
  try {
    for (const v of readdirSync(dir)) if (v.startsWith('Live ')) {
      try { crashFiles = crashFiles.concat(readdirSync(join(dir, v))); } catch { /* not a folder */ }
    }
  } catch { /* no Live here */ }
  return liveState({ running, crashFiles });
}
