import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { PAGES, judge, fromPage, flatten } from '../scripts/operator-pages.mjs';
const ids = new Set(JSON.parse(fs.readFileSync(new URL('../site/data/network.json', import.meta.url))).lines.map(l => l.i)), page = n => PAGES.find(p => p.name === n);
test('status wording is judged correctly', () => {
  for (const [t, want] of [
    ['現在、平常通り運行しております。', 'normal'], ['通常運行中（Normal operation） ', 'normal'], ['現在、10分以上の遅れは発生していません。', 'normal'], ['只今、20分以上の列車の遅れはございません。', 'normal'], ['現在、遅れ等の情報はありません。', 'normal'], ['運行に関する状況は登録されておりません。', 'normal'],
    ['遅延あり', 'delay'], ['大雪のため、全線で運転を見合わせています。', 'suspended'], ['一部の列車に遅延と運休が生じております', 'partial'], ['一部の列車に遅れが発生しています。その他は平常通り運行しています。', 'delay'], ['！ お知らせ', 'notice'],
    ['', null], ['時刻表', null], ['お問い合わせ', null],
  ]) assert.equal(judge(t), want, t);
});
test('a page we cannot read never becomes normal', () => { for (const p of PAGES.filter(p => !p.api)) assert.throws(() => fromPage(p, '<html><p>ページが見つかりません</p><p>平常</p></html>'), p.name); });
test('one line of several can be disrupted', () => {
  const r = fromPage(page('Echizen Railway'), '<dl><dt>勝山永平寺線</dt><dd>遅延あり</dd><dt>三国芦原線</dt><dd>平常運転</dd><dt>フェニックス田原町ライン</dt></dl>');
  assert.equal(r['katsuyama-eiheiji-line'].s, 'delay'); assert.equal(r['mikuni-awara-line'].s, 'normal');
});
test('a network-wide notice is pinned only to the lines it names', () => {
  const n = m => fromPage(page('Nankai Electric Railway'), JSON.stringify({ message_ja: m }));
  assert.deepEqual(Object.keys(n('高野線は大雪のため、運転を見合わせています。')), ['nankai-koya-line']); assert.equal(n('高野線は大雪のため、運転を見合わせています。')['nankai-koya-line'].s, 'suspended');
  const all = Object.values(n('列車に遅れが発生しています。')); assert.equal(all.length, 9); assert.ok(all.every(x => x.s === 'notice'));
});
test('every page points at real lines, and operator text is never kept', () => {
  assert.equal(new Set(PAGES.map(p => p.name)).size, PAGES.length);
  for (const id of fs.readFileSync(new URL('../scripts/operator-pages.mjs', import.meta.url), 'utf8').match(/'[a-z0-9-]+-(?:line(?:-\d)?|cable|side|rail)'|'yui-rail'/g)) assert.ok(ids.has(id.slice(1, -1)), id);
  for (const r of Object.values(fromPage(page('Yui Rail'), '{"jp":{"text":"強風のため、運転を見合わせています。"}}'))) { assert.ok(!('text' in r)); assert.doesNotMatch(r.en, /[ぁ-ん]/); assert.match(r.url, /^https:/); }
  assert.equal(flatten('<p>a&amp;b</p><script>x</script><p>c</p>'), 'a&b / c');
});
