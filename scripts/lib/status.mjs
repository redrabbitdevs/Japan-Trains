// Turns Japanese operator notices into a status level and an English summary.

/** Worst first. The site uses the same keys. */
export const LEVELS = ['suspended', 'partial', 'delay', 'notice', 'normal', 'nofeed'];

const NORMAL = /平常(?:どおり|通り|運転)|通常(?:どおり|通り)|遅延.{0,4}(?:情報)?は?(?:ありません|ございません)|現在、?\d*分?以上の遅れはありません|事故・?遅延.*ありません/;
const PARTIAL = /一部(?:の)?(?:列車|区間|電車)?[^。]{0,14}(?:運休|運転を?見合わせ|運転を?取り?(?:やめ|止め))|部分運休|直通運転を?(?:中止|見合わせ|取り?やめ)|折返し運転|運転本数を(?:減|少な)|間引/;
const RESUMED = /運転を?再開|見合わせていましたが|再開しました/;
const SUSPENDED = /運転(?:を)?見合わせ|運転を?(?:取り?やめ|中止|休止)|全(?:線|区間)[^。]{0,8}運休|終日運休|運休して/;
const DELAY = /遅れ|遅延|ダイヤが?(?:大幅に)?(?:乱れ|みだれ)/;
const PLANNED = /計画運休|(?:可能性が|予定(?:です|して)|見込み)/;

/**
 * @param {string} text  notice body
 * @param {string} [head] short status label, e.g. "列車遅延", when the source has one
 */
export function classify(text = '', head = '') {
  const t = (head + ' ' + text).normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!t) return 'normal';
  if (NORMAL.test(t) && !SUSPENDED.test(t.replace(/見合わせていましたが/g, ''))) return 'normal';
  if (/^運転見合わせ/.test(head)) return PARTIAL.test(text) ? 'partial' : 'suspended';
  if (/^列車遅延/.test(head)) return 'delay';
  // "Services were suspended but have resumed" is a delay, not a suspension.
  const now = t.replace(/[^。]*見合わせていましたが、?/g, '');
  if (RESUMED.test(t) && !SUSPENDED.test(now.replace(/[^。]*(?:見込み|再開)[^。]*。?/g, ''))) return 'delay';
  if (PARTIAL.test(now)) return 'partial';
  if (PLANNED.test(now) && !/見合わせてい|運休してい|遅れてい|遅れが(?:出|で)/.test(now)) return 'notice';
  if (SUSPENDED.test(now)) return 'suspended';
  if (DELAY.test(now)) return 'delay';
  if (/運休/.test(now)) return 'partial';
  return 'notice';
}

// Longest and most specific phrases first.
const CAUSES = [
  ['人身事故', 'a person struck by a train'], ['踏切事故', 'a level-crossing accident'], ['踏切', 'a level-crossing problem'],
  ['車両(?:の)?(?:故障|不具合|トラブル|点検|確認)', 'a train fault or inspection'], ['信号', 'a signal problem'],
  ['ポイント|分岐器', 'a points failure'], ['架線|電気設備', 'an overhead line or electrical fault'], ['停電', 'a power cut'],
  ['ドア', 'a door problem'], ['ホームドア', 'a platform-door problem'], ['線路(?:内)?(?:に)?(?:人|支障|立ち?入)', 'a trespasser or obstruction on the track'],
  ['線路(?:の)?(?:点検|確認)|安全確認', 'a safety check'], ['工事|保守', 'engineering work'], ['地震', 'an earthquake'], ['津波', 'a tsunami warning'],
  ['台風', 'a typhoon'], ['大雪|降雪|積雪|雪', 'snow'], ['強風|暴風', 'strong wind'], ['大雨|豪雨|雨', 'heavy rain'],
  ['土砂|落石|倒木|倒竹', 'a landslide, rockfall or fallen tree'], ['雷', 'lightning'], ['(?:鹿|シカ|熊|クマ|イノシシ|動物)', 'an animal on the track'],
  ['急病', 'a passenger taken ill'], ['旅客(?:トラブル|対応)|お客[さ様]', 'a passenger incident'], ['混雑', 'crowding'],
  ['火災|沿線火災|発煙', 'a fire near the line'], ['落とし物|異物|支障物', 'an object on the track'], ['ストライキ', 'a strike'], ['災害', 'disaster damage'],
].map(([r, en]) => [new RegExp(r), en]);

export const causeOf = t => CAUSES.find(([r]) => r.test(t))?.[1] ?? null;

const LEAD = {
  suspended: 'Service suspended', partial: 'Part of the service cancelled', delay: 'Trains delayed',
  notice: 'Service notice', normal: 'Running normally', nofeed: 'No live feed',
};

export function summarise(level, text = '') {
  if (level === 'normal' || level === 'nofeed') return LEAD[level];
  const t = text.normalize('NFKC'), cause = causeOf(t);
  const mins = t.match(/(?:最大|約|およそ)?\s*(\d{1,3})\s*分(?:程度|以上|ほど)?の?(?:遅れ|遅延)/);
  const resume = t.match(/(?:運転)?再開(?:見込み?)?(?:時刻)?[はも、]*\s*(\d{1,2})(?:時|:)\s*(\d{2})?/);
  let s = LEAD[level];
  if (level === 'delay' && mins) s += ` by about ${mins[1]} min`;
  if (cause) s += (level === 'notice' ? ': ' : ' due to ') + cause;
  if (resume && level !== 'normal') s += `; expected to resume around ${resume[1]}:${resume[2] || '00'}`;
  return s;
}

/** Comparable form of a Japanese line name. */
export const norm = s => (s || '').normalize('NFKC')
  .replace(/[\s・･「」\[\]【】〔〕]/g, '').replace(/[~〜～]/g, '-').replace(/ケ/g, 'ヶ').replace(/^JR/, '');
