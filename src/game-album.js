// 日ごとの記録（ブラウザと Node の両方から使う。DOM に触れない）。3日目の終わりのセリフ（法被・私服どちらが長かったか）に使う
//   日ごとの記録 log[日] = { found: [その日に見つけた id], happi: 法被でいた分, plain: 私服でいた分, places: { 場所: 分 }, ending: Ending を見たか }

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
