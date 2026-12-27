// Builds site/data/base.json: prefecture polygons from MLIT administrative
// boundaries (N03, 2025) plus the neighbouring coastline from Natural Earth.
import fs from 'node:fs';
import { simplify, encode } from './lib/geo.mjs';

const root = new URL('../', import.meta.url);
const read = p => JSON.parse(fs.readFileSync(new URL('node_modules/' + p, root)));
const area = r => { let s = 0; for (let i = 1; i < r.length; i++) s += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; return Math.abs(s / 2) * 111.2 ** 2 * Math.cos(r[0][1] * Math.PI / 180); };

const prefs = read('japan-choropleth/data/geojson/prefectures.geojson').features.map(f => {
  const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const rings = polys.flat().filter(r => area(r) > 0.15).map(r => simplify(r, 0.08)).filter(r => r.length > 3);
  return { ja: f.properties.name, r: rings.map(encode) };
});

// Neighbouring land, for context only.
const topo = read('world-atlas/countries-10m.json');
const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;
const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]); });
const ring = ids => ids.flatMap((i, n) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return n ? a.slice(1) : a; });
const B = [110, 15, 165, 60];
const clip = r => {
  for (const [ax, v, s] of [[0, B[0], 1], [0, B[2], -1], [1, B[1], 1], [1, B[3], -1]]) {
    const o = [], inside = p => (p[ax] - v) * s >= 0;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i || r.length) - 1], b = r[i];
      if (inside(a) !== inside(b)) { const t = (v - a[ax]) / (b[ax] - a[ax]); o.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      if (inside(b)) o.push(b);
    }
    r = o; if (!r.length) break;
  }
  return r;
};
const world = [];
for (const g of topo.objects.countries.geometries) {
  if (g.properties.name === 'Japan' || !g.arcs) continue;
  for (const poly of g.type === 'Polygon' ? [g.arcs] : g.arcs) {
    const r = clip(ring(poly[0]));
    if (r.length > 3 && area(r) > 20) world.push(encode(simplify([...r, r[0]], 0.8)));
  }
}
const out = JSON.stringify({ prefs, world });
fs.writeFileSync(new URL('site/data/base.json', root), out);
console.log(prefs.length, 'prefectures,', prefs.reduce((n, p) => n + p.r.length, 0), 'rings,', world.length, 'neighbour rings,', (out.length / 1024 | 0) + ' KB');
