// node rig/bullfrog/vendor-voltergeist.mjs [--from ~/personal/voltergeist] [--ref HEAD]
// Copies voltergeist's browser receiver and sender (web/listener.mjs, web/sender.mjs and everything they import) from a voltergeist git checkout at
// a commit into demo/devices/bullfrog/net/voltergeist/, byte for byte, keeping src/ and web/ so its own relative imports
// hold, and the VCV RX module's panel art (plugins/vcv/res/VoltergeistRX.svg), which the page draws the module on.
// `git archive` of the ref, so uncommitted work in that checkout never ships. VOLTERGEIST.json records the commit
// and carries the MIT licence text (a .json, because the site build ships a concept folder's .json and .mjs only).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, relative } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const from = arg('from', join(homedir(), 'personal/voltergeist')), ref = arg('ref', 'HEAD');
const ENTRY = 'web/listener.mjs', ENTRIES = [ENTRY, 'web/sender.mjs'], ART = ['plugins/vcv/res/VoltergeistRX.svg'];
const out = new URL('../../demo/devices/bullfrog/net/voltergeist/', import.meta.url).pathname;

const git = (...a) => execFileSync('git', ['-C', from, ...a]).toString().trim();
const commit = git('rev-parse', `${ref}^{commit}`), date = git('show', '-s', '--format=%cI', commit);
const dir = mkdtempSync(join(tmpdir(), 'voltergeist-vendor-'));
try {
  execFileSync('tar', ['xf', '-', '-C', dir], { input: execFileSync('git', ['-C', from, 'archive', commit, 'src', 'web', 'LICENSE', 'package.json', ...ART]) });
  const seen = new Set(), walk = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    for (const m of readFileSync(f, 'utf8').matchAll(/from\s+'(\.[^']+)'/g)) walk(join(dirname(f), m[1]));
  };
  for (const e of ENTRIES) walk(join(dir, e));
  rmSync(out, { recursive: true, force: true });
  const files = [...[...seen].map((f) => relative(dir, f)).sort(), ...ART];
  for (const f of files) { mkdirSync(dirname(join(out, f)), { recursive: true }); copyFileSync(join(dir, f), join(out, f)); }
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  writeFileSync(join(out, 'VOLTERGEIST.json'), `${JSON.stringify({
    name: 'voltergeist', version: pkg.version, commit, date, entry: ENTRY, files,
    source: 'https://github.com/positron-studio/voltergeist', copied: 'verbatim, by rig/bullfrog/vendor-voltergeist.mjs',
    license: readFileSync(join(dir, 'LICENSE'), 'utf8'),
  }, null, 2)}\n`);
  console.log(`demo/devices/bullfrog/net/voltergeist: voltergeist ${pkg.version} at ${commit.slice(0, 12)} (${date}), ${files.length} modules: ${files.join(' ')}`);
} finally { rmSync(dir, { recursive: true, force: true }); }
