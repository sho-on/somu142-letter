// 保存データの形（ブラウザと Node の両方から使う。DOM に触れない）
//   { v, chapter, step, got: [そのステップで拾った物の id], cleared: { [章の id]: true } }

export const SAVE_V = 1;

// 読み込んだ保存データを、今の話の構成で使える形に直す。使えなければ null
export function normalizeSave(raw, story) {
  const ch = Object.hasOwn(story, raw?.chapter ?? '') ? story[raw.chapter] : null;
  if (raw?.v !== SAVE_V || !ch) return null;
  // 話の構成が変わって範囲外になったステップは、その章の最初から
  const step = Number.isInteger(raw.step) && raw.step >= 0 && raw.step < ch.steps.length ? raw.step : 0;
  const cleared = raw.cleared && typeof raw.cleared === 'object' && !Array.isArray(raw.cleared) ? raw.cleared : {};
  // 探し物の途中なら、拾った物のうち今のステップにある物だけ残す（got がない古い保存データは、まだ何も拾っていない）
  const ids = new Set((ch.steps[step].goal?.collect ?? []).map((it) => it.id));
  const got = Array.isArray(raw.got) ? [...new Set(raw.got.filter((id) => typeof id === 'string' && ids.has(id)))] : [];
  return { v: SAVE_V, chapter: raw.chapter, step, got, cleared };
}
