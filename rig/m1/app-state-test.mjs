// node rig/m1/app-state-test.mjs: Rack and Live states from fixture files, no Mac, no app touched.
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rackState, liveState, readRack, readLive } from './app-state.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };

ok(rackState({ running: false, logTail: '[1.2 info] Destroying logger\nEND' }).cleanExit === true, 'a log ending in END is a clean exit');
ok(rackState({ running: false, logTail: '[3.1 warn] SIGBUS\n' }).cleanExit === false, 'a log cut off is not');
ok(rackState({ running: false, logTail: 'x' }).state === 'closed', 'not running is closed');
ok(rackState({ running: true, autosaveAgeS: 10 }).state === 'running', 'a fresh autosave is running');
ok(rackState({ running: true, autosaveAgeS: 200 }).state === 'stale', 'an old autosave while running is stale');
ok(rackState({ running: true, autosaveAgeS: 50, intervalS: 30 }).state === 'running', 'stale follows the interval');
ok(rackState({ running: true }).state === 'running', 'no autosave yet is not stale');
ok(liveState({ running: false, crashFiles: ['Preferences.cfg', 'CrashRecoveryInfo.cfg'] }).willAsk === true, 'crash files mean Live will ask');
ok(liveState({ running: false, crashFiles: ['Preferences.cfg'] }).willAsk === false, 'no crash files, no question');
ok(liveState({ running: true, crashFiles: ['CrashDetection.cfg'] }).state === 'running', 'running Live keeps its detection file');

// the readers, on a fixture folder laid out as the Mac's
const root = mkdtempSync(join(tmpdir(), 'app-state-'));
try {
  const rack = join(root, 'Rack2'); mkdirSync(join(rack, 'autosave'), { recursive: true });
  writeFileSync(join(rack, 'settings.json'), JSON.stringify({ autosaveInterval: 15, token: 'never-read-out' }));
  writeFileSync(join(rack, 'log.txt'), '[0.1 info] VCV Rack Free 2.6.6\n[9.9 info] Destroying logger\nEND');
  const patch = join(rack, 'autosave', 'patch.json'); writeFileSync(patch, '{}');
  const old = (Date.now() - 120_000) / 1000; utimesSync(patch, old, old);
  const r = readRack({ running: true, dir: rack });
  ok(r.state === 'stale' && r.autosaveAgeS >= 119, 'readRack: a two minute old autosave while running is stale');
  ok(!JSON.stringify(r).includes('never-read-out'), 'readRack never carries settings.json on');
  ok(readRack({ running: false, dir: rack }).cleanExit === true, 'readRack: the fixture log ended cleanly');
  const live = join(root, 'Ableton'); mkdirSync(join(live, 'Live 11.3.43'), { recursive: true });
  writeFileSync(join(live, 'Live 11.3.43', 'CrashRecoveryInfo.cfg'), '');
  ok(readLive({ running: false, dir: live }).willAsk === true, 'readLive finds the crash file in a Live folder');
  ok(readLive({ running: false, dir: join(root, 'none') }).willAsk === false, 'readLive with no Live is quiet');
} finally { rmSync(root, { recursive: true, force: true }); }

console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
