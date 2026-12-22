// 保存データの形（ブラウザと Node の両方から使う。DOM に触れない）
//   { v, day, minute, at: { map, x, y }, found: [発見の id], today: [その日に見つけた id], cleared: { [日]: true }, name, year }
import { cleanName } from './game-world.js';

export const SAVE_V = 2;
export const YEARS = [1, 2, 3, 4];

// 読み込んだ保存データを、今のゲームで使える形に直す。使えなければ null
//   days … 日の数／ids … 発見の id の一覧（Set）／canStand(map, x, y) … そのマスに立てるか
export function normalizeSave(raw, { days, ids, canStand }) {
  if (!raw || typeof raw !== 'object' || raw.v !== SAVE_V) return null;
  const name = cleanName(raw.name);
  if (!name || !YEARS.includes(raw.year)) return null;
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
  return { v: SAVE_V, day, minute, at, found, today, cleared, name, year: raw.year };
}
