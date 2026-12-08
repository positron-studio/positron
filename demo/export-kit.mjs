// demo/export-kit.mjs: the kit for a site that is not positron. Copies the named modules, every module they
// import, shell.css and its fonts into one folder, verbatim, so another site imports them from its own origin
// (positron.studio sends no CORS headers, and a live import would break on every deploy here).
//   node demo/export-kit.mjs ~/personal/voltergeist/site-src/kit bar choice field slider
// Re-run it to update; kit.json says which commit the copy came from.

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const HERE = join(dirname(fileURLToPath(import.meta.url)), 'shell');
const FONTS = ['jetbrains-mono-latin-400-normal.woff2', 'jetbrains-mono-latin-600-normal.woff2',
  'geist-latin-400-normal.woff2', 'geist-latin-600-normal.woff2', 'LICENSE-geist', 'LICENSE-jetbrains-mono'];

const [out, ...names] = process.argv.slice(2);
if (!out || !names.length) {
  console.error('usage: node demo/export-kit.mjs <dir> <module> [module...]   (bar, choice, field, slider, ...)');
  process.exit(2);
}

// Static and dynamic imports of a sibling, followed to the end. Only './x.mjs' is followed: the kit has no others.
const files = new Set();
function walk(f) {
  if (files.has(f)) return;
  if (!existsSync(join(HERE, f))) throw new Error(`export-kit: no demo/shell/${f}`);
  files.add(f);
  const src = readFileSync(join(HERE, f), 'utf8');
  for (const m of src.matchAll(/(?:^\s*(?:import|export)[^;]*?from\s*|import\(\s*)['"]\.\/([^'"]+)['"]/gm)) walk(m[1]);
}
for (const n of names) walk(n.endsWith('.mjs') ? n : `${n}.mjs`);

const dir = resolve(out);
rmSync(dir, { recursive: true, force: true });
mkdirSync(join(dir, 'vendor'), { recursive: true });
for (const f of files) copyFileSync(join(HERE, f), join(dir, f));
// The one change: the fonts are found beside the stylesheet, wherever it is served from.
const css = readFileSync(join(HERE, 'shell.css'), 'utf8').replaceAll("url('/shell/vendor/", "url('vendor/");
if (/url\(['"]?\//.test(css)) throw new Error('export-kit: shell.css has an absolute url() this script does not rewrite');
writeFileSync(join(dir, 'shell.css'), css);
for (const f of FONTS) copyFileSync(join(HERE, 'vendor', f), join(dir, 'vendor', f));

const commit = execSync('git rev-parse --short HEAD', { cwd: HERE }).toString().trim();
const dirty = execSync('git status --porcelain -- .', { cwd: HERE }).toString().trim() ? ' (with uncommitted changes)' : '';
writeFileSync(join(dir, 'kit.json'), `${JSON.stringify({
  from: 'https://github.com/positron-studio/positron/tree/main/demo/shell', commit: commit + dirty,
  asked: names, modules: [...files].sort(), css: 'shell.css', fonts: FONTS.map((f) => `vendor/${f}`),
}, null, 1)}\n`);
console.log(`${files.size} modules, shell.css and ${FONTS.length} font files to ${dir} (positron ${commit}${dirty})`);
