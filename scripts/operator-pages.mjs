// Reads the public status pages of operators that publish no open feed.
//
// Used only where robots.txt allows it and neither the page nor the site's terms bar reuse of the status.
// Checked 2026-12-27; operators left out, and why, are listed in docs/DESIGN.md. For every page we keep the
// status level, our own English wording and a link. The operator's text is never stored or shown.
//
// Each reader returns [[lineIds, statusText], ...]. Text that is not recognised is an error, never "normal".
import { classify, summarise, LEVELS } from './lib/status.mjs';

// "There are no delays of 10 minutes or more" mentions delays but is good news, so it is taken out first.
const NONE = /[^。\/]*(?:(?:遅れ|遅延)(?:等の情報)?は[^。\/]*(?:あり|ござい|発生してい|発生しており)ません|状況は登録されて(?:い|おり)ません)。?/g;
const FINE = /[^。、\/]*(?:平常|通常(?:どおり|通り|運))[^。\/]*。?/g;
const TROUBLE = /運休|見合わせ|遅れ|遅延|乱れ|中止|取り?やめ|再開|代行/;
const one = (re, ...ids) => t => [[ids, t.match(re)?.[1]]];
const each = (...pairs) => t => pairs.map(([re, ...ids]) => [ids, t.match(re)?.[1]]);

export const PAGES = [
  { name: 'JR Shikoku', min: 30, url: 'https://www.jr-shikoku.co.jp/info/', named: { 'yosan-line': '予讃線', 'dosan-line': '土讃線', 'kotoku-line': '高徳線', 'tokushima-line': '徳島線', 'mugi-line': '牟岐線', 'naruto-line': '鳴門線', 'uchiko-line': '内子線', 'yodo-line': '予土線', 'honshi-bisan-line-shikoku-side': '本四備讃線|瀬戸大橋線' },
    read: t => t.match(/(?:^|\/ )([^/]*遅れ等の情報はありません[^/]*)/) || t.match(/列車運行情報 \/ (.*?) \/ ご利用上のご注意/), skip: /[^/]*工事に伴う[^/]*(?:\/ こちら \/ [^/]*)?/g },
  { name: 'Nankai Electric Railway', min: 20, url: 'https://www.nankai.co.jp/traffic.html', api: 'https://www.nankai.co.jp/api/v1/nocache/traffic_status', named: { 'nankai-main-line': '南海本線|南海線', 'nankai-koya-line': '高野線', 'nankai-semboku-line': '泉北線', 'nankai-airport-line': '空港線', 'nankai-kada-line': '加太線', 'nankai-takashinohama-line': '高師浜線', 'nankai-tanagawa-line': '多奈川線', 'nankai-wakayamako-line': '和歌山港線', 'koyasan-cable': '鋼索線|ケーブル' }, json: j => [0, j.message_ja] },
  { name: 'Nagoya Municipal Subway', min: 10, url: 'https://www.kotsu.city.nagoya.jp/rp/emergency/', api: 'https://www.kotsu.city.nagoya.jp/datas/latest_traffic.json', json: j => [['H', 'nagoya-subway-higashiyama-line'], ['M', 'nagoya-subway-meijo-line', 'nagoya-subway-meiko-line'], ['T', 'nagoya-subway-tsurumai-line'], ['S', 'nagoya-subway-sakura-dori-line'], ['K', 'nagoya-subway-kamiiida-line']].map(([k, ...ids]) => [ids, j.filter(r => r.rosen_id === k + '_LINE').map(r => r.traffic_title).join(' ')]) },
  { name: 'Sapporo Municipal Subway', min: 10, url: 'https://operationstatus.city.sapporo.jp/unkojoho/', read: each([/南北線 \/ (.+?) \/ 東西線/, 'sapporo-subway-namboku-line'], [/東西線 \/ (.+?) \/ 東豊線/, 'sapporo-subway-tozai-line'], [/東豊線 \/ (.+?) \/ 運行情報の詳細/, 'sapporo-subway-toho-line']) },
  { name: 'Sendai Subway', min: 30, url: 'https://www.kotsu.city.sendai.jp/unkou', read: each([/地下鉄 \/ 南北線 \/ (.+?) \/ 地下鉄/, 'sendai-subway-namboku-line'], [/地下鉄 \/ 東西線 \/ (.+?) \/ 確認方法/, 'sendai-subway-tozai-line']) },
  { name: 'South Hokkaido Railway', url: 'https://www.shr-isaribi.jp/', read: one(/閉じる \/ ([^/]+?) (?:／|\/)/, 'isaribi-tetsudo-line') },
  { name: 'Abukuma Express', url: 'https://www.abukyu.co.jp/', read: one(/運行情報 \/ ([^/]+?) \/ 時刻/, 'abukuma-express-line') },
  { name: 'Aizu Railway', url: 'https://aizutetsudo.jp/', read: one(/運行状況 \/ \d+月\d+日 \/ (.+?) \/ 喜多方/, 'aizu-line') },
  { name: 'Kashima Rinkai Railway', url: 'https://www.rintetsu.co.jp/', read: one(/運行情報 \/ ([^/]*大洗鹿島線[^/]*)/, 'oarai-kashima-line') },
  { name: 'Chichibu Railway', url: 'https://www.chichibu-railway.co.jp/', read: one(/運行情報 \/ ([^/]+?) \/ 運行情報twitter/i, 'chichibu-main-line') },
  { name: 'Toyo Rapid Railway', url: 'https://www.toyokosoku.co.jp/station/unkou', read: one(/内容 \/ \d+月\d+日 \/ \d+時\d+分 \/ ([^/]+)/, 'toyo-rapid-line') },
  { name: 'Chiba Urban Monorail', url: 'https://chiba-monorail.co.jp/', read: one(/運行状況 \/ ([^/]+?) \/ 遅延証明書/, 'chiba-urban-monorail-line-1', 'chiba-urban-monorail-line-2') },
  { name: 'Tama Monorail', url: 'https://www.tama-monorail.co.jp/operation/', api: 'https://www.tama-monorail.co.jp/api/operation/status.json', json: j => [[['tama-toshi-monorail-line'], `${j.status_label || ''} ${j.message || ''}`]] },
  { name: 'Yokohama Minatomirai Railway', url: 'https://www.mm21railway.co.jp/', read: one(/現在の運行状況 \/ ([^/]+?) \/ 遅延証明書/, 'minatomirai-line') },
  { name: 'Yokohama Seaside Line', url: 'https://www.seasideline.co.jp/guidance/train_info/', read: one(/只今の運行状況 \/ [^/]+現在 \/ (.+?) \/ 振替輸送/, 'kanazawa-seaside-line') },
  { name: 'Enoden', url: 'https://www.enoden.co.jp/', read: one(/電車 \/ ([^/]+?) \/ 遅延証明書/, 'enoshima-electric-railway-line') },
  { name: 'Fujikyu Railway', url: 'https://www.fujikyu-railway.jp/', read: one(/富士急行線各駅停車 \/ ([^/]+)/, 'fujikyuko-otsuki-line', 'fujikyuko-kawaguchiko-line') },
  { name: 'Shinano Railway', url: 'https://www.shinanorailway.co.jp/', read: one(/運行情報 \/ ([^/]+?) \/ 現在の運行状況/, 'shinano-railway-line', 'kita-shinano-line') },
  { name: 'Nagano Electric Railway', url: 'https://www.nagaden-net.co.jp/', read: one(/運行状況 \/ ([^/]+?) \/ [0-9０-９]+月[0-9０-９]+日/, 'nagano-line') },
  { name: 'Echigo Tokimeki Railway', min: 30, url: 'https://www.echigo-tokimeki.co.jp/traininfo/', read: each([/運行状況 \/ 妙高はねうまライン \/ (.+?) \/ 日本海/, 'myoko-haneuma-line'], [/日本海ひすいライン \/ (.+?) \/ ▼/, 'nihonkai-hisui-line']) },
  { name: 'Echizen Railway', url: 'https://www.echizen-tetudo.co.jp/', read: each([/勝山永平寺線 \/ ([^/]+?) \/ 三国芦原線/, 'katsuyama-eiheiji-line'], [/三国芦原線 \/ ([^/]+?) \/ フェニックス/, 'mikuni-awara-line']) },
  { name: 'Fukui Railway', min: 30, url: 'https://fukutetsu.jp/', read: one(/電車運行情報 \/ (.+?) \/ ⇒/, 'fukubu-line') },
  { name: 'Osaka Monorail', min: 20, url: 'https://www.osaka-monorail.co.jp/', read: one(/運行状況 \/ ([^/]+?) \/ おおむね/, 'osaka-monorail-main-line', 'osaka-monorail-saito-line') },
  { name: 'Astram Line', url: 'https://www.astramline.co.jp/', read: one(/運行情報 \/ ([^/]+?) \/ 遅延証明書/, 'astram-line') },
  { name: 'Kitakyushu Monorail', min: 30, url: 'https://www.kitakyushu-monorail.co.jp/', read: one(/運行情報 \/ ([^/※]+)/, 'kitakyushu-monorail-kokura-line') },
  { name: 'Kagoshima City Tram', url: 'https://www.kotsu-city-kagoshima.jp/', read: each([/●1系統 \/ [^/]+ \/ ([^/]+)/, 'daiikki-line', 'taniyama-line'], [/●2系統 \/ [^/]+ \/ ([^/]+)/, 'dainiki-line', 'toso-line']) },
  { name: 'Yui Rail', url: 'https://www.yui-rail.co.jp/', api: 'https://www.yui-rail.co.jp/common/json/data/operation_info.json', json: j => [[['yui-rail'], (j.ja || j.jp)?.text]] },
];

export function flatten(html) {
  const ent = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"' };
  return html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '\n').replace(/&(?:#(\d+)|(\w+));/g, (m, n, w) => n ? String.fromCodePoint(+n) : ent[w] ?? m)
    .normalize('NFC').split('\n').map(x => x.replace(/[\s\u3000\ufeff]+/g, ' ').trim()).filter(Boolean).join(' / ');
}

/** Level for one status text, or null when it is not something we recognise. */
export function judge(text) {
  const t = (text || '').normalize('NFKC').trim(); if (!t) return null;
  const left = t.replace(NONE, ''), rest = left.replace(FINE, '');
  if (TROUBLE.test(left)) { const s = classify(TROUBLE.test(rest) ? rest : left); return s === 'normal' ? 'notice' : s; }
  return rest !== t ? 'normal' : /お知らせ/.test(t) ? 'notice' : null;
}

/** Turns one page's body into { lineId: record }. Throws when the page has no recognisable status. */
export function fromPage(p, body) {
  let got;
  if (p.named) { // one text for the whole operator: attribute it to the lines it names
    const m = p.api ? p.json(JSON.parse(body)) : p.read(flatten(body)), all = Object.keys(p.named); let t = m?.[1] || '';
    if (judge(t) !== 'normal' && p.skip) t = t.replace(p.skip, ' ');
    const hit = judge(t) === 'normal' ? [] : all.filter(id => new RegExp(p.named[id]).test(t)); got = [[hit.length ? hit : all, t, !hit.length]];
  } else got = p.api ? p.json(JSON.parse(body)) : p.read(flatten(body));
  const out = {};
  for (const [ids, text, vague] of got) {
    let s = judge(text); if (!s) continue;
    let en = s === 'normal' ? (p.min ? `No delays of ${p.min} minutes or more reported` : 'Running normally') : s === 'notice' ? 'The operator has posted a service notice' : summarise(s, text);
    if (vague && s !== 'normal') { s = 'notice'; en = 'The operator reports disruption on its network. Check which lines'; }
    for (const id of ids) if (!out[id] || LEVELS.indexOf(s) < LEVELS.indexOf(out[id].s)) out[id] = { s, en, src: p.name, url: p.url };
  }
  if (!Object.keys(out).length) throw Error('status not recognised');
  return out;
}

const get = u => fetch(u, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; train-status-page/1.0)' } });
async function body(u) {
  const r = await get(u).catch(() => get(u)); if (!r.ok) throw Error('HTTP ' + r.status); // one retry on a dropped connection
  const b = await r.arrayBuffer(); for (const e of ['utf-8', 'shift_jis', 'euc-jp']) try { return new TextDecoder(e, { fatal: true }).decode(b); } catch { } return new TextDecoder().decode(b);
}
export async function readPages(pages = PAGES) {
  const lines = {}, failed = [];
  await Promise.all(pages.map(async p => { try { Object.assign(lines, fromPage(p, await body(p.api || p.url))); } catch (e) { failed.push(p.name); console.error(p.name, '-', e.cause?.code || e.message); } }));
  return { lines, failed, read: pages.length - failed.length };
}
