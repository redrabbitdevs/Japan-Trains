// Route finder over the station graph. There is no open nationwide timetable,
// so times are estimates: track length at a typical running speed plus time per stop.
const SPEED = { shinkansen: 230, jr: 70, private: 65, subway: 45, tram: 20, monorail: 45, agt: 38, maglev: 45, cable: 10 }; // km/h between stops
const WAIT = { shinkansen: 14, jr: 8, private: 7, subway: 5, tram: 7, monorail: 6, agt: 6, maglev: 6, cable: 12 };
const R = Math.PI / 180;
export const dist = (a, b) => { const x = (b[2] - a[2]) * R * Math.cos((a[3] + b[3]) / 2 * R), y = (b[3] - a[3]) * R; return Math.hypot(x, y) * 6371; };

export function buildGraph(lines, st) {
  const at = st.map(() => new Map); // station -> line -> [[neighbour, minutes, km]]
  lines.forEach((l, li) => l.s.forEach((br, bi) => br.forEach((s, i) => {
    if (!at[s].has(li)) at[s].set(li, []);
    if (i) {
      const km = l.d?.[bi]?.[i - 1] ?? dist(st[br[i - 1]], st[s]) * 1.12, m = km / SPEED[l.t] * 60 + (l.t === 'shinkansen' ? .6 : l.t === 'cable' ? 0 : .85);
      at[s].get(li).push([br[i - 1], m, km]); at[br[i - 1]].get(li).push([s, m, km]);
    }
  })));
  // Walkable transfers between differently named stations close together.
  const cell = new Map, key = (x, y) => x + ',' + y;
  st.forEach((s, i) => { const k = key(Math.floor(s[2] * 100), Math.floor(s[3] * 100)); (cell.get(k) || cell.set(k, []).get(k)).push(i); });
  const walk = st.map((s, i) => { const o = [], x = Math.floor(s[2] * 100), y = Math.floor(s[3] * 100); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of cell.get(key(x + a, y + b)) || []) { const d = j === i ? 9 : dist(s, st[j]); if (d < .45) o.push([j, 3 + d * 1.3 / 4.5 * 60, d]); } return o; });
  return { at, walk, lines };
}

/** Dijkstra over (station, line) states. `cost(li)` returns a multiplier, or Infinity to avoid a line. */
export function findRoute({ at, walk, lines }, from, to, cost = () => 1) {
  const D = new Map, prev = new Map, H = [], W = 5000, id = (s, l) => s * W + l + 1;
  const push = (d, k) => { H.push([d, k]); let i = H.length - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const pop = () => { const t = H[0], e = H.pop(); if (H.length) { H[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[i], H[c]] = [H[c], H[i]]; i = c; } } return t; };
  const relax = (d, k, p) => { if (d < (D.get(k) ?? Infinity)) { D.set(k, d); prev.set(k, p); push(d, k); } };
  relax(0, id(from, -1), null); let end = null;
  while (H.length) {
    const [d, k] = pop(); if (d > D.get(k)) continue;
    const s = Math.floor(k / W), l = k % W - 1; if (s === to) { end = k; break; }
    if (l < 0) { for (const li of at[s].keys()) { const c = cost(li); if (c < Infinity) relax(d + WAIT[lines[li].t] / 2 + 3, id(s, li), k); } for (const [j, m] of walk[s]) relax(d + m, id(j, -1), k); }
    else { const c = cost(l); for (const [j, m] of at[s].get(l)) relax(d + m * c, id(j, l), k); relax(d, id(s, -1), k); }
  }
  if (end == null) return null;
  const seq = []; for (let k = end; k != null; k = prev.get(k)) seq.unshift([Math.floor(k / W), k % W - 1]);
  const legs = []; let cur = null, km = 0, min = 0;
  for (let i = 1; i < seq.length; i++) {
    const [a, la] = seq[i - 1], [b, lb] = seq[i];
    if (a === b) { if (lb >= 0) min += WAIT[lines[lb].t] / 2 + 3; cur = null; continue; }
    if (!cur) legs.push(cur = { line: lb, st: [a], km: 0, min: 0, walk: lb < 0 });
    const e = lb < 0 ? walk[a].find(x => x[0] === b) : at[a].get(lb).filter(x => x[0] === b).sort((x, y) => x[1] - y[1])[0];
    cur.st.push(b); cur.km += e[2]; cur.min += e[1]; km += e[2]; min += e[1]; if (la < 0 && lb < 0) cur = null;
  }
  return { legs, km, min, path: legs.flatMap((l, i) => i ? l.st.slice(1) : l.st) };
}
