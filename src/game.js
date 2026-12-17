// ハッピ・デイズ（和泉キャンパスの3日間）本体
import { MAPS, BUILDING_FLOORS } from './game-maps.js';
import { findPath, pathToAdjacent, planRoute, walkable } from './game-path.js';
import { STORY, NPCS, LOOKS, AMBIENT_LINES, STAFF_LINES, SHOP_LINES } from './game-story.js';
import { DAYS, VENUES, stageStatus, toMin } from './game-timetable.js';
import { T, renderMapLayer, personSprite, drawObject, drawDecor } from './game-sprites.js';

const $ = (id) => document.getElementById(id);
const els = {
  view: $('view'), hud: $('hud'), clock: $('clock'), objective: $('objective'), route: $('route'), place: $('place'),
  dialog: $('dialog'), who: $('who'), line: $('line'),
  floors: $('floors'), floorsTitle: $('floors-title'), floorsList: $('floors-list'), floorsCancel: $('floors-cancel'),
  title: $('title'), btnContinue: $('btn-continue'), btnDay: $('btn-day'), closed: $('closed'), titleButtons: $('title-buttons'),
  end: $('end'), endDay: $('end-day'), endAruaru: $('end-aruaru'), btnTitle: $('btn-title'), fade: $('fade'),
};
const DEBUG = new URLSearchParams(location.search).has('debug');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
const DIR = { down: 0, left: 1, right: 2, up: 3 };
const STEP_MS = 150; // 1 マス歩く時間

// ---------------------------------------------------------------- 公開期間
const closeIso = document.documentElement.dataset.close;
if (/^\d{4}-\d{2}-\d{2}$/.test(closeIso ?? '') && Date.now() > new Date(`${closeIso}T23:59:59+09:00`).getTime()) {
  els.titleButtons.hidden = true;
  els.closed.hidden = false;
}

// ---------------------------------------------------------------- 保存
const SAVE_KEY = 'happi-days-save';
const SAVE_V = 1;
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s?.v === SAVE_V && STORY[s.chapter]) return s;
  } catch { /* 保存できない環境では保存なしで遊ぶ */ }
  return null;
}
function writeSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_V, part: 'day', chapter: game.chapter, step: game.step, cleared: game.cleared }));
  } catch { /* 同上 */ }
}

// ---------------------------------------------------------------- 画面の大きさ
// ゲーム内の横幅を約 12 マスに固定し、端末のピクセルに整数倍で合わせる
const TARGET_W = 12 * T;
const view = { W: TARGET_W, H: 400, scale: 2, dpr: 1 };
const out = els.view.getContext('2d');
let buf = document.createElement('canvas');
let bctx = buf.getContext('2d');

function resize() {
  const vv = window.visualViewport;
  const cssW = vv?.width ?? innerWidth;
  const cssH = vv?.height ?? innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.max(1, Math.floor((cssW * dpr) / TARGET_W));
  view.dpr = dpr;
  view.scale = scale;
  view.W = Math.ceil((cssW * dpr) / scale);
  view.H = Math.ceil((cssH * dpr) / scale);
  els.view.width = view.W * scale;
  els.view.height = view.H * scale;
  els.view.style.width = `${(view.W * scale) / dpr}px`;
  els.view.style.height = `${(view.H * scale) / dpr}px`;
  buf.width = view.W;
  buf.height = view.H;
  bctx = buf.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  out.imageSmoothingEnabled = false;
}
addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- 状態
const game = {
  started: false,
  chapter: 'day1',
  step: 0,
  cleared: {},
  clock: '10:00',
  map: null,
  layer: null,
  player: null,
  follower: null,
  npcs: [], // 今のマップにいる人（ストーリーの人＋通りすがり）
  busy: false, // 会話・暗転・メニュー中は歩かない
  pending: null, // 歩き終わったら行う操作
  target: null, // 案内の矢印が指す先 { x, y }
  routeText: '',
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
  return NPCS.filter((n) => {
    if (n.map !== game.map.id) return false;
    if (n.steps && (game.step < n.steps[0] || game.step > n.steps[1])) return false;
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

function spawnNpcs() {
  const map = game.map;
  const list = [];
  for (const n of visibleStoryNpcs()) {
    const a = makeActor(LOOKS[n.look], n.x, n.y, DIR[n.dir] ?? 0);
    Object.assign(a, { id: n.id, name: n.name, story: n });
    list.push(a);
  }
  if (map.outdoor) {
    seed = 7 + game.step * 31;
    for (let i = 0; i < 16; i++) {
      const pos = randomWalkable(map);
      if (!pos) continue;
      const a = makeActor(VISITOR_LOOKS[i % VISITOR_LOOKS.length], pos[0], pos[1], i % 4);
      Object.assign(a, { kind: 'visitor', lines: AMBIENT_LINES[i % AMBIENT_LINES.length], wanderAt: rand() * 3000 });
      list.push(a);
    }
    for (const [i, [x, y]] of [[12, 27], [30, 34], [41, 44], [20, 19]].entries()) {
      const a = makeActor([LOOKS.staff, LOOKS.staff2, LOOKS.staff3][i % 3], x, y, i % 4);
      Object.assign(a, { kind: 'staff', lines: STAFF_LINES[i % STAFF_LINES.length], wanderAt: 1000 + rand() * 3000, home: [x, y] });
      list.push(a);
    }
  }
  game.npcs = list;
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
let dialogDone = null;
let dialogQueue = [];
let typing = null;

function say(lines) {
  return new Promise((resolve) => {
    if (!lines?.length) { resolve(); return; }
    game.busy = true;
    dialogQueue = lines.slice();
    dialogDone = resolve;
    els.dialog.hidden = false;
    nextLine();
  });
}

function nextLine() {
  const l = dialogQueue.shift();
  if (l === undefined) {
    els.dialog.hidden = true;
    game.busy = false;
    const d = dialogDone;
    dialogDone = null;
    d?.();
    return;
  }
  const item = typeof l === 'string' ? { text: l } : l;
  els.dialog.classList.toggle('radio', !!item.radio);
  els.dialog.classList.toggle('narration', !item.radio && !item.who);
  els.who.textContent = item.radio ? '無線' : (item.who ?? '');
  const text = item.text;
  els.line.textContent = '';
  els.dialog.classList.add('typing');
  let i = 0;
  clearInterval(typing?.id);
  typing = { text, id: setInterval(() => {
    i += 1;
    els.line.textContent = [...text].slice(0, i).join('');
    if (i >= [...text].length) finishTyping();
  }, reduceMotion ? 0 : 28) };
}

function finishTyping() {
  if (!typing) return;
  clearInterval(typing.id);
  els.line.textContent = typing.text;
  typing = null;
  els.dialog.classList.remove('typing');
}

function advanceDialog() {
  if (typing) finishTyping();
  else nextLine();
}
els.dialog.addEventListener('click', advanceDialog);

// ---------------------------------------------------------------- 階段
function openFloors() {
  const map = game.map;
  const info = BUILDING_FLOORS[map.building];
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
        const s = target.stairs[0].spawn;
        fadeTo(() => setMap(target.id, s.x, s.y, DIR.down));
      });
    }
    return b;
  }));
  els.floors.hidden = false;
  els.floorsList.querySelector('button:not(:disabled)')?.focus();
}
els.floorsCancel.addEventListener('click', () => {
  els.floors.hidden = true;
  game.busy = false;
  // 階段の上から一歩おりる
  const p = game.player;
  const s = game.map.stairs[0];
  Object.assign(p, { x: s.spawn.x, y: s.spawn.y, px: s.spawn.x * T, py: s.spawn.y * T, path: [] });
});

// ---------------------------------------------------------------- ストーリー
function setClock(hhmm) {
  game.clock = hhmm;
  const d = dayInfo();
  els.clock.textContent = `${d.label}　${d.date}　${hhmm}`;
}

async function startStep(index, { resume = false } = {}) {
  game.step = index;
  const s = stepDef();
  setClock(s.clock);
  const follow = s.follower ? NPCS.find((n) => n.id === s.follower) : null;
  game.follower = follow ? Object.assign(makeActor(LOOKS[follow.look], game.player?.x ?? 0, game.player?.y ?? 0), { id: follow.id, trail: [] }) : null;
  if (resume || !game.map) setMap(s.start.map, s.start.x, s.start.y, DIR[s.start.dir]);
  else { spawnNpcs(); if (game.follower) setMap(game.map.id, game.player.x, game.player.y); }
  els.objective.textContent = s.objective ?? '';
  updateGuide();
  writeSave();
  if (s.enter) await say(s.enter);
  if (s.goal?.end) await endChapter();
}

async function completeGoal() {
  const s = stepDef();
  if (s.done) await say(s.done);
  if (game.step + 1 < chapter().steps.length) await startStep(game.step + 1);
}

async function endChapter() {
  game.cleared[game.chapter] = true;
  writeSave();
  els.endDay.textContent = `${chapter().title}　${dayInfo().date}`;
  els.endAruaru.textContent = chapter().aruaru;
  els.hud.hidden = true;
  els.end.hidden = false;
  game.busy = true;
  els.end.querySelector('button').focus();
}

function updateGuide() {
  const s = stepDef();
  game.target = null;
  game.routeText = '';
  if (!s || !game.map || !game.player) return;
  const goalNpc = s.goal?.talk ? NPCS.find((n) => n.id === s.goal.talk) : null;
  if (!goalNpc) { els.route.textContent = ''; return; }
  const p = game.player;
  const route = planRoute(MAPS, { map: game.map.id, x: p.x, y: p.y }, goalNpc, { adjacent: true });
  if (route && route.length > 1) {
    const ex = route[0].exit;
    const next = MAPS[ex.to.map];
    game.target = { x: ex.x, y: ex.y };
    if (ex.floor) game.routeText = `→ 階段で ${ex.floor}F へ`;
    else if (next.outdoor) game.routeText = '→ 外へ出よう';
    else game.routeText = `→ ${BUILDING_FLOORS[next.building]?.name ?? next.name}に入ろう`;
  } else if (goalNpc.map === game.map.id) {
    game.target = { x: goalNpc.x, y: goalNpc.y, npc: true };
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
  if (o.type === 'tent') { await say(SHOP_LINES(o.label)); return; }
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
  if (o.type === 'honbu') { await say(['本部テント。無線機と落とし物の箱、迷子用の札が並んでいる。']); return; }
  if (o.msg) await say(o.msg);
  else if (o.label) await say([`${o.label}。`]);
}

// ---------------------------------------------------------------- タップ
function screenToTile(clientX, clientY) {
  const r = els.view.getBoundingClientRect();
  const ix = ((clientX - r.left) * view.dpr) / view.scale;
  const iy = ((clientY - r.top) * view.dpr) / view.scale;
  const [cx, cy] = camera();
  return [Math.floor((ix + cx) / T), Math.floor((iy + cy) / T), (iy + cy) / T];
}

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
    // 通れない場所なら、そのまわりで一番近い歩ける所へ
    let best = null;
    for (let r = 1; r <= 3 && !best; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = tx + dx, ny = ty + dy;
        if (!walkable(map, nx, ny)) continue;
        const pp = findPath(map, p.x, p.y, nx, ny);
        if (pp && (!best || pp.length < best.length)) best = pp;
      }
    }
    path = best;
  }
  if (!path) return false;
  p.path = path;
  game.pending = then;
  return true;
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
  const [x, y, fy] = screenToTile(clientX, clientY);
  const a = npcAt(x, y, fy);
  if (a) { approach(a.x, a.y, () => interactNpc(a)); return; }
  const o = objectAt(x, y);
  if (o) {
    // 置き物の一番近いマスに寄る
    const p = game.player;
    const cx = Math.max(o.x, Math.min(p.x, o.x + (o.w ?? 1) - 1));
    const cy = Math.max(o.y, Math.min(p.y, o.y + (o.h ?? 1) - 1));
    approach(cx, cy, () => interactObject(o));
    return;
  }
  walkTo(x, y);
}

els.view.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!els.dialog.hidden) { advanceDialog(); return; }
  handleTap(e.clientX, e.clientY);
});

function runPending() {
  const f = game.pending;
  game.pending = null;
  f?.();
}

// ---------------------------------------------------------------- 出入口・階段
function onArrive() {
  const p = game.player;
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
  if (t === 'S') {
    p.path = [];
    game.pending = null;
    openFloors();
    return true;
  }
  return false;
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
    if (!a.kind) continue;
    if (a.path.length) { stepActor(a, dt, 320); continue; }
    a.frame = 0;
    a.wanderAt -= dt;
    if (a.wanderAt > 0) continue;
    a.wanderAt = 1500 + rand() * 4000;
    const [hx, hy] = a.home ?? [a.x, a.y];
    const r = a.home ? 3 : 6;
    const tx = hx + Math.round((rand() * 2 - 1) * r), ty = hy + Math.round((rand() * 2 - 1) * r);
    if (!walkable(game.map, tx, ty) || (tx === p.x && ty === p.y)) continue;
    const path = findPath(game.map, a.x, a.y, tx, ty);
    if (path && path.length <= 10) a.path = path;
  }
}

// ---------------------------------------------------------------- 描画
function camera() {
  const p = game.player;
  const map = game.map;
  const mw = map.w * T, mh = map.h * T;
  let cx = p.px + T / 2 - view.W / 2;
  let cy = p.py + T / 2 - view.H / 2;
  cx = mw <= view.W ? (mw - view.W) / 2 : Math.max(0, Math.min(mw - view.W, cx));
  cy = mh <= view.H ? (mh - view.H) / 2 : Math.max(0, Math.min(mh - view.H, cy));
  return [Math.round(cx), Math.round(cy)];
}

function skyTint() {
  const m = toMin(game.clock);
  if (m >= 18 * 60) return 'rgba(40, 40, 110, .28)';
  if (m >= 16 * 60 + 30) return 'rgba(255, 150, 90, .14)';
  return null;
}

function draw() {
  const ctx = bctx;
  const map = game.map;
  if (!map) return;
  const [cx, cy] = camera();
  ctx.fillStyle = map.outdoor ? '#a9d9a0' : '#2f2a3a';
  ctx.fillRect(0, 0, view.W, view.H);
  ctx.drawImage(game.layer, -cx, -cy);

  // 奥（上）から順に描く
  const items = [];
  for (const o of map.objects) {
    if (['tent', 'stage', 'honbu'].includes(o.type)) items.push({ y: o.y + (o.h ?? 1) - 1, draw: () => drawObject(ctx, o, cx, cy, elapsed) });
  }
  for (const d of map.decor) items.push({ y: d.y - 0.5, draw: () => drawDecor(ctx, d, cx, cy, elapsed) });
  const actors = [...game.npcs, ...(game.hidePlayer ? [] : [game.player]), ...(game.follower ? [game.follower] : [])];
  for (const a of actors) {
    items.push({ y: a.py / T + 0.01, draw: () => ctx.drawImage(personSprite(a.look, a.dir, a.frame), Math.round(a.px - cx), Math.round(a.py - cy - 8)) });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // 案内: 目的の人の頭上に印
  const tg = game.target;
  if (tg && !game.busy) {
    const bob = Math.round(Math.sin(elapsed / 200) * 2);
    const sx = tg.x * T - cx + 8, sy = tg.y * T - cy - (tg.npc ? 14 : 2) + bob;
    ctx.fillStyle = '#f3b6c2';
    ctx.beginPath(); ctx.moveTo(sx - 5, sy - 6); ctx.lineTo(sx + 5, sy - 6); ctx.lineTo(sx, sy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7b5aa6'; ctx.fillRect(sx - 1, sy - 5, 2, 2);
  }

  const tint = skyTint();
  if (tint && map.outdoor) { ctx.fillStyle = tint; ctx.fillRect(0, 0, view.W, view.H); }

  out.drawImage(buf, 0, 0, view.W * view.scale, view.H * view.scale);
  drawLabels(cx, cy);
  drawArrow(cx, cy);
}

// 文字はゲーム内の小さな解像度ではつぶれるので、拡大したあとに端末の解像度で描く
function label(text, ix, iy, { bg = 'rgba(255,253,248,.92)', fg = '#3b3b44', size = 5.6, bold = true, border = null } = {}) {
  const s = view.scale;
  const fs = Math.round(size * s);
  out.font = `${bold ? 700 : 500} ${fs}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
  const w = out.measureText(text).width + fs * 0.9;
  const h = fs * 1.5;
  const x = Math.round(ix * s - w / 2), y = Math.round(iy * s - h);
  if (x + w < 0 || x > view.W * s || y + h < 0 || y > view.H * s) return;
  out.fillStyle = bg;
  out.beginPath();
  out.roundRect ? out.roundRect(x, y, w, h, h / 2) : out.rect(x, y, w, h);
  out.fill();
  if (border) { out.strokeStyle = border; out.lineWidth = Math.max(1, s / 2); out.stroke(); }
  out.fillStyle = fg;
  out.textAlign = 'center';
  out.textBaseline = 'middle';
  out.fillText(text, x + w / 2, y + h / 2 + 1);
}

function drawLabels(cx, cy) {
  const map = game.map;
  const day = chapter().day;
  const m = toMin(game.clock);
  for (const b of map.buildings) if (b.name) label(b.name, b.x * T + (b.w * T) / 2 - cx, b.y * T + Math.min(b.h * T * 0.45, 30) - cy, { bg: 'rgba(47,125,111,.88)', fg: '#fff' });
  for (const o of map.objects) {
    const ox = o.x * T + ((o.w ?? 1) * T) / 2 - cx;
    if (o.type === 'tent') label(o.label, ox, o.y * T + 4 - cy, { size: 4.6 });
    if (o.type === 'honbu') label('本部', ox, o.y * T + 4 - cy, { bg: '#7b5aa6', fg: '#fff' });
    if (o.type === 'gate') label('第142回明大祭', ox, o.y * T - cy, { bg: '#f3b6c2', fg: '#3b3b44', size: 6, border: '#7b5aa6' });
    if (o.type === 'fountain-sign') label('創造の泉', ox, o.y * T + 2 - cy, { size: 4.4, bold: false });
    if (o.type === 'room-door' && o.label) label(o.label, ox, o.y * T + 2 - cy, { size: 4.6, bg: '#fffdf8', border: '#beaecc' });
    if (o.type === 'counter-sign' && o.label) label(o.label, ox, o.y * T + 2 - cy, { size: 4.6, bg: 'rgba(47,125,111,.9)', fg: '#fff' });
    if (o.type === 'note' && o.label) label(o.label, ox, o.y * T + 2 - cy, { size: 4.4 });
    if (o.type === 'stage') {
      const { now, next } = stageStatus(day, o.id, m);
      const text = now ? `♪ ${now.title}` : next ? `次 ${next.start} ${next.title}` : '本日終了';
      label(o.name, ox, o.y * T - 6 - cy, { size: 4.6, bg: 'rgba(47,42,58,.88)', fg: '#fff' });
      label(text, ox, o.y * T + 4 - cy, { size: 4.6, bg: now ? '#f3b6c2' : '#fffdf8', border: '#7b5aa6' });
    }
  }
}

// 目的地が画面の外にあるときは、画面のふちに矢印を出す
function drawArrow(cx, cy) {
  const tg = game.target;
  if (!tg || game.busy) return;
  const tx = tg.x * T + 8 - cx, ty = tg.y * T + 8 - cy;
  const margin = 14;
  // 上の表示（目的・時刻）にかからないように
  const top = Math.max(margin, ((els.hud.getBoundingClientRect().bottom - 8) * view.dpr) / view.scale);
  if (tx > margin && tx < view.W - margin && ty > top && ty < view.H - margin) return;
  const px = game.player.px + 8 - cx, py = game.player.py + 8 - cy;
  const dx = tx - px, dy = ty - py;
  const ang = Math.atan2(dy, dx);
  const kx = dx > 0 ? (view.W - margin - px) / dx : dx < 0 ? (margin - px) / dx : Infinity;
  const ky = dy > 0 ? (view.H - margin - py) / dy : dy < 0 ? (top - py) / dy : Infinity;
  const k = Math.max(0, Math.min(kx, ky));
  const x = (px + dx * k) * view.scale;
  const y = (py + dy * k) * view.scale;
  const s = view.scale * 7 * (1 + Math.sin(elapsed / 180) * 0.08);
  out.save();
  out.translate(x, y);
  out.rotate(ang);
  out.fillStyle = '#f3b6c2';
  out.strokeStyle = '#7b5aa6';
  out.lineWidth = view.scale;
  out.beginPath();
  out.moveTo(s, 0); out.lineTo(-s * 0.7, -s * 0.75); out.lineTo(-s * 0.35, 0); out.lineTo(-s * 0.7, s * 0.75);
  out.closePath();
  out.fill(); out.stroke();
  out.restore();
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
    game.layer = renderMapLayer(MAPS.outdoor);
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
function begin(chapterId, step, resume) {
  els.title.hidden = true;
  els.end.hidden = true;
  els.hud.hidden = false;
  game.started = true;
  game.chapter = chapterId;
  game.map = null;
  game.player = null;
  game.busy = false;
  startStep(step, { resume });
  showPlace(placeName(game.map));
}

function refreshTitle() {
  const s = loadSave();
  game.cleared = s?.cleared ?? {};
  const canContinue = s && !s.cleared?.[s.chapter];
  els.btnContinue.hidden = !canContinue;
  if (canContinue) els.btnContinue.innerHTML = `つづきから<small>${STORY[s.chapter].title}</small>`;
}
els.btnContinue.addEventListener('click', () => { const s = loadSave(); if (s) begin(s.chapter, s.step, true); });
els.btnDay.addEventListener('click', () => begin('day1', 0, true));
els.btnTitle.addEventListener('click', () => {
  els.end.hidden = true;
  els.title.hidden = false;
  game.started = false;
  game.map = null;
  game.busy = false;
  refreshTitle();
});
refreshTitle();
requestAnimationFrame(frame);

// ---------------------------------------------------------------- 確認用（?debug=1 のときだけ）
if (DEBUG) {
  window.__game = {
    state: () => ({
      started: game.started, chapter: game.chapter, step: game.step, clock: game.clock,
      map: game.map?.id, x: game.player?.x, y: game.player?.y, busy: game.busy, moving: !!game.player?.path.length,
      dialog: !els.dialog.hidden, floors: !els.floors.hidden, end: !els.end.hidden,
      follower: game.follower ? [game.follower.x, game.follower.y] : null,
      target: game.target,
    }),
    // マス (x, y) の画面上の位置（CSS ピクセル）
    tileToScreen(x, y) {
      const [cx, cy] = camera();
      const r = els.view.getBoundingClientRect();
      return { x: r.left + ((x * T + 8 - cx) * view.scale) / view.dpr, y: r.top + ((y * T + 8 - cy) * view.scale) / view.dpr };
    },
    teleport(map, x, y) { setMap(map, x, y); },
    goto(step) { startStep(step, { resume: true }); },
    // 目的を満たしたことにして先へ進める（会話は自動で送る）
    async completeStep() {
      const s = stepDef();
      if (s.goal?.talk) {
        const npc = NPCS.find((n) => n.id === s.goal.talk);
        if (game.map.id !== npc.map) setMap(npc.map, npc.x, npc.y + 1);
        const p = completeGoal();
        while (!els.dialog.hidden) { advanceDialog(); advanceDialog(); await new Promise((r) => setTimeout(r, 0)); }
        await p;
      }
    },
    skipDialog() { while (!els.dialog.hidden) { advanceDialog(); advanceDialog(); } },
  };
}
