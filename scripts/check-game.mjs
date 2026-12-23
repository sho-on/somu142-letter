// ゲームのデータを、ブラウザなしで機械的に確かめる。
// 使い方: node scripts/check-game.mjs
//   - 出入口と階段・エスカレーターの行き先が存在し、立てるマスになっている
//   - 登場人物・ひみつの場所が立てるマスにあり、控室からたどり着ける
//   - 発見ノートの一覧に重複がなく、どの種類にも中身がある
//   - タイムテーブルの時刻が会場ごとに重なっていない
//   - ステージ前に観客の立てるマスが足りている
//   - ラーニングスクエアの廊下が 2 マス以上ある
//   - 教室の企画（ROOM_PROJECTS）が、どれもどこかの部屋の札になっている。札が長すぎない
//   - 寄り道の遊びのミニゲームがあり、問題に答えがある
//   - 客席誘導の並びは、どの段でも全員を座らせられる
import { MAPS, BUILDING_FLOORS, audienceSpots } from '../src/game-maps.js';
import { walkable, planRoute, findPath, escortGoal } from '../src/game-path.js';
import { NPCS, LOOKS, SECRETS, GAMES, DAY_TEXT, RADIO_ROUNDS, ESCORT_PLACES, talkFor, AMBIENT_LINES, STAFF_PLAIN_LINES, SHOP_LINES } from '../src/game-story.js';
import { CATEGORIES, buildCatalog, secretOpen, cleanName } from '../src/game-world.js';
import { GOODS, GOODS_IDS, drawGoods, goodsComplete, drawGoodsIcon } from '../src/game-goods.js';
import { EVENTS, ITEMS, eventOpen, isItem, isFoodTent, START_ITEMS } from '../src/game-events.js';
import { crowdFactor, crowdCount, queueShape, planQueues } from '../src/game-crowd.js';
import { SAVE_V, normalizeSave } from '../src/game-save.js';
import { buildAlbum, outfitStyle, favoritePlace, normalizeLog, emptyDayLog } from '../src/game-album.js';
import { DAYS } from '../src/game-timetable.js';
import { TIMETABLE, toMin } from '../src/game-timetable.js';
import { FLOOR_PLANS, ROOM_PROJECTS } from '../src/game-floors.js';
import { MINIGAMES, makeSeatPlan, groupSeats } from '../src/game-minigames.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { ok = false; console.log(`✗ ${msg}`); } return cond; };
let count = 0;
const pass = () => { count += 1; };

// ---- 出入口・階段
for (const map of Object.values(MAPS)) {
  for (const l of map.links) {
    const to = MAPS[l.to?.map];
    if (check(to, `${map.id} (${l.x},${l.y}) の行き先マップ ${l.to?.map} がない`)) {
      check(walkable(to, l.to.x, l.to.y), `${map.id} (${l.x},${l.y}) → ${to.id} (${l.to.x},${l.to.y}) が立てないマス`);
      // 着いた先から、また元のマップへ戻れる
      const back = planRoute(MAPS, { map: to.id, x: l.to.x, y: l.to.y }, { map: map.id, x: l.x, y: l.y });
      check(back, `${to.id} から ${map.id} へ戻れない`);
      pass();
    }
    check(map.tiles[l.y][l.x] === 'D' || map.tiles[l.y][l.x] === 'E', `${map.id} (${l.x},${l.y}) は出入口のマスではない`);
  }
  for (const s of map.stairs) {
    check('SV'.includes(map.tiles[s.y][s.x]), `${map.id} の階段 (${s.x},${s.y}) が S / V ではない`);
    check(walkable(map, s.spawn.x, s.spawn.y), `${map.id} の階段の降り口 (${s.spawn.x},${s.spawn.y}) が立てないマス`);
    check(BUILDING_FLOORS[map.building]?.floors.includes(map.floor), `${map.id} の階 ${map.floor} が BUILDING_FLOORS にない`);
    pass();
  }
  // エスカレーター: 乗り口は Z のマス、降り口はとなりの立てるマス、行き先の階にも乗り口がある
  for (const e of map.escalators) {
    check(map.tiles[e.y][e.x] === 'Z', `${map.id} のエスカレーター (${e.x},${e.y}) が Z ではない`);
    check(walkable(map, e.spawn.x, e.spawn.y), `${map.id} のエスカレーターの降り口 (${e.spawn.x},${e.spawn.y}) が立てないマス`);
    check(Math.abs(e.spawn.x - e.x) + Math.abs(e.spawn.y - e.y) === 1, `${map.id} のエスカレーターの降り口 (${e.spawn.x},${e.spawn.y}) が乗り口のとなりではない`);
    const floor = map.floor + (e.dir === 'up' ? 1 : e.dir === 'down' ? -1 : NaN);
    const to = Object.values(MAPS).find((m) => m.building === map.building && m.floor === floor);
    check(to?.escalators.length, `${map.id} のエスカレーター (${e.x},${e.y}) の行き先の階に乗り口がない`);
    pass();
  }
  // 1 階分の階段: J のマスにあり、降り口はとなりの立てるマス。行った先の階に逆向きの階段（着く所）がある
  for (const f of map.flights) {
    check(map.tiles[f.y][f.x] === 'J', `${map.id} の 1 階分の階段 (${f.x},${f.y}) が J ではない`);
    check(walkable(map, f.spawn.x, f.spawn.y), `${map.id} の 1 階分の階段の降り口 (${f.spawn.x},${f.spawn.y}) が立てないマス`);
    check(Math.abs(f.spawn.x - f.x) + Math.abs(f.spawn.y - f.y) === 1, `${map.id} の 1 階分の階段の降り口 (${f.spawn.x},${f.spawn.y}) がとなりではない`);
    const to = Object.values(MAPS).find((m) => m.building === map.building && m.floor === map.floor + (f.dir === 'up' ? 1 : -1));
    check(to?.flights.some((g) => g.dir !== f.dir), `${map.id} の 1 階分の階段 (${f.x},${f.y}) の行き先の階に、着く所の階段がない`);
    pass();
  }
  // 階段が何か所かある建物では、同じ id の階段がほかの階にもある
  if (map.stairs.length > 1) {
    for (const other of Object.values(MAPS)) {
      if (other === map || other.building !== map.building) continue;
      for (const s of map.stairs) check(other.stairs.some((t) => t.id === s.id), `${map.id} の階段 ${s.id} が ${other.id} にない`);
    }
    check(new Set(map.stairs.map((s) => s.id)).size === map.stairs.length && map.stairs.every((s) => s.id), `${map.id} の階段の id が空か重複している`);
    pass();
  }
  // 出入口のマスが、どこからもつながっていないことはないか
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const t = map.tiles[y][x];
    if (t === 'D' || t === 'E') check(map.links.some((l) => l.x === x && l.y === y), `${map.id} (${x},${y}) の出入口に行き先がない`);
    if (t === 'S' || t === 'V') check(map.stairs.some((s) => s.x === x && s.y === y), `${map.id} (${x},${y}) の階段が登録されていない`);
    if (t === 'J') check(map.flights.some((f) => f.x === x && f.y === y), `${map.id} (${x},${y}) の 1 階分の階段が登録されていない`);
    if (t === 'Z') check(map.escalators.some((e) => e.x === x && e.y === y), `${map.id} (${x},${y}) のエスカレーターが登録されていない`);
  }
}

// ---- ラーニングスクエアの廊下は 2 マス以上（教室の机のあいだは除く）
// 通れるマスが、上下（か左右）を壁や部屋にはさまれて 2 マス以上続いていたら、幅 1 マスの廊下とみなす
for (const map of Object.values(MAPS).filter((m) => m.building === 'ls')) {
  const sol = (x, y) => x < 0 || y < 0 || x >= map.w || y >= map.h || (map.solid[y * map.w + x] === 1 && map.tiles[y][x] !== 'T');
  const open = (x, y) => !sol(x, y) && !map.trigger[y * map.w + x];
  const pinchV = (x, y) => open(x, y) && sol(x, y - 1) && sol(x, y + 1);
  const pinchH = (x, y) => open(x, y) && sol(x - 1, y) && sol(x + 1, y);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    check(!(pinchV(x, y) && pinchV(x + 1, y)) && !(pinchH(x, y) && pinchH(x, y + 1)), `${map.id} (${x},${y}) の廊下が 1 マスしかない`);
  }
  pass();
}

// ---- 登場人物・ひみつの場所・発見ノート
const START = { map: 'shokudo2', x: 4, y: 6 };
for (const n of NPCS) {
  const m = MAPS[n.map];
  if (!check(m, `${n.id} のマップ ${n.map} がない`)) continue;
  check(m.solid[n.y * m.w + n.x] === 0 && !m.trigger[n.y * m.w + n.x], `${n.id} が立てないマス (${n.x},${n.y}) にいる`);
  check(LOOKS[n.look], `${n.id} の見た目 ${n.look} がない`);
  check(planRoute(MAPS, START, n, { adjacent: true }), `控室から ${n.id} のところへ行けない`);
  for (const d of [1, 2, 3]) check(talkFor(n, d)?.length, `${n.id} の ${d}日目のセリフがない`);
  if (n.game) check(GAMES[n.game], `${n.id} の遊び ${n.game} がない`);
  check(n.map === 'shokudo2' ? typeof n.thanks === 'string' && n.thanks.length > 0 : !n.thanks, `${n.id} の差し入れのお礼（控室の人だけに付ける）`);
  pass();
}
check(new Set(NPCS.map((n) => n.id)).size === NPCS.length, '登場人物の id が重複している');
for (const sc of SECRETS) {
  const m = MAPS[sc.map];
  if (!check(m, `ひみつ ${sc.id} のマップ ${sc.map} がない`)) continue;
  check(m.solid[sc.y * m.w + sc.x] === 0 && !m.trigger[sc.y * m.w + sc.x], `ひみつ ${sc.id} が立てないマス (${sc.x},${sc.y}) にある`);
  check(!NPCS.some((n) => n.map === sc.map && n.x === sc.x && n.y === sc.y), `ひみつ ${sc.id} が人と同じマスにある`);
  check(planRoute(MAPS, START, sc), `控室からひみつ ${sc.id} へ行けない`);
  check(sc.title && sc.hint && sc.text?.length, `ひみつ ${sc.id} に title・hint・text がない`);
  // いつかは見られる（日と時刻の幅が 10:00〜18:30 のどこかにある）
  check([1, 2, 3].some((d) => [600, 700, 800, 900, 960, 990, 1030, 1080, 1100].some((mm) => secretOpen(sc, d, mm))), `ひみつ ${sc.id} が見られる時間がない`);
  pass();
}
check(new Set(SECRETS.map((sc) => sc.id)).size === SECRETS.length, 'ひみつの id が重複している');
for (const [id, g] of Object.entries(GAMES)) {
  for (const d of [1, 2, 3]) {
    if (g.escort) continue; // 道案内はゲームの中で歩く
    const def = g.def(d);
    check(MINIGAMES.includes(def.game), `遊び ${id} のミニゲーム ${def.game} がない`);
    if (def.game === 'radio') for (const r of def.rounds) check(r.choices?.length >= 2 && r.answer >= 0 && r.answer < r.choices.length, `遊び ${id} の問題の答えがない`);
  }
  check(g.win?.length && g.lose?.length && g.ask && g.title, `遊び ${id} のセリフが足りない`);
  check(NPCS.some((n) => n.game === id), `遊び ${id} に誘う人がいない`);
  pass();
}
// 道案内の行き先が屋外にあり、ツアーのテントから歩いて行ける
for (const pl of ESCORT_PLACES) {
  const goal = escortGoal(MAPS, pl);
  const tour = NPCS.find((n) => n.game === 'quiz');
  check(goal && (goal.map !== 'outdoor' || findPath(MAPS.outdoor, tour.x - 1, tour.y, goal.x, goal.y)), `道案内の行き先 ${pl.name} がない／行けない`);
  pass();
}
for (const r of RADIO_ROUNDS) { check(r.choices.length === 3 && r.answer >= 0 && r.answer < 3, `問題「${r.text.slice(0, 10)}」の選択肢`); pass(); }
check(NPCS.some((n) => n.endsDay && n.map === DAY_TEXT[1].start.map), '朝の控室に、1 日を終える人がいない');
for (const [d, t] of Object.entries(DAY_TEXT)) {
  check(walkable(MAPS[t.start.map], t.start.x, t.start.y), `${d}日目の朝の場所が立てないマス`);
  const ends = typeof t.endLines === 'function' ? ['happi', 'plain', 'mix'].map((st) => t.endLines(st)) : [t.endLines];
  check(t.enter?.length && ends.every((e) => e?.length && e.every((l) => typeof l === 'string' ? l : l.text)) && t.aruaru, `${d}日目のセリフが足りない`);
  pass();
}
{
  const games = Object.entries(GAMES).map(([id, g]) => ({ id, ...g }));
  const catalog = buildCatalog(MAPS, { npcs: NPCS, secrets: SECRETS, games });
  check(new Set(catalog.map((d) => d.id)).size === catalog.length, '発見の id が重複している');
  for (const c of CATEGORIES) check(catalog.some((d) => d.cat === c.id), `発見の種類 ${c.name} が 1 つもない`);
  check(catalog.every((d) => d.title && d.area), '発見に名前か場所がない');
  // 落とし物などの、遊んで楽しくない札は発見にしない
  check(!catalog.some((d) => /落とし物|お手洗い|空き教室/.test(d.title)), '発見にしない札が入っている');
  check(cleanName('  あい\u0007うえおかきくけこ ') === 'あいうえおかきく', '名前の整え方');
  pass();
}

// ---- できごと・持ち物
{
  const objects = Object.values(MAPS).flatMap((m) => m.objects.map((o) => ({ map: m.id, ...o })));
  const given = new Set([...START_ITEMS, ...EVENTS.flatMap((e) => e.gives ?? [])]); // パンフレット・マニュアル・スマホははじめから持っている
  for (const ev of EVENTS) {
    check(CATEGORIES.some((c) => c.id === ev.cat) && ev.title && ev.hint && ev.area, `できごと ${ev.id} の種類・名前・手がかり`);
    const on = ev.on;
    if (on.kind === 'object') {
      const hit = objects.some((o) => (!on.map || o.map === on.map) && o.type === on.type && (!on.label || (o.label ?? o.name ?? '').startsWith(on.label)));
      check(hit, `できごと ${ev.id} の調べる物がマップにない`);
    }
    if (on.kind === 'npc') check(NPCS.some((n) => n.id === on.npc), `できごと ${ev.id} の人 ${on.npc} がいない`);
    for (const it of [...(ev.needs ?? []), ...(ev.takes ?? []), ...(ev.gives ?? [])]) check(Object.hasOwn(ITEMS, it), `できごと ${ev.id} の持ち物 ${it} がない`);
    for (const it of ev.needs ?? []) check(given.has(it), `できごと ${ev.id} に要る ${it} を手に入れる方法がない`);
    // いつかは起こせる（10:00〜18:30 のどこかで）
    let open = false;
    for (const day of [1, 2, 3]) for (let m = 600; m <= 1110 && !open; m += 5) open = eventOpen(ev, { day, minute: m });
    check(open, `できごと ${ev.id} が起こせる時間がない`);
    if (ev.quiz) check(ev.quiz.choices.length === 3 && ev.quiz.answer >= 0 && ev.quiz.answer < 3, `できごと ${ev.id} の問題の答え`);
    check(ev.on.kind === 'visitor' || ev.lines.length > 0, `できごと ${ev.id} のセリフがない`);
    pass();
  }
  check(new Set(EVENTS.map((e) => e.id)).size === EVENTS.length, 'できごとの id が重複している');
  check(EVENTS.some((e) => e.happi === true) && EVENTS.some((e) => e.happi === false), '法被のときと私服のとき、どちらのできごともある');
  check(isItem('food:たこ焼き') && isItem('pamphlet') && !isItem('food:') && !isItem('zzz'), '持ち物の見分け方');
  check(objects.some((o) => o.map === 'shokudo2' && o.type === 'hanger'), '控室に着替えのハンガーがない');
  pass();
}

// ---- 公式グッズ（総合インフォメーションのガチャガチャ）
{
  check(GOODS.length === 9 && GOODS_IDS.size === 9, 'グッズは 9 種類で、id が重ならない');
  check(GOODS.every((g) => g.name && g.desc) && !GOODS.some((g) => g.name.includes('缶バッジ')), 'グッズの名前と説明（缶バッジは入れない）');
  check(MAPS.outdoor.objects.some((o) => o.type === 'info'), '屋外に、公式グッズを売る総合インフォメーションがある');
  for (const g of [...GOODS.map((x) => x.id), null]) {
    let n = 0;
    const ctx = { clearRect() {}, fillRect() { n++; }, beginPath() {}, arc() {}, fill() { n++; }, set fillStyle(v) {}, set imageSmoothingEnabled(v) {} };
    drawGoodsIcon(ctx, g, 32);
    check(n >= 3, `グッズ ${g} のアイコンが描けない`);
  }
  let sd = 7;
  const r = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
  const seen = {};
  for (let k = 0; k < 4500; k++) { const id = drawGoods(r); seen[id] = (seen[id] ?? 0) + 1; }
  const counts = Object.values(seen);
  check(Object.keys(seen).length === 9 && Object.keys(seen).every((id) => GOODS_IDS.has(id)), 'ガチャガチャから、9 種類すべてが出る');
  check(Math.min(...counts) > 350 && Math.max(...counts) < 650, `どのグッズも同じくらい出る（${counts}）`);
  check(drawGoods(() => 0) === GOODS[0].id && drawGoods(() => 0.9999999) === GOODS[8].id, 'ガチャガチャの端の値');
  check(goodsComplete(Object.fromEntries(GOODS.map((g) => [g.id, 1]))) && !goodsComplete({ pen: 3 }), 'そろったかの判定');
  pass();
}

// ---- 客席誘導: 答えの座り方があり、どの段でも全員が座れる（乱数を変えて何度も作る）
for (const level of [1, 2, 3]) {
  for (let k = 0; k < 200; k++) {
    let seed = k * 7919 + level;
    const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const plan = makeSeatPlan(level, rand);
    const free = plan.taken.filter((t) => !t).length;
    const need = plan.groups.reduce((a, g) => a + g, 0);
    check(plan.groups.length > 0 && free >= need, `客席誘導 ${level} の並びで席が足りない`);
    // 組ぜんぶを、同じ列のとなり同士で座らせられるか（答えは必ずあるので、貪欲でなく探して確かめる）
    const taken = plan.taken.slice();
    const solve = (gi) => {
      if (gi === plan.groups.length) return true;
      for (let c = 0; c < taken.length; c++) {
        const size = plan.groups[gi];
        const use = c % plan.cols + size <= plan.cols && Array.from({ length: size }, (_, k) => c + k).every((u) => !taken[u])
          ? Array.from({ length: size }, (_, k) => c + k) : null;
        if (!use) continue;
        for (const u of use) taken[u] = true;
        if (solve(gi + 1)) { for (const u of use) taken[u] = false; return true; }
        for (const u of use) taken[u] = false;
      }
      return false;
    };
    const order = plan.groups.map((g, i) => [g, i]).sort((a, b) => b[0] - a[0]);
    plan.groups = order.map(([g]) => g);
    check(solve(0), `客席誘導 ${level} の並びで、全員を座らせられない`);
  }
  pass();
}
check(JSON.stringify(groupSeats([false, false, true], 3, 0, 2)) === '[0,1]' && groupSeats([false, true, false], 3, 0, 2) === null, '2 人組の席の選び方がおかしい');
check(JSON.stringify(groupSeats([false, false, false, true], 4, 2, 3)) === '[0,1,2]' && groupSeats([false, false, true, false], 4, 1, 3) === null, '3 人組の席の選び方がおかしい');
check(groupSeats([true, false, false, false], 2, 1, 2) === null, '組が列をまたいで座ってしまう');
// 段が上がるほど、余りの席が少なく、大きい組が多い（むずかしくなる）
{
  const stats = [1, 2, 3].map((level) => {
    let spare = 0, big = 0;
    for (let k = 0; k < 100; k++) {
      let sd = k * 31 + level;
      const r = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
      const pl = makeSeatPlan(level, r);
      spare += pl.taken.filter((t) => !t).length - pl.groups.reduce((a, g) => a + g, 0);
      big += pl.groups.filter((g) => g === 3).length;
    }
    return { spare, big };
  });
  check(stats[0].spare >= stats[1].spare && stats[1].spare >= stats[2].spare && stats[0].big < stats[2].big, `客席誘導の段のむずかしさの並び ${JSON.stringify(stats)}`);
}
pass();

// ---- 屋外で立っている実行委員の場所
for (const [x, y] of MAPS.outdoor.staffSpots ?? []) {
  check(walkable(MAPS.outdoor, x, y), `実行委員の立ち位置 (${x},${y}) が立てないマス`);
  pass();
}

// ---- ステージ前の観客（演目中に 12 人並べられるだけの立てるマスがあり、ステージや出入口に重ならない）
for (const o of MAPS.outdoor.objects.filter((o) => o.type === 'stage')) {
  const spots = audienceSpots(o).filter((s) => walkable(MAPS.outdoor, s.x, s.y));
  check(spots.length >= 12, `${o.name} の前に観客の立てるマスが足りない（${spots.length}）`);
  pass();
}

// ---- 保存データの読み込み（壊れたデータでも落ちない）
{
  const ids = new Set(['a', 'b']);
  const opt = { days: 3, ids, canStand: (map, x, y) => map === 'outdoor' && x === 1 && y === 1 };
  const good = { v: SAVE_V, day: 2, minute: 700, at: { map: 'outdoor', x: 1, y: 1 }, found: ['a', 'a', 'zzz', 3], today: ['a', 'b'], cleared: { 1: true, x: true }, name: ' 名前 ' };
  const r = normalizeSave(good, opt);
  check(r?.day === 2 && r.minute === 700 && r.at?.map === 'outdoor', '正しい保存データが読めない');
  check(JSON.stringify(r?.found) === '["a"]', '発見の重複・不明な id が消えない');
  check(JSON.stringify(r?.today) === '["a"]', 'その日の発見が、見つけた物の中だけにならない');
  check(JSON.stringify(r?.cleared) === '{"1":true}', '終えた日の形が整わない');
  check(r?.name === '名前', '名前の前後の空白が消えない');
  check(normalizeSave({ ...good, day: 9 }, opt)?.day === 1, '範囲外の日が 1 に戻らない');
  check(normalizeSave({ ...good, at: { map: 'outdoor', x: 5, y: 5 } }, opt)?.at === null, '立てない場所の保存を使ってしまう');
  check(normalizeSave({ ...good, minute: 'x' }, opt)?.minute === null, '数でない時刻を使ってしまう');
  check(normalizeSave({ ...good, v: SAVE_V + 1 }, opt) === null, '版の違う保存データを読んでしまう');
  check(normalizeSave({ ...good, name: '   ' }, opt) === null, '名前のない保存データを読んでしまう');
  check(normalizeSave(null, opt) === null && normalizeSave('x', opt) === null, '保存データでない値を読んでしまう');
  {
    const o2 = { ...opt, isItem: (id) => id === 'pamphlet' || id.startsWith('food:') };
    const r2 = normalizeSave({ ...good, happi: false, bag: ['pamphlet', 'pamphlet', 'zzz', 3, 'food:たこ焼き'] }, o2);
    check(r2?.happi === false && JSON.stringify(r2.bag) === '["pamphlet","food:たこ焼き"]', '法被と持ち物の保存が読めない');
    check(normalizeSave(good, o2)?.happi === true && normalizeSave(good, o2).bag.length === 0, '古い保存データは法被を着て、持ち物なしになる');
    const o3 = { ...opt, goodsIds: new Set(['band1', 'pen']) };
    const r3 = normalizeSave({ ...good, coins: 4, goods: { band1: 2, pen: 1, zzz: 1, file1: 0 } }, o3);
    check(r3?.coins === 4 && JSON.stringify(r3.goods) === '{"band1":2,"pen":1}', 'コインとグッズの保存が読めない');
    const r4 = normalizeSave({ ...good, coins: -1 }, o3);
    check(r4?.coins === r4.found.length && Object.keys(r4.goods).length === 0, 'コインがない保存データは、発見の数だけコインを持つ');
  }
  pass();
}

// ---- 私服のときのセリフ（委員に向けたセリフが出ない）
{
  const plain = AMBIENT_LINES.flatMap((l) => (Array.isArray(l) ? l : l.ask ? [] : l.plain ?? []));
  check(AMBIENT_LINES.every((l) => Array.isArray(l) || l.ask || (l.happi?.length && l.plain?.length)), '来場者のひとことに、法被と私服の両方がある');
  check(!plain.some((t) => /もらえますか|どこですか|案内した/.test(t)), '私服のときに、来場者が委員に聞くセリフが出ない');
  check(STAFF_PLAIN_LINES.length && !SHOP_LINES('たこ焼き', false).some((l) => l.text.includes('実行委員')), '私服のとき、模擬店や委員が「実行委員さん」扱いしない');
  pass();
}

// ---- 人の多さと模擬店の行列
{
  const m = (h, mm = 0) => h * 60 + mm;
  for (const d of [1, 2, 3]) {
    check(crowdFactor(d, m(10)) < crowdFactor(d, m(12)) && crowdFactor(d, m(18, 30)) < crowdFactor(d, m(10)), `${d}日目: 朝は少なく、お昼がいちばん多く、夜はもっと少ない`);
  }
  check(crowdFactor(2, m(12)) > crowdFactor(1, m(12)) && crowdCount(16, 3, m(20)) >= 1, '土曜日（2日目）は多く、夜でも 0 人にはならない');
  check(queueShape(1, m(12)).length === 3 && queueShape(1, m(10)).length === 0 && queueShape(1, m(18)).length === 0, 'お昼は行列が長く、朝と夜はない');
  const map = MAPS.outdoor;
  const tents = map.objects.filter(isFoodTent);
  const W = (x, y) => walkable(map, x, y);
  const reach = (block) => {
    const gate = map.objects.find((o) => o.type === 'gate');
    const start = [gate.x, gate.y]; // 正門から
    const seen = new Set([start.join(',')]);
    const q = [start];
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${y + dy}`;
        if (seen.has(k) || block.has(k) || !W(x + dx, y + dy)) continue;
        seen.add(k); q.push([x + dx, y + dy]);
      }
    }
    return seen;
  };
  const all = reach(new Set());
  let peakMin = Infinity, worst = '';
  for (const d of [1, 2, 3]) {
    for (let t = m(10); t < m(18); t += 10) {
      const qs = planQueues(tents, { day: d, minute: t, walkable: W, bounds: { w: map.w, h: map.h } });
      if (queueShape(d, t).length === 3) peakMin = Math.min(peakMin, qs.length);
      const block = new Set(qs.flatMap((q) => q.cells.map((c) => `${c.x},${c.y}`)));
      const got = reach(block);
      const lost = [...all].filter((k) => !block.has(k) && !got.has(k));
      if (lost.length) worst = `${d}日目 ${t} 分: ${lost.length} マス`;
      // 行列の人が並ぶ店は、行列のほかのマスからも買える
      const around = (o) => {
        const c = [];
        for (let i = 0; i < o.w; i++) c.push([o.x + i, o.y - 1], [o.x + i, o.y + o.h]);
        for (let j = 0; j < o.h; j++) c.push([o.x - 1, o.y + j], [o.x + o.w, o.y + j]);
        return c;
      };
      for (const q of qs) check(around(q.tent).some(([x, y]) => W(x, y) && !block.has(`${x},${y}`)), `${q.tent.label} の行列で、店の前がふさがる`);
    }
  }
  check(!worst, `行列で、たどり着けない場所ができる（${worst}）`);
  check(peakMin >= 3, `お昼に行列のできる店が少なすぎる（${peakMin}）`);
  pass();
}

// ---- 3日間のアルバム
{
  const L = (o) => ({ ...emptyDayLog(), ...o });
  check(outfitStyle([L({ happi: 80, plain: 20 })]) === 'happi' && outfitStyle([L({ happi: 20, plain: 80 })]) === 'plain' && outfitStyle([L({ happi: 50, plain: 50 })]) === 'mix', '法被と私服の長さで、アルバムの一言が変わる');
  check(outfitStyle([undefined, null]) === 'happi', '記録がないときは法被として扱う');
  check(favoritePlace(L({ places: { 第一校舎: 30, 食堂: 50 } })) === '食堂' && favoritePlace(L({})) === null && favoritePlace(L({ places: { 食堂: 0.05 } })) === null, 'いちばん長くいた場所（短すぎる場所は出さない）');
  const log = { 1: L({ found: ['a', 'b', 'c', 'd', 'e'], happi: 100, places: { 第一校舎: 40 } }), 3: L({ found: [], plain: 100, ending: true }) };
  const al = buildAlbum({ log, days: DAYS, bag: new Set(['photo', 'pamphlet']), titleOf: (id) => id.toUpperCase(), itemName: (id) => ITEMS[id].name });
  check(al.pages.length === 3 && al.pages[0].lines[0] === 'A、B、C ほか 2 つ' && al.pages[0].lines[1].includes('第一校舎'), `アルバムのページ（${al.pages[0].lines.join(' / ')}）`);
  check(!al.pages[1].walked && al.pages[2].lines[0] === 'のんびり歩いた一日。', '歩かなかった日・何も見つけなかった日のページ');
  check(al.style === 'mix' && al.words.some((w) => w.includes('Ending')) && al.words.some((w) => w.includes('フォトブースの写真')) && !al.words.some((w) => w.includes('パンフレット')), 'アルバムの最後の一言（Ending・思い出の品）');
  const nl = normalizeLog({ 1: { found: ['a', 'zzz', 'a'], happi: -3, plain: 'x', places: { 食堂: 5, '': 3, 第一校舎: -1 }, ending: 'yes' }, 2: 'x', 9: {} }, { days: 3, found: new Set(['a']) });
  check(JSON.stringify(nl) === '{"1":{"found":["a"],"happi":0,"plain":0,"places":{"食堂":5},"ending":false}}', `アルバムの記録の保存が整わない（${JSON.stringify(nl)}）`);
  check(JSON.stringify(normalizeLog(null, { days: 3, found: new Set() })) === '{}', '古い保存データは、記録なしになる');
  pass();
}

// ---- タイムテーブル
for (const [day, venues] of Object.entries(TIMETABLE)) {
  for (const [venue, list] of Object.entries(venues)) {
    for (const [i, s] of list.entries()) {
      check(toMin(s.start) < toMin(s.end), `${day}日目 ${venue} ${s.start} の終わりが始まりより前`);
      if (i > 0) check(toMin(list[i - 1].end) <= toMin(s.start), `${day}日目 ${venue} ${s.start} が前の演目と重なっている`);
      pass();
    }
  }
}

// ---- 教室の企画の札
{
  const building = { ichi: '第一校舎', media: 'メディア棟', ls: 'ラーニングスクエア' };
  for (const [b, rooms] of Object.entries(ROOM_PROJECTS)) {
    const used = new Set(FLOOR_PLANS.filter((f) => f.building === b).flatMap((f) => f.doors.map((d) => d.room)));
    for (const [key, pj] of Object.entries(rooms)) {
      check(used.has(key), `${building[b]}の企画 ${key} を札にしている部屋がない`);
      check(pj.label.length <= 7, `${building[b]}の企画 ${key} の札「${pj.label}」が長すぎる`);
      pass();
    }
  }
}

console.log(ok ? `✓ ゲームのデータに問題はありません（${count} 項目）` : '✗ ゲームのデータに問題があります');
process.exit(ok ? 0 : 1);
