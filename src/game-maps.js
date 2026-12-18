// マップのデータ（ブラウザと Node の両方から使う。DOM に触れない）
//
// 屋外は第142回明大祭のキャンパスマップの「並び」を参考に手で起こしたもの（実寸ではない）。
// 屋内のうち第一校舎・メディア棟・ラーニングスクエアは、パンフのフロアマップに合わせた間取り（game-floors.js）。
// 食堂と第二学生会館は架空の間取り。教室番号やサークル名は出さない。
//
// タイル（1 文字）
//   屋外: p 舗装 / q 広場 / g 芝 / h 植え込み / n 立入禁止の柵 / t 木 / w 泉 / B 建物 / D 建物の入口
//   屋内: . 床 / # 壁 / _ 建物の外 / R 教室（中には入れない） / U お手洗い / d 教室の扉 / S 階段 / V エレベーター / E 出口
//         A 明るい床（吹き抜けの底・ラウンジ） / O 吹き抜け / G 舞台 / Y エスカレーター
//         T 机 / C カウンター / b ベンチ / W ホワイトボード / X 段ボール / K 棚 / P 鉢植え

import { FLOOR_PLANS } from './game-floors.js';

const SOLID = new Set(['h', 'n', 't', 'w', 'B', '#', 'R', 'U', 'd', 'T', 'C', 'b', 'W', 'X', 'K', 'P', 'O', 'G', 'Y', '_']);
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
  const W = 60, H = 50;
  const g = Array.from({ length: H }, () => Array(W).fill('p'));
  const rect = (x, y, w, h, t) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < H) g[j][i] = t;
  };
  const dot = (x, y, t) => rect(x, y, 1, 1, t);

  // 北側（体育館のあたり）は芝、外周は植え込み
  rect(0, 0, W, 12, 'g');
  rect(0, 0, W, 1, 'h');
  rect(W - 1, 0, 1, H, 'h');
  rect(0, 0, 1, H, 'h');

  // 立ち入り禁止エリア（斜線）
  rect(0, 12, 23, 2, 'n');
  rect(25, 12, 6, 2, 'n');
  rect(31, 9, 8, 3, 'n');
  rect(1, 14, 2, 35, 'n');
  rect(2, 37, 6, 5, 'n');
  rect(18, 45, 18, 5, 'n');
  rect(18, 45, 18, 1, 'p'); // メディア棟の南口の前の通路
  rect(44, 43, 15, 7, 'n');
  rect(54, 20, 5, 7, 'n');
  rect(0, H - 1, 38, 1, 'n');
  rect(43, H - 1, 17, 1, 'n');
  // 体育館から構内へ下りる細い通路
  rect(23, 9, 2, 5, 'p');

  // 芝・植え込み
  rect(24, 15, 6, 10, 'g'); // 和泉のへそ
  for (const [x, y] of [[25, 16], [28, 17], [25, 20], [28, 22], [26, 23]]) dot(x, y, 't');
  rect(45, 8, 13, 11, 'g');

  // 広場
  rect(10, 29, 26, 10, 'q'); // パフォーマンスエリア
  rect(10, 29, 2, 4, 'g');
  rect(17, 31, 4, 2, 'g'); rect(22, 31, 5, 2, 'g'); rect(29, 31, 5, 2, 'g');
  rect(17, 36, 5, 2, 'g'); rect(30, 36, 5, 2, 'g');
  rect(36, 30, 9, 7, 'q'); // エントランスエリア
  dot(40, 32, 't');
  rect(13, 31, 2, 2, 'w'); // 創造の泉

  // 木
  for (const [x, y] of [[44, 27], [46, 27], [48, 27], [50, 27], [52, 27], [9, 14], [21, 22], [22, 25], [18, 39], [9, 42], [43, 29], [56, 29]]) dot(x, y, 't');

  // 建物（B で埋める。見た目は buildings で描く）
  const buildings = [
    { id: 'gym', name: '体育館', x: 4, y: 2, w: 19, h: 9, color: 'mint' },
    { id: 'north', name: '', x: 24, y: 1, w: 7, h: 8, color: 'gray' },
    { id: 'clubB', name: '部室センターB棟', x: 3, y: 15, w: 6, h: 5, color: 'gray' },
    { id: 'gakkan2', name: '第二学生会館', x: 10, y: 15, w: 7, h: 3, color: 'mint' },
    { id: 'shokudo', name: '食堂', x: 3, y: 22, w: 6, h: 11, color: 'mint' },
    { id: 'mart', name: '明大マート', x: 11, y: 22, w: 4, h: 4, color: 'gray' },
    { id: 'ichi', name: '第一校舎', x: 31, y: 12, w: 11, h: 15, color: 'mint' },
    { id: 'ichi-se', name: '', x: 42, y: 19, w: 3, h: 8, color: 'mint' }, // 第一校舎の南東の張り出し
    { id: 'east1', name: '', x: 46, y: 9, w: 10, h: 3, color: 'gray' },
    { id: 'east2', name: '', x: 47, y: 13, w: 5, h: 3, color: 'gray' },
    { id: 'east3', name: '', x: 55, y: 13, w: 3, h: 6, color: 'gray' },
    { id: 'library', name: '和泉図書館', x: 47, y: 31, w: 11, h: 12, color: 'mint' },
    { id: 'media', name: 'メディア棟', x: 20, y: 40, w: 17, h: 5, color: 'mint' },
    { id: 'ls', name: '和泉ラーニングスクエア', x: 2, y: 43, w: 16, h: 5, color: 'mint' },
    { id: 'guard', name: '守衛所', x: 36, y: 46, w: 2, h: 3, color: 'gray' },
  ];
  for (const b of buildings) rect(b.x, b.y, b.w, b.h, 'B');

  // 入れる入口（D）と、まだ用事のない入口（扉の置き物）
  const links = [];
  const objects = [];
  const door = (x, y, to, outside) => { dot(x, y, 'D'); links.push({ x, y, to, outside }); };
  door(39, 26, { map: 'ichi1', x: 19, y: 35 }, { x: 39, y: 27 });
  door(8, 27, { map: 'shokudo1', x: 14, y: 4 }, { x: 9, y: 27 });
  door(13, 17, { map: 'gakkan2_1', x: 7, y: 6 }, { x: 13, y: 18 });
  door(28, 40, { map: 'media1', x: 17, y: 1 }, { x: 28, y: 39 });
  door(25, 44, { map: 'media1', x: 11, y: 15 }, { x: 25, y: 45 }); // メディア棟の南口
  door(12, 43, { map: 'ls1', x: 22, y: 1 }, { x: 12, y: 42 });
  const closed = (x, y, msg) => objects.push({ type: 'door', x, y, walkable: false, msg });
  closed(12, 25, ['明大マートは大にぎわい。', 'お仕事中なので、買い物はまたあとで。']);
  closed(52, 42, ['図書館は明大祭のあいだもしずか。']);
  closed(13, 10, ['体育館。今日は用事がない。']);

  // ステージ・本部・模擬店など（置き物）
  objects.push(
    { type: 'stage', id: 'main', name: 'メインステージ', x: 4, y: 33, w: 5, h: 4, face: 'east' },
    { type: 'stage', id: 'perf', name: 'パフォーマンスエリア', x: 24, y: 34, w: 4, h: 2, face: 'south' },
    { type: 'stage', id: 'entrance', name: 'エントランスエリア', x: 38, y: 34, w: 3, h: 2, face: 'south' },
    { type: 'info', name: '総合インフォメーション', x: 43, y: 37, w: 3, h: 2 },
    { type: 'gate', name: '第142回明大祭', x: 38, y: 46, w: 5, h: 1, walkable: true },
    { type: 'fountain-sign', name: '創造の泉', x: 13, y: 30, walkable: true },
  );
  const tents = [
    [16, 29, '焼きそば', 'mint'], [19, 29, 'たこ焼き', 'pink'], [28, 29, 'チュロス', 'lilac'], [31, 29, 'からあげ', 'mint'],
    [16, 22, 'クレープ', 'pink'], [19, 22, 'フランクフルト', 'lilac'],
    [13, 38, 'わたあめ', 'mint'], [21, 38, 'かき氷', 'pink'], [26, 38, 'ポテト', 'lilac'],
    [47, 23, 'ドリンク', 'pink'],
  ];
  for (const [x, y, label, color] of tents) objects.push({ type: 'tent', x, y, w: 2, h: 2, label, color });
  objects.push(
    { type: 'bench', x: 11, y: 36, walkable: false, msg: ['ベンチでひと休み。', '……休んでいる場合じゃなかった。'] },
    { type: 'bench', x: 22, y: 26, walkable: false, msg: ['ベンチ。模擬店のいい匂いがする。'] },
    { type: 'vending', x: 15, y: 26, walkable: false, msg: ['自動販売機でお茶を買った。', 'こまめな水分補給も、実行委員の大事な仕事。'] },
    { type: 'vending', x: 45, y: 29, walkable: false, msg: ['自動販売機。', '売り切れのランプが増えてきている……。'] },
    { type: 'trash', x: 30, y: 38, walkable: false, msg: ['ごみステーション。', '分別の案内が、ちゃんと守られている。'] },
    { type: 'trash', x: 9, y: 31, walkable: false, msg: ['ごみステーション。', '容器がいっぱいになったら回収を呼ぼう。'] },
  );
  // ちょうちん・のぼり（通れる飾り）
  const decor = [];
  for (let x = 12; x <= 34; x += 2) decor.push({ type: 'lantern', x, y: 28 });
  for (let y = 30; y <= 45; y += 3) decor.push({ type: 'lantern', x: 37, y }, { type: 'lantern', x: 43, y });
  for (const [x, y] of [[36, 30], [44, 30], [10, 38], [35, 38], [9, 26], [30, 26]]) decor.push({ type: 'nobori', x, y });

  // 実行委員（通りすがり）が見回りをする場所
  const staffSpots = [[12, 27], [30, 34], [41, 44], [20, 19]];

  const tiles = g.map((r) => r.join(''));
  return finalize({
    id: 'outdoor', name: '和泉キャンパス', outdoor: true, w: W, h: H, tiles, buildings, objects, decor, links, staffSpots,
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
    #..............#
    #.TT..TT..TT..P#
    #..............#
    ################`,
  stairs: [{ x: 1, y: 1, spawn: { x: 2, y: 2 } }],
  links: [{ x: 15, y: 4, to: { map: 'outdoor', x: 9, y: 27 } }],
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
    { x: 7, y: 7, to: { map: 'outdoor', x: 13, y: 18 } },
    { x: 8, y: 7, to: { map: 'outdoor', x: 13, y: 18 } },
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
//   face: 'east' ならステージの右、'south' なら下に AUDIENCE_DEPTH 列。3 マスに 1 本は通路として空ける（キーボードでも通り抜けられるように）
export const AUDIENCE_DEPTH = 5;
export function audienceSpots(stage) {
  const east = stage.face === 'east';
  const len = (east ? stage.h : stage.w) + 2;
  const spots = [];
  for (let d = 1; d <= AUDIENCE_DEPTH; d++) {
    for (let i = 0; i < len; i++) {
      if (i % 3 === 2) continue;
      spots.push(east
        ? { x: stage.x + stage.w - 1 + d, y: stage.y - 1 + i, dir: 'left' }
        : { x: stage.x - 1 + i, y: stage.y + stage.h - 1 + d, dir: 'up' });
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
