// マップのデータ（ブラウザと Node の両方から使う。DOM に触れない）
//
// 屋外は第142回明大祭のキャンパスマップに格子を重ねて写したもの（建物の位置・形・広場の植え込み・立入禁止の柵）。
// 屋内のうち第一校舎・メディア棟・ラーニングスクエアは、パンフのフロアマップに合わせた間取り（game-floors.js）。
// 食堂と第二学生会館は架空の間取り。教室番号やサークル名は出さない。
//
// タイル（1 文字）
//   屋外: p 舗装 / q 広場 / k 板張りのデッキ / g 芝 / F 人工芝のグラウンド / c テニスコート / f フェンス / h 植え込み / n 立入禁止の柵 / t 木 / w 泉 / B 建物 / D 建物の入口
//   屋内: . 床 / # 壁 / _ 建物の外 / R 教室（中には入れない） / U お手洗い / d 教室の扉 / S 階段 / V エレベーター / E 出口
//         A 明るい床（吹き抜けの底・ラウンジ） / O 吹き抜け / G 舞台 / Y エスカレーター
//         T 机 / C カウンター / b ベンチ / W ホワイトボード / X 段ボール / K 棚 / P 鉢植え

import { FLOOR_PLANS } from './game-floors.js';

const SOLID = new Set(['h', 'n', 'f', 't', 'w', 'B', '#', 'R', 'U', 'd', 'T', 'C', 'b', 'W', 'X', 'K', 'P', 'O', 'G', 'Y', '_']);
const TRIGGER = new Set(['D', 'S', 'V', 'E']);

function finalize(map) {
  const { w, h } = map;
  map.solid = new Uint8Array(w * h);
  map.trigger = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = map.tiles[y][x];
      if (SOLID.has(t)) map.solid[y * w + x] = 1;
      if (TRIGGER.has(t)) map.trigger[y * w + x] = 1;
    }
  }
  // 置き物（テント・ステージなど）も通れない
  for (const o of map.objects) {
    if (o.walkable) continue;
    for (let y = o.y; y < o.y + (o.h ?? 1); y++) for (let x = o.x; x < o.x + (o.w ?? 1); x++) map.solid[y * w + x] = 1;
  }
  map.links ??= [];
  map.stairs ??= [];
  return map;
}

// ---------------------------------------------------------------- 屋外
function buildOutdoor() {
  // 公式のキャンパスマップ（北が上）に 1 マス = 約 17px の格子を重ねて写した。左上が (0,0)
  const W = 64, H = 48;
  const g = Array.from({ length: H }, () => Array(W).fill('p'));
  const inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const rect = (x, y, w, h, t) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (inside(i, j)) g[j][i] = t;
  };
  const dot = (x, y, t) => rect(x, y, 1, 1, t);
  // 列ごとに上端と下端（小数可）を決めて塗る。斜めの辺（図書館など）に使う
  const band = (x0, x1, top, bottom, t) => {
    for (let i = x0; i <= x1; i++) for (let j = 0; j < H; j++) {
      const c = j + 0.5;
      if (c > top(i + 0.5) && c < bottom(i + 0.5)) g[j][i] = t;
    }
  };

  // 北側（体育館のまわり）は芝。外周は植え込み
  rect(0, 0, W, 13, 'g');
  rect(45, 8, 19, 20, 'g'); // 第一校舎の東（祭りの会場の外）

  // 立ち入り禁止エリア（斜線）
  rect(0, 13, 25, 2, 'n'); // 体育館の南の斜めの帯
  rect(25, 11, 7, 1, 'n');
  rect(32, 9, 9, 2, 'n'); rect(36, 8, 5, 1, 'n');
  rect(0, 15, 3, 33, 'n'); // 西のふち
  rect(3, 20, 1, 1, 'n');
  rect(0, 17, 3, 1, 'p'); // 西門（部室センターの C棟と A棟のあいだ）
  rect(5, 32, 3, 8, 'n'); // メインステージの裏
  rect(19, 44, 19, 4, 'n'); // メディア棟の南
  rect(0, 47, 41, 1, 'n');
  rect(55, 19, 4, 8, 'n'); // 東の工事エリア
  rect(60, 28, 2, 9, 'n');
  // 体育館から構内へ下りる細い通路
  rect(25, 9, 1, 3, 'p');
  rect(25, 12, 7, 2, 'p');

  // 芝・植え込み
  rect(25, 14, 6, 12, 'g'); // 和泉のへそ
  for (const [x, y] of [[26, 15], [29, 17], [26, 20], [29, 22], [27, 24]]) dot(x, y, 't');
  rect(12, 18, 13, 7, 'g'); // 明大マートの東の芝
  rect(62, 28, 2, 20, 'g');
  rect(8, 36, 13, 4, 'k'); // ラーニングスクエアの前は板張りのデッキ
  rect(19, 40, 2, 4, 'k');

  // 中央の広場（創造の泉・パフォーマンスエリア・エントランスエリア）
  rect(10, 25, 22, 12, 'q');
  rect(32, 29, 13, 8, 'q');
  rect(10, 25, 3, 1, 'h'); rect(17, 25, 8, 1, 'h'); // 広場の北の植え込み
  rect(10, 29, 3, 4, 'g'); // 泉の西の植え込み
  rect(16, 29, 4, 4, 'g');
  rect(21, 27, 7, 6, 'g'); // X 字の通路で区切られた植え込み
  rect(21, 29, 7, 1, 'q');
  for (let k = 0; k < 7; k++) { dot(27 - k, 27 + k, 'q'); dot(21 + k, 27 + k, 'q'); }
  rect(29, 30, 3, 3, 'g');
  rect(33, 30, 4, 3, 'g');
  rect(16, 34, 4, 1, 'g'); rect(21, 34, 7, 1, 'g');
  dot(14, 30, 'w'); // 創造の泉
  rect(40, 30, 3, 3, 'g'); // エントランスエリアの丸い植え込み（真ん中に創立者レリーフ）

  // 木
  for (const [x, y] of [[9, 12], [20, 12], [47, 19], [52, 22], [60, 15], [62, 25], [9, 37], [20, 38], [13, 19], [23, 19]]) dot(x, y, 't');

  // 図書館の前のひさし（柱の列）
  for (const [x, y, h] of [[46, 29, 5], [48, 29, 3], [51, 29, 2], [54, 29, 1]]) rect(x, y, 1, h, 'h');

  // 和泉図書館は斜めの平行四辺形。下の辺に沿って立ち入り禁止の帯、その外は芝と敷地の外（植え込み）
  const libTop = (x) => 35.8 - (x - 45.3) * 0.49;
  const libBottom = (x) => 44 - (x - 45.3) * 0.57;
  band(45, 61, libBottom, (x) => libBottom(x) + 2, 'n');
  band(45, 63, (x) => libBottom(x) + 2, (x) => libBottom(x) + 5, 'g');
  band(45, 63, (x) => libBottom(x) + 5, () => H + 1, 'h');
  rect(0, 0, W, 1, 'h');
  rect(0, 0, 1, H, 'h');
  rect(W - 1, 0, 1, H, 'h');

  // 建物（B で埋める。見た目は buildings で描く）。poly は斜めの辺のある建物（タイル単位の頂点）
  const libPoly = [[45.3, libTop(45.3)], [60, libTop(60)], [60, libBottom(60)], [45.3, libBottom(45.3)]];
  const buildings = [
    { id: 'gym', name: '体育館 西棟', x: 4, y: 3, w: 21, h: 8, color: 'gym' },
    { id: 'gym-east', name: '体育館 東棟', x: 26, y: 1, w: 7, h: 7, color: 'gym' },
    { id: 'clubC', name: 'C棟', x: 3, y: 15, w: 3, h: 2, color: 'club' }, // 部室センター
    { id: 'clubB', name: 'B棟', x: 7, y: 15, w: 3, h: 2, color: 'club' },
    { id: 'clubA', name: '部室センターA棟', x: 3, y: 18, w: 7, h: 2, color: 'club' },
    { id: 'gakkan2', name: '第二学生会館', x: 11, y: 15, w: 8, h: 3, color: 'club' },
    { id: 'shokudo', name: '食堂', x: 3, y: 21, w: 7, h: 11, color: 'cafeteria' },
    { id: 'walkway', name: '', x: 4, y: 32, w: 1, h: 8, color: 'gray' }, // 食堂とラーニングスクエアを結ぶ屋根つきの通路
    { id: 'mart', name: '明大マート', x: 12, y: 21, w: 4, h: 4, color: 'mart' },
    { id: 'ichi', name: '第一校舎', x: 32, y: 11, w: 9, h: 16, color: 'ichi' },
    { id: 'ichi-se', name: '', x: 41, y: 21, w: 4, h: 6, color: 'ichi' }, // 第一校舎の南東の張り出し
    { id: 'lab', name: '研究棟', x: 45, y: 9, w: 11, h: 3, color: 'gray' },
    { id: 'lab2', name: '第二研究棟', x: 50, y: 13, w: 5, h: 2, color: 'gray' },
    { id: 'liaison', name: 'リエゾン棟', x: 55, y: 12, w: 4, h: 6, color: 'gray' },
    { id: 'library', name: '和泉図書館', x: 47, y: 33, w: 11, h: 4, poly: libPoly, color: 'library' },
    { id: 'media', name: 'メディア棟', x: 21, y: 37, w: 17, h: 7, color: 'media' },
    { id: 'ls', name: '和泉ラーニングスクエア', x: 2, y: 40, w: 17, h: 7, color: 'ls' },
    { id: 'guard', name: '守衛所', x: 38, y: 46, w: 3, h: 2, color: 'gray' },
  ];
  for (const b of buildings) {
    if (b.poly) band(45, 59, libTop, libBottom, 'B');
    else rect(b.x, b.y, b.w, b.h, 'B');
  }

  // 入れる入口（D）と、まだ用事のない入口（扉の置き物）
  const links = [];
  const objects = [];
  const door = (x, y, to, outside) => { dot(x, y, 'D'); links.push({ x, y, to, outside }); };
  door(39, 26, { map: 'ichi1', x: 19, y: 35 }, { x: 39, y: 27 }); // 第一校舎は南
  door(9, 26, { map: 'shokudo1', x: 14, y: 4 }, { x: 10, y: 26 }); // 食堂は広場に面した東
  door(13, 17, { map: 'gakkan2_1', x: 7, y: 6 }, { x: 13, y: 18 });
  door(37, 40, { map: 'media1', x: 38, y: 8 }, { x: 38, y: 40 }); // メディア棟の入口は東
  door(12, 40, { map: 'ls1', x: 22, y: 1 }, { x: 12, y: 39 }); // ラーニングスクエアは北
  const closed = (x, y, msg) => objects.push({ type: 'door', x, y, walkable: false, msg });
  closed(13, 24, ['明大マートは大にぎわい。', 'お仕事中なので、買い物はまたあとで。']);
  closed(45, 42, ['図書館は明大祭のあいだもしずか。']);
  closed(13, 10, ['体育館。今日は用事がない。']);

  // ステージ・総合インフォメーション・模擬店など（置き物）
  objects.push(
    { type: 'stage', id: 'main', name: 'メインステージ', x: 8, y: 32, w: 2, h: 4, face: 'east' },
    { type: 'stage', id: 'perf', name: 'パフォーマンスエリア', x: 28, y: 34, w: 3, h: 2, face: 'north' },
    { type: 'stage', id: 'entrance', name: 'エントランスエリア', x: 40, y: 33, w: 3, h: 2, face: 'south' },
    { type: 'info', name: '総合インフォメーション', x: 42, y: 39, w: 3, h: 2 },
    { type: 'gate', name: '第142回明大祭', x: 41, y: 47, w: 4, h: 1, walkable: true },
    { type: 'place-sign', name: '創造の泉', x: 14, y: 29, walkable: true },
    { type: 'place-sign', name: '北門', x: 31, y: 12, walkable: true },
    { type: 'place-sign', name: '西門', x: 1, y: 17, walkable: true },
    { type: 'relief', name: '創立者レリーフ', x: 41, y: 31, walkable: false, msg: ['創立者のレリーフ。', '明大祭の 3 日間も、ここから構内を見守っている。'] },
  );
  const tents = [
    [17, 21, 'クレープ', 'pink'], [20, 21, 'フランクフルト', 'lilac'], [23, 21, '焼きそば', 'mint'],
    [16, 35, 'たこ焼き', 'pink'], [19, 35, 'ポテト', 'lilac'],
    [32, 34, 'チュロス', 'lilac'], [35, 34, 'からあげ', 'mint'],
    [14, 37, 'わたあめ', 'mint'], [17, 38, 'かき氷', 'pink'],
    [48, 31, 'ドリンク', 'pink'],
  ];
  for (const [x, y, label, color] of tents) objects.push({ type: 'tent', x, y, w: 2, h: 2, label, color });
  objects.push(
    { type: 'cafe', x: 8, y: 38, w: 3, walkable: false, msg: ['白い長テーブルと赤い椅子。', 'ラーニングスクエアの前は、ひと休みする人でいっぱい。'] },
    { type: 'bench', x: 29, y: 26, walkable: false, msg: ['ベンチ。模擬店のいい匂いがする。'] },
    { type: 'vending', x: 15, y: 25, walkable: false, msg: ['自動販売機でお茶を買った。', 'こまめな水分補給も、実行委員の大事な仕事。'] },
    { type: 'vending', x: 44, y: 29, walkable: false, msg: ['自動販売機。', '売り切れのランプが増えてきている……。'] },
    { type: 'trash', x: 33, y: 36, walkable: false, msg: ['ごみステーション。', '分別の案内が、ちゃんと守られている。'] },
    { type: 'trash', x: 13, y: 28, walkable: false, msg: ['ごみステーション。', '容器がいっぱいになったら回収を呼ぼう。'] },
  );
  // ちょうちん・のぼり（通れる飾り）
  const decor = [];
  for (let x = 12; x <= 30; x += 2) decor.push({ type: 'lantern', x, y: 26 });
  for (const y of [29, 32, 35, 41, 44]) decor.push({ type: 'lantern', x: 38, y }, { type: 'lantern', x: 44, y: y === 29 ? 28 : y });
  for (const [x, y] of [[37, 29], [45, 28], [9, 36], [20, 36], [31, 26], [16, 26]]) decor.push({ type: 'nobori', x, y });

  // 実行委員（通りすがり）が見回りをする場所
  const staffSpots = [[12, 27], [33, 33], [41, 44], [20, 19]];

  // 北へ NORTH 行広げて、体育館の北のグラウンドとテニスコートを足す（ここより上はフェスのマップどおりの座標で書き、最後にまとめてずらす）
  const NORTH = 10;
  const sh = (o) => { o.y += NORTH; return o; };
  buildings.forEach((b) => { sh(b); if (b.poly) b.poly = b.poly.map(([x, y]) => [x, y + NORTH]); });
  objects.forEach(sh); decor.forEach(sh);
  links.forEach((l) => { sh(l); sh(l.outside); });
  staffSpots.forEach((p) => { p[1] += NORTH; });
  const top = Array.from({ length: NORTH }, () => Array(W).fill('g'));
  const all = [...top, ...g];
  for (let x = 1; x < W - 1; x++) if (all[NORTH][x] === 'h') all[NORTH][x] = 'g'; // もとの北のふちの植え込みは外す
  const fill = (x, y, w, h, t) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) all[j][i] = t; };
  // グラウンド（人工芝）とテニスコート。まわりは緑のフェンス
  fill(1, 1, 7, 9, 'f'); fill(2, 2, 5, 7, 'c');
  fill(9, 1, 17, 12, 'f'); fill(10, 2, 15, 10, 'F');
  objects.push(
    { type: 'pitch', x: 10, y: 2, w: 15, h: 10, walkable: true },
    { type: 'courts', x: 2, y: 2, w: 5, h: 7, walkable: true },
    { type: 'place-sign', name: 'グラウンド', x: 17, y: 1, walkable: true },
    { type: 'place-sign', name: 'テニスコート', x: 4, y: 1, walkable: true },
  );
  for (let x = 0; x < W; x++) all[0][x] = 'h';
  for (let y = 0; y < NORTH; y++) { all[y][0] = 'h'; all[y][W - 1] = 'h'; }
  const tiles = all.map((r) => r.join(''));
  return finalize({
    id: 'outdoor', name: '和泉キャンパス', outdoor: true, w: W, h: H + NORTH, tiles, buildings, objects, decor, links, staffSpots,
  });
}

// ---------------------------------------------------------------- 屋内
function indoor(def) {
  const tiles = def.tiles ?? def.ascii.trim().split('\n').map((r) => r.trim());
  const h = tiles.length, w = tiles[0].length;
  for (const r of tiles) if (r.length !== w) throw new Error(`${def.id}: 行の長さがそろっていません`);
  const objects = [];
  for (const d of def.doors ?? []) objects.push({ type: 'room-door', x: d.x, y: d.y, label: d.label, msg: d.msg, walkable: false });
  for (const o of def.props ?? []) objects.push({ walkable: false, ...o });
  return finalize({ outdoor: false, objects, decor: [], buildings: [], ...def, tiles, w, h });
}

const SHOKUDO1 = indoor({
  id: 'shokudo1', name: '食堂 1F', building: 'shokudo', floor: 1,
  ascii: `
    ################
    #S.....CCCCC...#
    #..............#
    #.TT..TT..TT...#
    #..............E
    #.TT..TT..TT...#
    #.bb..bb..bb...#
    #.TT..TT..TT..P#
    #..............#
    ################`,
  stairs: [{ x: 1, y: 1, spawn: { x: 2, y: 2 } }],
  links: [{ x: 15, y: 4, to: { map: 'outdoor', x: 10, y: 36 } }],
  props: [{ type: 'counter-sign', x: 7, y: 1, w: 5, label: '食堂', msg: ['今日は模擬店に人が流れて、食堂はすこし静か。'] }],
});

const SHOKUDO2 = indoor({
  id: 'shokudo2', name: '食堂 2F 本部', building: 'shokudo', floor: 2,
  ascii: `
    ################
    #S...WWWW...KKK#
    #..............#
    #..TTTTTTTT....#
    #..............#
    #..TTTTTTTT..XX#
    #..............#
    #P...........XX#
    #..............#
    ################`,
  stairs: [{ x: 1, y: 1, spawn: { x: 1, y: 2 } }],
  props: [
    { type: 'note', x: 5, y: 1, w: 4, label: 'ホワイトボード', msg: ['ホワイトボードに今日の動きが書いてある。', '「11:00 Opening／17:10 Fight on the Stage」'] },
    { type: 'note', x: 12, y: 1, w: 3, msg: ['棚には無線機の充電器がずらり。', '充電を忘れると一日がつらい。'] },
    { type: 'note', x: 13, y: 5, w: 2, h: 3, msg: ['段ボールの山。', '中身は予備のガムテープと軍手と養生テープ。'] },
  ],
});

const SHOKUDO3 = indoor({
  id: 'shokudo3', name: '食堂 3F 本部', building: 'shokudo', floor: 3,
  ascii: `
    ################
    #S...WWWW...KKK#
    #..............#
    #..TTTTTTTT....#
    #..............#
    #..TTTTTTTT..XX#
    #..............#
    #P...........XX#
    #..............#
    ################`,
  stairs: [{ x: 1, y: 1, spawn: { x: 1, y: 2 } }],
  props: [
    { type: 'note', x: 5, y: 1, w: 4, label: '本部', msg: ['本部のホワイトボード。各局の動きと、今日のステージの時間がびっしり。'] },
    { type: 'note', x: 12, y: 1, w: 3, msg: ['無線機の充電器がずらり。', '充電を忘れると一日がつらい。'] },
    { type: 'note', x: 13, y: 5, w: 2, h: 3, msg: ['予備の備品の段ボール。'] },
  ],
});

// 第二学生会館（1F 倉庫・2F 局室。間取りは架空）
const GAKKAN2_1 = indoor({
  id: 'gakkan2_1', name: '第二学生会館 1F 倉庫', building: 'gakkan2', floor: 1,
  ascii: `
    ################
    #KKKKK..XXXX..S#
    #..............#
    #XX..KKKK..XX..#
    #XX............#
    #....XXXX....P.#
    #..............#
    #######EE#######`,
  stairs: [{ x: 14, y: 1, spawn: { x: 14, y: 2 } }],
  links: [
    { x: 7, y: 7, to: { map: 'outdoor', x: 13, y: 28 } },
    { x: 8, y: 7, to: { map: 'outdoor', x: 13, y: 28 } },
  ],
  props: [
    { type: 'note', x: 1, y: 1, w: 5, msg: ['ラックに備品がぎっしり。', 'コーン、ロープ、ブルーシート、拡声器。'] },
    { type: 'note', x: 5, y: 3, w: 4, msg: ['予備のテントのポールと重り。'] },
    { type: 'note', x: 8, y: 1, w: 4, msg: ['段ボールに「ガムテ」「養生」「軍手」と書いてある。'] },
  ],
});

const GAKKAN2_2 = indoor({
  id: 'gakkan2_2', name: '第二学生会館 2F 局室', building: 'gakkan2', floor: 2,
  ascii: `
    ################
    #S...WWWW...KKK#
    #..............#
    #..TTTT..TTTT..#
    #..............#
    #..TTTT..TTTT..#
    #..............#
    #XX..........P.#
    ################`,
  stairs: [{ x: 1, y: 1, spawn: { x: 1, y: 2 } }],
  props: [
    { type: 'note', x: 5, y: 1, w: 4, label: 'ホワイトボード', msg: ['局ごとの今日の動きが、びっしり書いてある。'] },
    { type: 'note', x: 12, y: 1, w: 3, msg: ['延長コードとドラムリールの棚。', '貸し出し表に名前を書いてから持っていく決まり。'] },
    { type: 'note', x: 1, y: 7, w: 2, msg: ['差し入れのお菓子の箱。', '「ご自由にどうぞ」と書いてある。'] },
  ],
});

// ステージ正面の、観客が立つマス（近い列から順に）。
//   face: 'east' ならステージの右、'south' なら下、'north' なら上に AUDIENCE_DEPTH 列。3 マスに 1 本は通路として空ける（キーボードでも通り抜けられるように）
export const AUDIENCE_DEPTH = 5;
export function audienceSpots(stage) {
  const east = stage.face === 'east';
  const len = (east ? stage.h : stage.w) + 2;
  const spots = [];
  for (let d = 1; d <= AUDIENCE_DEPTH; d++) {
    for (let i = 0; i < len; i++) {
      if (i % 3 === 2) continue;
      if (east) spots.push({ x: stage.x + stage.w - 1 + d, y: stage.y - 1 + i, dir: 'left' });
      else if (stage.face === 'north') spots.push({ x: stage.x - 1 + i, y: stage.y - d, dir: 'down' });
      else spots.push({ x: stage.x - 1 + i, y: stage.y + stage.h - 1 + d, dir: 'up' });
    }
  }
  return spots;
}

export const MAPS = Object.fromEntries([buildOutdoor(), SHOKUDO1, SHOKUDO2, SHOKUDO3, GAKKAN2_1, GAKKAN2_2, ...FLOOR_PLANS.map(indoor)].map((m) => [m.id, m]));

// 建物の階（まだ作っていない階は「用事がない」と表示する）
export const BUILDING_FLOORS = {
  shokudo: { name: '食堂', floors: [1, 2, 3] },
  ichi: { name: '第一校舎', floors: [1, 2, 3, 4] },
  gakkan2: { name: '第二学生会館', floors: [1, 2] },
  ls: { name: 'ラーニングスクエア', floors: [1, 2, 3, 4, 5, 6] },
  media: { name: 'メディア棟', floors: [1, 2, 3, 4, 5, 6] },
};
