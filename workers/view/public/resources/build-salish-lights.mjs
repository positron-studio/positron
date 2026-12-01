// node demo/resources/build-salish-lights.mjs <overpass.json>: Seaside's lighthouses, from an OpenStreetMap Overpass
// answer for man_made=lighthouse and seamark:type=light_major in 47.0..49.6 N, 125.5..122.0 W (ODbL).
// Only named light stations ("... Lighthouse", "... Light") with a charted pattern; harbour and channel markers are left out.
// s is seconds lit, dark, lit, dark..., from seamark:light sequence, or from character and period.
import { readFileSync, writeFileSync } from 'node:fs';

const j = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const all = [...new Map(j.elements.map((e) => [e.id, e])).values()];
const T = (e, k) => e.tags['seamark:light:' + k] ?? e.tags['seamark:light:1:' + k];
const out = [];
for (const e of all) {
  const name = e.tags.name || e.tags['seamark:name'] || '';
  if (!/(Lighthouse|\bLight)$/.test(name) || /Bridge|Sector|Junction/.test(name)) continue;
  const ch = (T(e, 'character') || '').trim(), per = parseFloat(T(e, 'period')) || 0, seq = T(e, 'sequence');
  let s = null;
  if (seq && /^[\d.()+, ]+$/.test(seq)) {
    const t = seq.split(/[+,]/).map((x) => x.trim()).filter(Boolean);
    s = t.map((x) => parseFloat(x.replace(/[()]/g, '')));
    if (t[0].startsWith('(')) s.push(s.shift());
    if (s.length % 2) s.push(Math.max(0.5, (per || 4) - s.reduce((a, b) => a + b, 0)));
  } else if (/^L?Fl/.test(ch)) { const p = per || 4, on = ch.startsWith('LFl') ? 2 : Math.min(0.5, p * 0.25); s = [on, p - on]; }
  else if (/^Q/.test(ch)) s = [0.3, 0.7];
  else if (/^Iso/.test(ch)) { const p = per || 2; s = [p / 2, p / 2]; }
  else if (/^Oc/.test(ch)) { const p = per || 4; s = [p - 1, 1]; }
  else if (ch === 'F') s = [1, 0];
  if (!s || s.some((x) => !(x >= 0))) continue;
  out.push({ n: name, la: +e.lat.toFixed(4), lo: +e.lon.toFixed(4), c: (T(e, 'colour') || 'white').split(';')[0], s: s.map((x) => +x.toFixed(2)) });
}
out.sort((a, b) => b.la - a.la);
const doc = { source: 'OpenStreetMap contributors, ODbL; named light stations with a charted pattern, built by demo/resources/build-salish-lights.mjs', lights: out };
for (const dir of ['seaside', 'present/hydro']) writeFileSync(new URL(`../${dir}/lights.json`, import.meta.url), JSON.stringify(doc) + '\n');
console.log(out.length, 'lights:', out.map((l) => `${l.n} (${l.c}, ${l.s.join('/')})`).join(', '));
