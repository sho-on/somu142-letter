// 和泉キャンパスの3日間（明大祭のゲーム）本体
//
// やらなければいけないことはなく、キャンパスを歩いて「発見」を集める。
// 時計は歩いているうちに進み、控室の先輩に声をかけるとその日が終わる。
import { MAPS, BUILDING_FLOORS, audienceSpots } from './game-maps.js';
import { arrivalStair, findPath, nearestReachable, pathToAdjacent, walkable, escortGoal, distToRect } from './game-path.js';
import {
  NPCS, LOOKS, SECRETS, GAMES, ESCORT_PLACES, DAY_TEXT, DAY_START, DAY_CLOSE,
  AMBIENT_LINES, STAFF_LINES, STAFF_PLAIN_LINES, SHOP_LINES, EVENING_LINES, NIGHT_VISITOR_LINES, CLEANUP_LINES, talkFor,
} from './game-story.js';
import { DAYS, VENUES, TIMETABLE, stageStatus, toMin } from './game-timetable.js';
import { CATEGORIES, buildCatalog, showDiscovery, secretOpen, cleanName } from './game-world.js';
import { GOODS, GOODS_IDS, COIN_PER_FIND, GOODS_DISCOVERY, goodsOf, drawGoods, drawGoodsIcon, goodsCount, goodsComplete } from './game-goods.js';
import { EVENTS, FOOD_PREFIX, isFood, isItem, itemName, itemDesc, eventOpen, eventsFor, isFoodTent, isKikakuRoom, START_ITEMS } from './game-events.js';
import { T, renderMapLayer } from './game-sprites.js';
import { createDialog } from './game-dialog.js';
import { SAVE_V, normalizeSave } from './game-save.js';
import { createRenderer } from './game-render.js';
import { createMinigames } from './game-minigames.js';
import { emptyDayLog, outfitStyle } from './game-album.js';
import { crowdCount, planQueues } from './game-crowd.js';

const $ = (id) => document.getElementById(id);
const els = {
  view: $('view'), hud: $('hud'), clock: $('clock'), objective: $('objective'), route: $('route'), place: $('place'),
  dialog: $('dialog'), who: $('who'), line: $('line'),
  floors: $('floors'), floorsTitle: $('floors-title'), floorsList: $('floors-list'), floorsCancel: $('floors-cancel'),
  title: $('title'), btnContinue: $('btn-continue'), btnDay: $('btn-day'), closed: $('closed'), titleButtons: $('title-buttons'),
  end: $('end'), btnEndNote: $('btn-end-note'), endDay: $('end-day'), endFound: $('end-found'), endAruaru: $('end-aruaru'), endTitle: $('end-title'), endNote: $('end-note'),
  btnNext: $('btn-next'), btnTitle: $('btn-title'), dayPick: $('day-pick'), fade: $('fade'),
  mg: $('mg'),
  btnNote: $('btn-note'), btnBag: $('btn-bag'), noteTitle: $('note-title'), note: $('note'), noteTotal: $('note-total'), noteTabs: $('note-tabs'), noteList: $('note-list'), noteClose: $('note-close'),
  nameForm: $('name-form'), nameBox: $('name-box'), nameInput: $('name-input'), namePreview: $('name-preview'), nameWarn: $('name-warn'), nameCancel: $('name-cancel'),
};
const DEBUG = new URLSearchParams(location.search).has('debug');
// 確認パネル（ワープ・時刻・着替えなど）。?check=1 か、デモのページの <meta name="game:check"> があるときだけ出す
const CHECK_PANEL = new URLSearchParams(location.search).has('check') || !!document.querySelector('meta[name="game:check"]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
const DIR = { down: 0, left: 1, right: 2, up: 3 };
const STEP_MS = 130; // 1 マス歩く時間（主人公）。キャンパスを広げたぶん少し速く
const WANDER_STEP_MS = 320; // 通りすがりの人が 1 マス歩く時間
const WANDER_MAX_NODES = 200; // 通りすがりの人の経路探索で調べるマスの上限
const WANDER_MAX_STEPS = 10;
const VISITOR_COUNT = 96; // ふつうの時間の、屋外を歩く人の数（朝・お昼・夜で増減する。game-crowd.js）
// 人を足したり減らしたりするのは、主人公からこのマス数より離れた所だけ（目の前で消えないように）
const CROWD_FAR = 8;
// 一般公開が終わったあと、模擬店のあたりで片付けをする実行委員の数
const CLEANUP_COUNT = 8;
// 夕方のひとことに変わる時刻
const EVENING_MIN = 16 * 60; // 10 月末は日が暮れるのが早い
// 建物の中の通りすがりの人（上限と、何マスに 1 人か）
const INDOOR_VISITOR_MAX = 24;
// 建物ごとの、ふつうの時間の 1 つの階の人数（ラーニングスクエアがいちばん多い）。今いる階の人だけを動かすので、増やしても重くなりにくい
const INDOOR_VISITORS = { ls: 10, media: 6, ichi: 6 };
// 階ごとに多めにする所（ラーニングスクエア 1F は入口の階で、人が集まる）
const INDOOR_VISITORS_BY_MAP = { ls1: 16 };
const INDOOR_TILES_PER_VISITOR = 120;
// ステージ前の観客の人数（演目中／もうすぐ始まる）と「もうすぐ」の幅（分）
const AUDIENCE_NOW = 12;
const AUDIENCE_SOON = 4;
const AUDIENCE_SOON_MIN = 40;
// ゲーム内の 1 分にかかる時間（ミリ秒）
const MS_PER_MINUTE = 1000; // 10:00〜18:00 がおよそ 8 分。会話や移動を入れて、1 日 10〜15 分で遊べる
// 何分ごとに、観客の入れかえと保存をするか
const REFRESH_EVERY_MIN = 10;
// ひみつの場所が光って見える距離（マス）
const SECRET_GLOW = 3;
// 演目の始まる何分前に知らせるか・知らせを出しておく時間（ミリ秒）
const SHOW_NOTICE_MIN = 15;
const NOTICE_MS = 4000;
const DAY_COUNT = DAYS.length;
const START_MIN = toMin(DAY_START);
const CLOSE_MIN = toMin(DAY_CLOSE);

// ---------------------------------------------------------------- 公開期間
const closeIso = document.documentElement.dataset.close;
if (/^\d{4}-\d{2}-\d{2}$/.test(closeIso ?? '') && Date.now() > new Date(`${closeIso}T23:59:59+09:00`).getTime()) {
  els.titleButtons.hidden = true;
  els.closed.hidden = false;
}

// ---------------------------------------------------------------- 発見ノートの一覧
const GAME_LIST = Object.entries(GAMES).map(([id, g]) => ({ id, ...g }));
const CATALOG = buildCatalog(MAPS, { npcs: NPCS, secrets: SECRETS, games: GAME_LIST });
const CATALOG_IDS = new Set(CATALOG.map((d) => d.id));

// ---------------------------------------------------------------- 保存
const SAVE_KEY = 'happi-days-save';
const canStand = (id, x, y) => !!MAPS[id] && Number.isInteger(x) && Number.isInteger(y) && walkable(MAPS[id], x, y) && !MAPS[id].trigger[y * MAPS[id].w + x];
function loadSave() {
  try {
    return normalizeSave(JSON.parse(localStorage.getItem(SAVE_KEY)), { days: DAY_COUNT, ids: CATALOG_IDS, canStand, isItem, goodsIds: GOODS_IDS });
  } catch {
    return null; // 保存できない／壊れている環境では保存なしで遊ぶ
  }
}
// at: null なら、次に始めるときはその日の朝から
function writeSave({ day = game.day, minute = Math.floor(game.minute), at = game.map && game.player ? { map: game.map.id, x: game.player.x, y: game.player.y } : null } = {}) {
  if (!game.name || game.dayOver) return; // 1 日を終えたあとは保存しない
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: SAVE_V, day, minute: at ? minute : null, at, found: [...game.found], today: at ? game.today.map((d) => d.id) : [], cleared: game.cleared, name: game.name,
      happi: game.happi, bag: [...game.bag], coins: game.coins, goods: game.goods, log: game.log,
    }));
  } catch { /* 同上 */ }
}

// ---------------------------------------------------------------- 画面
const renderer = createRenderer(els.view, { hud: els.hud });
addEventListener('resize', renderer.resize);
window.visualViewport?.addEventListener('resize', renderer.resize);

// スマホが横向きのときだけ「縦にして」と出す。
// 高さだけで決めると、縦のまま名前の入力でキーボードが出て低くなったときに横向きと見てしまう。
// キーボードが出ても幅は変わらないので、幅が広く（スマホの縦の幅より広い）、高さが低いときだけ横向きと見る。
// 文字を入力している間は出さない
const PHONE_SHORT_SIDE = 520; // スマホの短いほうの辺は、これより短い
function checkRotate() {
  const w = innerWidth, h = innerHeight;
  const landscape = w > h && w > PHONE_SHORT_SIDE && h <= PHONE_SHORT_SIDE;
  const typing = !!document.activeElement?.matches('input, textarea');
  document.documentElement.classList.toggle('is-landscape', landscape && !typing);
}
checkRotate();
addEventListener('resize', checkRotate);
addEventListener('focusin', checkRotate);
addEventListener('focusout', checkRotate);

// ---------------------------------------------------------------- 状態
const game = {
  started: false,
  day: 1,
  minute: START_MIN, // ゲーム内の時刻（分）
  clock: DAY_START, // 描画用の時刻 'HH:MM'
  name: '',
  found: new Set(), // 見つけた発見の id
  happi: true, // 法被を着ている（委員）か、脱いでいる（来場者）か
  bag: new Set(START_ITEMS), // 持ち物（ITEMS の id と、food:食べ物の名前）。はじめからパンフレット・マニュアル・スマホを持っている
  toldHanger: false, // 法被を脱げる場所を、もう教えたか
  coins: 0, // グッズコイン（発見 1 つで 1 枚）
  goods: {}, // 集めたグッズ { id: 個数 }
  today: [], // その日に見つけた発見
  log: {}, // 日ごとの記録（法被・私服の長さ。3日目の終わりのセリフに使う）
  cleared: {}, // 終えた日
  fired: new Set(), // その日に出したステージの知らせ
  map: null,
  layer: null,
  player: null,
  follower: null,
  talkedToday: new Set(), // 今日もう話した登場人物（NPCS の id）。頭の上の吹き出しを消す
  playedToday: new Set(), // 今日遊んだ寄り道の遊び（GAMES の id）
  gaveToday: new Set(), // 今日、差し入れを聞いた相手（NPCS の id）
  escort: null, // 道案内の最中（{ id, place, goal, lost, trail }）
  npcs: [], // 今のマップにいる人（登場人物＋通りすがり）
  items: [], // 近くで光っている、ひみつの場所
  busy: false, // 会話・暗転・メニュー中は歩かない
  pending: null, // 歩き終わったら行う操作
  tapFx: null, // タップした場所の輪 { x, y, ok, t0 }
  hidePlayer: false, // タイトルの後ろでは主人公を描かない
  dayOver: false, // 1 日を終えて、終わりの画面を出している
  choice: null, // 選択肢の答えを待っている関数
};

const dayInfo = () => DAYS.find((d) => d.day === game.day);
// その日の記録
const dayLog = () => (game.log[game.day] ??= emptyDayLog());
// いた場所の名前（記録用。屋外は数えない）
const logPlace = (map) => (map.outdoor ? null : BUILDING_FLOORS[map.building]?.name ?? map.name);
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;

// セリフの {name} を、遊ぶ人の名前に置きかえる
const fmt = (text) => text.replaceAll('{name}', game.name || 'あなた');
const fmtLines = (lines) => lines.map((l) => (typeof l === 'string' ? fmt(l) : { ...l, text: fmt(l.text) }));

function makeActor(look, x, y, dir = 0) {
  return { look, x, y, px: x * T, py: y * T, dir, path: [], t: 0, frame: 0, walkClock: 0 };
}

// ---------------------------------------------------------------- マップ切り替え
const layerCache = new Map();
function placeName(map) {
  return map.outdoor ? '和泉キャンパス' : map.name;
}

function setMap(id, x, y, dir) {
  // 道案内の最中: 来場者がそばにいれば、建物の出入りや階の移動にもいっしょについてくる
  const e = game.escort, carry = e && id !== game.map?.id && !e.f.lost && e.trail.length <= ESCORT_CARRY;
  if (e && id !== game.map?.id && !carry) dropEscort();
  const map = MAPS[id];
  game.map = map;
  if (!layerCache.has(id)) layerCache.set(id, renderMapLayer(map));
  game.layer = layerCache.get(id);
  const p = game.player ?? makeActor(LOOKS.player, x, y);
  Object.assign(p, { x, y, px: x * T, py: y * T, path: [], dir: dir ?? p.dir, look: game.happi ? LOOKS.player : LOOKS.playerCasual });
  game.player = p;
  spawnNpcs();
  if (carry) {
    const spot = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => [x + dx, y + dy]).find(([sx, sy]) => walkable(map, sx, sy)) ?? [x, y];
    Object.assign(e.f, { x: spot[0], y: spot[1], px: spot[0] * T, py: spot[1] * T, path: [] });
    e.trail = [];
  }
  updateSecrets();
  if (game.clock) showClock();
}

// 通りすがりの人
const VISITOR_LOOKS = [
  { hair: '#3b2f2f', skin: '#f6d2b8', top: '#ffd28a', bottom: '#3b3b44' },
  { hair: '#5a4636', skin: '#f2cdb0', top: '#9cc7d8', bottom: '#4b4b5a', longHair: true },
  { hair: '#222228', skin: '#e9bd9b', top: '#f3b6c2', bottom: '#2f4f6f' },
  { hair: '#8a6a4a', skin: '#f8d8c0', top: '#ffffff', bottom: '#6b7f4a', longHair: true },
  { hair: '#2b2626', skin: '#f2c9a8', top: '#e3735e', bottom: '#3b3b44' }, // 芝生と同じ色にならないように
  { hair: '#c9b8a6', skin: '#f6d2b8', top: '#e8a87c', bottom: '#56566a' },
  { hair: '#4a3a2e', skin: '#f8d8c0', top: '#ffe08a', bottom: '#5a7fb0', kid: true },
];

let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function randomWalkable(map) {
  // 屋外は、人の集まる所（模擬店・ステージ・インフォメーション・正門のまわり）に多めに出す
  const busy = map.outdoor && rand() < BUSY_SHARE ? busyCells(map) : null;
  if (busy?.length) return busy[Math.floor(rand() * busy.length)];
  for (let k = 0; k < 200; k++) {
    const x = Math.floor(rand() * map.w), y = Math.floor(rand() * map.h);
    if (walkable(map, x, y) && !QUIET_TILES.has(map.tiles[y][x])) return [x, y];
  }
  return null;
}

const BUSY_SHARE = 0.8; // 人の集まる所に出す割合
const BUSY_REACH = 4; // 置き物から何マス以内を「人の集まる所」とするか
const BUSY_TYPES = new Set(['tent', 'stage', 'info', 'gate', 'cafe']);
const QUIET_TILES = new Set(['g', 'F', 'c']); // 芝・グラウンド・テニスコートには出さない
const busyCache = new WeakMap();
function busyCells(map) {
  if (busyCache.has(map)) return busyCache.get(map);
  const near = new Uint8Array(map.w * map.h);
  for (const o of map.objects) {
    if (!BUSY_TYPES.has(o.type)) continue;
    for (let y = o.y - BUSY_REACH; y < o.y + (o.h ?? 1) + BUSY_REACH; y++) {
      for (let x = o.x - BUSY_REACH; x < o.x + (o.w ?? 1) + BUSY_REACH; x++) if (x >= 0 && y >= 0 && x < map.w && y < map.h) near[y * map.w + x] = 1;
    }
  }
  const cells = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (near[y * map.w + x] && walkable(map, x, y) && !QUIET_TILES.has(map.tiles[y][x])) cells.push([x, y]);
  }
  busyCache.set(map, cells);
  return cells;
}

// ひみつの場所のマス（通りすがりの人が上に立って隠さないように）
const secretsHere = () => SECRETS.filter((s) => s.map === game.map?.id);
const onSecret = (x, y) => secretsHere().some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) <= 1);

function spawnNpcs() {
  const map = game.map;
  const list = [];
  for (const n of NPCS.filter((nn) => nn.map === map.id)) {
    const a = makeActor(LOOKS[n.look], n.x, n.y, DIR[n.dir] ?? 0);
    Object.assign(a, { id: n.id, name: n.name, story: n });
    list.push(a);
  }
  const day = game.day;
  if (map.outdoor) {
    seed = 7 + day * 31;
    const want = crowdCount(VISITOR_COUNT, day, game.minute);
    for (let i = 0; i < want; i++) {
      const a = makeVisitor(map, i);
      if (a) list.push(a);
    }
    for (const [i, [x, y]] of (map.staffSpots ?? []).entries()) {
      const a = makeActor([LOOKS.staff, LOOKS.staff2, LOOKS.staff3][i % 3], x, y, i % 4);
      Object.assign(a, { kind: 'staff', lines: STAFF_LINES[i % STAFF_LINES.length], wanderAt: 1000 + rand() * 3000, home: [x, y] });
      list.push(a);
    }
    list.push(...spawnAudience(map, list));
    list.push(...spawnCleanup(map, list));
    list.push(...spawnQueues(map, list));
  } else if (map.roomId) {
    // フロアマップから作った階には、通りすがりの人を少しだけ（広さに合わせて）
    seed = 11 + day * 31 + map.floor * 7;
    const base = Math.min(INDOOR_VISITOR_MAX, INDOOR_VISITORS_BY_MAP[map.id] ?? INDOOR_VISITORS[map.building] ?? Math.floor((map.w * map.h) / INDOOR_TILES_PER_VISITOR));
    const count = base ? Math.min(INDOOR_VISITOR_MAX, crowdCount(base, day, game.minute)) : 0;
    // 人どうしがとなり合わないように置く。置けなかったら別の所で試し直す
    for (let i = 0, tries = 0; i < count && tries < count * 6; tries++) {
      const pos = randomWalkable(map);
      const near = (x, y) => Math.abs(x - pos?.[0]) + Math.abs(y - pos?.[1]) <= 1;
      if (!pos || onSecret(pos[0], pos[1]) || list.some((a) => near(a.x, a.y)) || (game.player && near(game.player.x, game.player.y))) continue;
      const a = makeActor(VISITOR_LOOKS[(i + map.floor) % VISITOR_LOOKS.length], pos[0], pos[1], i % 4);
      Object.assign(a, { kind: 'visitor', lines: AMBIENT_LINES[(i + map.floor) % AMBIENT_LINES.length], wanderAt: rand() * 3000, home: pos });
      list.push(a);
      i++;
    }
  }
  game.npcs = list;
}

// ステージ前の人だかり。演目中は多く、始まる前は少しだけ。ステージを向いて立ったまま動かない
function spawnAudience(map, others) {
  const p = game.player;
  const keep = [[p.x, p.y], ...others.filter((a) => a.story).map((a) => [a.x, a.y])];
  const nearKept = (x, y) => keep.some(([kx, ky]) => Math.abs(kx - x) + Math.abs(ky - y) <= 1);
  const taken = new Set(others.map((a) => `${a.x},${a.y}`));
  const minutes = game.minute;
  const out = [];
  for (const o of map.objects) {
    if (o.type !== 'stage') continue;
    const { now, next } = stageStatus(game.day, o.id, minutes);
    const soon = next && toMin(next.start) - minutes <= AUDIENCE_SOON_MIN;
    const count = now ? AUDIENCE_NOW : soon ? AUDIENCE_SOON : 0;
    const line = now
      ? [`「${now.title}」、盛り上がってますね！`]
      : [`${next?.start} からの「${next?.title}」を待ってるんです。`];
    let n = 0;
    for (const s of audienceSpots(o)) {
      if (n >= count) break;
      const key = `${s.x},${s.y}`;
      if (!walkable(map, s.x, s.y) || taken.has(key) || nearKept(s.x, s.y)) continue;
      taken.add(key);
      const a = makeActor(VISITOR_LOOKS[(s.x * 7 + s.y * 3) % VISITOR_LOOKS.length], s.x, s.y, DIR[s.dir]);
      Object.assign(a, { kind: 'audience', lines: line });
      out.push(a);
      n++;
    }
  }
  return out;
}

// 屋外を歩き回る来場者を 1 人つくる（主人公の近くとひみつの場所には置かない）
let visitorNo = 0;
function makeVisitor(map, i = visitorNo++, far = 0) {
  const pos = randomWalkable(map);
  if (!pos || onSecret(pos[0], pos[1])) return null;
  const p = game.player;
  if (far && p && Math.abs(pos[0] - p.x) + Math.abs(pos[1] - p.y) <= far) return null;
  const a = makeActor(VISITOR_LOOKS[i % VISITOR_LOOKS.length], pos[0], pos[1], i % 4);
  Object.assign(a, { kind: 'visitor', lines: AMBIENT_LINES[i % AMBIENT_LINES.length], wanderAt: rand() * 3000 });
  return a;
}

// 模擬店の行列（お昼がいちばん長い）。店のほうを向いて立ったまま動かない
const FOOD_TENTS = MAPS.outdoor.objects.filter((o) => isFoodTent(o));
function spawnQueues(map, others) {
  const p = game.player;
  const keep = [[p.x, p.y], ...others.filter((a) => a.story || a.kind === 'audience').map((a) => [a.x, a.y])];
  const taken = new Set(others.map((a) => `${a.x},${a.y}`));
  const free = (x, y) => !taken.has(`${x},${y}`) && !onSecret(x, y) && !keep.some(([kx, ky]) => Math.abs(kx - x) + Math.abs(ky - y) <= 1)
    && !map.trigger[y * map.w + x];
  const out = [];
  for (const q of planQueues(FOOD_TENTS, { day: game.day, minute: game.minute, walkable: (x, y) => walkable(map, x, y), free, bounds: { w: map.w, h: map.h } })) {
    q.cells.forEach((c, k) => {
      const a = makeActor(VISITOR_LOOKS[(c.x * 5 + c.y * 3 + k) % VISITOR_LOOKS.length], c.x, c.y, DIR[c.dir]);
      const label = q.tent.label;
      Object.assign(a, { kind: 'queue', lines: k === q.cells.length - 1
        ? { happi: ['最後尾、ここで合ってますか？', '（「はい、こちらが最後尾です！」と答えた）'], plain: [`${label}、あと少しで買えそう。`] }
        : [`${label}、ずっと気になってたんです。`] });
      out.push(a);
    });
  }
  return out;
}

// 一般公開が終わったら、模擬店のあたりで実行委員が片付けを始める
function spawnCleanup(map, others) {
  if (game.minute < CLOSE_MIN) return [];
  const taken = new Set(others.map((a) => `${a.x},${a.y}`));
  const p = game.player;
  const out = [];
  for (const t of FOOD_TENTS.filter((o) => o.no % 9 === 4)) {
    if (out.length >= CLEANUP_COUNT) break;
    const spot = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => [t.x + dx, t.y + dy])
      .find(([x, y]) => walkable(map, x, y) && !taken.has(`${x},${y}`) && !onSecret(x, y) && !(p && Math.abs(p.x - x) + Math.abs(p.y - y) <= 1));
    if (!spot) continue;
    taken.add(spot.join(','));
    const i = out.length;
    const a = makeActor([LOOKS.staff, LOOKS.staff2, LOOKS.staff3][i % 3], spot[0], spot[1], i % 4);
    Object.assign(a, { kind: 'staff', cleanup: true, lines: CLEANUP_LINES[i % CLEANUP_LINES.length], wanderAt: 1000 + rand() * 3000, home: spot });
    out.push(a);
  }
  return out;
}

// 時刻が進んだら、ステージ前の人だかりと行列を入れかえ、歩く人の数を時間に合わせる
function refreshAudience() {
  if (!game.map?.outdoor) return;
  const map = game.map, p = game.player;
  let rest = game.npcs.filter((a) => a.kind !== 'audience' && a.kind !== 'queue' && !a.cleanup);
  const walkers = rest.filter((a) => a.kind === 'visitor');
  const want = crowdCount(VISITOR_COUNT, game.day, game.minute);
  const dist = (a) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y);
  if (walkers.length > want) {
    // 遠くにいる人から帰っていく
    const leave = new Set(walkers.filter((a) => dist(a) > CROWD_FAR).sort((a, b) => dist(b) - dist(a)).slice(0, walkers.length - want));
    rest = rest.filter((a) => !leave.has(a));
  } else {
    for (let i = walkers.length, tries = 0; i < want && tries < want * 4; tries++) {
      const a = makeVisitor(map, undefined, CROWD_FAR);
      if (a) { rest.push(a); i++; }
    }
  }
  const withAudience = [...rest, ...spawnAudience(map, rest), ...spawnCleanup(map, rest)];
  game.npcs = [...withAudience, ...spawnQueues(map, withAudience)];
}

async function fadeTo(fn) {
  game.busy = true;
  els.fade.classList.add('on');
  await sleep(230);
  fn();
  await sleep(60);
  els.fade.classList.remove('on');
  showPlace(placeName(game.map));
  game.busy = false;
  writeSave();
}

let placeTimer = 0;
function showPlace(text, ms = 1400) {
  els.place.textContent = text;
  els.place.classList.add('show');
  clearTimeout(placeTimer);
  placeTimer = setTimeout(() => els.place.classList.remove('show'), ms);
}

// ---------------------------------------------------------------- 会話
const dialog = createDialog(
  { box: els.dialog, who: els.who, line: els.line, live: $('dialog-live') },
  { reduceMotion, onOpenChange: (open) => { game.busy = open; } },
);
const say = (lines) => dialog.say(fmtLines(lines));
const minigames = createMinigames(els.mg, { reduceMotion });

// ---------------------------------------------------------------- 選択肢・階段（同じ枠を使う）
// 選んだ value で解決する。「やめる」なら null
// 会話の最後の 1 行を送ったタップが、そのまま開いた選択肢を押してしまわないよう、開いた直後のタップは受けない
const CHOICE_GUARD_MS = 350;
let choiceOpenedAt = 0;
const choiceGuarded = () => performance.now() - choiceOpenedAt < CHOICE_GUARD_MS;
function choose(title, options) {
  return new Promise((resolve) => {
    game.busy = true;
    choiceOpenedAt = performance.now();
    game.choice = (v) => { game.choice = null; els.floors.hidden = true; game.busy = false; resolve(v); };
    els.floorsTitle.textContent = fmt(title);
    els.floorsList.replaceChildren(...options.map((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'floor-btn';
      b.dataset.choice = String(o.value);
      b.textContent = o.label;
      if (o.note) { const s = document.createElement('small'); s.textContent = o.note; b.append(s); }
      b.addEventListener('click', () => { if (!choiceGuarded()) game.choice?.(o.value); });
      return b;
    }));
    els.floors.hidden = false;
    els.floorsList.querySelector('button')?.focus();
  });
}

function openFloors() {
  const map = game.map;
  const info = BUILDING_FLOORS[map.building];
  const p = game.player;
  // 乗った階段（階段が何か所かある建物では、行った先も同じ位置の階段）
  game.stairFrom = map.stairs.find((s) => s.x === p.x && s.y === p.y) ?? map.stairs[0];
  game.busy = true;
  els.floorsTitle.textContent = `${info.name}　何階へ行く？`;
  els.floorsList.replaceChildren(...info.floors.map((f) => {
    const target = Object.values(MAPS).find((m) => m.building === map.building && m.floor === f);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'floor-btn';
    b.dataset.floor = String(f);
    b.innerHTML = `${f}F`;
    if (f === map.floor) {
      b.classList.add('here');
      b.innerHTML += '<small>いまいる階</small>';
      b.disabled = true;
    } else if (!target) {
      b.innerHTML += '<small>今は入れない</small>';
      b.disabled = true;
    } else {
      b.addEventListener('click', () => {
        els.floors.hidden = true;
        const s = arrivalStair(target, game.stairFrom).spawn;
        fadeTo(() => setMap(target.id, s.x, s.y, DIR.down));
      });
    }
    return b;
  }));
  els.floors.hidden = false;
  els.floorsList.querySelector('button:not(:disabled)')?.focus();
}
function cancelFloors(e) {
  if (game.choice) { if (!(e?.type === 'click' && choiceGuarded())) game.choice(null); return; }
  els.floors.hidden = true;
  game.busy = false;
  // 階段の上から一歩おりる
  const p = game.player;
  const s = game.stairFrom ?? game.map.stairs[0];
  Object.assign(p, { x: s.spawn.x, y: s.spawn.y, px: s.spawn.x * T, py: s.spawn.y * T, path: [] });
}
els.floorsCancel.addEventListener('click', cancelFloors);

// ---------------------------------------------------------------- 時刻と上の表示
function setMinute(min) {
  game.minute = min;
  game.clock = hhmm(min);
  showClock();
}

// いちばん上の行: 日付・時刻と、今いる建物と階（何階にいるかがわかるように）
function showClock() {
  const d = dayInfo();
  const here = game.map ? `　${placeName(game.map)}` : '';
  els.clock.textContent = `${d.label}　${d.date}　${game.clock}${here}`;
}

function updateHud() {
  els.objective.textContent = `${game.happi ? '法被' : '私服'}　コイン ${game.coins}`;
  els.route.textContent = game.escort ? `道案内: ${game.escort.place.name}まで（はぐれないように）`
    : game.minute >= CLOSE_MIN ? '控室の先輩に声をかけると、今日はおしまい' : '';
}

// 実行委員会のステージ企画が始まる少し前に、画面の上に小さく知らせる（歩くのは止めない）
function showNotices(day) {
  const list = [];
  for (const [venue, shows] of Object.entries(TIMETABLE[day])) {
    for (const sh of shows.filter((x) => x.staff)) {
      list.push({ id: `${venue}:${sh.start}`, at: toMin(sh.start) - SHOW_NOTICE_MIN, text: `もうすぐ「${sh.title}」\n${sh.start}〜 ${VENUES[venue]}` });
    }
  }
  return list.sort((x, y) => x.at - y.at);
}
function checkNotices() {
  if (!game.started) return;
  for (const n of showNotices(game.day)) {
    if (n.at > game.minute || game.fired.has(n.id)) continue;
    game.fired.add(n.id);
    // 時刻をまとめて飛ばしたときなど、もう始まった演目の知らせは出さない
    if (game.minute <= n.at + SHOW_NOTICE_MIN) showPlace(n.text, NOTICE_MS);
  }
}

// 屋内のステージ（LS101）で演目をしている間、建物の入口の近くを通ると音が聞こえる（演目ごとに 1 回）
const SOUND_REACH = 10; // 入口からこのマス数以内
const LS_DOOR = MAPS.outdoor.links.find((l) => l.to?.map === 'ls1')?.outside;
function checkSounds() {
  if (!game.started || !game.map?.outdoor || !LS_DOOR) return;
  const p = game.player;
  if (Math.abs(p.x - LS_DOOR.x) + Math.abs(p.y - LS_DOOR.y) > SOUND_REACH) return;
  const { now } = stageStatus(game.day, 'ls101', game.minute);
  const id = now && `sound:ls101:${now.start}`;
  if (!now || game.fired.has(id)) return;
  game.fired.add(id);
  showPlace(`ラーニングスクエアのほうから、拍手が聞こえてくる。\n（LS101 で「${now.title}」をやっているみたい）`, NOTICE_MS);
}

// ---------------------------------------------------------------- 発見
// 見つけたら記録して、ひとこと知らせる
function discover(d) {
  if (!d) return;
  if (game.found.has(d.id)) {
    // 歩き直した日に、前に見つけたものにまた出会ったら、その日の記録には載せる
    const l = dayLog();
    if (!l.found.includes(d.id)) { l.found.push(d.id); writeSave(); }
    return;
  }
  game.found.add(d.id);
  game.today.push(d);
  dayLog().found.push(d.id);
  game.coins += COIN_PER_FIND;
  showPlace(`発見！ ${d.title}\nグッズコイン +${COIN_PER_FIND}`);
  updateHud();
  writeSave();
}

// 近くにある、まだ見つけていないひみつの場所を光らせる
function updateSecrets() {
  const p = game.player;
  if (!p) { game.items = []; return; }
  game.items = secretsHere().filter((s) => !game.found.has(`himitsu:${s.id}`) && secretOpen(s, game.day, game.minute)
    && Math.abs(s.x - p.x) + Math.abs(s.y - p.y) <= SECRET_GLOW);
}

async function findSecret(s) {
  await say(s.text);
  discover(CATALOG.find((d) => d.id === `himitsu:${s.id}`));
}

// ---------------------------------------------------------------- 話しかける・調べる
function nextShowText(venue) {
  const { now, next } = stageStatus(game.day, venue, game.minute);
  if (now) return `今は ${VENUES[venue]} で「${now.title}」をやっていますよ！`;
  if (next) return `${VENUES[venue]}は、次は ${next.start} から「${next.title}」ですよ！`;
  return `${VENUES[venue]}は、今日はもう終わりなんです。`;
}

async function interactNpc(a) {
  const p = game.player;
  // 向き合う
  a.dir = a.x < p.x ? DIR.right : a.x > p.x ? DIR.left : a.y < p.y ? DIR.down : DIR.up;
  p.dir = a.x < p.x ? DIR.left : a.x > p.x ? DIR.right : a.y < p.y ? DIR.up : DIR.down;
  if (a.story) {
    const n = a.story;
    game.talkedToday.add(n.id);
    // 今日もう遊んだ遊びの係は、誘う代わりにお礼を言う
    await say(n.game && game.playedToday.has(n.game) ? GAMES[n.game].after : talkFor(n, game.day));
    discover(CATALOG.find((d) => d.id === `hito:${n.id}`));
    await tryEvents({ kind: 'npc', npc: n.id });
    await offerGift(n);
    if (n.game && game.happi) await offerGame(n.game);
    else if (n.game) await say([{ who: n.name, text: '今は休憩中？ 手伝ってくれるなら、法被を着てからね。' }]);
    if (n.endsDay) await offerEndDay();
    return;
  }
  if (a.lines?.ask) {
    const v = a.lines.ask;
    const q = game.happi ? `次の${VENUES[v]}って、何時から？` : `次の${VENUES[v]}って、何時からか知ってます？`;
    await say([{ who: '来場者', text: q }, { who: '自分', text: nextShowText(v) }, { who: '来場者', text: 'ありがとうございます！' }]);
    return;
  }
  const who = a.kind === 'staff' ? '実行委員' : '来場者';
  // 私服のときは、委員に向けたセリフを来場者どうし・休憩中の委員あてのものにする
  let lines = Array.isArray(a.lines) ? a.lines : game.happi ? a.lines.happi : a.lines.plain;
  // 屋外を歩く来場者は、夕方と夜でひとことが変わる
  const k = Math.abs(a.x * 3 + a.y);
  if (a.kind === 'visitor' && game.map.outdoor && game.minute >= CLOSE_MIN) lines = NIGHT_VISITOR_LINES[k % NIGHT_VISITOR_LINES.length];
  else if (a.kind === 'visitor' && game.map.outdoor && game.minute >= EVENING_MIN) lines = EVENING_LINES[k % EVENING_LINES.length];
  if (a.kind === 'staff' && !a.cleanup && !game.happi) lines = STAFF_PLAIN_LINES[Math.max(0, STAFF_LINES.indexOf(a.lines)) % STAFF_PLAIN_LINES.length];
  await say(lines.map((t) => (t.startsWith('（') ? t : { who, text: t })));
}

// 食べ物やお菓子を持っていれば、話した相手に渡せる（1 日に 1 人 1 回だけ聞く）。
// 食べ物を渡せるのは食堂 2F の控室だけ（委員が飲食してよい場所）
const GIFTABLE = (id) => isFood(id) || id === 'snack';
const GIFT_MAP = 'shokudo2';
async function offerGift(n) {
  const item = [...game.bag].find(GIFTABLE);
  if (!item || !n.thanks || game.map.id !== GIFT_MAP || game.gaveToday.has(n.id)) return;
  const name = itemName(item);
  const v = await choose(`${name}を、${n.name}に渡す？`, [{ label: '渡す', value: 'give' }, { label: '自分でとっておく', value: 'keep' }]);
  game.gaveToday.add(n.id);
  if (v !== 'give') return;
  game.bag.delete(item);
  await say([`（${name}を渡した）`, { who: n.name, text: n.thanks.replaceAll('{item}', name) }]);
  discover(CATALOG.find((d) => d.id === `sashiire:${n.id}`));
  writeSave();
}

// 寄り道の遊びに誘われる
async function offerGame(id) {
  const g = GAMES[id];
  if (g.escort && game.escort) return;
  // 今日もう遊んだ遊びには、もう誘わない（話すことだけ聞ける）
  if (game.playedToday.has(id)) return;
  const yes = await choose(g.ask, [{ label: 'やってみる', value: 'yes' }, { label: 'またこんど', value: 'no' }]);
  if (yes !== 'yes') return;
  if (g.escort) { await startEscort(id); return; }
  const def = g.def(game.day);
  if (def.rounds) def.rounds = def.rounds.map((r) => ({ ...r, text: fmt(r.text) }));
  game.busy = true;
  let r;
  try {
    r = await minigames.play(def);
  } finally {
    if (!dialog.isOpen()) game.busy = false;
  }
  if (!r) return; // 途中でやめた（確認用）
  game.playedToday.add(id);
  await say(r.win ? g.win : g.lose);
  discover(CATALOG.find((d) => d.id === `asobi:${id}`));
}

// ---------------------------------------------------------------- 道案内（来場者をうしろに連れて歩く）
// 来場者は、主人公の歩いた跡をたどって少し遅れて歩く。人ごみの中ではもっと遅くなる。
// はなれすぎるとはぐれて立ち止まる（頭に「！」）。そばまで戻ると、またついてくる。
const ESCORT_STEP_MS = 190; // 来場者の 1 マスの速さ（主人公は STEP_MS）
const ESCORT_CROWD_MS = 120; // まわり 1 マスの人ひとりにつき、遅くなる分
const ESCORT_LOSE = 8; // これだけ跡が開くとはぐれる
const ESCORT_FIND = 2; // はぐれた来場者に、これだけ近づくと見つけられる
const ESCORT_ARRIVE = 2; // 行き先にこれだけ近づくと着いたことになる
const ESCORT_CARRY = 3; // 建物の出入り・階の移動で、来場者がこれだけの跡の中にいればついてこられる
const ESCORT_GIVE_UP_MIN = 120; // ゲームの中のこれだけの時間で着かないと、来場者が自分で行く

function escortPick() {
  const p = game.player;
  const far = ESCORT_PLACES.map((pl) => ({ pl, goal: escortGoal(MAPS, pl) }))
    .filter((c) => c.goal && (!c.pl.days || c.pl.days.includes(game.day)) && (c.goal.map !== 'outdoor' || distToRect(p.x, p.y, c.goal.rect) > 12));
  return far[Math.floor(rand() * far.length)];
}

async function startEscort(id, choice = escortPick()) {
  if (!choice) return;
  const p = game.player;
  const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => walkable(game.map, x, y)) ?? [p.x, p.y];
  const f = makeActor(VISITOR_LOOKS[Math.floor(rand() * VISITOR_LOOKS.length)], spot[0], spot[1], p.dir);
  game.follower = f;
  await say([{ who: '来場者', text: fmt(choice.pl.ask) }, `（${choice.pl.name}まで、いっしょに歩いて案内しよう。急ぎすぎると、人ごみではぐれてしまう）`]);
  game.escort = { id, place: choice.pl, goal: choice.goal, lost: 0, trail: [], since: game.minute, f };
  updateHud();
}

// 来場者を見失ったまま、別の建物に入った（道案内はそこで終わり）
function dropEscort() {
  const e = game.escort;
  game.escort = null;
  game.follower = null;
  showPlace(`来場者がついてこられなかった……（${e.place.name}へは、自分で向かったみたい）`, 2600);
  updateHud();
}

function crowdAround(x, y) {
  let n = 0;
  for (const a of game.npcs) if (Math.abs(a.x - x) <= 1 && Math.abs(a.y - y) <= 1) n += 1;
  return n;
}

// 毎フレーム: 来場者を歩かせ、はぐれたか・着いたかを見る
function updateEscort(dt, playerMoved) {
  const e = game.escort;
  if (!e) return;
  const p = game.player, f = e.f;
  if (playerMoved && p.prev) e.trail.push(p.prev);
  if (f.lost) {
    f.frame = 0;
    if (Math.abs(p.x - f.x) + Math.abs(p.y - f.y) <= ESCORT_FIND) {
      f.lost = false;
      e.trail = findPath(game.map, f.x, f.y, p.x, p.y) ?? [];
      e.trail.pop(); // 主人公のマスには入らない
      showPlace('来場者「あっ、いた！」', 1200);
    }
  } else if (!f.path.length) {
    // 主人公のすぐうしろまで、跡をたどる
    while (e.trail.length && e.trail[0][0] === f.x && e.trail[0][1] === f.y) e.trail.shift();
    if (e.trail.length > ESCORT_LOSE) {
      f.lost = true;
      e.lost += 1;
      e.trail = [];
      showPlace('来場者とはなれてしまった。もどって、見つけてあげよう', 2000);
    } else if (e.trail.length) {
      f.path = [e.trail.shift()];
    }
  }
  if (f.path.length) stepActor(f, dt, ESCORT_STEP_MS + ESCORT_CROWD_MS * crowdAround(f.path[0][0], f.path[0][1]));
  if (!f.lost && game.map.id === e.goal.map && distToRect(p.x, p.y, e.goal.rect) <= ESCORT_ARRIVE && distToRect(f.x, f.y, e.goal.rect) <= ESCORT_ARRIVE + 1) { finishEscort(true); return; }
  if (game.minute - e.since > ESCORT_GIVE_UP_MIN) finishEscort(false);
}

async function finishEscort(arrived) {
  const e = game.escort;
  if (!e) return;
  game.escort = null;
  game.playedToday.add(e.id);
  const g = GAMES[e.id];
  p_face(e.f);
  updateHud();
  if (!arrived) {
    game.follower = null;
    await say([{ who: '来場者', text: 'あ、あそこに案内の看板が。ここからは自分で行ってみます。ありがとうございました！' }]);
  } else {
    await say(e.lost === 0 ? g.win : g.lose);
    game.follower = null;
  }
  discover(CATALOG.find((d) => d.id === `asobi:${e.id}`));
}
// 来場者が主人公のほうを向く
function p_face(f) {
  const p = game.player;
  const dx = p.x - f.x, dy = p.y - f.y;
  if (dx || dy) f.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIR.right : DIR.left) : (dy > 0 ? DIR.down : DIR.up);
  f.frame = 0;
}

async function offerEndDay() {
  const late = game.minute >= CLOSE_MIN;
  const v = await choose(late ? '今日はあがる？' : 'もう今日はあがる？（まだ一般公開の途中です）', [
    { label: '今日はあがる', value: 'end', note: `${game.today.length} 件の発見を持って帰る` },
    { label: 'もう少し歩く', value: 'stay' },
  ]);
  if (v === 'end') await endDay();
}

async function interactObject(o) {
  const map = game.map;
  if (o.type === 'hanger') { await changeClothes(); return; }
  const target = { kind: 'object', map: map.id, type: o.type, label: o.label ?? o.name };
  if (o.type === 'stage') {
    const { now, next } = stageStatus(game.day, o.id, game.minute);
    const lines = [`${o.name}。`];
    // 実行委員は法被のままステージを見ない（袖からも見ない）。見るのは私服で、来場者として
    const watch = now && !game.happi;
    if (now) lines.push(`今は「${now.title}」の時間（${now.start}〜${now.end}）。`);
    if (watch) lines.push('客席のうしろから、しばらく見ていた。');
    else if (now) lines.push(happiNote('ステージは見られない'));
    if (watch && now.title === 'Ending') { lines.push('スクリーンに、Ending スライドショーが流れる。'); dayLog().ending = true; }
    if (now) { /* 演目中は、ここで終わる */ } else if (next) lines.push(`次は ${next.start} から「${next.title}」。`);
    else lines.push('今日のステージはおしまい。');
    await say(lines);
    if (watch) discover(showDiscovery(now));
    await tryEvents(target);
    return;
  }
  if (await tryEvents(target)) return;
  if (o.type === 'tent') {
    if (isFoodTent(o)) { await foodTent(o); return; }
    await say(o.msg ?? [`${o.label}のブース。`]);
    if (game.happi) await say([happiNote('企画には参加できない')]);
    return;
  }
  if (o.type === 'info') {
    await say(['総合インフォメーションのテント。', 'パンフレットや地図のとなりに、公式グッズの売り場とガチャガチャがある。']);
    await goodsGacha();
    return;
  }
  if ((o.type === 'bench' || o.type === 'cafe') && holdingFood()) { await eatAt(o); return; }
  if (o.msg) await say(o.msg);
  else if (o.label) await say([`${o.label}。`]);
  if (isKikakuRoom(o) && game.happi) await say([happiNote('企画は見られない')]);
  // LS101 の札は、演目中ならその演目も見られる
  if (map.id === 'ls1' && o.label === 'LS101') {
    const { now } = stageStatus(game.day, 'ls101', game.minute);
    if (now) { await say([`今は「${now.title}」の時間。照明の落ちた教室から、拍手が聞こえる。`]); discover(showDiscovery(now)); }
  }
}

// ---------------------------------------------------------------- 法被・持ち物・できごと
// 法被を着ているとできないことの知らせ（はじめの 1 回だけ着替えの場所も添える）
function happiNote(what) {
  const first = !game.toldHanger;
  game.toldHanger = true;
  return first ? `（法被のままでは${what}。控室のハンガーで法被を脱ぐと、来場者として楽しめる）` : `（法被のままでは${what}）`;
}

function setHappi(on) {
  game.happi = on;
  if (game.player) game.player.look = on ? LOOKS.player : LOOKS.playerCasual;
  updateHud();
}

async function changeClothes() {
  const v = await choose(game.happi ? '法被を脱いで、来場者として回る？' : '法被を着て、委員にもどる？', [
    { label: game.happi ? '法被を脱ぐ' : '法被を着る', value: 'yes' },
    { label: 'やめておく', value: 'no' },
  ]);
  if (v !== 'yes') return;
  await fadeTo(() => setHappi(!game.happi));
  showPlace(game.happi ? '法被を着た（委員）' : '法被を脱いだ（来場者）');
}

const holdingFood = () => [...game.bag].find(isFood) ?? null;
function gain(id) { game.bag.add(id); writeSave(); }

async function foodTent(o) {
  await say(o.msg ?? SHOP_LINES(o.label, game.happi));
  if (game.happi) { await say([happiNote('模擬店で買えない')]); return; }
  const held = holdingFood();
  if (held) { await say([`（もう${itemName(held)}を持っている。ベンチやテーブルで食べてから）`]); return; }
  const v = await choose(`${o.label}を買う？`, [{ label: '買う', value: 'yes' }, { label: 'やめておく', value: 'no' }]);
  if (v !== 'yes') return;
  gain(FOOD_PREFIX + o.label);
  showPlace(`${o.label}を買った`);
  if (!(await tryEvents({ kind: 'buy' }, { food: o.label }))) await say([`（${o.label}を買った。どこかに座って食べよう）`]);
}

async function eatAt(o) {
  const held = holdingFood();
  const food = itemName(held);
  if (game.happi) { await say([`（法被のままでは、${food}は食べられない）`]); return; }
  const v = await choose(`${food}を食べる？`, [{ label: '食べる', value: 'yes' }, { label: 'あとで', value: 'no' }]);
  if (v !== 'yes') return;
  game.bag.delete(held);
  writeSave();
  if (!(await tryEvents({ kind: 'eat', type: o.type }, { food }))) await say([`${food}を食べた。おいしい。`]);
}

// 総合インフォメーションの公式グッズのガチャガチャ。私服のときだけ、コイン 1 枚で 1 回まわせる
async function goodsGacha() {
  if (game.happi) { await say([happiNote('ガチャガチャは回せない')]); return; }
  if (game.coins <= 0) {
    await say(['ガチャガチャは、グッズコイン 1 枚で 1 回。', '（今はコインが 0 枚。人に話しかけたり、ステージを見たりして新しい発見をすると、1 枚ずつもらえる）']);
    return;
  }
  const v = await choose(`ガチャガチャを回す？（グッズコイン ${game.coins} 枚）`, [
    { label: '回す', value: 'yes', note: `公式グッズ ${GOODS.length} 種類のどれかが出る` },
    { label: 'やめておく', value: 'no' },
  ]);
  if (v !== 'yes') return;
  const before = goodsComplete(game.goods);
  await spinGacha();
  updateHud();
  if (!before && goodsComplete(game.goods)) {
    await say(['公式グッズが、ぜんぶそろった！', '机に並べると、3 日間の色がそろって見える。']);
    discover(CATALOG.find((d) => d.id === GOODS_DISCOVERY.id));
  }
}

function addGoods(id) {
  const count = (game.goods[id] ?? 0) + 1;
  game.goods = { ...game.goods, [id]: count };
  game.coins--;
  writeSave();
  return count;
}

async function spinGacha() {
  game.busy = true;
  let r = null;
  try {
    r = await minigames.play({
      game: 'gacha', coins: game.coins,
      drawIcon: (cv, id) => drawGoodsIcon(cv.getContext('2d'), id, cv.width),
      spin: () => {
        const id = drawGoods(rand);
        const count = addGoods(id);
        return { ...goodsOf(id), isNew: count === 1, count, coins: game.coins };
      },
    });
  } finally {
    if (!dialog.isOpen()) game.busy = false;
  }
  if (r?.score) await afterPurchase();
}

// はじめて回したあとにアンケートに答えると、大抽選会の抽選券がもらえる（1 枚まで）
async function afterPurchase() {
  if (game.bag.has('ticket') || game.found.has('raijo:chusen')) return;
  gain('ticket');
  await say([{ who: '販売ブースの委員', text: 'よければアンケートにご協力ください！ 答えてくれた方には、抽選券をお渡ししています。' }, '（持ち物に「抽選券」が増えた。3日目の大抽選会で使える）']);
}

// できごとを起こす。起きたら true
function eventCtx(extra) {
  return {
    day: game.day, minute: game.minute, happi: game.happi, items: game.bag, found: game.found,
    ...extra,
  };
}
async function tryEvents(target, extra = {}) {
  const ev = eventsFor(eventCtx(extra), target)[0];
  if (!ev) return false;
  return runEvent(ev, extra);
}
async function runEvent(ev, { food = '' } = {}) {
  const sub = (lines) => lines.map((l) => (typeof l === 'string' ? l.replaceAll('{food}', food) : { ...l, text: l.text.replaceAll('{food}', food) }));
  if (ev.ask) {
    const v = await choose(ev.ask, [{ label: 'はい', value: 'yes' }, { label: 'やめておく', value: 'no' }]);
    if (v !== 'yes') return true; // 断った（会話はした）
  }
  if (ev.quiz) {
    await say(sub(ev.lines.slice(0, 1)));
    const v = await choose(ev.quiz.text, ev.quiz.choices.map((c, i) => ({ label: c, value: String(i) })));
    if (v === null) return true;
    if (Number(v) !== ev.quiz.answer) { await say(['……ちがったみたい。また考えてみよう。']); return true; }
    await say(sub(ev.lines.slice(1)));
  } else {
    await say(sub(ev.lines));
  }
  for (const it of ev.takes ?? []) game.bag.delete(it);
  for (const it of ev.gives ?? []) game.bag.add(it);
  discover(CATALOG.find((d) => d.id === ev.id));
  writeSave();
  return true;
}

// ---------------------------------------------------------------- タップ
function npcAt(x, y, fy) {
  // 人の絵は 1.5 マスの高さがあるので、頭のあたりをタップしても当たるようにする
  return game.npcs.find((a) => a.x === x && (a.y === y || (a.y === y + 1 && fy - y > 0.4)));
}
function objectAt(x, y) {
  return game.map.objects.find((o) => x >= o.x && x < o.x + (o.w ?? 1) && y >= o.y && y < o.y + (o.h ?? 1) && !o.walkable);
}

function walkTo(tx, ty, then = null) {
  const p = game.player;
  const map = game.map;
  let path = findPath(map, p.x, p.y, tx, ty);
  if (!path) {
    // 通れない場所なら、そのまわりで行ける一番近いマスへ
    const near = nearestReachable(map, p.x, p.y, tx, ty);
    path = near && findPath(map, p.x, p.y, near[0], near[1]);
  }
  if (!path) return null;
  p.path = path;
  game.pending = then;
  return path.at(-1) ?? [p.x, p.y];
}

// タップの手ごたえ（輪）を出す。描くのは game-render.js
function tapFeedback(x, y, ok) {
  game.tapFx = { x, y, ok, t0: elapsed };
}

function approach(tx, ty, then) {
  const p = game.player;
  const r = pathToAdjacent(game.map, p.x, p.y, tx, ty);
  if (!r) return false;
  p.path = r.path;
  game.pending = then;
  if (!r.path.length) runPending();
  return true;
}

function handleTap(clientX, clientY) {
  if (game.busy || !game.started) return;
  const [x, y, fy] = renderer.screenToTile(game, clientX, clientY);
  const a = npcAt(x, y, fy);
  if (a) { tapFeedback(a.x, a.y, approach(a.x, a.y, () => interactNpc(a))); return; }
  const o = objectAt(x, y);
  if (o) {
    // 置き物の一番近いマスに寄る
    const p = game.player;
    const cx = Math.max(o.x, Math.min(p.x, o.x + (o.w ?? 1) - 1));
    const cy = Math.max(o.y, Math.min(p.y, o.y + (o.h ?? 1) - 1));
    tapFeedback(cx, cy, approach(cx, cy, () => interactObject(o)));
    return;
  }
  const dest = walkTo(x, y);
  if (dest) tapFeedback(dest[0], dest[1], true);
  else tapFeedback(x, y, false);
}

els.view.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (dialog.isOpen()) { dialog.advance(); return; }
  handleTap(e.clientX, e.clientY);
});

// ---------------------------------------------------------------- キーボード
// 矢印キー / WASD で 1 マスずつ歩き、Enter / スペースで目の前の人や物に話しかける。
const KEY_DIR = {
  ArrowUp: DIR.up, KeyW: DIR.up, ArrowDown: DIR.down, KeyS: DIR.down,
  ArrowLeft: DIR.left, KeyA: DIR.left, ArrowRight: DIR.right, KeyD: DIR.right,
};
const DIR_VEC = [[0, 1], [-1, 0], [1, 0], [0, -1]]; // DIR の順（下・左・右・上）

function stepByKey(dir) {
  const p = game.player;
  if (p.path.length) return; // 歩いている途中は、着いてから次の 1 歩
  const [dx, dy] = DIR_VEC[dir];
  const nx = p.x + dx, ny = p.y + dy;
  p.dir = dir;
  game.pending = null;
  if (walkable(game.map, nx, ny, [nx, ny]) && !game.npcs.some((a) => a.x === nx && a.y === ny)) p.path = [[nx, ny]];
}

function interactFacing() {
  const p = game.player;
  const [dx, dy] = DIR_VEC[p.dir];
  const x = p.x + dx, y = p.y + dy;
  const a = game.npcs.find((n) => n.x === x && n.y === y);
  if (a) { interactNpc(a); return; }
  const o = objectAt(x, y);
  if (o) interactObject(o);
}

document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const confirm = e.key === 'Enter' || e.key === ' ';
  if (minigames.isOpen() || !els.nameForm.hidden) return; // ミニゲーム・名前の入力は、ボタンと欄がキーを受ける
  if (!els.note.hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeNote(); }
    return;
  }
  if (!els.floors.hidden) {
    if (e.key === 'Escape') { e.preventDefault(); cancelFloors(); }
    return; // 階や選択肢のボタンは Tab と Enter でそのまま選べる
  }
  if (dialog.isOpen()) {
    // 会話の枠（ボタン）にフォーカスがあるときは、ブラウザの click に任せて二重送りを防ぐ
    if (confirm && e.target !== els.dialog) { e.preventDefault(); dialog.advance(); }
    return;
  }
  if (!game.started || game.busy) return;
  const onControl = e.target instanceof HTMLElement && e.target.closest('button, a, input');
  // 矢印キーは、ボタン（発見ノートなど）にフォーカスがあっても歩く。Enter / スペースはボタンに任せる
  if (e.code in KEY_DIR) { e.preventDefault(); stepByKey(KEY_DIR[e.code]); return; }
  if (confirm && !onControl) { e.preventDefault(); interactFacing(); }
});

function runPending() {
  const f = game.pending;
  game.pending = null;
  f?.();
}

// ---------------------------------------------------------------- 出入口・階段・ひみつの場所
function onArrive() {
  const p = game.player;
  updateSecrets();
  const secret = secretsHere().find((s) => s.x === p.x && s.y === p.y
    && !game.found.has(`himitsu:${s.id}`) && secretOpen(s, game.day, game.minute));
  if (secret) {
    p.path = [];
    game.pending = null;
    findSecret(secret);
    return true;
  }
  // 通れる物（正門のアーチ）の上を通ったときのできごと
  const over = game.map.objects.find((o) => o.walkable && o.type === 'gate' && p.x >= o.x && p.x < o.x + (o.w ?? 1) && p.y >= o.y && p.y < o.y + (o.h ?? 1));
  const gateEv = over && eventsFor(eventCtx(), { kind: 'object', map: game.map.id, type: over.type, label: over.name })[0];
  if (gateEv) {
    p.path = [];
    game.pending = null;
    runEvent(gateEv);
    return true;
  }
  const t = game.map.tiles[p.y][p.x];
  if (t === 'D' || t === 'E') {
    const link = game.map.links.find((l) => l.x === p.x && l.y === p.y);
    if (link?.to) {
      p.path = [];
      game.pending = null;
      const to = link.to;
      fadeTo(() => setMap(to.map, to.x, to.y, t === 'E' ? DIR.down : DIR.up));
      return true;
    }
  }
  if (t === 'S' || t === 'V') {
    p.path = [];
    game.pending = null;
    openFloors();
    return true;
  }
  if (t === 'Z' || t === 'J') {
    const list = t === 'Z' ? game.map.escalators : game.map.flights;
    const one = list.find((e) => e.x === p.x && e.y === p.y);
    const to = one && (t === 'Z' ? escalatorArrival(game.map, one.dir) : flightArrival(game.map, one.dir));
    if (to) {
      p.path = [];
      game.pending = null;
      fadeTo(() => setMap(to.map, to.x, to.y, DIR.down));
      return true;
    }
  }
  return false;
}

// 1 階分の階段で 1 つ上（下）の階へ。着くのは、上った（下りた）階段の向こうの端＝行った先の階の逆向きの階段のそば
function flightArrival(map, dir) {
  const target = Object.values(MAPS).find((m) => m.building === map.building && m.floor === map.floor + (dir === 'up' ? 1 : -1));
  const head = target?.flights.find((f) => f.dir !== dir) ?? target?.flights[0];
  return head && { map: target.id, x: head.spawn.x, y: head.spawn.y };
}

// エスカレーターで 1 つ上（下）の階へ。着くのは、行った先の階の同じ向きの乗り口のそば（なければ逆向きの乗り口のそば）
function escalatorArrival(map, dir) {
  const floor = map.floor + (dir === 'up' ? 1 : -1);
  const target = Object.values(MAPS).find((m) => m.building === map.building && m.floor === floor);
  const board = target?.escalators.find((e) => e.dir === dir) ?? target?.escalators[0];
  return board && { map: target.id, x: board.spawn.x, y: board.spawn.y };
}

// ---------------------------------------------------------------- 毎フレームの更新
function stepActor(a, dt, speed = STEP_MS) {
  if (!a.path.length) { a.frame = 0; return false; }
  const [nx, ny] = a.path[0];
  const dx = nx - a.x, dy = ny - a.y;
  a.dir = dx > 0 ? DIR.right : dx < 0 ? DIR.left : dy > 0 ? DIR.down : DIR.up;
  a.t += dt / speed;
  a.walkClock += dt;
  a.frame = 1 + (Math.floor(a.walkClock / 160) % 2);
  if (a.t >= 1) {
    a.t = 0;
    a.prev = [a.x, a.y];
    a.x = nx; a.y = ny;
    a.path.shift();
    a.px = a.x * T; a.py = a.y * T;
    return true;
  }
  a.px = (a.x + dx * a.t) * T;
  a.py = (a.y + dy * a.t) * T;
  return false;
}

// 時計を進める（会話やメニューの間は止まる。一般公開の終わりで止まる）
function tickClock(dt) {
  if (game.busy) return;
  if (game.minute >= CLOSE_MIN) return;
  const before = Math.floor(game.minute);
  const next = Math.min(CLOSE_MIN, game.minute + dt / MS_PER_MINUTE);
  // 記録用に、どの姿で・どこにいたかを数える
  const l = dayLog(), dm = next - game.minute;
  if (game.happi) l.happi += dm; else l.plain += dm;
  const place = game.map && logPlace(game.map);
  if (place) l.places[place] = (l.places[place] ?? 0) + dm;
  game.minute = next;
  if (Math.floor(next) === before) return;
  setMinute(next);
  updateHud();
  updateSecrets();
  if (Math.floor(next) % REFRESH_EVERY_MIN === 0) { refreshAudience(); writeSave(); }
  checkNotices();
  checkSounds();
}

let lastTime = performance.now();
let elapsed = 0;
function update(dt) {
  elapsed += dt;
  const p = game.player;
  if (!p) return;
  if (game.started) tickClock(dt);
  if (!game.busy) {
    const moved = stepActor(p, dt);
    updateEscort(dt, moved);
    if (moved) {
      if (onArrive()) return;
      if (!p.path.length) runPending();
    }
  } else {
    p.frame = 0;
    if (game.follower) game.follower.frame = 0;
  }
  // 通りすがりの人はゆっくり歩き回る
  for (const a of game.npcs) {
    if (!a.kind || a.kind === 'audience' || a.kind === 'queue') continue;
    if (a.path.length) { stepActor(a, dt, WANDER_STEP_MS); continue; }
    a.frame = 0;
    a.wanderAt -= dt;
    if (a.wanderAt > 0) continue;
    a.wanderAt = 1500 + rand() * 4000;
    const [hx, hy] = a.home ?? [a.x, a.y];
    const r = a.home ? 3 : 6;
    const tx = hx + Math.round((rand() * 2 - 1) * r), ty = hy + Math.round((rand() * 2 - 1) * r);
    if (!walkable(game.map, tx, ty) || (tx === p.x && ty === p.y) || onSecret(tx, ty)) continue;
    const path = findPath(game.map, a.x, a.y, tx, ty, { maxNodes: WANDER_MAX_NODES });
    if (path && path.length <= WANDER_MAX_STEPS) a.path = path;
  }
}

// ---------------------------------------------------------------- 描画
function draw() {
  renderer.draw(game, { day: game.day, elapsed });
}

// ---------------------------------------------------------------- ループ
let running = true;
function frame(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  if (game.started) {
    update(dt);
    draw();
  } else {
    drawTitleBackground(now);
  }
  if (running) requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { running = false; if (game.started) writeSave(); }
  else if (!running) { running = true; lastTime = performance.now(); requestAnimationFrame(frame); }
});

// タイトルの後ろでは、正門まわりをゆっくり映す
function drawTitleBackground(now) {
  if (!game.map) {
    game.map = MAPS.outdoor;
    if (!layerCache.has('outdoor')) layerCache.set('outdoor', renderMapLayer(MAPS.outdoor));
    game.layer = layerCache.get('outdoor');
    game.player = makeActor(LOOKS.player, 40, 36);
    spawnNpcs();
  }
  elapsed = now;
  const t = (now / 40000) % 1;
  game.player.px = (30 + Math.sin(t * Math.PI * 2) * 10) * T;
  game.player.py = 34 * T;
  update(16);
  // タイトル中は主人公を描かない
  game.hidePlayer = true;
  draw();
  game.hidePlayer = false;
}

// ---------------------------------------------------------------- 1 日の始まりと終わり
// resume: 保存した時刻と場所から（朝のセリフは流さない）
async function beginDay(day, { resume = null } = {}) {
  const today = (resume?.today ?? []).map((id) => CATALOG.find((d) => d.id === id)).filter(Boolean);
  // 朝は控室で法被を着て始まる。続きからなら、保存したときの姿で
  game.happi = resume ? resume.happi !== false : true;
  Object.assign(game, { dayOver: false, day, today, fired: new Set(), gaveToday: new Set(), playedToday: new Set(), talkedToday: new Set(), started: true, busy: false, map: null, player: null });
  // 朝から始めるときは、その日の時間の記録をつけ直す（見つけたものと Ending は残す）
  if (!resume) game.log[day] = { ...emptyDayLog(), found: game.log[day]?.found ?? [], ending: game.log[day]?.ending ?? false };
  els.title.hidden = true;
  els.nameForm.hidden = true;
  els.end.hidden = true;
  els.hud.hidden = false;
  const minute = resume?.minute ?? START_MIN;
  setMinute(minute);
  // 再開したときは、もう過ぎた知らせは出さない
  if (resume) for (const n of showNotices(day)) if (n.at <= minute) game.fired.add(n.id);
  const start = resume?.at ?? DAY_TEXT[day].start;
  setMap(start.map, start.x, start.y, DIR[start.dir] ?? DIR.down);
  updateHud();
  showPlace(placeName(game.map));
  writeSave();
  if (!resume) await say(DAY_TEXT[day].enter);
}

async function endDay() {
  const day = game.day;
  const text = DAY_TEXT[day];
  const style = outfitStyleOfAll();
  await say(typeof text.endLines === 'function' ? text.endLines(style) : text.endLines);
  game.cleared[day] = true;
  // 食べずに持っていた物は、帰り道に食べた
  for (const id of [...game.bag]) if (isFood(id)) game.bag.delete(id);
  const next = day < DAY_COUNT ? day + 1 : null;
  // 次に「つづきから」を選ぶと、次の日の朝から（最後の日なら、その日の朝から）
  writeSave({ day: next ?? day, at: null });
  game.dayOver = true;
  els.endDay.textContent = `${dayInfo().label}　${dayInfo().date}`;
  els.endTitle.textContent = text.endTitle ?? 'おつかれさまでした';
  // その日の見どころ: 人に話しただけの発見は後ろに回す
  const order = ['iin', 'raijo', 'himitsu', 'asobi', 'stage', 'hito'];
  const best = [...game.today].sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
  const titles = best.slice(0, 5).map((d) => d.title).join('、');
  els.endFound.textContent = game.today.length
    ? `今日の発見 ${game.today.length} 件（${titles}${game.today.length > 5 ? ' など' : ''}）`
    : '今日は、のんびり歩いた一日。';
  // 最後の日は、3日間で見つけた数を出し、発見ノートを開いて終わる
  if (!next) els.endFound.textContent = `3日間の発見 ${game.found.size} / ${CATALOG.length} 件`;
  els.btnEndNote.hidden = !!next;
  els.endAruaru.textContent = text.aruaru;
  els.endNote.textContent = text.endNote ?? `つぎは${next}日目。`;
  els.btnNext.hidden = !next;
  if (next) els.btnNext.textContent = `${next}日目へ`;
  els.btnNext.dataset.day = next ? String(next) : '';
  els.hud.hidden = true;
  game.busy = true;
  if (!next) { showFinalNote(); return; }
  els.end.hidden = false;
  els.end.querySelector('button:not([hidden])').focus({ preventScroll: true });
}

// 3日目の終わり: 発見ノートを開く。閉じると終わりの画面
function showFinalNote() {
  els.end.hidden = true;
  noteMode = 'note';
  els.note.hidden = false;
  renderNote();
  els.noteClose.focus({ preventScroll: true });
}

// 3日間、法被と私服のどちらで長くいたか
function outfitStyleOfAll() {
  return outfitStyle(DAYS.map((d) => game.log[d.day]));
}

// ---------------------------------------------------------------- 発見ノート
let noteCat = CATEGORIES[0].id;
// 持ち物は発見ノートとは別の画面（同じ枠を使い、タイトルとタブを切りかえる）
let noteMode = 'note';

// 持ち物の一覧。パンフレットを持っていれば、今日のステージの時間も載せる
function bagNodes() {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const nodes = [];
  const ul = el('ul', 'note-items note-bag');
  for (const id of game.bag) {
    const li = el('li', null, itemName(id));
    li.append(el('small', null, itemDesc(id)));
    ul.append(li);
  }
  if (!game.bag.size) nodes.push(el('p', 'note-empty', 'まだ何も持っていない。'));
  else nodes.push(ul);
  // グッズのコレクション（まだのものは「？」）
  nodes.push(el('p', 'note-coins', `グッズコイン ${game.coins} 枚`));
  nodes.push(el('p', 'note-area', `グッズ　${goodsCount(game.goods)}/${GOODS.length}`));
  const grid = el('ul', 'note-goods');
  for (const g of GOODS) {
    const n = game.goods[g.id] ?? 0;
    const li = el('li');
    const cv = document.createElement('canvas');
    cv.width = 32; cv.height = 32;
    cv.setAttribute('aria-hidden', 'true');
    drawGoodsIcon(cv.getContext('2d'), n ? g.id : null, 32);
    li.append(cv, n ? `${g.name}${n > 1 ? ` ×${n}` : ''}` : '？？？');
    grid.append(li);
  }
  nodes.push(grid);
  if (game.bag.has('pamphlet')) {
    nodes.push(el('p', 'note-area', `パンフレット　${dayInfo().label}のステージ`));
    for (const [venue, shows] of Object.entries(TIMETABLE[game.day])) {
      if (!shows.length) continue;
      nodes.push(el('p', 'note-venue', VENUES[venue]));
      const list = el('ul', 'note-times');
      for (const sh of shows) list.append(el('li', game.found.has(`stage:${sh.title}`) ? 'seen' : null, `${sh.start}〜${sh.end}　${sh.title}`));
      nodes.push(list);
    }
  }
  return nodes;
}
function openNote(mode = 'note') {
  if (game.busy || !game.started) return;
  game.busy = true;
  game.player.path = [];
  noteMode = mode;
  els.note.hidden = false;
  renderNote();
  if (mode === 'bag') els.noteClose.focus();
  else els.noteTabs.querySelector('[aria-selected="true"]')?.focus();
}
function closeNote() {
  els.note.hidden = true;
  // 3日目の終わりに開いた発見ノートなら、閉じると終わりの画面へ
  if (game.dayOver) {
    els.end.hidden = false;
    els.btnTitle.focus({ preventScroll: true });
    return;
  }
  game.busy = false;
  (noteMode === 'bag' ? els.btnBag : els.btnNote).focus({ preventScroll: true });
}
function renderNote() {
  const bag = noteMode === 'bag';
  els.noteTitle.textContent = bag ? '持ち物' : '発見ノート';
  els.noteTotal.hidden = bag;
  els.noteTabs.hidden = bag;
  els.noteList.setAttribute('role', bag ? 'region' : 'tabpanel');
  els.noteList.setAttribute('aria-label', bag ? '持ち物' : '');
  if (bag) { els.noteList.replaceChildren(...bagNodes()); return; }
  els.noteTotal.textContent = `${game.found.size} / ${CATALOG.length}`;
  els.noteTabs.replaceChildren(...CATEGORIES.map((c) => {
    const list = CATALOG.filter((d) => d.cat === c.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'note-tab';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(c.id === noteCat));
    b.dataset.cat = c.id;
    b.textContent = c.name;
    const s = document.createElement('small');
    s.textContent = `${list.filter((d) => game.found.has(d.id)).length}/${list.length}`;
    b.append(s);
    b.addEventListener('click', () => { noteCat = c.id; renderNote(); els.noteTabs.querySelector(`[data-cat="${c.id}"]`)?.focus(); });
    return b;
  }));
  // 場所ごとにまとめて、見つけた物は名前、まだの物は「？？？」（手がかりがあれば添える）
  const groups = new Map();
  for (const d of CATALOG.filter((dd) => dd.cat === noteCat)) {
    if (!groups.has(d.area)) groups.set(d.area, []);
    groups.get(d.area).push(d);
  }
  const nodes = [];
  for (const [area, list] of groups) {
    const h = document.createElement('p');
    h.className = 'note-area';
    h.textContent = `${area}　${list.filter((d) => game.found.has(d.id)).length}/${list.length}`;
    const ul = document.createElement('ul');
    ul.className = 'note-items';
    for (const d of list) {
      const li = document.createElement('li');
      const got = game.found.has(d.id);
      li.textContent = got ? d.title : '？？？';
      if (!got) {
        li.classList.add('unknown');
        if (d.hint) { const s = document.createElement('small'); s.textContent = d.hint; li.append(s); }
      }
      ul.append(li);
    }
    nodes.push(h, ul);
  }
  els.noteList.replaceChildren(...nodes);
}
els.btnNote.addEventListener('click', () => openNote('note'));
els.btnBag.addEventListener('click', () => openNote('bag'));
els.noteClose.addEventListener('click', closeNote);
els.noteTabs.addEventListener('keydown', (e) => {
  const tabs = [...els.noteTabs.querySelectorAll('button')];
  const i = tabs.indexOf(document.activeElement);
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!d || i < 0) return;
  e.preventDefault();
  tabs[(i + d + tabs.length) % tabs.length].click();
});

// ---------------------------------------------------------------- タイトル・名前
function refreshTitle() {
  const s = loadSave();
  game.cleared = s?.cleared ?? {};
  const allDone = s && Object.keys(s.cleared).length >= DAY_COUNT;
  const canContinue = s && !(allDone && !s.at);
  els.btnContinue.hidden = !canContinue;
  if (canContinue) els.btnContinue.innerHTML = `つづきから<small>${s.name}　${s.day}日目${s.at ? `　${hhmm(s.minute ?? START_MIN)}` : 'の朝'}　発見 ${s.found.length}</small>`;
  // 3日間を終えたら、日を選んで歩き直せる（発見ノートはそのまま）。それまでは「つづきから」だけ
  els.dayPick.hidden = !allDone;
  const label = document.createElement('p');
  label.className = 'day-pick-label';
  label.textContent = '日をえらんで歩き直す（発見ノートはそのまま）';
  els.dayPick.replaceChildren(...(els.dayPick.hidden ? [] : [label, ...DAYS.map((d) => d.day).map((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-ghost';
    b.dataset.day = String(d);
    b.textContent = `${d}日目`;
    b.addEventListener('click', () => { loadInto(loadSave()); beginDay(d); });
    return b;
  })]));
}

// 保存データの名前・発見を、今の状態に入れる
function loadInto(s) {
  Object.assign(game, { log: s.log ?? {}, name: s.name, found: new Set(s.found), cleared: { ...s.cleared }, bag: new Set([...START_ITEMS, ...s.bag]), toldHanger: s.found.length > 0, coins: s.coins, goods: { ...s.goods } });
}

function openNameForm() {
  els.title.hidden = true;
  els.nameForm.hidden = false;
  els.nameWarn.hidden = !loadSave();
  els.nameInput.value = '';
  previewName();
  els.nameInput.focus();
}
function previewName() {
  els.namePreview.textContent = cleanName(els.nameInput.value) || '〇〇';
}
els.nameBox.addEventListener('input', previewName);
els.nameBox.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = cleanName(els.nameInput.value);
  if (!name) { els.nameInput.focus(); return; }
  Object.assign(game, { name, log: {}, found: new Set(), cleared: {}, bag: new Set(START_ITEMS), toldHanger: false, coins: 0, goods: {} });
  beginDay(1);
});
els.nameCancel.addEventListener('click', () => { els.nameForm.hidden = true; els.title.hidden = false; els.btnDay.focus(); });

els.btnNext.addEventListener('click', () => { const d = Number(els.btnNext.dataset.day); if (d) beginDay(d); });
els.btnContinue.addEventListener('click', () => {
  const s = loadSave();
  if (!s) return;
  loadInto(s);
  beginDay(s.day, { resume: s.at ? { at: s.at, minute: s.minute ?? START_MIN, today: s.today, happi: s.happi } : null });
});
els.btnDay.addEventListener('click', openNameForm);
function toTitle() {
  if (game.started) writeSave();
  els.end.hidden = true;
  els.hud.hidden = true;
  els.floors.hidden = true;
  els.note.hidden = true;
  els.title.hidden = false;
  game.started = false;
  game.map = null;
  game.busy = false;
  refreshTitle();
}
els.btnTitle.addEventListener('click', toTitle);
els.btnEndNote.addEventListener('click', showFinalNote);

refreshTitle();
requestAnimationFrame(frame);

// ---------------------------------------------------------------- 確認パネル（デモで遊んで確かめる用）
// 遊んでいる途中に、主な場所へのワープ・時刻と日にちの変更・着替え・コインの追加ができる。
// 「いま起きるできごと」には、この日・この時刻に起こせて、まだ見つけていないできごとが並ぶ。
const WARPS = [
  ['控室（食堂 2F）', 'shokudo2', 4, 4], ['本部（食堂 3F）', 'shokudo3', 8, 8], ['食堂 1F', 'shokudo1', 14, 2],
  ['総合インフォメーション', 'outdoor', 63, 74], ['メインステージ', 'outdoor', 14, 69], ['パフォーマンスエリア', 'outdoor', 44, 71],
  ['模擬店（和泉のへそ）', 'outdoor', 42, 38], ['正門', 'outdoor', 63, 84], ['第一校舎 1F', 'ichi1', 6, 30],
  ['ラーニングスクエア 1F', 'ls1', 31, 7], ['メディア棟 1F', 'media1', 31, 8],
];
const CHECK_TIMES = ['10:00', '10:50', '11:30', '12:10', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '18:30'];

// (x, y) に立てなければ、近くの立てるマス
function standNear(id, x, y) {
  for (let r = 0; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && canStand(id, x + dx, y + dy)) return [x + dx, y + dy];
    }
  }
  return [x, y];
}

function setupCheckPanel() {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const open = el('button', 'check-open', '確認');
  open.type = 'button';
  open.setAttribute('aria-label', '確認パネルを開く');
  const panel = el('div', 'check-panel');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '確認パネル');
  document.body.append(open, panel);

  const close = () => { panel.hidden = true; open.focus({ preventScroll: true }); };
  const act = (fn) => () => { fn(); close(); };
  const btn = (text, fn) => { const b = el('button', 'check-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const row = (title, ...kids) => { const r = el('div', 'check-row'); r.append(el('p', 'check-label', title), ...kids); return r; };

  function render() {
    panel.replaceChildren();
    const head = el('div', 'check-head');
    head.append(el('p', 'check-title', `確認パネル　${game.day}日目 ${game.clock}　${game.happi ? '法被' : '私服'}　コイン ${game.coins}`), btn('とじる', close));
    const warps = el('div', 'check-grid');
    for (const [name, id, x, y] of WARPS) warps.append(btn(name, act(() => { const [sx, sy] = standNear(id, x, y); setMap(id, sx, sy); showPlace(placeName(game.map)); })));
    const times = el('div', 'check-grid');
    for (const t of CHECK_TIMES) times.append(btn(t, act(() => { setMinute(toMin(t)); updateHud(); updateSecrets(); refreshAudience(); checkNotices(); })));
    const days = el('div', 'check-grid');
    for (let d = 1; d <= DAY_COUNT; d++) days.append(btn(`${d}日目の朝から`, act(() => { beginDay(d); })));
    const misc = el('div', 'check-grid');
    misc.append(
      btn(game.happi ? '私服に着替える' : '法被を着る', act(() => setHappi(!game.happi))),
      btn('コイン +10', act(() => { game.coins += 10; writeSave(); updateHud(); })),
      btn('はじめからにする', () => { if (confirm('保存を消して、タイトルにもどりますか？')) { localStorage.removeItem(SAVE_KEY); location.reload(); } }),
    );
    // いま起こせる、まだのできごと
    const list = el('ul', 'check-events');
    const now = EVENTS.filter((ev) => !game.found.has(ev.id) && eventOpen(ev, { day: game.day, minute: game.minute }));
    for (const ev of now) list.append(el('li', null, `${ev.title}（${ev.area}）— ${ev.hint}`));
    if (!now.length) list.append(el('li', null, 'この時刻に起こせる、まだのできごとはない'));
    panel.append(head, row('ワープ', warps), row('時刻', times), row('日にち', days), row('そのほか', misc), row('いま起きるできごと', list));
  }

  open.addEventListener('click', () => {
    if (!game.started || game.busy || dialog.isOpen()) { showPlace('会話やメニューを閉じてから開いてください'); return; }
    render();
    panel.hidden = false;
    panel.querySelector('button')?.focus();
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); e.stopPropagation(); });
}
if (CHECK_PANEL) setupCheckPanel();

// ---------------------------------------------------------------- 確認用（?debug=1 のときだけ）
if (DEBUG) {
  window.__game = {
    state: () => ({
      started: game.started, day: game.day, clock: game.clock, minute: game.minute,
      map: game.map?.id, x: game.player?.x, y: game.player?.y, busy: game.busy, moving: !!game.player?.path.length,
      dialog: dialog.isOpen(), floors: !els.floors.hidden, end: !els.end.hidden, note: !els.note.hidden && noteMode === 'note', bagOpen: !els.note.hidden && noteMode === 'bag',
      talked: [...game.talkedToday],
      escort: game.escort && { place: game.escort.place.name, lost: game.escort.lost, followerLost: !!game.escort.f.lost, fx: game.escort.f.x, fy: game.escort.f.y },
      minigame: minigames.isOpen(), found: [...game.found], today: game.today.length, catalog: CATALOG.length,
      coins: game.coins, goods: { ...game.goods },
      log: game.log, happi: game.happi, bag: [...game.bag],
      items: game.items.map((s) => s.id), audience: game.npcs.filter((a) => a.kind === 'audience').length, queue: game.npcs.filter((a) => a.kind === 'queue').length, cleanup: game.npcs.filter((a) => a.cleanup).length, visitors: game.npcs.filter((a) => a.kind === 'visitor').length,
      visitorsNear: game.npcs.filter((a) => a.kind === 'visitor' && Math.abs(a.x - game.player.x) <= 12 && Math.abs(a.y - game.player.y) <= 12).length,
      name: game.name, route: els.route.textContent,
      tapFx: game.tapFx ? { x: game.tapFx.x, y: game.tapFx.y, ok: game.tapFx.ok } : null,
    }),
    // マス (x, y) の画面上の位置（CSS ピクセル）
    tileToScreen: (x, y) => renderer.tileToScreen(game, x, y),
    teleport(map, x, y) {
      setMap(map, x, y);
      // 道案内の最中なら、来場者もとなりに連れてくる（確認用）
      const f = game.escort?.f;
      if (f) { Object.assign(f, { x: x - 1, y, px: (x - 1) * T, py: y * T, path: [], lost: false }); game.escort.trail = []; }
    },
    // 道案内を始める（i: ESCORT_PLACES の番号）
    startEscort(i = 0) { const pl = ESCORT_PLACES[i]; startEscort('quiz', { pl, goal: escortGoal(MAPS, pl) }); },
    // 持ち物を足す（確認用）
    gain(id) { gain(id); },
    escortGoalOf(i = 0) { return escortGoal(MAPS, ESCORT_PLACES[i]); },
    // 屋内のマップの、階段の降り口（確認用）
    spawnOf: (id) => { const p = MAPS[id].stairs[0].spawn; return [p.x, p.y]; },
    // 時刻を変える（ステージの知らせは、その時刻の分から出る）
    setClock(t) { setMinute(toMin(t)); updateHud(); updateSecrets(); refreshAudience(); checkNotices(); },
    endDay() { endDay(); },
    // 法被を着る・脱ぐ（確認用）
    setHappi(on) { setHappi(!!on); updateHud(); },
    // 法被で来場者に道を聞かれる（確認用）
    abortMinigame: () => minigames.abort(),
    // テスト用: (x, y) のまわり r マスにいる通りすがりの人・行列をどかす（人が多い時間でも、決まった物に話しかけられるように）
    clearNear(x, y, r = 1) { game.npcs = game.npcs.filter((a) => a.story || Math.abs(a.x - x) > r || Math.abs(a.y - y) > r); },
    skipDialog() { while (dialog.isOpen()) { dialog.advance(); dialog.advance(); } },
  };
}
