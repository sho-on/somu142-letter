// 3日間のアルバム（ブラウザと Node の両方から使う。DOM に触れない）
//   日ごとの記録 log[日] = { found: [その日に見つけた id], happi: 法被でいた分, plain: 私服でいた分, places: { 場所: 分 }, ending: Ending を見たか }

// 思い出の品として、アルバムに載せる持ち物
export const MEMENTOS = ['photo', 'portrait', 'map', 'prize'];

export const emptyDayLog = () => ({ found: [], happi: 0, plain: 0, places: {}, ending: false });

// 法被と私服、どちらで長くいたか（'happi' | 'plain' | 'mix'）。記録がなければ法被
export function outfitStyle(logs) {
  let happi = 0, plain = 0;
  for (const l of logs) { if (!l) continue; happi += l.happi; plain += l.plain; }
  const all = happi + plain;
  if (!all) return 'happi';
  const r = happi / all;
  return r >= 0.7 ? 'happi' : r <= 0.3 ? 'plain' : 'mix';
}

// いちばん長くいた場所（ゲーム内で FAVORITE_MIN 分より短い場所は出さない）
export const FAVORITE_MIN = 20;
export function favoritePlace(log) {
  let best = null;
  for (const [place, min] of Object.entries(log?.places ?? {})) if (min >= FAVORITE_MIN && (!best || min > best[1])) best = [place, min];
  return best?.[0] ?? null;
}

const DAY_STYLE = { happi: '法被で過ごした日', plain: '私服で歩いた日', mix: '着替えて回った日' };
const LAST_WORD = {
  happi: '法被で歩き回った3日間。来場者の笑顔を、いちばん近くで見ていた。',
  plain: '来場者として歩いた3日間。いつもとは少し違う明大祭が見えた。',
  mix: '法被と私服を行き来した3日間。どちらの明大祭も、ちゃんと知っている。',
};

// アルバムの中身。titleOf(id) … 発見の名前／itemName(id) … 持ち物の名前
export function buildAlbum({ log, days, bag, titleOf, itemName, shown = 3 }) {
  const pages = days.map((d) => {
    const l = log[d.day];
    if (!l) return { label: d.label, date: d.date, walked: false, lines: ['この日は、キャンパスに来なかった。'] };
    const titles = l.found.map(titleOf).filter(Boolean);
    const lines = [];
    lines.push(titles.length ? `${titles.slice(0, shown).join('、')}${titles.length > shown ? ` ほか ${titles.length - shown} つ` : ''}` : 'のんびり歩いた一日。');
    const place = favoritePlace(l);
    lines.push(place ? `${DAY_STYLE[outfitStyle([l])]}・よくいた場所は ${place}` : DAY_STYLE[outfitStyle([l])]);
    return { label: d.label, date: d.date, walked: true, lines };
  });
  const logs = days.map((d) => log[d.day]);
  const style = outfitStyle(logs);
  const words = [LAST_WORD[style]];
  if (logs.some((l) => l?.ending)) words.push('最後の Ending には、3日間の写真が映っていた。');
  const keep = MEMENTOS.filter((id) => bag.has(id)).map(itemName);
  if (keep.length) words.push(`思い出の品：${keep.join('、')}`);
  return { pages, style, words };
}

// 保存データから読み直す（壊れた値は捨てる）
export function normalizeLog(raw, { days, found }) {
  const log = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return log;
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
  for (let d = 1; d <= days; d++) {
    const r = raw[d];
    if (!r || typeof r !== 'object') continue;
    const places = {};
    if (r.places && typeof r.places === 'object' && !Array.isArray(r.places)) {
      for (const [k, v] of Object.entries(r.places)) if (typeof k === 'string' && k && num(v) > 0) places[k] = num(v);
    }
    log[d] = {
      found: Array.isArray(r.found) ? [...new Set(r.found.filter((id) => found.has(id)))] : [],
      happi: num(r.happi), plain: num(r.plain), places, ending: r.ending === true,
    };
  }
  return log;
}
