import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const css = fs.readFileSync(new URL('../site/css/app.css', import.meta.url), 'utf8');
const vars = s => Object.fromEntries([...s.matchAll(/--([\w-]+):(#[0-9a-f]{3,6})/g)].map(m => [m[1], m[2]]));
const light = vars(css.match(/:root\{color-scheme:light dark;([\s\S]*?)\}/)[1]), dark = vars(css.match(/:root:not\(\[data-theme=light\]\)\{([\s\S]*?)\}/)[1]), forced = vars(css.match(/:root\[data-theme=dark\]\{([\s\S]*?)\}/)[1]);
const lum = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [.2126, .7152, .0722].reduce((s, w, i) => { const v = parseInt(h.substr(i * 2, 2), 16) / 255; return s + w * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
for (const [name, c] of [['light', light], ['dark', dark]]) test(`${name} theme is readable`, () => {
  for (const t of ['ink', 'dim', 'ai', 'suspended', 'partial', 'delay', 'notice', 'normal', 'nofeed']) for (const b of ['bg', 'soft']) assert.ok(ratio(c[t], c[b]) >= 4.5, `${t} on ${b}: ${ratio(c[t], c[b]).toFixed(2)}`);
  for (const t of ['suspended', 'partial', 'normal']) assert.ok(ratio(c['m-' + t], c['m-land']) >= 3, `map ${t}: ${ratio(c['m-' + t], c['m-land']).toFixed(2)}`);
  assert.ok(ratio('#ffffff', c.press) >= 4.5); assert.ok(ratio(c['on-sea'], c['m-sea']) >= 4.5);
});
test('both ways of choosing dark give the same palette', () => { assert.deepEqual(forced, dark); assert.deepEqual(Object.keys(dark).sort(), Object.keys(light).sort()); });
