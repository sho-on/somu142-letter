// 保存データの形（ブラウザと Node の両方から使う。DOM に触れない）
//   { v, day, minute, at: { map, x, y }, found: [発見の id], today: [その日に見つけた id], cleared: { [日]: true }, name, happi, bag: [持ち物の id], coins, goods: { [グッズの id]: 個数 }, log: { [日]: アルバム用の記録（game-album.js） } }
import { cleanName } from './game-world.js';
import { normalizeLog } from './game-album.js';

export const SAVE_V = 2;

// 読み込んだ保存データを、今のゲームで使える形に直す。使えなければ null
//   days … 日の数／ids … 発見の id の一覧（Set）／canStand(map, x, y) … そのマスに立てるか
export function normalizeSave(raw, { days, ids, canStand, isItem = () => false, goodsIds = new Set() }) {
  if (!raw || typeof raw !== 'object' || raw.v !== SAVE_V) return null;
  const name = cleanName(raw.name);
  if (!name) return null;
  const day = Number.isInteger(raw.day) && raw.day >= 1 && raw.day <= days ? raw.day : 1;
  const minute = Number.isFinite(raw.minute) && raw.minute >= 0 && raw.minute < 24 * 60 ? raw.minute : null;
  const at = raw.at && typeof raw.at === 'object' && typeof raw.at.map === 'string' && canStand(raw.at.map, raw.at.x, raw.at.y)
    ? { map: raw.at.map, x: raw.at.x, y: raw.at.y } : null;
  // ゲームの中身が変わってなくなった発見は捨てる
  const found = Array.isArray(raw.found) ? [...new Set(raw.found.filter((id) => typeof id === 'string' && ids.has(id)))] : [];
  const cleared = {};
  if (raw.cleared && typeof raw.cleared === 'object' && !Array.isArray(raw.cleared)) {
    for (let d = 1; d <= days; d++) if (raw.cleared[d] === true) cleared[d] = true;
  }
  // その日に見つけた物（found の中にあるものだけ。朝から始めるときは空）
  const today = at && Array.isArray(raw.today) ? [...new Set(raw.today.filter((id) => found.includes(id)))] : [];
  const happi = raw.happi !== false;
  const bag = Array.isArray(raw.bag) ? [...new Set(raw.bag.filter((id) => typeof id === 'string' && isItem(id)))] : [];
  // コインがない古い保存データは、それまでの発見の数だけもらえたことにする
  const coins = Number.isInteger(raw.coins) && raw.coins >= 0 ? raw.coins : found.length;
  const goods = {};
  if (raw.goods && typeof raw.goods === 'object' && !Array.isArray(raw.goods)) {
    for (const [id, n] of Object.entries(raw.goods)) if (goodsIds.has(id) && Number.isInteger(n) && n > 0) goods[id] = n;
  }
  const log = normalizeLog(raw.log, { days, found: new Set(found) });
  return { v: SAVE_V, day, minute, at, found, today, cleared, name, happi, bag, coins, goods, log };
}
