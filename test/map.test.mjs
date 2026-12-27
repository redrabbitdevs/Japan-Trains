import test from 'node:test'; import assert from 'node:assert/strict'; import { RailMap } from '../site/js/map.js';
const fit = (o, b) => { let v; RailMap.prototype.fitKm.call({ go: (k, x, y) => v = { k, x, y }, ...o }, b); return b.map((n, i) => n * v.k + (i % 2 ? v.y : v.x)); };
test('a fitted place stays clear of the floating card and the phone sheet', () => {
  const box = [100, 200, 180, 260];
  const [l, t, r, b] = fit({ w: 1280, h: 720, il: 396 }, box); assert.ok(l >= 396 && r <= 1280 && t >= 0 && b <= 720); assert.ok(Math.abs((l + r) / 2 - (396 + 1280) / 2) < 1e-6);
  const p = fit({ w: 390, h: 700, ib: 338 }, box); assert.ok(p[0] >= 0 && p[2] <= 390 && p[1] >= 0 && p[3] <= 700 - 338);
});
