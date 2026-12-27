// Builds site/data/network.json and site/data/geo.json from the MLIT railway
// dataset (N02), the English register and the dated corrections in data-src/.
import fs from 'node:fs';
import { simplify, encode, pathKm, km } from './lib/geo.mjs';

const root = new URL('../', import.meta.url), at = p => new URL(p, root);
const N02 = process.env.N02_DIR || at('.cache/n02/UTF-8/').pathname;
const json = p => JSON.parse(fs.readFileSync(p));
const sec = json(`${N02}/N02-25_RailroadSection.geojson`).features, sta = json(`${N02}/N02-25_Station.geojson`).features;
const fix = json(at('data-src/corrections.json'));
const warn = [];

// ---- register -------------------------------------------------------------
const OPS = new Map; let cur;
for (const raw of fs.readFileSync(at('data-src/lines-en.txt'), 'utf8').split('\n')) {
  if (!raw.trim() || raw.startsWith('#')) continue;
  if (raw.includes('|')) { const [ja, n, u] = raw.split('|'); OPS.set(ja, cur = { ja, n, u, lines: new Map }); }
  else for (const p of raw.split(';')) { const [ja, en] = p.split('='); cur.lines.set(ja.trim(), en.trim()); }
}
const slug = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const alias = new Map; for (const [op, from, to] of fix.merge) for (const f of from) alias.set(op + f, to);
const closed = new Set(fix.closedLines.map(c => c.op + c.line));
const key = p => {
  let op = p.N02_004, ln = p.N02_003;
  if (op === '三国芦原線') [op, ln] = [ln, op]; // swapped columns in the 2025 file
  return [op, alias.get(op + ln) || ln];
};
const L = new Map, id = c => c[0].toFixed(5) + ',' + c[1].toFixed(5);
const line = p => { const [op, ln] = key(p), k = op + '\t' + ln; if (closed.has(op + ln)) return null; if (!L.has(k)) L.set(k, { op, ln, code: p.N02_001, kind: p.N02_002, v: new Map, st: new Map, mid: new Map, geo: [], len: 0 }); return L.get(k); };
const link = (l, a, b) => { const x = id(a), y = id(b); if (x === y) return; const d = km(a, b); for (const [p, q, c] of [[x, y, a], [y, x, b]]) { if (!l.v.has(p)) l.v.set(p, { c, e: new Map }); l.v.get(p).e.set(q, d); } };
for (const f of sec) { const l = line(f.properties); if (!l) continue; const g = f.geometry.coordinates; l.geo.push(g); for (let i = 1; i < g.length; i++) link(l, g[i - 1], g[i]); }

// ---- stations -------------------------------------------------------------
const gone = new Set(fix.closedStations.flatMap(c => c.st.map(s => c.op + s))), ren = new Map(fix.renamed.map(r => [r.op + r.from, r]));
const G = new Map; // group code -> station
// MLIT gives far-apart platforms of one station (Tokyo's Keiyo Line, say) their own group.
const twin = new Map; { const seen = new Map; for (const f of sta) { const p = f.properties, k = p.N02_005g, n = p.N02_004 + p.N02_005, c = f.geometry.coordinates[0]; if (!seen.has(n)) seen.set(n, new Map); const m = seen.get(n); if (!m.has(k)) { const t = [...m].find(([, q]) => km(q, c) < .6); if (t) twin.set(k, twin.get(t[0]) || t[0]); m.set(k, c); } } }
const forced = new Map;
for (const f of sta) {
  const l = line(f.properties), op = f.properties.N02_004; let ja = f.properties.N02_005; if (!l || gone.has(op + ja)) continue;
  const g = f.geometry.coordinates, k = twin.get(f.properties.N02_005g) || f.properties.N02_005g, mid = g[g.length >> 1];
  const r = ren.get(op + ja); if (r) { ja = r.to; forced.set(k, r.en); }
  if (!G.has(k)) G.set(k, { k, ja, pts: [] }); G.get(k).pts.push(mid);
  g.forEach((c, i) => { if (!l.v.has(id(c))) return; l.st.set(id(c), k); const m = g.length >> 1; l.mid.set(id(c), i <= m ? g.slice(i, m + 1) : g.slice(m, i + 1).reverse()); });
}
const nearestVertex = (l, c) => { let b = 1e9, r; for (const [k, v] of l.v) { const d = km(v.c, c); if (d < b) { b = d; r = k; } } return [r, b]; };
const names = json(at('data-src/station-names.json'));
for (const o of fix.opened) {
  const l = L.get(o.op + '\t' + o.line), c = names.opened?.[o.st]; if (!c) { warn.push('no position for new station ' + o.st); continue; }
  const [v, d] = nearestVertex(l, c), k = 'new-' + o.st; if (d > .3) warn.push(`${o.st} is ${d.toFixed(2)} km from its line`);
  G.set(k, { k, ja: o.st, pts: [l.v.get(v).c] }); forced.set(k, o.en); l.st.set(v, k);
}

// Neighbouring stations: walk the track from each station until the next one.
const heapPop = h => { let m = 0; for (let i = 1; i < h.length; i++) if (h[i][0] < h[m][0]) m = i; const x = h[m]; h[m] = h[h.length - 1]; h.pop(); return x; };
function adjacency(l) {
  const adj = new Map, own = new Map; for (const [v, k] of l.st) (own.get(k) || own.set(k, []).get(k)).push(v);
  for (const [k, vs] of own) {
    const D = new Map(vs.map(v => [v, 0])), P = new Map, h = vs.map(v => [0, v]), out = new Map;
    while (h.length) {
      const [d, v] = heapPop(h); if (d > D.get(v)) continue; const s = l.st.get(v);
      if (s && s !== k) { if (!out.has(s)) { const path = [v]; while (P.has(path.at(-1))) path.push(P.get(path.at(-1))); const t = path.reverse().map(x => l.v.get(x).c), full = [...[...(l.mid.get(path[0]) || t.slice(0, 1))].reverse(), ...t.slice(1), ...(l.mid.get(v) || []).slice(1)]; out.set(s, { km: pathKm(full), path: full }); } continue; }
      for (const [w, e] of l.v.get(v).e) if (d + e < (D.get(w) ?? 1e9)) { D.set(w, d + e); P.set(w, v); h.push([d + e, w]); }
    }
    adj.set(k, out);
  }
  for (const [a, o] of adj) for (const [b, e] of o) if (!adj.get(b).has(a)) adj.get(b).set(a, { km: e.km, path: [...e.path].reverse() });
  // Small gaps in the source are bridged; lines that really are split stay split.
  for (;;) {
    const seen = new Set, q = [adj.keys().next().value]; while (q.length) { const x = q.pop(); if (seen.has(x)) continue; seen.add(x); q.push(...adj.get(x).keys()); }
    if (seen.size >= adj.size) break;
    let m = [1e9]; for (const a of seen) for (const b of adj.keys()) if (!seen.has(b)) { const d = km(G.get(a).pts[0], G.get(b).pts[0]); if (d < m[0]) m = [d, a, b]; }
    if (m[0] > 1.2) { warn.push(`separate sections: ${l.op} ${l.ln}, ${G.get(m[1]).ja} / ${G.get(m[2]).ja}`); break; } // a genuinely split line
    const [d, a, b] = m, p = [G.get(a).pts[0], G.get(b).pts[0]]; adj.get(a).set(b, { km: d, path: p }); adj.get(b).set(a, { km: d, path: [...p].reverse() });
    warn.push(`gap bridged on ${l.op} ${l.ln}: ${G.get(a).ja} - ${G.get(b).ja} (${d.toFixed(1)} km)`);
  }
  // Express tracks can bypass platforms: drop a hop when a chain of shorter hops explains it.
  const hops = []; for (const [a, o] of adj) for (const [b, e] of o) if (a < b) hops.push([e.km, a, b]);
  for (const [d, a, b] of hops.sort((x, y) => y[0] - x[0])) {
    const lim = d * 1.05 + .25, D = new Map([[a, 0]]), h = [[0, a]]; let hit = false;
    while (h.length && !hit) { const [c, v] = heapPop(h); if (c > D.get(v)) continue; if (v === b) { hit = true; break; } for (const [w, e] of adj.get(v)) if (e.km < d && c + e.km <= lim && c + e.km < (D.get(w) ?? 1e9)) { D.set(w, c + e.km); h.push([c + e.km, w]); } }
    if (hit) { adj.get(a).delete(b); adj.get(b).delete(a); }
  }
  const mine = r => r[0] === l.op && r[1] === l.ln, get = n => { const k = [...adj.keys()].find(k => G.get(k).ja === n); if (!k) warn.push(`cut/join: no ${n} on ${l.ln}`); return k; };
  for (const r of fix.join.filter(mine)) { const a = get(r[2]), b = get(r[3]), p = [G.get(a).pts[0], G.get(b).pts[0]]; adj.get(a).set(b, { km: pathKm(p) * 1.05, path: p }); adj.get(b).set(a, { km: pathKm(p) * 1.05, path: [...p].reverse() }); }
  for (const r of fix.cut.list.filter(mine)) { const a = get(r[2]), b = get(r[3]); adj.get(a)?.delete(b); adj.get(b)?.delete(a); for (const k of [a, b]) if (adj.get(k)?.size === 0) adj.delete(k); }
  return adj;
}
/** Splits a station graph into a main run and branches, in travel order. */
function chains(adj) {
  const E = new Map([...adj].map(([k, o]) => [k, new Map([...o].map(([b, e]) => [b, e.km]))])), out = [];
  const cut = p => p.forEach((s, i) => { if (i) { E.get(p[i - 1]).delete(s); E.get(s).delete(p[i - 1]); } });
  const far = s => { const D = new Map([[s, 0]]), P = new Map, h = [[0, s]]; let best = s; while (h.length) { const [d, v] = heapPop(h); if (d > D.get(v)) continue; if (d > D.get(best)) best = v; for (const [w, e] of E.get(v)) if (d + e < (D.get(w) ?? 1e9)) { D.set(w, d + e); P.set(w, v); h.push([d + e, w]); } } const p = [best]; while (P.has(p.at(-1))) p.push(P.get(p.at(-1))); return { d: D.get(best), p: p.reverse() }; };
  for (let guard = 0; guard < 60; guard++) {
    const live = [...E].filter(([, o]) => o.size); if (!live.length) break;
    const ends = live.filter(([, o]) => o.size === 1).map(([k]) => k); let p;
    if (ends.length) p = ends.map(far).sort((a, b) => b.d - a.d)[0].p;
    else { const s = live[0][0]; p = [s]; let c = s; do { const n = [...E.get(c)].sort((a, b) => a[1] - b[1]).map(x => x[0]).find(x => p.length < 3 ? x !== p.at(-2) : !p.slice(1).includes(x) && x !== p.at(-2)); if (!n) break; p.push(n); c = n; } while (c !== s); }
    cut(p); out.push(p);
  }
  const seen = new Set(out.flat()); for (const k of adj.keys()) if (!seen.has(k)) out.push([k]);
  return out;
}

// ---- lines ----------------------------------------------------------------
const SUB = new Set(['東京地下鉄', '東京都', '大阪市高速電気軌道', '札幌市', '仙台市', '横浜市', '名古屋市', '京都市', '神戸市', '福岡市']);
const type = l => l.kind === '1' ? 'shinkansen' : l.kind === '2' ? 'jr' : l.code === '13' ? 'cable' : '14 15 22 23'.includes(l.code) ? 'monorail' : l.code === '25' ? 'maglev'
  : /荒川線/.test(l.ln) ? 'tram' : SUB.has(l.op) && !/舎人|ポートタウン/.test(l.ln) ? 'subway' : '16 24'.includes(l.code) ? 'agt' : l.code === '21' ? 'tram' : 'private';
const lines = [], geoOut = {}, used = new Set, ids = new Set, skipped = [];
const tidy = g => encode(simplify(g, 0.02));
/** Joins touching sections so each output path is as long as possible. */
function stitch(parts) {
  const ends = new Map, live = new Set(parts.map((_, i) => i)), add = i => { for (const c of [parts[i][0], parts[i].at(-1)]) (ends.get(id(c)) || ends.set(id(c), new Set).get(id(c))).add(i); }, del = i => { for (const c of [parts[i][0], parts[i].at(-1)]) ends.get(id(c))?.delete(i); };
  parts.forEach((_, i) => add(i));
  for (const i of [...live]) { if (!live.has(i)) continue; for (;;) { const t = id(parts[i].at(-1)), s = [...(ends.get(t) || [])].filter(j => j !== i); if (s.length !== 1) break; const j = s[0]; del(i); del(j); live.delete(j); parts[i] = parts[i].concat((id(parts[j][0]) === t ? parts[j] : [...parts[j]].reverse()).slice(1)); add(i); if (id(parts[i][0]) === id(parts[i].at(-1))) break; } }
  return [...live].map(i => parts[i]);
}
const push = (o) => { let i = o.i; if (ids.has(i)) { warn.push('duplicate id ' + i); i += '-2'; } ids.add(i); o.i = i; o.s.flat().forEach(k => used.add(k)); lines.push(o); };
for (const l of L.values()) {
  const op = OPS.get(l.op), en = op?.lines.get(l.ln); if (!op) warn.push('operator without English name: ' + l.op); if (!en && !fix.replacedByService.some(([o, n]) => o === l.op && n === l.ln)) warn.push(`line without English name: ${l.op} ${l.ln}`);
  if (!l.st.size) { skipped.push(l.op + l.ln); continue; }
  l.adj = adjacency(l);
  if (fix.replacedByService.some(([o, n]) => o === l.op && n === l.ln)) continue;
  const s = chains(l.adj), e = (a, b) => (l.adj.get(a).get(b) || l.adj.get(b)?.get(a)).km;
  const o = { i: slug(en || l.ln), n: en || l.ln, ja: l.ln, op: l.op, t: type(l), s, d: s.map(p => p.slice(1).map((b, i) => +e(p[i], b).toFixed(2))) };
  o.km = +(l.adj.size > 1 ? o.d.flat().reduce((a, b) => a + b, 0) : pathKm(l.geo.flat())).toFixed(1);
  o.al = fix.aliases[l.op]?.[l.ln]; o.note = fix.notes[l.op + ' ' + l.ln];
  const w = fix.longterm.find(x => x.op === l.op && x.line === l.ln);
  if (w) {
    const main = s.find(p => [w.from, w.to].every(n => p.some(k => G.get(k).ja === n)));
    if (!main) warn.push(`closure ends not found: ${w.line} ${w.from} ${w.to}`);
    else { const [a, b] = [w.from, w.to].map(n => main.findIndex(k => G.get(k).ja === n)).sort((x, y) => x - y); o.lt = { a: main[a], b: main[b], full: b - a === main.length - 1 && s.length === 1, why: w.why, src: w.src, g: [] }; for (let i = a + 1; i <= b; i++) o.lt.g.push((l.adj.get(main[i - 1]).get(main[i]) || { path: [...l.adj.get(main[i]).get(main[i - 1]).path].reverse() }).path); }
  }
  geoOut[o.i] = stitch(l.geo.map(g => [...g])).map(tidy); push(o);
  if (o.lt) { geoOut[o.i + '~closed'] = [tidy(o.lt.g.reduce((a, b) => a.length ? a.concat(b) : b, []))]; delete o.lt.g; }
}

// ---- services -------------------------------------------------------------
const byOp = {};
for (const l of L.values()) if (l.adj && l.kind !== '1') { const A = byOp[l.op] ||= new Map; for (const [a, o] of l.adj) for (const [b, e] of o) { if (!A.has(a)) A.set(a, new Map); const x = A.get(a).get(b); if (!x || e.km < x.km) A.get(a).set(b, e); } }
for (const raw of fs.readFileSync(at('data-src/services.txt'), 'utf8').split('\n')) {
  if (!raw.trim() || raw.startsWith('#')) continue;
  const [i, op, t, n, ja, al, mode, pts] = raw.split('|'), A = byOp[op], want = pts.split(','), all = [], geo = [], dist = [];
  const nk = s => s.replace(/[ヶケ]/g, 'ケ'), find = (name, near) => { const c = [...A.keys()].filter(k => nk(G.get(k).ja) === nk(name)); if (!c.length) throw Error(`${i}: no station ${name}`); return near ? c.sort((x, y) => km(G.get(x).pts[0], G.get(near).pts[0]) - km(G.get(y).pts[0], G.get(near).pts[0]))[0] : c[0]; };
  let prev = find(want[0], want[1] && [...A.keys()].find(k => G.get(k).ja === want[1])); all.push(prev); let bits = [];
  for (const w of want.slice(1)) {
    const to = find(w, prev), D = new Map([[prev, 0]]), P = new Map, h = [[0, prev]];
    while (h.length) { const [d, v] = heapPop(h); if (v === to) break; if (d > D.get(v)) continue; for (const [x, e] of A.get(v) || []) if (d + e.km < (D.get(x) ?? 1e9)) { D.set(x, d + e.km); P.set(x, v); h.push([d + e.km, x]); } }
    if (!D.has(to)) throw Error(`${i}: ${w} is unreachable`);
    const p = [to]; while (p.at(-1) !== prev) p.push(P.get(p.at(-1))); p.reverse();
    const straight = km(G.get(prev).pts[0], G.get(to).pts[0]); if (D.get(to) > straight * 2.2 + 2) warn.push(`${i}: detour between ${G.get(prev).ja} and ${w} (${D.get(to).toFixed(1)} vs ${straight.toFixed(1)} km)`);
    p.slice(1).forEach((b, j) => { const e = A.get(p[j]).get(b); bits.push(e.path); if (mode === 'all') { all.push(b); dist.push(+e.km.toFixed(2)); } });
    if (mode === 'stops') { all.push(to); dist.push(+D.get(to).toFixed(2)); } prev = to;
  }
  geoOut[i] = stitch(bits.map(b => [...b])).map(tidy);
  push({ i, n, ja, op, t, s: [all], d: [dist], km: +dist.reduce((a, b) => a + b, 0).toFixed(1), al: al ? al.split(',') : undefined, svc: 1 });
}

// ---- prefectures and names --------------------------------------------------
const REG = ['Hokkaido', 'Tohoku', 'Kanto', 'Chubu', 'Kansai', 'Chugoku', 'Shikoku', 'Kyushu', 'Okinawa'];
const prefEn = 'Hokkaido Aomori Iwate Miyagi Akita Yamagata Fukushima Ibaraki Tochigi Gunma Saitama Chiba Tokyo Kanagawa Niigata Toyama Ishikawa Fukui Yamanashi Nagano Gifu Shizuoka Aichi Mie Shiga Kyoto Osaka Hyogo Nara Wakayama Tottori Shimane Okayama Hiroshima Yamaguchi Tokushima Kagawa Ehime Kochi Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima Okinawa'.split(' ');
const region = p => p < 1 ? 0 : p < 7 ? 1 : p < 14 ? 2 : p < 23 ? 3 : p < 30 ? 4 : p < 35 ? 5 : p < 39 ? 6 : p < 46 ? 7 : 8;
const polys = json(at('node_modules/japan-choropleth/data/geojson/prefectures.geojson')).features.map(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => { const r = p[0]; let b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of r) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; return { r, b }; }));
const inside = ([x, y], { r, b }) => { if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false; let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const prefOf = c => { let p = polys.findIndex(q => q.some(r => inside(c, r))); if (p < 0) { let b = 1e9; polys.forEach((q, i) => q.forEach(({ r, b: B }) => { if (c[0] < B[0] - .1 || c[0] > B[2] + .1 || c[1] < B[1] - .1 || c[1] > B[3] + .1) return; for (const v of r) { const d = km(v, c); if (d < b) { b = d; p = i; } } })); } return p; };
const idx = new Map, st = []; let noEn = [];
for (const [k, g] of G) { if (!used.has(k)) continue; const c = [0, 1].map(i => +(g.pts.reduce((s, p) => s + p[i], 0) / g.pts.length).toFixed(5)), en = forced.get(k) || names.en[k] || ''; if (!en) noEn.push(g.ja); idx.set(k, st.length); st.push([g.ja, en, ...c, prefOf(c)]); }
const ops = [...OPS.values()].filter(o => lines.some(l => l.op === o.ja)).map(o => ({ i: slug(o.n), n: o.n, ja: o.ja.replace(/　/g, ' '), u: o.u || undefined }));
const opIx = new Map([...OPS.values()].filter(o => lines.some(l => l.op === o.ja)).map((o, i) => [o.ja, i]));
for (const l of lines) {
  l.s = l.s.map(p => p.map(k => idx.get(k))); l.o = opIx.get(l.op); delete l.op;
  const c = {}; new Set(l.s.flat()).forEach(i => c[st[i][4]] = (c[st[i][4]] || 0) + 1); l.p = Object.keys(c).map(Number).sort((a, b) => c[b] - c[a]); l.r = [...new Set(l.p.map(region))];
  if (l.lt) { l.lt.sec = `${st[idx.get(l.lt.a)][1]} to ${st[idx.get(l.lt.b)][1]}` + (l.lt.full ? ' (whole line)' : ''); l.lt.a = idx.get(l.lt.a); l.lt.b = idx.get(l.lt.b); }
}
fs.writeFileSync(at('site/data/network.json'), JSON.stringify({ edition: '2025-12-31', regions: REG, prefs: prefEn, ops, lines, st }));
fs.writeFileSync(at('site/data/geo.json'), JSON.stringify(geoOut));
const size = p => (fs.statSync(at(p)).size / 1024 | 0) + ' KB';
console.log(`${lines.length} lines (${lines.filter(l => l.svc).length} services), ${ops.length} operators, ${st.length} stations, ${noEn.length} without an English name`);
console.log('network', size('site/data/network.json'), 'geo', size('site/data/geo.json'), 'skipped (no stations):', skipped.join(' ') || 'none');
if (process.env.NOEN) fs.writeFileSync(process.env.NOEN, noEn.join('\n'));
for (const w of warn) console.log('WARN', w);
