// ゲームのデータを、ブラウザなしで機械的に確かめる。
// 使い方: node scripts/check-game.mjs
//   - 出入口と階段・エスカレーターの行き先が存在し、立てるマスになっている
//   - 各ステップの開始地点から、目的の人のとなりまでたどり着ける
//   - ストーリーの人・開始地点が、立てるマスにいる
//   - タイムテーブルの時刻が会場ごとに重なっていない
//   - ステージ前に観客の立てるマスが足りている
//   - ラーニングスクエアの廊下が 2 マス以上ある
//   - 教室の企画（ROOM_PROJECTS）が、どれもどこかの部屋の札になっている。札が長すぎない
import { MAPS, BUILDING_FLOORS, audienceSpots } from '../src/game-maps.js';
import { walkable, planRoute, pathToAdjacent } from '../src/game-path.js';
import { STORY, NPCS, LOOKS, isNpcVisible } from '../src/game-story.js';
import { SAVE_V, normalizeSave } from '../src/game-save.js';
import { TIMETABLE, toMin } from '../src/game-timetable.js';
import { FLOOR_PLANS, ROOM_PROJECTS } from '../src/game-floors.js';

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

// ---- ストーリー
for (const n of NPCS) {
  const m = MAPS[n.map];
  if (!check(m, `${n.id} のマップ ${n.map} がない`)) continue;
  check(m.solid[n.y * m.w + n.x] === 0 && !m.trigger[n.y * m.w + n.x], `${n.id} が立てないマス (${n.x},${n.y}) にいる`);
  check(LOOKS[n.look], `${n.id} の見た目 ${n.look} がない`);
  pass();
}
// 見える期間（visible.from / until）が実在するステップを指している
for (const n of NPCS) {
  check(!n.chapter || STORY[n.chapter], `${n.id} の章 ${n.chapter} がない`);
  for (const id of Object.keys(STORY)) {
    let err = null;
    try { isNpcVisible(n, id, 0); } catch (e) { err = e; }
    check(!err, `${n.id} の visible が ${id} で使えない: ${err?.message}`);
  }
  pass();
}
for (const [id, ch] of Object.entries(STORY)) {
  const steps = ch.steps;
  const ids = steps.map((s) => s.id);
  check(ids.every(Boolean) && new Set(ids).size === ids.length, `${id} のステップ id が空か重複している`);
  check(steps.at(-1).goal?.end, `${id} の最後のステップが章の終わりになっていない`);
  for (const [i, s] of steps.entries()) {
    const m = MAPS[s.start.map];
    if (!check(m && walkable(m, s.start.x, s.start.y), `${id} ステップ${i} の開始地点が立てないマス`)) continue;
    if (s.goal?.talk) {
      const npc = NPCS.find((n) => n.id === s.goal.talk);
      if (!check(npc, `${id} ステップ${i} の相手 ${s.goal.talk} がいない`)) continue;
      const visible = isNpcVisible(npc, id, i);
      check(visible, `${id} ステップ${i} で ${npc.id} が表示されていない`);
      const route = planRoute(MAPS, s.start, npc, { adjacent: true });
      check(route, `${id} ステップ${i}: 開始地点から ${npc.id} のところへたどり着けない`);
      // 前のステップの終わり（相手のとなり）からも行ける
      if (i > 0 && steps[i - 1].goal?.talk) {
        const prev = NPCS.find((n) => n.id === steps[i - 1].goal.talk);
        const pm = MAPS[prev.map];
        const adj = pathToAdjacent(pm, prev.x, prev.y + 1, prev.x, prev.y)?.at ?? [prev.x, prev.y + 1];
        check(planRoute(MAPS, { map: prev.map, x: adj[0], y: adj[1] }, npc, { adjacent: true }), `${id} ステップ${i}: 前のステップの場所から ${npc.id} へ行けない`);
      }
      pass();
    }
    if (s.follower) check(NPCS.some((n) => n.id === s.follower), `${id} ステップ${i} のついてくる人 ${s.follower} がいない`);
    check(/^\d{2}:\d{2}$/.test(s.clock), `${id} ステップ${i} の時刻 ${s.clock} の形`);
    if (i > 0) check(toMin(s.clock) >= toMin(steps[i - 1].clock), `${id} ステップ${i} の時刻が前より戻っている`);
  }
}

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
  const first = Object.keys(STORY)[0];
  const good = { v: SAVE_V, chapter: first, step: 1, cleared: {} };
  check(normalizeSave(good, STORY)?.step === 1, '正しい保存データが読めない');
  check(normalizeSave({ ...good, step: 999 }, STORY)?.step === 0, '範囲外のステップが 0 に戻らない');
  check(normalizeSave({ ...good, step: -1 }, STORY)?.step === 0, '負のステップが 0 に戻らない');
  check(normalizeSave({ ...good, step: '2' }, STORY)?.step === 0, '数でないステップが 0 に戻らない');
  check(normalizeSave({ ...good, v: SAVE_V + 1 }, STORY) === null, '版の違う保存データを読んでしまう');
  check(normalizeSave({ ...good, chapter: 'nope' }, STORY) === null, '無い章の保存データを読んでしまう');
  check(normalizeSave({ ...good, chapter: 'constructor' }, STORY) === null, '章の名前で Object の中身を読んでしまう');
  check(normalizeSave(null, STORY) === null && normalizeSave('x', STORY) === null, '保存データでない値を読んでしまう');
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
