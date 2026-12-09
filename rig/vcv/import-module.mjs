// node rig/vcv/import-module.mjs --repo ~/personal/voltergeist --commit <sha> --cpp plugins/vcv/src/VoltergeistRX.cpp
//   --panel demo/devices/bullfrog/net/voltergeist/plugins/vcv/res/VoltergeistRX.svg --prefix rx --out <file.mjs>
// A VCV Rack module as a description in positron's shape (ids, kinds, positions in mm), read from its C++: the config*
// calls give each part its label and range, the create*Centered(mm2px(Vec(x, y))) calls its place. One loop shape is
// expanded, `for (int i = 0; i < N; i++) { float a = ..., b = ...; create...(mm2px(Vec(a, b)), module, X::ID + k * i) }`,
// with N from a constant in the plugin's headers and the C expressions evaluated per i; anything else is refused.
// The reverse direction (a positron description to a VCV panel) aims at the same shape.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { homedir } from 'node:os';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const REPO = resolve(new URL('../..', import.meta.url).pathname);
const repo = arg('repo', `${homedir()}/personal/voltergeist`), cpp = arg('cpp'), panelPath = arg('panel'), prefix = arg('prefix', ''), out = arg('out');
const commit = arg('commit') ?? JSON.parse(readFileSync(resolve(dirname(panelPath), '../../../VOLTERGEIST.json'), 'utf8')).commit;
if (!cpp || !panelPath || !out) { console.error('usage: see the head of rig/vcv/import-module.mjs'); process.exit(2); }

const show = (f) => execFileSync('git', ['-C', repo, 'show', `${commit}:${f}`]).toString();
const src = show(cpp);
// Constants the loops count to, from the plugin's headers (`kOut = 8,` or `constexpr int kOut = 8;`).
const consts = {};
for (const f of execFileSync('git', ['-C', repo, 'ls-tree', '-r', '--name-only', commit, dirname(dirname(cpp))]).toString().split('\n').filter((f) => /\.(h|hpp)$/.test(f))) {
  for (const m of show(f).matchAll(/\b(k[A-Z]\w*)\s*=\s*(\d+)/g)) consts[m[1]] = Number(m[2]);
}
const constOf = (expr) => { const k = expr.split('::').pop().trim(); if (/^\d+$/.test(k)) return Number(k); if (!(k in consts)) throw new Error(`no constant ${expr}`); return consts[k]; };

// The panel: its size in SVG units, and the module's in mm (VCV: 1 HP is 5.08 mm, the height 128.5 mm, 75 px per inch).
const svg = readFileSync(panelPath, 'utf8');
const [, uw, uh] = /<svg[^>]*\bwidth="([\d.]+)"[^>]*\bheight="([\d.]+)"/.exec(svg);
const MM_PER_PX = 25.4 / 75, hp = Math.round((Number(uw) * MM_PER_PX) / 5.08);

// Labels and ranges from the config* calls, keyed by enum id (an id + i inside a loop keeps its expression).
const name = (id) => id.replace(/_(OUTPUT|INPUT|PARAM|LIGHT)$/, '').toLowerCase().replace(/_/g, '');
const cfg = {};
const str = (s) => s.replace(/^string::f\(/, '').match(/"([^"]*)"/)?.[1] ?? '';
for (const m of src.matchAll(/configParam\((\w+),\s*([-\d.]+)f?,\s*([-\d.]+)f?,\s*([-\d.]+)f?,\s*"([^"]*)"(?:,\s*"\s*([^"]*)")?/g)) cfg[m[1]] = { label: m[5], spec: { min: +m[2], max: +m[3], init: +m[4], unit: m[6] || undefined } };
for (const m of src.matchAll(/configButton\((\w+),\s*"([^"]*)"/g)) cfg[m[1]] = { label: m[2] };
for (const m of src.matchAll(/config(?:Output|Input|Light)\((\w+)(?:\s*\+\s*\w+)?,\s*((?:string::f\()?"[^"]*")/g)) cfg[m[1]] ??= { label: str(m[2]) };

// The placements. One centred call is `kind<Widget...>(mm2px(Vec(x, y)), module, Module::ID [+ k * i])`.
const CALL = /create(Param|Output|Input|Light)Centered<([\w<>]+)>\(mm2px\(Vec\(([^,]+),\s*([^)]+)\)\),\s*module,\s*\w+::(\w+)((?:\s*\+\s*[^)]+)?)\)/g;
const parts = [];
function place(m, scope = {}) {
  const [, what, widget, xs, ys, id] = m;
  const ev = (e) => Function(...Object.keys(scope), `return (${e.replace(/(\d)f\b/g, '$1')});`)(...Object.values(scope));
  const at = { x: +ev(xs).toFixed(3), y: +ev(ys).toFixed(3) };
  const c = cfg[id] ?? {};
  // A light per CV pair (GreenRed takes two ids) belongs to the jack beside it: CV_LIGHT + 2 * i is CV i's.
  const idx = 'i' in scope ? scope.i : null, base = `${prefix}${name(id)}${idx !== null ? idx + 1 : ''}`;
  if (what === 'Param') {
    const button = /Button|Switch/.test(widget);
    parts.push({ id: base, is: button ? 'button' : 'knob', label: c.label, ...(c.spec && !button ? { spec: c.spec } : {}), at, widget });
  } else if (what === 'Light') {
    const jack = parts.find((p) => p.is === 'jack' && p.id === base);
    parts.push({ id: jack ? `${base}led` : base, is: 'led', ...(jack ? { of: jack.id } : { label: c.label }), at, widget });
  } else {
    const label = idx !== null && c.label?.includes('%d') ? c.label.replace('%d', String(idx + 1)) : c.label;
    // VCV has one cable kind; the label says what rides it, so the kind is read from the words.
    const kind = /gate|trigger/i.test(label ?? '') ? 'gate' : 'cv', poly = /polyphonic/i.test(label ?? '');
    parts.push({ id: base, is: 'jack', dir: what === 'Output' ? 'out' : 'in', kind, ...(poly ? { poly } : {}), label, at, widget });
  }
}

// Walk the ModuleWidget's constructor in order, expanding the one loop shape.
const body = /struct \w+Widget[\s\S]*?\w+Widget\(\w+\* module\) \{([\s\S]*?)\n  \}\n/.exec(src)?.[1];
if (!body) throw new Error('no ModuleWidget constructor found');
const arrays = {};
for (const m of body.matchAll(/static const float (\w+)\[\d+\]\s*=\s*\{([^}]*)\};/g)) arrays[m[1]] = m[2].split(',').map(Number);
const display = /createWidget<(\w+Display)>\(mm2px\(Vec\(([\d.]+),\s*([\d.]+)\)\)\);[\s\S]*?box\.size = mm2px\(Vec\(([\d.]+),\s*([\d.]+)\)\)/.exec(body);
if (display) parts.push({ id: `${prefix}display`, is: 'display', at: { x: +display[2], y: +display[3] }, size: { w: +display[4], h: +display[5] }, widget: display[1], says: 'top left corner, not centred' });
const LOOP = /for \(int i = 0; i < ([\w:]+); i\+\+\) \{([\s\S]*?)\n    \}/g;
let rest = body, loops = 0;
for (const l of body.matchAll(LOOP)) {
  const decl = /float ([^;]+);/.exec(l[2]);
  if (!/create\w+Centered/.test(l[2])) continue;
  loops++;
  for (let i = 0; i < constOf(l[1]); i++) {
    const scope = { i, ...arrays };
    for (const d of decl ? decl[1].split(/,(?![^(]*\))/) : []) { const [k, e] = d.split('='); scope[k.trim()] = Function(...Object.keys(scope), `return (${e.replace(/(\d)f\b/g, '$1')});`)(...Object.values(scope)); }
    for (const m of l[2].matchAll(CALL)) place(m, scope);
  }
  rest = rest.replace(l[0], '');
}
for (const m of rest.matchAll(CALL)) place(m);
if (/for \(/.test(rest.replace(/for \(int i = 0; i < [\w:]+; i\+\+\) routeSeen\[i\] = -1;/, ''))) throw new Error('a loop this importer cannot expand');

const slug = /plugins\/vcv\/src\/(\w+)\.cpp$/.exec(cpp)?.[1] ?? cpp;
const MODULE = {
  id: prefix || slug.toLowerCase(), maker: 'voltergeist', model: slug.replace(/^Voltergeist/, ''), slug, hp,
  mm: { w: +(Number(uw) * MM_PER_PX).toFixed(2), h: +(Number(uh) * MM_PER_PX).toFixed(2) },
  panel: { file: relative(dirname(resolve(out)), resolve(panelPath)), units: { w: Number(uw), h: Number(uh) } },
  // `at` is mm from the panel's top left, the centre of the part unless it says otherwise.
  source: { repo: 'https://github.com/positron-studio/voltergeist', commit, cpp, loops },
  parts,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `// ${relative(REPO, resolve(out))}: generated by rig/vcv/import-module.mjs from voltergeist ${commit.slice(0, 12)} ${cpp}. Do not edit.\n`
  + `export const MODULE = ${JSON.stringify(MODULE, null, 1)};\n`);
console.log(`${relative(REPO, resolve(out))}: ${slug}, ${hp} HP, ${parts.length} parts (${loops} loop expanded): ${parts.map((p) => p.id).join(' ')}`);
