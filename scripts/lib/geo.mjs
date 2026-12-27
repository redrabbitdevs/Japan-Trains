// Small geometry helpers shared by the data build scripts.
const R = 6371.0088;
export const km = ([x1, y1], [x2, y2]) => {
  const r = Math.PI / 180, a = Math.sin((y2 - y1) * r / 2) ** 2
    + Math.cos(y1 * r) * Math.cos(y2 * r) * Math.sin((x2 - x1) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};
export const pathKm = p => { let s = 0; for (let i = 1; i < p.length; i++) s += km(p[i - 1], p[i]); return s; };

/** Douglas-Peucker with a tolerance in km. Endpoints are always kept. */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const k = 111.195, c = Math.cos(pts[0][1] * Math.PI / 180) * k;
  const P = pts.map(([x, y]) => [x * c, y * k]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let m = 0, mi = -1;
    const [ax, ay] = P[a], dx = P[b][0] - ax, dy = P[b][1] - ay, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const px = P[i][0] - ax, py = P[i][1] - ay;
      const t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > m) { m = d; mi = i; }
    }
    if (m > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Flat delta-encoded integers at 1e-5 degree (about 1 m). Decoded by site/js/data.js. */
export function encode(pts) {
  let px = 0, py = 0; const out = [];
  for (const [x, y] of pts) {
    const X = Math.round(x * 1e5), Y = Math.round(y * 1e5);
    out.push(X - px, Y - py); px = X; py = Y;
  }
  return out;
}
