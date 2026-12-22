// 発見ノートの中身（ブラウザと Node の両方から使う。DOM に触れない）
//
// キャンパスにある物を調べると「発見」になる。発見は 7 つの種類に分ける。
//   kikaku … 教室や屋外ブースの企画（扉・ブースの札）
//   basho  … 場所（掲示・ベンチ・自販機・閉まっている建物の入口など、名前のある物）
//   gurume … 模擬店（食べ物の種類ごと）
//   stage  … ステージの演目（演目の種類ごと。演目中のステージを調べると見られる）
//   hito   … 人（話の登場人物に話しかける）
//   himitsu… ひみつの場所（そのマスに行くと見つかる。日や時刻が決まっているものもある）
//   asobi  … 寄り道の遊び（ミニゲームを遊ぶ）
import { BUILDING_FLOORS } from './game-maps.js';
import { TIMETABLE, VENUES } from './game-timetable.js';

export const CATEGORIES = [
  { id: 'kikaku', name: '企画' },
  { id: 'basho', name: '場所' },
  { id: 'gurume', name: '模擬店' },
  { id: 'stage', name: 'ステージ' },
  { id: 'hito', name: '人' },
  { id: 'himitsu', name: 'ひみつ' },
  { id: 'asobi', name: '遊び' },
];

// 発見にしない札（中身のない部屋・お手洗いなど）
const SKIP_ROOMS = new Set(['空き教室', '講義室', 'お手洗い', '教員控室', '落とし物']);
// 屋外のテントのうち、食べ物でないもの（企画として数える）
const OUTDOOR_KIKAKU = new Set(['体験', 'フリマ', 'フォトブース', '大抽選会', 'キャンパスツアー', '企業ブース', '企画ガチャ', 'ものづくり']);
// 場所として数える置き物の種類（名前があるものだけ）
const PLACE_TYPES = new Set(['note', 'counter-sign', 'place-sign', 'info', 'door', 'bench', 'vending', 'cafe', 'planter-round']);

const areaOf = (map) => (map.outdoor ? '屋外' : BUILDING_FLOORS[map.building]?.name ?? map.name);

// 置き物 o を調べたときの発見（ならないなら null）
export function discoveryOf(map, o) {
  if (o.type === 'room-door') {
    if (!o.label || o.toilet || SKIP_ROOMS.has(o.label)) return null;
    return { id: `kikaku:${areaOf(map)}:${o.label}`, cat: 'kikaku', title: o.label, area: areaOf(map) };
  }
  if (o.type === 'tent') {
    if (OUTDOOR_KIKAKU.has(o.label)) return { id: `kikaku:屋外:${o.label}`, cat: 'kikaku', title: o.label, area: '屋外' };
    return { id: `gurume:${o.label}`, cat: 'gurume', title: o.label, area: '屋外' };
  }
  const name = o.name ?? o.label;
  if (PLACE_TYPES.has(o.type) && name) {
    return { id: `basho:${areaOf(map)}:${name}`, cat: 'basho', title: name, area: areaOf(map) };
  }
  return null;
}

// 演目の発見（演目の種類ごと。実行委員会の企画は、その日の名前で）
export function showDiscovery(show) {
  return { id: `stage:${show.title}`, cat: 'stage', title: show.title, area: 'ステージ' };
}

// 全部の発見の一覧（ノートの「？？？」の数に使う）
export function buildCatalog(maps, { npcs, secrets, games }) {
  const list = new Map();
  const add = (d) => { if (d && !list.has(d.id)) list.set(d.id, d); };
  for (const map of Object.values(maps)) for (const o of map.objects) add(discoveryOf(map, o));
  for (const venues of Object.values(TIMETABLE)) {
    for (const [venue, shows] of Object.entries(venues)) {
      for (const sh of shows) add({ ...showDiscovery(sh), hint: sh.staff ? `${VENUES[venue]}で` : null });
    }
  }
  for (const n of npcs) add({ id: `hito:${n.id}`, cat: 'hito', title: n.name, area: areaOf(maps[n.map]) });
  for (const s of secrets) add({ id: `himitsu:${s.id}`, cat: 'himitsu', title: s.title, area: areaOf(maps[s.map]), hint: s.hint });
  for (const g of games) add({ id: `asobi:${g.id}`, cat: 'asobi', title: g.title, area: g.area });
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

// 無線の名乗り（遊ぶ人が決めた学年と名前を入れる）
export function callSign({ year, name }) {
  return `運営系統総務局${year}年${name}`;
}

// 名前の入力を、画面に出してよい形にそろえる（前後の空白と制御文字を除き、8 文字まで）
export const NAME_MAX = 8;
export function cleanName(raw) {
  // eslint-disable-next-line no-control-regex
  return [...String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, NAME_MAX).join('');
}
