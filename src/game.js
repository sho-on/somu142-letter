// 和泉キャンパスの3日間（明大祭のゲーム）本体
import { MAPS, BUILDING_FLOORS, audienceSpots } from './game-maps.js';
import { arrivalStair, findPath, nearestReachable, pathToAdjacent, planRoute, walkable } from './game-path.js';
import { STORY, NPCS, LOOKS, AMBIENT_LINES, STAFF_LINES, SHOP_LINES, isNpcVisible } from './game-story.js';
import { DAYS, VENUES, stageStatus, toMin } from './game-timetable.js';
import { T, renderMapLayer } from './game-sprites.js';
import { createDialog } from './game-dialog.js';
import { SAVE_V, normalizeSave } from './game-save.js';
import { createRenderer } from './game-render.js';
import { createMinigames } from './game-minigames.js';

const $ = (id) => document.getElementById(id);
const els = {
  view: $('view'), hud: $('hud'), clock: $('clock'), objective: $('objective'), route: $('route'), place: $('place'),
  dialog: $('dialog'), who: $('who'), line: $('line'),
  floors: $('floors'), floorsTitle: $('floors-title'), floorsList: $('floors-list'), floorsCancel: $('floors-cancel'),
  title: $('title'), btnContinue: $('btn-continue'), btnDay: $('btn-day'), closed: $('closed'), titleButtons: $('title-buttons'),
  end: $('end'), endDay: $('end-day'), endAruaru: $('end-aruaru'), endTitle: $('end-title'), endNote: $('end-note'),
  btnNext: $('btn-next'), btnTitle: $('btn-title'), dayPick: $('day-pick'), fade: $('fade'),
  mg: $('mg'), btnFree: $('btn-free'), freeBar: $('free-bar'), freeDay: $('free-day'), freeTime: $('free-time'), freeWarp: $('free-warp'), freeExit: $('free-exit'),
};
const DEBUG = new URLSearchParams(location.search).has('debug');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
const DIR = { down: 0, left: 1, right: 2, up: 3 };
const STEP_MS = 150; // 1 マス歩く時間（主人公）
const WANDER_STEP_MS = 320; // 通りすがりの人が 1 マス歩く時間
const WANDER_MAX_NODES = 200; // 通りすがりの人の経路探索で調べるマスの上限
const WANDER_MAX_STEPS = 10;
const VISITOR_COUNT = 16;
// 建物の中の通りすがりの人（上限と、何マスに 1 人か）
const INDOOR_VISITOR_MAX = 6;
const INDOOR_TILES_PER_VISITOR = 180;
// ステージ前の観客の人数（演目中／もうすぐ始まる）と「もうすぐ」の幅（分）
const AUDIENCE_NOW = 12;
const AUDIENCE_SOON = 4;
const AUDIENCE_SOON_MIN = 40;

// ---------------------------------------------------------------- 公開期間
const closeIso = document.documentElement.dataset.close;
if (/^\d{4}-\d{2}-\d{2}$/.test(closeIso ?? '') && Date.now() > new Date(`${closeIso}T23:59:59+09:00`).getTime()) {
  els.titleButtons.hidden = true;
  els.closed.hidden = false;
}

// ---------------------------------------------------------------- 保存
const SAVE_KEY = 'happi-days-save';
function loadSave() {
  try {
    return normalizeSave(JSON.parse(localStorage.getItem(SAVE_KEY)), STORY);
  } catch {
    return null; // 保存できない／壊れている環境では保存なしで遊ぶ
  }
}
function writeSave(chapterId = game.chapter, step = game.step) {
  if (game.free) return; // 散策モードは保存しない
  try {
    const got = chapterId === game.chapter && step === game.step ? [...game.got] : [];
    localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_V, chapter: chapterId, step, got, cleared: game.cleared }));
  } catch { /* 同上 */ }
}

// 章の順番（当日編の 1 日目 → 2 日目 → 3 日目）
const CHAPTERS = Object.keys(STORY);
const nextChapter = (id) => CHAPTERS[CHAPTERS.indexOf(id) + 1] ?? null;

// ---------------------------------------------------------------- 画面
const renderer = createRenderer(els.view, { hud: els.hud });
addEventListener('resize', renderer.resize);
window.visualViewport?.addEventListener('resize', renderer.resize);

// ---------------------------------------------------------------- 状態
const game = {
  started: false,
  free: false, // 散策モード（テスト用）
  warpOpen: false, // 散策モードのワープの一覧を開いている
  chapter: 'day1',
  step: 0,
  cleared: {},
  clock: '10:00',
  map: null,
  layer: null,
  player: null,
  follower: null,
  npcs: [], // 今のマップにいる人（ストーリーの人＋通りすがり）
  got: new Set(), // 探し物のステップで、拾った物（聞いた人）の id
  items: [], // 今のマップに落ちている、まだ拾っていない物
  playing: false, // ミニゲーム中
  busy: false, // 会話・暗転・メニュー中は歩かない
  pending: null, // 歩き終わったら行う操作
  target: null, // 案内の矢印が指す先 { x, y }
  tapFx: null, // タップした場所の輪 { x, y, ok, t0 }
  routeText: '',
  hidePlayer: false, // タイトルの後ろでは主人公を描かない
};

const chapter = () => STORY[game.chapter];
const stepDef = () => chapter().steps[game.step];
const dayInfo = () => DAYS.find((d) => d.day === chapter().day);

function makeActor(look, x, y, dir = 0) {
  return { look, x, y, px: x * T, py: y * T, dir, path: [], t: 0, frame: 0, walkClock: 0 };
}

// ---------------------------------------------------------------- マップ切り替え
const layerCache = new Map();
function placeName(map) {
  return map.outdoor ? '和泉キャンパス' : map.name;
}

function setMap(id, x, y, dir) {
  const map = MAPS[id];
  game.map = map;
  if (!layerCache.has(id)) layerCache.set(id, renderMapLayer(map));
  game.layer = layerCache.get(id);
  const p = game.player ?? makeActor(LOOKS.player, x, y);
  Object.assign(p, { x, y, px: x * T, py: y * T, path: [], dir: dir ?? p.dir });
  game.player = p;
  if (game.follower) Object.assign(game.follower, { x, y, px: x * T, py: y * T, path: [], trail: [] });
  spawnNpcs();
  updateGuide();
}

function visibleStoryNpcs() {
  if (game.free) return []; // 散策モードには話の登場人物を出さない
  return NPCS.filter((n) => {
    if (n.map !== game.map.id) return false;
    if (!isNpcVisible(n, game.chapter, game.step)) return false;
    if (stepDef()?.follower === n.id) return false;
    return true;
  });
}

// 通りすがりの人（屋外だけ）
const VISITOR_LOOKS = [
  { hair: '#3b2f2f', skin: '#f6d2b8', top: '#ffd28a', bottom: '#3b3b44' },
  { hair: '#5a4636', skin: '#f2cdb0', top: '#9cc7d8', bottom: '#4b4b5a', longHair: true },
  { hair: '#222228', skin: '#e9bd9b', top: '#f3b6c2', bottom: '#2f4f6f' },
  { hair: '#8a6a4a', skin: '#f8d8c0', top: '#ffffff', bottom: '#6b7f4a', longHair: true },
  { hair: '#2b2626', skin: '#f2c9a8', top: '#a7d6a0', bottom: '#3b3b44' },
  { hair: '#c9b8a6', skin: '#f6d2b8', top: '#e8a87c', bottom: '#56566a' },
  { hair: '#4a3a2e', skin: '#f8d8c0', top: '#ffe08a', bottom: '#5a7fb0', kid: true },
];

let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function randomWalkable(map) {
  for (let k = 0; k < 200; k++) {
    const x = Math.floor(rand() * map.w), y = Math.floor(rand() * map.h);
    if (walkable(map, x, y) && map.tiles[y][x] !== 'g') return [x, y];
  }
  return null;
}

// 探し物の印のマス（通りすがりの人が上に立って隠さないように）
const onItem = (x, y) => game.items.some((it) => Math.abs(it.x - x) + Math.abs(it.y - y) <= 1);

function spawnNpcs() {
  const map = game.map;
  const list = [];
  for (const n of visibleStoryNpcs()) {
    const a = makeActor(LOOKS[n.look], n.x, n.y, DIR[n.dir] ?? 0);
    Object.assign(a, { id: n.id, name: n.name, story: n });
    list.push(a);
  }
  // 探し物: 人に聞く手がかりは人として、落ちている物は光る印として出す
  const here = game.free ? [] : collectItems().filter((it) => it.map === map.id);
  for (const it of here.filter((i) => i.look)) {
    const a = makeActor(LOOKS[it.look], it.x, it.y, DIR[it.dir] ?? 0);
    Object.assign(a, { id: it.id, name: it.label, item: it });
    list.push(a);
  }
  game.items = here.filter((it) => !it.look && !game.got.has(it.id));
  if (map.outdoor) {
    seed = 7 + game.step * 31;
    for (let i = 0; i < VISITOR_COUNT; i++) {
      const pos = randomWalkable(map);
      if (!pos || onItem(pos[0], pos[1])) continue;
      const a = makeActor(VISITOR_LOOKS[i % VISITOR_LOOKS.length], pos[0], pos[1], i % 4);
      Object.assign(a, { kind: 'visitor', lines: AMBIENT_LINES[i % AMBIENT_LINES.length], wanderAt: rand() * 3000 });
      list.push(a);
    }
    for (const [i, [x, y]] of (map.staffSpots ?? []).entries()) {
      const a = makeActor([LOOKS.staff, LOOKS.staff2, LOOKS.staff3][i % 3], x, y, i % 4);
      Object.assign(a, { kind: 'staff', lines: STAFF_LINES[i % STAFF_LINES.length], wanderAt: 1000 + rand() * 3000, home: [x, y] });
      list.push(a);
    }
    list.push(...spawnAudience(map, list));
  } else if (map.roomId) {
    // フロアマップから作った階には、通りすがりの人を少しだけ（広さに合わせて）
    seed = 11 + game.step * 31 + map.floor * 7;
    const count = Math.min(INDOOR_VISITOR_MAX, Math.floor((map.w * map.h) / INDOOR_TILES_PER_VISITOR));
    for (let i = 0; i < count; i++) {
      const pos = randomWalkable(map);
      const near = (x, y) => Math.abs(x - pos?.[0]) + Math.abs(y - pos?.[1]) <= 1;
      if (!pos || onItem(pos[0], pos[1]) || list.some((a) => near(a.x, a.y)) || (game.player && near(game.player.x, game.player.y))) continue;
      const a = makeActor(VISITOR_LOOKS[(i + map.floor) % VISITOR_LOOKS.length], pos[0], pos[1], i % 4);
      Object.assign(a, { kind: 'visitor', lines: AMBIENT_LINES[(i + map.floor) % AMBIENT_LINES.length], wanderAt: rand() * 3000, home: pos });
      list.push(a);
    }
  }
  game.npcs = list;
}

// ステージ前の人だかり。演目中は多く、始まる前は少しだけ。ステージを向いて立ったまま動かない
function spawnAudience(map, others) {
  const p = game.player;
  const start = game.free ? null : stepDef()?.start;
  const keep = [[p.x, p.y], ...(start?.map === map.id ? [[start.x, start.y]] : []), ...others.filter((a) => a.story).map((a) => [a.x, a.y])];
  const nearKept = (x, y) => keep.some(([kx, ky]) => Math.abs(kx - x) + Math.abs(ky - y) <= 1);
  const taken = new Set(others.map((a) => `${a.x},${a.y}`));
  const minutes = toMin(game.clock);
  const out = [];
  for (const o of map.objects) {
    if (o.type !== 'stage') continue;
    const { now, next } = stageStatus(chapter().day, o.id, minutes);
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

async function fadeTo(fn) {
  game.busy = true;
  els.fade.classList.add('on');
  await sleep(230);
  fn();
  await sleep(60);
  els.fade.classList.remove('on');
  showPlace(placeName(game.map));
  game.busy = false;
}

let placeTimer = 0;
function showPlace(text) {
  els.place.textContent = text;
  els.place.classList.add('show');
  clearTimeout(placeTimer);
  placeTimer = setTimeout(() => els.place.classList.remove('show'), 1400);
}

// ---------------------------------------------------------------- 会話
const dialog = createDialog(
  { box: els.dialog, who: els.who, line: els.line, live: $('dialog-live') },
  { reduceMotion, onOpenChange: (open) => { game.busy = open; } },
);
const say = (lines) => dialog.say(lines);
const minigames = createMinigames(els.mg, { reduceMotion });

// ---------------------------------------------------------------- 階段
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
      b.innerHTML += '<small>今は用事がない</small>';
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
function cancelFloors() {
  els.floors.hidden = true;
  els.floorsList.classList.remove('warp');
  game.busy = false;
  if (game.warpOpen) { game.warpOpen = false; return; } // ワープの一覧を閉じただけ
  // 階段の上から一歩おりる
  const p = game.player;
  const s = game.stairFrom ?? game.map.stairs[0];
  Object.assign(p, { x: s.spawn.x, y: s.spawn.y, px: s.spawn.x * T, py: s.spawn.y * T, path: [] });
}
els.floorsCancel.addEventListener('click', cancelFloors);

// ---------------------------------------------------------------- ストーリー
function setClock(hhmm) {
  game.clock = hhmm;
  const d = dayInfo();
  els.clock.textContent = `${d.label}　${d.date}　${hhmm}`;
}

const collectItems = () => (game.free ? null : stepDef()?.goal?.collect) ?? [];

function updateObjective() {
  const s = stepDef();
  const items = collectItems();
  els.objective.textContent = (s.objective ?? '') + (items.length ? `（${game.got.size}/${items.length}）` : '');
}

async function startStep(index, { resume = false, got = [] } = {}) {
  game.step = index;
  game.got = new Set(got);
  const s = stepDef();
  setClock(s.clock);
  const follow = s.follower ? NPCS.find((n) => n.id === s.follower) : null;
  game.follower = follow ? Object.assign(makeActor(LOOKS[follow.look], game.player?.x ?? 0, game.player?.y ?? 0), { id: follow.id, trail: [] }) : null;
  if (resume || !game.map) setMap(s.start.map, s.start.x, s.start.y, DIR[s.start.dir]);
  else { spawnNpcs(); if (game.follower) setMap(game.map.id, game.player.x, game.player.y); }
  updateObjective();
  updateGuide();
  writeSave();
  if (s.enter) await say(s.enter);
  if (s.goal?.end) await endChapter();
  else if (s.goal?.game && !s.goal.at) await playGame();
}

// ミニゲームを遊んで、結果に合わせたセリフのあと次のステップへ
async function playGame() {
  const s = stepDef();
  if (game.playing) return;
  game.playing = true;
  game.player.path = [];
  game.pending = null;
  updateGuide();
  let r;
  try {
    if (s.goal.intro) await say(s.goal.intro);
    game.busy = true;
    r = await minigames.play(s.goal);
  } finally {
    if (!dialog.isOpen()) game.busy = false;
    game.playing = false;
  }
  if (r) await completeGoal(r); // 途中でやめたとき（確認用）は進めない
}

// 拾う（人に聞く）。全部そろったら次のステップへ
async function collect(it) {
  if (game.got.has(it.id)) return;
  game.got.add(it.id);
  game.items = game.items.filter((i) => i.id !== it.id);
  updateObjective();
  writeSave();
  await say(it.take ?? [`${it.label}を見つけた。`]);
  updateGuide();
  if (collectItems().every((i) => game.got.has(i.id))) await completeGoal();
}

async function completeGoal(result = null) {
  const s = stepDef();
  if (result && s.result) await say(result.win ? s.result.win : s.result.lose);
  if (s.done) await say(s.done);
  if (game.step + 1 < chapter().steps.length) await startStep(game.step + 1);
}

async function endChapter() {
  game.cleared[game.chapter] = true;
  const next = nextChapter(game.chapter);
  // 次の章があれば、「つづきから」はその章のはじめから
  if (next) writeSave(next, 0);
  else writeSave();
  els.endDay.textContent = `${chapter().title}　${dayInfo().date}`;
  els.endTitle.textContent = chapter().endTitle ?? 'おつかれさまでした';
  els.endAruaru.textContent = chapter().aruaru;
  els.endNote.textContent = chapter().endNote ?? (next ? `つぎは${STORY[next].title}。` : '');
  if (!next) els.endNote.textContent += ' 準備編は、いま準備中です。';
  els.btnNext.hidden = !next;
  if (next) els.btnNext.textContent = `${STORY[next].title}へ`;
  els.btnNext.dataset.chapter = next ?? '';
  els.hud.hidden = true;
  els.end.hidden = false;
  game.busy = true;
  els.end.querySelector('button').focus();
}

function updateGuide() {
  const s = game.free ? null : stepDef();
  game.target = null;
  game.routeText = '';
  if (game.free) els.route.textContent = '';
  if (!s || !game.map || !game.player) return;
  const p = game.player;
  // 探し物: 同じ階にあるなら、矢印は出さずに手がかりだけ。別の場所なら、その建物と階までは案内する
  const left = collectItems().filter((it) => !game.got.has(it.id));
  const hereItem = left.find((it) => it.map === game.map.id);
  if (hereItem) {
    els.route.textContent = `ヒント：${hereItem.hint}`;
    return;
  }
  const goal = s.goal?.talk ? NPCS.find((n) => n.id === s.goal.talk)
    : left[0] ?? (s.goal?.at && !game.playing ? s.goal.at : null);
  if (!goal) { els.route.textContent = ''; return; }
  const goalNpc = s.goal?.talk ? goal : null;
  const route = planRoute(MAPS, { map: game.map.id, x: p.x, y: p.y }, goal, { adjacent: !!(goalNpc || goal.look) });
  if (route && route.length > 1) {
    const ex = route[0].exit;
    const next = MAPS[ex.to.map];
    game.target = { x: ex.x, y: ex.y };
    if (ex.floor) game.routeText = `→ 階段で ${ex.floor}F へ`;
    else if (next.outdoor) game.routeText = '→ 外へ出よう';
    else game.routeText = `→ ${BUILDING_FLOORS[next.building]?.name ?? next.name}に入ろう`;
  } else if (goalNpc && goalNpc.map === game.map.id) {
    game.target = { x: goalNpc.x, y: goalNpc.y, npc: true, id: goalNpc.id };
  } else if (goal.map === game.map.id) {
    game.target = { x: goal.x, y: goal.y, label: goal.label };
  }
  els.route.textContent = game.routeText;
}

// ---------------------------------------------------------------- 話しかける・調べる
function nextShowText(venue) {
  const d = chapter().day;
  const { now, next } = stageStatus(d, venue, toMin(game.clock));
  if (now) return `今は ${VENUES[venue]} で「${now.title}」をやっていますよ！`;
  if (next) return `${VENUES[venue]}は、次は ${next.start} から「${next.title}」ですよ！`;
  return `${VENUES[venue]}は、今日はもう終わりなんです。`;
}

async function interactNpc(a) {
  const p = game.player;
  // 向き合う
  a.dir = a.x < p.x ? DIR.right : a.x > p.x ? DIR.left : a.y < p.y ? DIR.down : DIR.up;
  p.dir = a.x < p.x ? DIR.left : a.x > p.x ? DIR.right : a.y < p.y ? DIR.up : DIR.down;
  const s = stepDef();
  if (a.item) {
    if (game.got.has(a.id)) await say(a.item.again ?? [{ who: a.item.label, text: 'さっきの話、役に立つといいんですけど。' }]);
    else await collect(a.item);
    return;
  }
  if (a.story) {
    if (s.goal?.talk === a.id) { await completeGoal(); return; }
    await say(a.story.talk);
    return;
  }
  if (a.lines?.ask) {
    const v = a.lines.ask;
    await say([{ who: '来場者', text: `次の${VENUES[v]}って、何時から？` }, { who: '自分', text: nextShowText(v) }, { who: '来場者', text: 'ありがとうございます！' }]);
    return;
  }
  const who = a.kind === 'staff' ? '実行委員' : '来場者';
  await say(a.lines.map((t) => (t.startsWith('（') ? t : { who, text: t })));
}

async function interactObject(o) {
  if (o.type === 'tent') { await say(o.msg ?? SHOP_LINES(o.label)); return; }
  if (o.type === 'stage') {
    const venue = o.id;
    const { now, next } = stageStatus(chapter().day, venue, toMin(game.clock));
    const lines = [`${o.name}。`];
    if (now) lines.push(`今は「${now.title}」の時間（${now.start}〜${now.end}）。`);
    else if (next) lines.push(`次は ${next.start} から「${next.title}」。`);
    else lines.push('今日のステージはおしまい。');
    await say(lines);
    return;
  }
  if (o.type === 'info') { await say(['総合インフォメーションのテント。', '迷子・落とし物・道案内の窓口。パンフレットと迷子用の札が並んでいる。']); return; }
  if (o.msg) await say(o.msg);
  else if (o.label) await say([`${o.label}。`]);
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
  if (minigames.isOpen()) return; // ミニゲームのボタンがキーを受ける
  if (!els.floors.hidden) {
    if (e.key === 'Escape') { e.preventDefault(); cancelFloors(); }
    return; // 階のボタンは Tab と Enter でそのまま選べる
  }
  if (dialog.isOpen()) {
    // 会話の枠（ボタン）にフォーカスがあるときは、ブラウザの click に任せて二重送りを防ぐ
    if (confirm && e.target !== els.dialog) { e.preventDefault(); dialog.advance(); }
    return;
  }
  if (!game.started || game.busy) return;
  if (e.target instanceof HTMLElement && e.target.closest('button, a, input')) return;
  if (e.code in KEY_DIR) { e.preventDefault(); stepByKey(KEY_DIR[e.code]); return; }
  if (confirm) { e.preventDefault(); interactFacing(); }
});

function runPending() {
  const f = game.pending;
  game.pending = null;
  f?.();
}

// ---------------------------------------------------------------- 出入口・階段
function onArrive() {
  const p = game.player;
  const item = game.items.find((it) => it.x === p.x && it.y === p.y);
  if (item) {
    p.path = [];
    game.pending = null;
    collect(item);
    return true;
  }
  const at = !game.free && stepDef()?.goal?.at;
  if (at && at.map === game.map.id && Math.abs(at.x - p.x) + Math.abs(at.y - p.y) <= 1) {
    playGame();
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

let lastTime = performance.now();
let elapsed = 0;
function update(dt) {
  elapsed += dt;
  const p = game.player;
  if (!p) return;
  if (!game.busy) {
    const moved = stepActor(p, dt);
    if (moved) {
      if (game.follower) {
        game.follower.trail.push(p.prev);
        if (game.follower.trail.length > 1) game.follower.path.push(game.follower.trail.shift());
      }
      if (onArrive()) return;
      if (!p.path.length) { runPending(); updateGuide(); }
    }
  } else {
    p.frame = 0;
  }
  if (game.follower) stepActor(game.follower, dt);
  // 通りすがりの人はゆっくり歩き回る
  for (const a of game.npcs) {
    if (!a.kind || a.kind === 'audience') continue;
    if (a.path.length) { stepActor(a, dt, WANDER_STEP_MS); continue; }
    a.frame = 0;
    a.wanderAt -= dt;
    if (a.wanderAt > 0) continue;
    a.wanderAt = 1500 + rand() * 4000;
    const [hx, hy] = a.home ?? [a.x, a.y];
    const r = a.home ? 3 : 6;
    const tx = hx + Math.round((rand() * 2 - 1) * r), ty = hy + Math.round((rand() * 2 - 1) * r);
    if (!walkable(game.map, tx, ty) || (tx === p.x && ty === p.y) || onItem(tx, ty)) continue;
    const path = findPath(game.map, a.x, a.y, tx, ty, { maxNodes: WANDER_MAX_NODES });
    if (path && path.length <= WANDER_MAX_STEPS) a.path = path;
  }
}

// ---------------------------------------------------------------- 描画
function draw() {
  renderer.draw(game, { day: chapter().day, elapsed });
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
  if (document.hidden) running = false;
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

// ---------------------------------------------------------------- タイトル
function begin(chapterId, step, resume, got = []) {
  game.free = false;
  els.freeBar.hidden = true;
  els.title.hidden = true;
  els.end.hidden = true;
  els.hud.hidden = false;
  game.started = true;
  game.chapter = chapterId;
  game.map = null;
  game.player = null;
  game.busy = false;
  startStep(step, { resume, got });
  showPlace(placeName(game.map));
}

function refreshTitle() {
  const s = loadSave();
  game.cleared = s?.cleared ?? {};
  const canContinue = s && !s.cleared?.[s.chapter];
  els.btnContinue.hidden = !canContinue;
  if (canContinue) els.btnContinue.innerHTML = `つづきから<small>${STORY[s.chapter].title}</small>`;
  // 前の日を終えた日は、タイトルから選んで遊び直せる
  const open = CHAPTERS.slice(1).filter((id, i) => game.cleared[CHAPTERS[i]]);
  els.dayPick.hidden = !open.length;
  els.dayPick.replaceChildren(...open.map((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-ghost';
    b.dataset.chapter = id;
    b.textContent = `${STORY[id].title}から`;
    b.addEventListener('click', () => begin(id, 0, true));
    return b;
  }));
}
els.btnNext.addEventListener('click', () => { const id = els.btnNext.dataset.chapter; if (id) begin(id, 0, true); });
els.btnContinue.addEventListener('click', () => { const s = loadSave(); if (s) begin(s.chapter, s.step, true, s.got); });
els.btnDay.addEventListener('click', () => begin('day1', 0, true));
function toTitle() {
  els.end.hidden = true;
  els.hud.hidden = true;
  els.freeBar.hidden = true;
  els.floors.hidden = true;
  els.title.hidden = false;
  game.started = false;
  game.free = false;
  game.warpOpen = false;
  game.map = null;
  game.busy = false;
  refreshTitle();
}
els.btnTitle.addEventListener('click', toTitle);

// ---------------------------------------------------------------- 散策モード（テスト用）
// 話を進めずに、どの日・どの時刻でも、どの建物のどの階へでも行ける。保存はしない。
const FREE_TIMES = ['10:00', '11:30', '13:00', '14:30', '15:30', '16:30', '17:00', '17:30', '18:00'];
const FREE_START = { map: 'outdoor', x: 43, y: 53 };

function freeLabel() {
  els.freeDay.textContent = `${chapter().title}`;
  els.freeTime.textContent = `時刻 ${game.clock}`;
}

function beginFree() {
  els.title.hidden = true;
  els.end.hidden = true;
  els.hud.hidden = false;
  els.freeBar.hidden = false;
  Object.assign(game, { started: true, free: true, chapter: CHAPTERS[0], step: 0, got: new Set(), follower: null, map: null, player: null, busy: false });
  setClock(FREE_TIMES[1]);
  els.objective.textContent = '散策モード（テスト用）';
  setMap(FREE_START.map, FREE_START.x, FREE_START.y, DIR.down);
  freeLabel();
  showPlace(placeName(game.map));
}

// 日や時刻を変えたら、人（ステージ前の人だかりなど）と空の色を入れ直す
function freeRefresh() {
  setClock(game.clock);
  spawnNpcs();
  freeLabel();
}

function openWarp() {
  if (game.busy) return;
  game.busy = true;
  game.warpOpen = true;
  game.player.path = [];
  els.floorsTitle.textContent = 'どこへワープする？';
  const places = [{ label: '屋外', ...FREE_START }];
  for (const [building, info] of Object.entries(BUILDING_FLOORS)) {
    for (const f of info.floors) {
      const m = Object.values(MAPS).find((mm) => mm.building === building && mm.floor === f);
      if (!m) continue;
      const s = m.stairs[0].spawn;
      places.push({ label: `${info.name} ${f}F`, map: m.id, x: s.x, y: s.y });
    }
  }
  els.floorsList.classList.add('warp');
  els.floorsList.replaceChildren(...places.map((pl) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'floor-btn';
    b.dataset.map = pl.map;
    b.textContent = pl.label;
    if (pl.map === game.map.id) { b.classList.add('here'); b.disabled = true; }
    b.addEventListener('click', () => {
      els.floors.hidden = true;
      els.floorsList.classList.remove('warp');
      game.warpOpen = false;
      game.busy = false;
      fadeTo(() => setMap(pl.map, pl.x, pl.y, DIR.down));
    });
    return b;
  }));
  els.floors.hidden = false;
  els.floorsList.querySelector('button:not(:disabled)')?.focus();
}

els.btnFree.addEventListener('click', beginFree);
els.freeDay.addEventListener('click', () => {
  if (game.busy) return;
  game.chapter = CHAPTERS[(CHAPTERS.indexOf(game.chapter) + 1) % CHAPTERS.length];
  freeRefresh();
});
els.freeTime.addEventListener('click', () => {
  if (game.busy) return;
  game.clock = FREE_TIMES[(FREE_TIMES.indexOf(game.clock) + 1) % FREE_TIMES.length];
  freeRefresh();
});
els.freeWarp.addEventListener('click', openWarp);
els.freeExit.addEventListener('click', () => { if (!dialog.isOpen()) toTitle(); });
refreshTitle();
requestAnimationFrame(frame);

// ---------------------------------------------------------------- 確認用（?debug=1 のときだけ）
if (DEBUG) {
  window.__game = {
    state: () => ({
      started: game.started, chapter: game.chapter, step: game.step, clock: game.clock,
      map: game.map?.id, x: game.player?.x, y: game.player?.y, busy: game.busy, moving: !!game.player?.path.length,
      dialog: dialog.isOpen(), floors: !els.floors.hidden, end: !els.end.hidden,
      follower: game.follower ? [game.follower.x, game.follower.y] : null,
      audience: game.npcs.filter((a) => a.kind === 'audience').length,
      target: game.target,
      got: [...game.got], items: game.items.map((it) => it.id), minigame: minigames.isOpen(), route: els.route.textContent,
      tapFx: game.tapFx ? { x: game.tapFx.x, y: game.tapFx.y, ok: game.tapFx.ok } : null,
    }),
    // マス (x, y) の画面上の位置（CSS ピクセル）
    tileToScreen: (x, y) => renderer.tileToScreen(game, x, y),
    teleport(map, x, y) { setMap(map, x, y); },
    // 屋内のマップの、階段の降り口（確認用）
    spawnOf: (id) => { const p = MAPS[id].stairs[0].spawn; return [p.x, p.y]; },
    goto(step) { minigames.abort(); startStep(step, { resume: true }); },
    // 目的を満たしたことにして先へ進める（会話は自動で送る）
    async completeStep() {
      const s = stepDef();
      if (s.goal?.talk || s.goal?.collect || s.goal?.game) {
        let settled = false;
        let run;
        if (s.goal.talk) {
          const npc = NPCS.find((n) => n.id === s.goal.talk);
          if (game.map.id !== npc.map) setMap(npc.map, npc.x, npc.y + 1);
          run = completeGoal();
        } else if (s.goal.collect) {
          for (const it of s.goal.collect) game.got.add(it.id);
          run = completeGoal();
        } else {
          minigames.abort();
          run = completeGoal({ win: true, score: 1, total: 1 }); // ミニゲームは遊ばずに勝ったことにする
        }
        run.then(() => { settled = true; });
        // 終わりのセリフと、次のステップのはじめのセリフを送りきるまで
        for (let i = 0; i < 1000 && !settled; i++) {
          if (dialog.isOpen()) { dialog.advance(); dialog.advance(); }
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    },
    skipDialog() { while (dialog.isOpen()) { dialog.advance(); dialog.advance(); } },
  };
}
