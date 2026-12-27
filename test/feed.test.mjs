import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { matcher, fromOdpt } from '../scripts/fetch-status.mjs';
const net = JSON.parse(fs.readFileSync(new URL('../site/data/network.json', import.meta.url))), m = matcher(net);
test('operator line names map to the register', () => {
  for (const [op, ja, id] of [
    ['東京都', '浅草線', 'toei-asakusa-line'], ['東京都', '東京さくらトラム（都電荒川線）', 'tokyo-sakura-tram-toden-arakawa-line'], ['東京都', '日暮里・舎人ライナー', 'nippori-toneri-liner'],
    ['東京地下鉄', '銀座線', 'tokyo-metro-ginza-line'], ['東京地下鉄', '丸ノ内線', 'tokyo-metro-marunouchi-line'], ['東日本旅客鉄道', '山手線', 'yamanote'], ['東日本旅客鉄道', '京浜東北線・根岸線', 'keihin-tohoku'],
    ['東日本旅客鉄道', '中央・総武線各駅停車', 'chuo-sobu'], ['東日本旅客鉄道', '埼京線・川越線', 'saikyo'], ['首都圏新都市鉄道', 'つくばエクスプレス線', 'tsukuba-express'], ['西日本旅客鉄道', 'JR京都線', 'jr-kyoto'],
  ]) assert.equal(m(op, ja), id, ja);
  assert.equal(m('東日本旅客鉄道', '存在しない線'), null);
});
const rec = (o) => ({ 'odpt:operator': 'odpt.Operator:Toei', 'odpt:railway': 'r:A', 'dct:valid': '2026-01-01T00:10:00Z', ...o });
const rail = [{ 'owl:sameAs': 'r:A', 'odpt:railwayTitle': { ja: '浅草線' } }], now = Date.parse('2026-01-01T00:00:00Z');
test('worst record wins and expired records are ignored', () => {
  const ok = rec({ 'odpt:trainInformationText': { ja: '現在、１５分以上の遅延はありません。' } }), bad = rec({ 'odpt:trainInformationText': { ja: '安全確認のため、一部の列車に運休が発生しています。' }, 'odpt:trainInformationStatus': { ja: '一部列車運休' } });
  assert.equal(fromOdpt([ok], rail, m, 'x', now).lines['toei-asakusa-line'].s, 'normal');
  assert.equal(fromOdpt([ok, bad], rail, m, 'x', now).lines['toei-asakusa-line'].s, 'partial');
  assert.deepEqual(fromOdpt([bad], rail, m, 'x', now + 864e5).lines, {});
});
