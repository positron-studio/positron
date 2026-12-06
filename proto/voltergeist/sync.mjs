// Copies voltergeist's browser pages and the browser-safe library they import from ~/personal/voltergeist into this
// folder, so positron.studio serves them at /voltergeist/web/ (workers/view/build.mjs voltergeistFiles). Run after
// changing those files there: node proto/voltergeist/sync.mjs [path to the voltergeist checkout]
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const SRC = process.argv[2] || join(process.env.HOME, 'personal/voltergeist'), HERE = dirname(fileURLToPath(import.meta.url));
const FILES = ['web/serial.html', 'web/serial.mjs', 'web/common.mjs', 'web/receive.html', 'web/send.html',
  ...['batcher', 'clock', 'frame', 'map', 'midi-encode', 'receiver', 'signals', 'stream', 'limit', 'stats', 'playout'].map((m) => `src/${m}.mjs`)];
for (const f of FILES) { mkdirSync(dirname(join(HERE, f)), { recursive: true }); cpSync(join(SRC, f), join(HERE, f)); }
const rev = execSync('git rev-parse --short HEAD', { cwd: SRC }).toString().trim();
writeFileSync(join(HERE, 'FROM'), `voltergeist ${rev}, copied ${new Date().toISOString().slice(0, 10)}\n`);
console.log(`copied ${FILES.length} files from voltergeist ${rev}`);
