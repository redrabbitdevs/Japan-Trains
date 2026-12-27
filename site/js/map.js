// Canvas map of Japan in a Lambert conformal conic projection (standard
// parallels 33°N and 44°N, centred on 137°E), so distances and shapes hold
// from Okinawa to Hokkaido and no island has to be moved into an inset box.
const rad = Math.PI / 180, R = 6371.0088;
const n = Math.log(Math.cos(33 * rad) / Math.cos(44 * rad)) / Math.log(Math.tan(Math.PI / 4 + 22 * rad) / Math.tan(Math.PI / 4 + 16.5 * rad));
const F = Math.cos(33 * rad) * Math.tan(Math.PI / 4 + 16.5 * rad) ** n / n;
const rho = lat => R * F / Math.tan(Math.PI / 4 + lat * rad / 2) ** n;
const r0 = rho(36);
/** [lon, lat] to kilometres east / south of 137°E 36°N. */
export const project = (lon, lat) => { const r = rho(lat), t = n * (lon - 137) * rad; return [r * Math.sin(t), r * Math.cos(t) - r0]; };

export const REGIONS = [
  ['Hokkaido', [139.3, 41.3, 145.9, 45.6]], ['Tohoku', [138.8, 36.8, 142.1, 41.6]],
  ['Kanto', [138.5, 34.9, 140.9, 37.0]], ['Chubu', [135.9, 34.6, 139.2, 38.1]],
  ['Kansai', [134.3, 33.5, 136.8, 35.8]], ['Chugoku', [130.8, 33.8, 134.4, 35.7]],
  ['Shikoku', [132.0, 32.7, 134.8, 34.4]], ['Kyushu', [129.4, 31.0, 132.1, 34.0]], ['Okinawa', [127.5, 26.0, 128.0, 26.5]],
];
const JAPAN = [128.8, 30.9, 145.9, 45.6];

function decode(flat) {
  const o = new Float32Array(flat.length); let x = 0, y = 0, b = [1e9, 1e9, -1e9, -1e9];
  for (let i = 0; i < flat.length; i += 2) {
    x += flat[i]; y += flat[i + 1];
    const p = project(x / 1e5, y / 1e5); o[i] = p[0]; o[i + 1] = p[1];
    if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1];
  }
  return { o, b };
}
const thin = (o, tol) => { // radial thinning for small scales
  const r = [o[0], o[1]];
  for (let i = 2; i < o.length - 2; i += 2) if (Math.hypot(o[i] - r[r.length - 2], o[i + 1] - r[r.length - 1]) > tol) r.push(o[i], o[i + 1]);
  r.push(o[o.length - 2], o[o.length - 1]); return r;
};
const trace = (path, o, close) => { path.moveTo(o[0], o[1]); for (let i = 2; i < o.length; i += 2) path.lineTo(o[i], o[i + 1]); if (close) path.closePath(); };
const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const EMPTY = [1e9, 1e9, -1e9, -1e9];

export class RailMap {
  /** @param {HTMLElement} el  @param {{onLine:Function,onStation:Function}} on */
  constructor(el, on) {
    this.el = el; this.on = on; this.cv = el.querySelector('canvas'); this.tip = el.querySelector('.tip'); this.scaleEl = el.querySelector('.scale');
    this.k = 0.3; this.x = 0; this.y = 0; this.lines = []; this.land = []; this.world = []; this.st = [];
    this.level = this.live = () => 'nofeed'; this.show = () => true; this.sel = null; this.trip = null; this.pin = null;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.bind(); this.theme();
  }
  setBase(base) {
    const mk = rings => { const f = new Path2D, c = new Path2D; let b = EMPTY; for (const r of rings) { const d = decode(r); b = join(b, d.b); trace(f, d.o, 1); if (d.b[2] - d.b[0] > 3 || d.b[3] - d.b[1] > 3) trace(c, thin(d.o, 1.5), 1); else trace(c, d.o, 1); } return { f, c, b }; };
    this.land = base.prefs.map(p => mk(p.r)); this.world = base.world.map(r => mk([r])); this.fit(JAPAN); 
  }
  setLines(lines, geo, stations) {
    this.lines = lines.map(l => {
      const f = new Path2D, c = new Path2D, parts = []; let b = EMPTY;
      for (const g of geo[l.i] || []) { const d = decode(g); parts.push(d); b = join(b, d.b); trace(f, d.o); trace(c, thin(d.o, 1.2)); }
      const shut = new Path2D; for (const g of geo[l.i + '~closed'] || []) trace(shut, decode(g).o);
      return { l, f, c, b, parts, shut: l.lt && shut };
    });
    this.st = stations.map(s => project(s[2], s[3])); this.stData = stations; this.draw();
  }
  theme() { const s = getComputedStyle(document.documentElement), v = k => s.getPropertyValue(k).trim(); this.c = Object.fromEntries(['sea', 'land', 'far', 'border', 'ink', 'halo', 'suspended', 'partial', 'delay', 'notice', 'normal', 'nofeed', 'trip'].map(k => [k, v('--m-' + k)])); this.draw(); }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    const d = Math.min(2, devicePixelRatio || 1), first = !this.w;
    if (!first) { this.x += (w - this.w) / 2; this.y += (h - this.h) / 2; }
    this.w = w; this.h = h; this.d = d; this.cv.width = w * d; this.cv.height = h * d;
    if (this.pending) { const p = this.pending; this.pending = null; this.fitKm(p); } else this.draw();
  }
  fit([x1, y1, x2, y2]) { const p = []; for (let i = 0; i <= 4; i++) { const x = x1 + (x2 - x1) * i / 4, y = y1 + (y2 - y1) * i / 4; p.push(project(x, y1), project(x, y2), project(x1, y), project(x2, y)); } this.fitKm(p.reduce((b, q) => join(b, [...q, ...q]), EMPTY)); }
  fitKm(b, max = 25) {
    if (!this.w) { this.pending = b; return; }
    const pad = Math.min(50, this.w * .06), w = Math.max(b[2] - b[0], .5), h = Math.max(b[3] - b[1], .5);
    const L = this.il || 0, B = this.ib || 0; // covered by the panel: left on a desktop, bottom on a phone
    const k = Math.min((this.w - L - pad * 2) / w, (this.h - B - pad * 2) / h, max);
    this.go(k, (this.w + L) / 2 - k * (b[0] + b[2]) / 2, (this.h - B) / 2 - k * (b[1] + b[3]) / 2);
  }
  go(k, x, y) {
    cancelAnimationFrame(this.an);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !this.lines.length) { Object.assign(this, { k, x, y }); return this.draw(); }
    // Interpolate the map centre and log-scale so the flight stays on target.
    const cx = (this.w / 2 - this.x) / this.k, cy = (this.h / 2 - this.y) / this.k, ex = (this.w / 2 - x) / k, ey = (this.h / 2 - y) / k, k0 = this.k, t0 = performance.now();
    const step = t => {
      const p = Math.min(1, (t - t0) / 450), e = 1 - (1 - p) ** 3, kk = k0 * (k / k0) ** e, q = k === k0 ? e : (1 / k0 - 1 / kk) / (1 / k0 - 1 / k);
      this.k = kk; this.x = this.w / 2 - kk * (cx + (ex - cx) * q); this.y = this.h / 2 - kk * (cy + (ey - cy) * q); this.draw();
      if (p < 1) this.an = requestAnimationFrame(step);
    };
    this.an = requestAnimationFrame(step);
  }
  zoom(f, px = (this.w + (this.il || 0)) / 2, py = (this.h - (this.ib || 0)) / 2) { cancelAnimationFrame(this.an); const k = Math.max(.12, Math.min(120, this.k * f)); f = k / this.k; this.x = px - (px - this.x) * f; this.y = py - (py - this.y) * f; this.k = k; this.draw(); }
  home() { this.fit(JAPAN); }
  focusLine(id) { const m = this.lines.find(m => m.l.i === id); if (m && m.parts.length) this.fitKm(m.b); }
  focusStation(i) { const p = this.st[i]; if (p) this.fitKm([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6]); }
  draw() { if (!this.q) this.q = requestAnimationFrame(() => { this.q = 0; this.paint(); }); }

  paint() {
    if (!this.w) return;
    const g = this.cv.getContext('2d'), { k, d, c } = this, fine = k > 1.1;
    const view = [-this.x / k, -this.y / k, (this.w - this.x) / k, (this.h - this.y) / k];
    const vis = b => b[0] < view[2] && b[2] > view[0] && b[1] < view[3] && b[3] > view[1];
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = c.sea; g.fillRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(k * d, 0, 0, k * d, this.x * d, this.y * d); g.lineJoin = g.lineCap = 'round';
    g.fillStyle = c.far; for (const p of this.world) if (vis(p.b)) g.fill(fine ? p.f : p.c);
    g.fillStyle = c.land; g.strokeStyle = c.border; g.lineWidth = .8 / k;
    for (const p of this.land) if (vis(p.b)) { const q = fine ? p.f : p.c; g.fill(q, 'evenodd'); g.stroke(q); }

    const order = ['nofeed', 'normal', 'notice', 'delay', 'partial', 'suspended'];
    const base = Math.max(1, Math.min(4, 1 + Math.log2(k + .5) * .6)), dim = this.sel || this.trip;
    const act = this.lines.filter(m => vis(m.b) && this.show(m.l)).map(m => ({ m, s: this.live(m.l) })).sort((a, b) => order.indexOf(a.s) - order.indexOf(b.s));
    for (const { m, s } of act) {
      if (m.l.i === this.sel) continue;
      const loud = order.indexOf(s) > 2, q = fine ? m.f : m.c;
      g.globalAlpha = dim ? .28 : 1;
      if (loud) { g.strokeStyle = c.halo; g.lineWidth = (base * 1.6 + 4) / k; g.stroke(q); }
      g.strokeStyle = c[s]; g.lineWidth = (loud ? base * 1.6 + 1 : m.l.t === 'shinkansen' ? base * 1.5 : base) / k; g.stroke(q);
    }
    // Sections closed long term: dashed, over the line's own colour.
    g.lineCap = 'butt';
    for (const { m } of act) if (m.shut) { g.globalAlpha = dim && m.l.i !== this.sel ? .28 : 1; g.strokeStyle = c.halo; g.lineWidth = (base + 4) / k; g.stroke(m.shut); g.setLineDash([5 / k, 3 / k]); g.strokeStyle = c.suspended; g.lineWidth = (base + 1.5) / k; g.stroke(m.shut); g.setLineDash([]); }
    g.lineCap = 'round'; g.globalAlpha = 1;
    const sel = this.lines.find(m => m.l.i === this.sel);
    if (sel) { const s = this.live(sel.l); g.strokeStyle = c.halo; g.lineWidth = (base * 1.6 + 6) / k; g.stroke(sel.f); g.strokeStyle = c[s]; g.lineWidth = (base * 1.6 + 2) / k; g.stroke(sel.f); if (sel.shut) { g.lineCap = 'butt'; g.setLineDash([6 / k, 4 / k]); g.strokeStyle = c.suspended; g.stroke(sel.shut); g.setLineDash([]); g.lineCap = 'round'; } }
    if (this.trip) for (const [w, col] of [[9, c.halo], [5, c.trip]]) { g.strokeStyle = col; g.lineWidth = w / k; g.beginPath(); this.trip.forEach((i, j) => { const p = this.st[i]; j ? g.lineTo(...p) : g.moveTo(...p); }); g.stroke(); }

    g.setTransform(d, 0, 0, d, 0, 0);
    this.labels(g, view, sel);
    // Scale bar
    const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500], s = steps.find(s => s * k > 60) || 500;
    this.scaleEl.style.width = s * k + 'px'; this.scaleEl.textContent = s + ' km';
  }

  labels(g, view, sel) {
    const { k, c } = this, boxes = [], scr = p => [p[0] * k + this.x, p[1] * k + this.y];
    const put = (t, x, y, size, bold, force) => {
      g.font = `${bold ? 700 : 500} ${size}px "Zen Kaku Gothic New", system-ui, sans-serif`;
      const w = g.measureText(t).width, b = [x - 2, y - size, x + w + 2, y + 3];
      if (!force && boxes.some(o => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])) return false;
      boxes.push(b); g.lineWidth = 3.5; g.strokeStyle = c.halo; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = c.ink; g.fillText(t, x, y); return true;
    };
    const dot = (p, r) => { g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fillStyle = c.halo; g.fill(); g.lineWidth = 1.6; g.strokeStyle = c.ink; g.stroke(); };
    const special = new Set(this.trip ? [this.trip[0], this.trip.at(-1)] : []); if (this.pin != null) special.add(this.pin);
    for (const i of special) { const p = scr(this.st[i]); dot(p, 6); put(this.stData[i][1] || this.stData[i][0], p[0] + 10, p[1] + 5, 15, 1, 1); }
    const own = sel ? new Set(sel.l.s.flat()) : null;
    if (own) for (const i of own) if (!special.has(i)) { const p = scr(this.st[i]); if (k > .8 || own.size < 60) { dot(p, k > 3 ? 4 : 2.5); if (k > 1.5) put(this.stData[i][1] || this.stData[i][0], p[0] + 7, p[1] + 4, 12); } }
    if (k > 5) for (const i of this.rank || []) {
      const q = this.st[i]; if (own?.has(i) || special.has(i) || q[0] < view[0] || q[0] > view[2] || q[1] < view[1] || q[1] > view[3]) continue;
      const p = scr(q); g.globalAlpha = own ? .4 : 1; if (put(this.stData[i][1] || this.stData[i][0], p[0] + 7, p[1] + 4, 12) || k > 9) dot(p, k > 12 ? 4 : 3); g.globalAlpha = 1;
    } else if (!sel && !this.trip) for (const [t, lon, lat, min] of CITIES) if (k > min) { const p = scr(project(lon, lat)); dot(p, 2.6); put(t, p[0] + 6, p[1] + 4, 12, 1); }
  }

  hit(px, py) {
    const { k } = this, X = (px - this.x) / k, Y = (py - this.y) / k, tol = 9 / k;
    if (k > 5) { let b = tol, bi = -1; this.st.forEach((p, i) => { const q = Math.hypot(p[0] - X, p[1] - Y); if (q < b) { b = q; bi = i; } }); if (bi >= 0) return { st: bi }; }
    let best = tol, r = null; const rank = { suspended: 0, partial: 0, delay: 0, notice: 0 };
    for (const m of this.lines) {
      if (X < m.b[0] - tol || X > m.b[2] + tol || Y < m.b[1] - tol || Y > m.b[3] + tol || !this.show(m.l)) continue;
      const bonus = (this.level(m.l) in rank) ? .5 : 1;
      for (const { o } of m.parts) for (let i = 2; i < o.length; i += 2) {
        const ax = o[i - 2], ay = o[i - 1], dx = o[i] - ax, dy = o[i + 1] - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((X - ax) * dx + (Y - ay) * dy) / L)) : 0;
        const q = Math.hypot(X - ax - t * dx, Y - ay - t * dy) * bonus; if (q < best) { best = q; r = m.l; }
      }
    }
    return r && { line: r };
  }

  bind() {
    const { cv, tip } = this, P = new Map; let moved = 0, last = null;
    const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), ...at(e)); }, { passive: false });
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if (P.size === 1) moved = 0; last = null; cancelAnimationFrame(this.an); });
    cv.addEventListener('pointermove', e => {
      const p = at(e);
      if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse') this.hover(p); return; }
      const o = P.get(e.pointerId); P.set(e.pointerId, p);
      if (P.size === 1) { this.x += p[0] - o[0]; this.y += p[1] - o[1]; moved += Math.hypot(p[0] - o[0], p[1] - o[1]); this.draw(); }
      else { const [a, b] = [...P.values()], D = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (last) { this.x += m[0] - last.m[0]; this.y += m[1] - last.m[1]; this.zoom(D / last.D, ...m); } last = { D, m }; moved = 99; }
      tip.hidden = true;
    });
    const up = e => { if (P.delete(e.pointerId) && e.type === 'pointerup' && moved < 6) { const h = this.hit(...at(e)); if (h?.line) this.on.onLine(h.line); else if (h) this.on.onStation(h.st); } last = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => tip.hidden = true);
    cv.addEventListener('keydown', e => { const s = 60, a = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (a) { this.x += a[0]; this.y += a[1]; this.draw(); } else if (e.key === '+' || e.key === '=') this.zoom(1.5); else if (e.key === '-') this.zoom(1 / 1.5); else if (e.key === '0') this.home(); else return; e.preventDefault(); });
  }
  hover(p) {
    const h = this.hit(...p); this.cv.style.cursor = h ? 'pointer' : ''; if (!h) { this.tip.hidden = true; return; }
    this.tip.textContent = this.on.describe(h); this.tip.hidden = false;
    const w = this.tip.offsetWidth; this.tip.style.transform = `translate(${Math.min(this.w - w - 8, p[0] + 14)}px,${Math.max(8, p[1] - 40)}px)`;
  }
}
const CITIES = [['Tokyo', 139.767, 35.681, 0], ['Osaka', 135.495, 34.702, 0], ['Sapporo', 141.351, 43.069, 0], ['Fukuoka', 130.42, 33.59, 0], ['Sendai', 140.882, 38.26, 0], ['Nagoya', 136.882, 35.171, 0], ['Hiroshima', 132.475, 34.398, 0], ['Naha', 127.679, 26.212, 0], ['Niigata', 139.061, 37.912, 0], ['Kagoshima', 130.542, 31.584, 0], ['Kyoto', 135.759, 34.986, .9], ['Kanazawa', 136.648, 36.578, .4], ['Matsuyama', 132.751, 33.84, .4], ['Kochi', 133.543, 33.567, .4], ['Aomori', 140.734, 40.829, .4], ['Hakodate', 140.726, 41.774, .4], ['Nagano', 138.189, 36.643, .5], ['Okayama', 133.918, 34.666, .5], ['Kumamoto', 130.688, 32.79, .5], ['Nagasaki', 129.863, 32.752, .5], ['Asahikawa', 142.358, 43.763, .5], ['Kushiro', 144.383, 42.99, .4], ['Akita', 140.13, 39.717, .5], ['Morioka', 141.136, 39.701, .5], ['Yokohama', 139.622, 35.466, 1], ['Kobe', 135.178, 34.679, 1.2], ['Shizuoka', 138.389, 34.972, .8], ['Matsue', 133.064, 35.464, .5], ['Miyazaki', 131.432, 31.916, .5]];
