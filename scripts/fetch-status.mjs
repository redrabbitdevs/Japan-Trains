// Reads official status feeds and writes site/data/status.json.
//
//   ODPT_KEY   optional consumer key from https://developer.odpt.org/ (free).
//              Without it only operators on ODPT's public endpoint are read (Toei).
//   Status pages of operators with no open feed are read by operator-pages.mjs.
//
// A line that no source covers is left out, and the site shows "No live feed".
// If a source fails, its lines are left out too: never report "normal" by default.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { classify, summarise, norm, LEVELS } from './lib/status.mjs';
import { readPages } from './operator-pages.mjs';

const at = p => new URL('../' + p, import.meta.url);
const OP = {
  'JR-East': '東日本旅客鉄道', 'JR-Central': '東海旅客鉄道', 'JR-West': '西日本旅客鉄道', 'JR-Hokkaido': '北海道旅客鉄道', 'JR-Shikoku': '四国旅客鉄道', 'JR-Kyushu': '九州旅客鉄道',
  TokyoMetro: '東京地下鉄', Toei: '東京都', YokohamaMunicipal: '横浜市', TWR: '東京臨海高速鉄道', MIR: '首都圏新都市鉄道', TamaMonorail: '多摩都市モノレール', TokyoMonorail: '東京モノレール', Yurikamome: 'ゆりかもめ',
  Tokyu: '東急電鉄', Odakyu: '小田急電鉄', Keio: '京王電鉄', Seibu: '西武鉄道', Tobu: '東武鉄道', Keikyu: '京浜急行電鉄', Keisei: '京成電鉄', Sotetsu: '相模鉄道', Minatomirai: '横浜高速鉄道', Hokuso: '北総鉄道', ToyoRapid: '東葉高速鉄道', SaitamaRailway: '埼玉高速鉄道',
};
const bare = s => norm(s).replace(/^\d+号線(?=.)/, '').replace(/\(.*?\)/g, '').replace(/本線$/, '線');

/** Builds a lookup from an operator's own line name to the register's line id. */
export function matcher(net) {
  const by = new Map;
  for (const l of [...net.lines].sort((a, b) => (b.svc || 0) - (a.svc || 0))) { // a named service wins over the legal line
    const op = net.ops[l.o].ja, inner = (l.ja.match(/\((.+?)\)/) || [])[1];
    for (const n of [l.ja, inner, ...(l.al || [])]) if (n) for (const k of [norm(n), bare(n)]) if (!by.has(op + k)) by.set(op + k, l.i);
  }
  const single = new Map; for (const l of net.lines) { const o = net.ops[l.o].ja; single.set(o, single.has(o) ? null : l.i); }
  return (op, ja) => { const paren = (ja.match(/[（(](.+?)[)）]/) || [])[1], names = [ja, paren].filter(Boolean); for (const n of names) for (const k of [norm(n), bare(n)]) if (by.has(op + k)) return by.get(op + k); return single.get(op) || null; };
}

/** Converts ODPT TrainInformation records into { lineId: status } plus anything unmatched. */
export function fromOdpt(info, railways, match, src, now = Date.now()) {
  const title = new Map(railways.map(r => [r['owl:sameAs'], r['odpt:railwayTitle']?.ja || r['dc:title'] || ''])), lines = {}, other = [];
  for (const r of info) {
    if (r['dct:valid'] && now - Date.parse(r['dct:valid']) > 30 * 6e4) continue; // expired record
    const text = r['odpt:trainInformationText']?.ja || '', head = r['odpt:trainInformationStatus']?.ja || '';
    const opId = (r['odpt:operator'] || '').split(':')[1], op = OP[opId]; const ja = title.get(r['odpt:railway']); if (!r['odpt:railway'] || ja == null) continue;
    const s = classify(text, head), id = op && match(op, ja), rec = { s, en: summarise(s, text), text, src, at: r['dc:date'] || r['odpt:timeOfOrigin'] };
    if (!id) { if (s !== 'normal') other.push({ ja: `${op || opId} ${ja}`, s, en: rec.en }); continue; }
    const old = lines[id];
    if (!old) lines[id] = rec;
    else if (old.text !== text) { const [a, b] = LEVELS.indexOf(rec.s) < LEVELS.indexOf(old.s) ? [rec, old] : [old, rec]; lines[id] = { ...a, text: b.s === 'normal' ? a.text : `${a.text} ${b.text}` }; }
  }
  return { lines, other };
}

const getJson = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(25000), headers: { accept: 'application/json' } }); if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); };

async function main() {
  const net = JSON.parse(fs.readFileSync(at('site/data/network.json'))), match = matcher(net), key = process.env.ODPT_KEY;
  const out = { generatedAt: new Date().toISOString(), sources: [], lines: {}, other: [] };
  const feeds = [{ name: 'Toei Transportation (ODPT open data, CC BY 4.0)', base: 'https://api-public.odpt.org/api/v4/', q: '' }];
  if (key) feeds.push({ name: 'Public Transportation Open Data Center (ODPT)', base: 'https://api.odpt.org/api/v4/', q: '?acl:consumerKey=' + encodeURIComponent(key) });
  else out.sources.push({ name: 'Public Transportation Open Data Center (ODPT)', ok: false, error: 'not set up yet (needs a free access key)' });
  const pages = readPages();
  await Promise.all(feeds.map(async f => {
    try {
      const [info, rail] = await Promise.all(['odpt:TrainInformation', 'odpt:Railway'].map(t => getJson(f.base + t + f.q)));
      const r = fromOdpt(info, rail, match, f.name.replace(/ \(.*/, '')); f.r = r;
      out.sources.push({ name: f.name, ok: true, count: Object.keys(r.lines).length, at: out.generatedAt });
    } catch (e) { out.sources.push({ name: f.name, ok: false, error: 'could not be read at the last check' }); console.error(f.name, '-', String(e.cause?.code || e.message).replace(key || '\0', '***')); }
  }));
  for (const f of feeds) if (f.r) { out.lines = { ...f.r.lines, ...out.lines }; out.other.push(...f.r.other); }
  const pg = await pages; out.lines = { ...pg.lines, ...out.lines }; // an open feed wins over a web page
  out.sources.push({ name: `Status pages of ${pg.read} operators`, ok: pg.read > 0, count: Object.keys(pg.lines).length, at: out.generatedAt });
  for (const name of pg.failed.sort()) out.sources.push({ name: `${name} status page`, ok: false, error: 'could not be read at the last check' });
  fs.writeFileSync(at('site/data/status.json'), JSON.stringify(out));
  const c = {}; for (const s of Object.values(out.lines)) c[s.s] = (c[s.s] || 0) + 1;
  console.log('status:', Object.keys(out.lines).length, 'of', net.lines.length, 'lines', c, 'unmatched', out.other.length);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
