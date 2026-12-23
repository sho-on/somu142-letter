// 発見ノートの中身（ブラウザと Node の両方から使う。DOM に触れない）
//
// 札や模擬店を調べるだけでは発見にならない。発見は 6 つの種類に分ける。
//   iin    … 委員のできごと（法被で、決まった時・場所で。game-events.js）
//   raijo  … 来場者のできごと（私服で。game-events.js）
//   stage  … ステージの演目（演目の種類ごと。演目中のステージを調べると見られる）
//   hito   … 人（話の登場人物に話しかける）
//   himitsu… ひみつの場所（そのマスに行くと見つかる。日や時刻が決まっているものもある）
//   asobi  … 寄り道の遊び（ミニゲームを遊ぶ）
import { GOODS_DISCOVERY } from './game-goods.js';
import { BUILDING_FLOORS } from './game-maps.js';
import { TIMETABLE, VENUES } from './game-timetable.js';
import { EVENTS, eventDiscovery } from './game-events.js';

export const CATEGORIES = [
  { id: 'iin', name: '委員' },
  { id: 'raijo', name: '来場者' },
  { id: 'stage', name: 'ステージ' },
  { id: 'hito', name: '人' },
  { id: 'himitsu', name: 'ひみつ' },
  { id: 'asobi', name: '遊び' },
  { id: 'sashiire', name: '差し入れ' },
];

const areaOf = (map) => (map.outdoor ? '屋外' : BUILDING_FLOORS[map.building]?.name ?? map.name);

// 演目の発見（演目の種類ごと。実行委員会の企画は、その日の名前で）
export function showDiscovery(show) {
  return { id: `stage:${show.title}`, cat: 'stage', title: show.title, area: 'ステージ' };
}

// 全部の発見の一覧（ノートの「？？？」の数に使う）
export function buildCatalog(maps, { npcs, secrets, games }) {
  const list = new Map();
  const add = (d) => { if (d && !list.has(d.id)) list.set(d.id, d); };
  for (const ev of EVENTS) add(eventDiscovery(ev));
  for (const venues of Object.values(TIMETABLE)) {
    for (const [venue, shows] of Object.entries(venues)) {
      for (const sh of shows) add({ ...showDiscovery(sh), hint: sh.staff ? `${VENUES[venue]}で` : null });
    }
  }
  for (const n of npcs) add({ id: `hito:${n.id}`, cat: 'hito', title: n.name, area: areaOf(maps[n.map]) });
  for (const s of secrets) add({ id: `himitsu:${s.id}`, cat: 'himitsu', title: s.title, area: areaOf(maps[s.map]), hint: s.hint });
  for (const g of games) add({ id: `asobi:${g.id}`, cat: 'asobi', title: g.title, area: g.area, hint: '法被で、係の人に話しかける' });
  for (const n of npcs.filter((x) => x.thanks)) add({ id: `sashiire:${n.id}`, cat: 'sashiire', title: `${n.name}に差し入れ`, area: areaOf(maps[n.map]), hint: '食べ物やお菓子を持って、話しかける' });
  add(GOODS_DISCOVERY);
  return [...list.values()];
}

// ひみつの場所が、その日のその時刻に見られるか（when: { days?, from?, until? }）
export function secretOpen(secret, day, minutes) {
  const w = secret.when ?? {};
  if (w.days && !w.days.includes(day)) return false;
  if (w.from && minutes < toMinutes(w.from)) return false;
  if (w.until && minutes >= toMinutes(w.until)) return false;
  return true;
}
const toMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

// 名前の入力を、画面に出してよい形にそろえる（前後の空白と制御文字を除き、8 文字まで）
export const NAME_MAX = 8;
export function cleanName(raw) {
  // eslint-disable-next-line no-control-regex
  return [...String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, NAME_MAX).join('');
}
