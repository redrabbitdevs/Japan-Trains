// Picks one English name per N02 station group from the Overture extract.
// Usage: node scripts/match-station-names.mjs .cache/overture.json
import fs from 'node:fs'; import { km } from './lib/geo.mjs';
const root = new URL('../', import.meta.url), N02 = process.env.N02_DIR || new URL('.cache/n02/UTF-8/', root).pathname;
const rows = JSON.parse(fs.readFileSync(process.argv[2])), extra = JSON.parse(fs.readFileSync(new URL('data-src/station-names-extra.json', root)));
const strip = s => (s || '').normalize('NFKC').replace(/[(（].*?[)）]/g, '').replace(/ヶ|ｹ|ケ|が|ガ/g, 'ケ').replace(/(停留場|停留所|電停|駅)$/, '').replace(/[\s・]/g, '');
const clean = s => s.replace(/\s*\(.*?\)\s*/g, ' ').replace(/,? ?\b(railway |train |subway |metro |tram )?(station|sta\.?|stop|stn\.?)$/i, '').replace(/^JR /, '').replace(/[-‐–]?eki$/i, '').replace(/ō|ô/g, 'o').replace(/Ō|Ô/g, 'O').replace(/ū|û/g, 'u').replace(/Ū/g, 'U').replace(/\s+/g, ' ').trim();
const by = new Map; for (const [c, ja, n, x, y] of rows) { const en = n.en || n['ja-Latn'] || n.ja_rm; for (const k of new Set([strip(ja), strip(n.ja)])) if (k) (by.get(k) || by.set(k, []).get(k)).push({ c, en, x, y }); }
const G = new Map; for (const f of JSON.parse(fs.readFileSync(`${N02}/N02-25_Station.geojson`)).features) { const p = f.properties, g = f.geometry.coordinates; if (!G.has(p.N02_005g)) G.set(p.N02_005g, [p.N02_005, g[g.length >> 1]]); }
const W = { railway_station: 3, subway_station: 3, railway_halt: 3, tram_stop: 2, stop_position: 1, platform: .5 }, en = {}, miss = [];
for (const [k, [ja, c]] of G) {
  const v = new Map; for (const r of by.get(strip(ja)) || []) if (r.en && /^[\x20-\x7eÀ-ſ’]+$/.test(r.en) && km([r.x, r.y], c) < 1.2) { const n = clean(r.en); if (/[a-z]/i.test(n)) v.set(n, (v.get(n) || 0) + W[r.c]); }
  const n = [...v].sort((a, b) => b[1] - a[1])[0]?.[0] || extra[ja]; if (n) en[k] = n; else miss.push(`${k} ${ja} ${c}`);
}
const opened = {}; for (const o of JSON.parse(fs.readFileSync(new URL('data-src/corrections.json', root))).opened) { const r = by.get(strip(o.st))?.find(r => W[r.c] >= 1); if (r) opened[o.st] = [r.x, r.y]; }
fs.writeFileSync(new URL('data-src/station-names.json', root), JSON.stringify({ source: 'Overture Maps 2026-12-16.0, derived from OpenStreetMap (ODbL)', opened, en }, null, 0).replace(/","/g, '",\n"'));
console.log(Object.keys(en).length, 'named,', miss.length, 'missing', opened); if (process.argv[3]) fs.writeFileSync(process.argv[3], miss.join('\n'));
