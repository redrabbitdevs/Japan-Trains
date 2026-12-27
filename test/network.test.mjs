import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { buildGraph, findRoute, dist } from '../site/js/route.js';
const read = n => JSON.parse(fs.readFileSync(new URL(`../site/data/${n}.json`, import.meta.url)));
const N = read('network'), geo = read('geo'), L = i => N.lines.find(l => l.i === i), names = b => b.map(i => N.st[i][1]);
const stn = (en, ja) => N.st.findIndex(s => s[1] === en && (!ja || s[0] === ja));

test('every line has an operator, name, station and geometry inside Japan', () => {
  assert.ok(N.lines.length > 590);
  for (const l of N.lines) {
    assert.ok(N.ops[l.o], l.i); assert.match(l.n, /^[\x20-\x7e–]+$/, l.n); assert.ok(l.s.flat().length > 0, l.i); assert.ok(l.p.every(p => p >= 0), l.i);
    assert.ok(geo[l.i]?.length, 'geometry ' + l.i); assert.equal(l.d.length, l.s.length);
    let x = geo[l.i][0][0] / 1e5, y = geo[l.i][0][1] / 1e5; assert.ok(x > 122 && x < 146 && y > 24 && y < 46, l.i);
  }
});
test('ids are unique and every prefecture has a line', () => { assert.equal(new Set(N.lines.map(l => l.i)).size, N.lines.length); assert.equal(new Set(N.lines.flatMap(l => l.p)).size, 47); });
test('every station has an English name', () => assert.deepEqual(N.st.filter(s => !s[1]).map(s => s[0]), []));
test('no line is missing stations or lists one twice (loops excepted)', () => { for (const l of N.lines) for (const b of l.s) { const u = new Set(b).size; assert.ok(u === b.length || (u === b.length - 1 && b[0] === b.at(-1)), l.i); } });
test('neighbouring stations are at least as far by track as in a straight line', () => { for (const l of N.lines) l.s.forEach((b, i) => b.slice(1).forEach((s, j) => assert.ok(l.d[i][j] > dist(N.st[b[j]], N.st[s]) - .6, `${l.i} ${N.st[b[j]][0]}-${N.st[s][0]}`))); });
test('known station orders and counts', () => {
  assert.equal(new Set(L('yamanote').s[0]).size, 30);
  assert.equal(L('tokyo-metro-ginza-line').s[0].length, 19);
  assert.equal(L('tokaido-shinkansen').s[0].length, 17);
  assert.equal(new Set(L('osaka-loop-line').s.flat()).size, 19);
  assert.equal(L('hapi-line-fukui-line').s[0].includes(stn('Shikibu')), true);
  const t = names(L('tokaido-shinkansen').s[0]); assert.deepEqual([t[0], t.at(-1)].sort(), ['Shin-Osaka', 'Tokyo']);
});
test('closed lines and stations are gone', () => { assert.ok(!N.lines.some(l => l.ja === '留萌線')); assert.ok(!N.st.some(s => s[0] === '仁山')); });
test('line lengths are close to published figures', () => { for (const [i, km] of [['tokaido-shinkansen', 515.4], ['yamanote', 34.5], ['tokyo-metro-ginza-line', 14.2], ['toei-oedo-line', 40.7], ['gono-line', 147.2], ['tsukuba-express', 58.3]]) assert.ok(Math.abs(L(i).km / km - 1) < .08, `${i}: ${L(i).km} vs ${km}`); });
test('route times are near real ones for single-line trips', () => {
  const G = buildGraph(N.lines, N.st); // minutes in train, from public timetables, to within a quarter
  for (const [i, min] of [['yamanote', 60], ['tokyo-metro-ginza-line', 33], ['tokaido-shinkansen', 145], ['tsukuba-express', 57]]) { const l = N.lines.findIndex(l => l.i === i); let t = 0; N.lines[l].s[0].forEach((s, j, b) => { if (j) t += G.at[b[j - 1]].get(l).find(x => x[0] === s)[1]; }); assert.ok(Math.abs(t / min - 1) < .25, `${i} ${t.toFixed(0)} vs ${min}`); }
});
test('route finder: sensible, and avoids a suspended line', () => {
  const G = buildGraph(N.lines, N.st), a = stn('Tokyo'), b = stn('Shin-Osaka'), r = findRoute(G, a, b);
  assert.equal(r.legs.length, 1); assert.equal(N.lines[r.legs[0].line].i, 'tokaido-shinkansen'); assert.ok(r.min > 120 && r.min < 220, r.min);
  const ban = r.legs[0].line, q = findRoute(G, a, b, l => l === ban ? Infinity : 1); assert.ok(q.legs.every(l => l.line !== ban)); assert.ok(q.min > r.min);
  assert.equal(findRoute(G, a, N.st.findIndex(s => s[4] === 46)), null); // Okinawa is not connected
});
