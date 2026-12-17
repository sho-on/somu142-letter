// 保存データの形（ブラウザと Node の両方から使う。DOM に触れない）
//   { v, chapter, step, cleared: { [章の id]: true } }

export const SAVE_V = 1;

// 読み込んだ保存データを、今の話の構成で使える形に直す。使えなければ null
export function normalizeSave(raw, story) {
  const ch = Object.hasOwn(story, raw?.chapter ?? '') ? story[raw.chapter] : null;
  if (raw?.v !== SAVE_V || !ch) return null;
  // 話の構成が変わって範囲外になったステップは、その章の最初から
  const step = Number.isInteger(raw.step) && raw.step >= 0 && raw.step < ch.steps.length ? raw.step : 0;
  const cleared = raw.cleared && typeof raw.cleared === 'object' && !Array.isArray(raw.cleared) ? raw.cleared : {};
  return { v: SAVE_V, chapter: raw.chapter, step, cleared };
}
