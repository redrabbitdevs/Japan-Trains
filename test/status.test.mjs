import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, summarise, norm } from '../scripts/lib/status.mjs';

const cases = [
  ['現在、平常通り運転しています。', '', 'normal'],
  ['現在､事故･遅延に関する情報はありません。', '', 'normal'],
  ['', '', 'normal'],
  ['山手線は、人身事故の影響で、内回り電車に遅れがでています。', '', 'delay'],
  ['大雨の影響で、運転を見合わせています。', '', 'suspended'],
  ['人身事故の影響で運転を見合わせていましたが、10:20頃、運転を再開し、列車に遅れが出ています。', '', 'delay'],
  ['大雪の影響で、一部列車が運休となっています。', '', 'partial'],
  ['車両点検の影響で、東京メトロ千代田線との直通運転を中止しています。', '', 'partial'],
  ['強風の影響で、列車に遅れや運休が発生しています。', '', 'delay'],
  ['台風の接近に伴い、明日は運転を取りやめる可能性があります。', '', 'notice'],
  ['大雨の影響で運転を見合わせています。運転再開は15時30分頃の見込みです。', '', 'suspended'],
  ['踏切事故の影響で、現在もA駅〜B駅間の運転を見合わせています。', '運転見合わせ', 'suspended'],
];
for (const [text, head, want] of cases) test(`classify: ${text || '(empty)'}`, () => assert.equal(classify(text, head), want));

test('summaries carry delay length, cause and resumption time', () => {
  assert.equal(summarise('delay', '信号トラブルの影響で、最大30分程度の遅れが出ています。'), 'Trains delayed by about 30 min due to a signal problem');
  assert.match(summarise('suspended', '大雨の影響で運転を見合わせています。運転再開は15時30分頃の見込みです。'), /heavy rain; expected to resume around 15:30/);
});
test('norm folds width, dots and JR prefix', () => assert.equal(norm('ＪＲ中央・総武線'), norm('中央総武線')));
