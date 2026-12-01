// node demo/resources/build-salish-land.mjs <land-10m.json>: the land of the Salish Sea as filled polygons for
// Seaside's map, from world-atlas (Natural Earth 1:10m land, public domain), clipped to the map's window.
// salish.json is coast LINES (with the border in it) and cannot be filled; this is what the lights glow under.
// Get the input: curl -o land-10m.json https://cdn.jsdelivr.net/npm/world-atlas@2/land-10m.json
import { readFileSync, writeFileSync } from 'node:fs';

// wider than any screen shows, so the fill runs off the canvas edges rather than ending in a box
const WIN = { lon: [-135, -112], lat: [42, 54] };
const topo = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;

// topojson arcs are delta encoded and quantized; a negative index is the arc reversed
const arcs = topo.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const ring = (ids) => ids.flatMap((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return k ? a.slice(1) : a; });

// Sutherland-Hodgman against the window, one edge at a time
function clip(pts) {
  const edges = [[(p) => p[0] >= WIN.lon[0], 0, WIN.lon[0]], [(p) => p[0] <= WIN.lon[1], 0, WIN.lon[1]],
    [(p) => p[1] >= WIN.lat[0], 1, WIN.lat[0]], [(p) => p[1] <= WIN.lat[1], 1, WIN.lat[1]]];
  for (const [inside, ax, v] of edges) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      const cut = () => { const t = (v - a[ax]) / (b[ax] - a[ax]); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; };
      if (ia) out.push(a);
      if (ia !== ib) out.push(cut());
    }
    pts = out;
    if (!pts.length) break;
  }
  return pts;
}

const polys = [];
for (const g of topo.objects.land.geometries) {
  const list = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  for (const p of list) {
    const rings = p.map((r) => clip(ring(r))).filter((r) => r.length >= 3);
    if (rings.length) polys.push(rings.map((r) => r.flatMap(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])));
  }
}
const out = { source: 'Natural Earth 1:10m land (public domain), via world-atlas@2 land-10m.json, clipped to the window; built by demo/resources/build-salish-land.mjs', window: WIN, polys };
writeFileSync(new URL('../seaside/land.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${polys.length} polygons, ${polys.reduce((n, p) => n + p.reduce((m, r) => m + r.length / 2, 0), 0)} points`);
