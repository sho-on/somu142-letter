// マップのデータ（ブラウザと Node の両方から使う。DOM に触れない）
//
// 屋外は第142回明大祭のキャンパスマップの「並び」を参考に手で起こしたもの（実寸ではない）。
// 屋内は建物の形と部屋の並びだけを参考にした架空の間取り。教室番号やサークル名は出さない。
//
// タイル（1 文字）
//   屋外: p 舗装 / q 広場 / g 芝 / h 植え込み / n 立入禁止の柵 / t 木 / w 泉 / B 建物 / D 建物の入口
//   屋内: . 床 / # 壁 / R 教室（中には入れない） / d 教室の扉 / S 階段 / E 出口
//         T 机 / C カウンター / b ベンチ / W ホワイトボード / X 段ボール / K 棚 / P 鉢植え

const SOLID = new Set(['h', 'n', 't', 'w', 'B', '#', 'R', 'd', 'T', 'C', 'b', 'W', 'X', 'K', 'P', 'O', 'G']);
const TRIGGER = new Set(['D', 'S', 'E']);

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
    { id: 'ichi', name: '第一校舎', x: 31, y: 12, w: 14, h: 15, color: 'mint' },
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
  door(37, 26, { map: 'ichi1', x: 13, y: 16 }, { x: 37, y: 27 });
  door(8, 27, { map: 'shokudo1', x: 14, y: 4 }, { x: 9, y: 27 });
  door(13, 17, { map: 'gakkan2_1', x: 7, y: 6 }, { x: 13, y: 18 });
  door(28, 40, { map: 'media1', x: 14, y: 1 }, { x: 28, y: 39 });
  door(10, 43, { map: 'ls1', x: 10, y: 1 }, { x: 10, y: 42 });
  const closed = (x, y, msg) => objects.push({ type: 'door', x, y, walkable: false, msg });
  closed(12, 25, ['明大マートは大にぎわい。', 'お仕事中なので、買い物はまたあとで。']);
  closed(52, 42, ['図書館は明大祭のあいだもしずか。']);
  closed(13, 10, ['体育館。今日は用事がない。']);

  // ステージ・本部・模擬店など（置き物）
  objects.push(
    { type: 'stage', id: 'main', name: 'メインステージ', x: 4, y: 33, w: 5, h: 4, face: 'east' },
    { type: 'stage', id: 'perf', name: 'パフォーマンスエリア', x: 24, y: 34, w: 4, h: 2, face: 'south' },
    { type: 'stage', id: 'entrance', name: 'エントランスエリア', x: 38, y: 34, w: 3, h: 2, face: 'south' },
    { type: 'honbu', name: '本部', x: 43, y: 37, w: 3, h: 2 },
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
  const tiles = def.ascii.trim().split('\n').map((r) => r.trim());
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
  id: 'shokudo2', name: '食堂 2F 実行委員控室', building: 'shokudo', floor: 2,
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

// 第一校舎: 中央が吹き抜けの「口」の字。1F は吹き抜けの底のホール（A）、上の階は手すりごしに見下ろす（O）。
// 南の長い廊下に教室が並び、西と東の棟が北へのびる。
// 教室の番号は架空で、札にはジャンルだけを書く。
const ICHI1 = indoor({
  id: 'ichi1', name: '第一校舎 1F', building: 'ichi', floor: 1,
  ascii: `
    ############################
    #RRRR...............SRRRRRR#
    #RRRd................dRRRRR#
    #RRRR..AAAAAAAAAAAA..RRRRRR#
    #RRRR..AAAAAAAAAAAA..RRRRRR#
    #RRRR..AAAAAPAAAAAA..RRRRRR#
    #RRRd..AAAAAAAAAAAA..dRRRRR#
    #RRRR..AAAAAAAAAAAA..RRRRRR#
    #RRRR..AAbbAAAAbbAA..RRRRRR#
    #RRRR..AAAAAAAAAAAA..RRRRRR#
    #RRRd..AAAAAAAAAAAA..dRRRRR#
    #RRRR..AAAAAAAAAAAA..RRRRRR#
    #RRRRS.AAAAAAAAAAAA..RRRRRR#
    #............S.............#
    #..........................#
    #RRdRRRRdRR......CCRRdRRdRR#
    #RRRRRRRRRRbb.....PRRRRRRRR#
    #############EE#############`,
  // 階段は 3 か所（南西・中央・北東）。同じ id の階段どうしがつながる
  stairs: [
    { id: 'ne', x: 20, y: 1, spawn: { x: 20, y: 2 } },
    { id: 'sw', x: 5, y: 12, spawn: { x: 6, y: 12 } },
    { id: 'c', x: 13, y: 13, spawn: { x: 13, y: 14 } },
  ],
  links: [
    { x: 13, y: 17, to: { map: 'outdoor', x: 37, y: 27 } },
    { x: 14, y: 17, to: { map: 'outdoor', x: 37, y: 27 } },
  ],
  doors: [
    { x: 4, y: 2, label: '休憩室', msg: ['休憩室。来場者がひと休みしている。'] },
    { x: 4, y: 6, label: '展示', msg: ['展示企画。パネルの前で足を止める人が多い。'] },
    { x: 4, y: 10, label: '体験', msg: ['体験企画。受付に小さな行列。'] },
    { x: 21, y: 2, label: '展示', msg: ['展示企画。'] },
    { x: 21, y: 6, label: 'お手洗い', msg: ['お手洗い。トイレットペーパーの補充、さっき済ませた。'] },
    { x: 21, y: 10, label: '喫茶', msg: ['喫茶企画。甘い香りが廊下まで流れてくる。'] },
    { x: 3, y: 15, label: 'ゲーム', msg: ['ゲーム企画。歓声が聞こえる。'] },
    { x: 8, y: 15, label: '展示', msg: ['展示企画。'] },
    { x: 21, y: 15, label: '救護', msg: ['救護の部屋。ばんそうこうと保冷剤のストックを確認。'] },
    { x: 24, y: 15, label: '落とし物', msg: ['落とし物の一時置き場。届いたものは本部に回す。'] },
  ],
  props: [
    { type: 'counter-sign', x: 17, y: 15, w: 2, label: 'インフォメーション', msg: ['インフォメーション。パンフレットの残りが少なくなってきた。'] },
  ],
});

const ICHI3 = indoor({
  id: 'ichi3', name: '第一校舎 3F', building: 'ichi', floor: 3,
  ascii: `
    ############################
    #RRRR...............SRRRRRR#
    #RRRd................dRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..dRRRRR#
    #RRRd..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..dRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRd..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRd..OOOOOOOOOOOO..dRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRRS.OOOOOOOOOOOO..RRRRRR#
    #............S.............#
    #..........................#
    #RdRRRdRRRdRRRdRRRdRRRdRRdR#
    #RRRRRRRRRRRRRRRRRRRRRRRRRR#
    ############################`,
  // 階段は 3 か所（南西・中央・北東）。同じ id の階段どうしがつながる
  stairs: [
    { id: 'ne', x: 20, y: 1, spawn: { x: 20, y: 2 } },
    { id: 'sw', x: 5, y: 12, spawn: { x: 6, y: 12 } },
    { id: 'c', x: 13, y: 13, spawn: { x: 13, y: 14 } },
  ],
  doors: [
    { x: 4, y: 2, label: '展示', msg: ['展示企画の教室。写真や模型が並んでいる。'] },
    { x: 4, y: 5, label: '展示', msg: ['展示企画。じっくり見ている人が多い。'] },
    { x: 4, y: 8, label: '謎解き', msg: ['謎解き企画。廊下まで行列ができている。'] },
    { x: 4, y: 10, label: '休憩室', msg: ['休憩室。ここは静か。'] },
    { x: 21, y: 2, label: '体験', msg: ['体験企画。小さな子どもたちに大人気。'] },
    { x: 21, y: 4, label: '展示', msg: ['展示企画。'] },
    { x: 21, y: 6, label: 'お手洗い', msg: ['お手洗い。'] },
    { x: 21, y: 10, label: 'ゲーム', msg: ['大きめの教室でゲーム企画。楽しそうな声が聞こえる。'] },
    { x: 2, y: 15, label: '喫茶', msg: ['喫茶企画。コーヒーのいい香り。'] },
    { x: 6, y: 15, label: '展示', msg: ['展示企画。'] },
    { x: 10, y: 15, label: '体験', msg: ['体験企画。'] },
    { x: 14, y: 15, label: '展示', msg: ['展示企画。'] },
    { x: 18, y: 15, label: '喫茶', msg: ['喫茶企画。手作りのお菓子が並んでいる。'] },
    { x: 22, y: 15, label: 'ゲーム', msg: ['ゲーム企画。'] },
    { x: 25, y: 15, label: '展示', msg: ['展示企画。'] },
  ],
});

// 第一校舎 2F（3F と同じ骨組み。東の棟に診療所）
const ICHI2 = indoor({
  id: 'ichi2', name: '第一校舎 2F', building: 'ichi', floor: 2,
  ascii: `
    ############################
    #RRRR...............SRRRRRR#
    #RRRd................dRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..dRRRRR#
    #RRRd..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..dRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRd..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRR..OOOOOOOOOOOO..dRRRRR#
    #RRRR..OOOOOOOOOOOO..RRRRRR#
    #RRRRS.OOOOOOOOOOOO..RRRRRR#
    #............S.............#
    #..........................#
    #RdRRRdRRRdRRRdRRRdRRRdRRdR#
    #RRRRRRRRRRRRRRRRRRRRRRRRRR#
    ############################`,
  stairs: [
    { id: 'ne', x: 20, y: 1, spawn: { x: 20, y: 2 } },
    { id: 'sw', x: 5, y: 12, spawn: { x: 6, y: 12 } },
    { id: 'c', x: 13, y: 13, spawn: { x: 13, y: 14 } },
  ],
  doors: [
    { x: 4, y: 2, label: 'トーク', msg: ['トークショーの教室。笑い声が聞こえる。'] },
    { x: 4, y: 5, label: '展示', msg: ['展示企画。'] },
    { x: 4, y: 8, label: '体験', msg: ['体験企画。'] },
    { x: 21, y: 2, label: '展示', msg: ['展示企画。'] },
    { x: 21, y: 4, label: '喫茶', msg: ['喫茶企画。'] },
    { x: 21, y: 6, label: 'お手洗い', msg: ['お手洗い。'] },
    { x: 21, y: 10, label: '診療所', msg: ['診療所。具合の悪い人は、ここで休める。'] },
    { x: 2, y: 15, label: '展示', msg: ['展示企画。'] },
    { x: 6, y: 15, label: 'ゲーム', msg: ['ゲーム企画。'] },
    { x: 10, y: 15, label: '展示', msg: ['展示企画。'] },
    { x: 14, y: 15, label: '体験', msg: ['体験企画。'] },
    { x: 18, y: 15, label: '展示', msg: ['展示企画。'] },
    { x: 22, y: 15, label: 'トーク', msg: ['トーク企画。'] },
    { x: 25, y: 15, label: '喫茶', msg: ['喫茶企画。'] },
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

// 和泉ラーニングスクエア 1F（大教室 LS101 が屋内ステージ）
const LS1 = indoor({
  id: 'ls1', name: 'ラーニングスクエア 1F', building: 'ls', floor: 1,
  ascii: `
    ##########EE##########
    #...................S#
    #....................#
    #####..########..#####
    #....................#
    #.TTTTTTT....TTTTTTT.#
    #....................#
    #.TTTTTTT....TTTTTTT.#
    #....................#
    #.TTTTTTT....TTTTTTT.#
    #....................#
    #GGGGGGGGGGGGGGGGGGGG#
    #GGGGGGGGGGGGGGGGGGGG#
    ######################`,
  stairs: [{ x: 20, y: 1, spawn: { x: 19, y: 1 } }],
  links: [
    { x: 10, y: 0, to: { map: 'outdoor', x: 10, y: 42 } },
    { x: 11, y: 0, to: { map: 'outdoor', x: 10, y: 42 } },
  ],
  props: [
    { type: 'note', x: 1, y: 12, w: 20, h: 1, label: 'LS101 ステージ', msg: ['LS101 のステージ。照明がまぶしい。'] },
  ],
});

// メディア棟（東西に長い廊下）
const MEDIA1 = indoor({
  id: 'media1', name: 'メディア棟 1F', building: 'media', floor: 1,
  ascii: `
    ##############EE##############
    #...........................S#
    #............................#
    #RRdRRRRdRRRRRRRRRdRRRRdRRRRR#
    #RRRRRRRRRRRRRRRRRRRRRRRRRRRR#
    ##############################`,
  stairs: [{ x: 28, y: 1, spawn: { x: 27, y: 1 } }],
  links: [
    { x: 14, y: 0, to: { map: 'outdoor', x: 28, y: 39 } },
    { x: 15, y: 0, to: { map: 'outdoor', x: 28, y: 39 } },
  ],
  doors: [
    { x: 3, y: 3, label: '展示', msg: ['展示企画。'] },
    { x: 8, y: 3, label: '体験', msg: ['体験企画。'] },
    { x: 18, y: 3, label: '休憩室', msg: ['休憩室。'] },
    { x: 23, y: 3, label: 'お手洗い', msg: ['お手洗い。'] },
  ],
});

const MEDIA5 = indoor({
  id: 'media5', name: 'メディア棟 5F', building: 'media', floor: 5,
  ascii: `
    ##############################
    #RRRRRRRRRRRAbAAbARRRRRRRRRRR#
    #RRRRRRRRRRRPAAAAARRRRRRRRRRR#
    #RRdRRRRdRRRAAAAAARRRdRRRRdRR#
    #...........................S#
    #............................#
    #RRdRRRRdRRRRdRRRRdRRRRdRRRRR#
    #RRRRRRRRRRRRRRRRRRRRRRRRRRRR#
    #RRRRRRRRRRRRRRRRRRRRRRRRRRRR#
    ##############################`,
  stairs: [{ x: 28, y: 4, spawn: { x: 27, y: 4 } }],
  doors: [
    { x: 3, y: 3, label: '展示', msg: ['展示企画。'] },
    { x: 8, y: 3, label: '体験', msg: ['体験企画。'] },
    { x: 21, y: 3, label: '喫茶', msg: ['喫茶企画。'] },
    { x: 26, y: 3, label: '展示', msg: ['展示企画。'] },
    { x: 3, y: 6, label: 'ゲーム', msg: ['ゲーム企画。'] },
    { x: 8, y: 6, label: '展示', msg: ['写真の展示企画。壁いっぱいにパネルが並ぶ。'] },
    { x: 13, y: 6, label: '体験', msg: ['体験企画。'] },
    { x: 18, y: 6, label: 'トーク', msg: ['トーク企画。'] },
    { x: 23, y: 6, label: '展示', msg: ['展示企画。'] },
  ],
  props: [
    { type: 'note', x: 12, y: 1, w: 1, label: 'ラウンジ', msg: ['ラウンジ。窓からキャンパスが見下ろせる。'] },
  ],
});

export const MAPS = Object.fromEntries([buildOutdoor(), SHOKUDO1, SHOKUDO2, ICHI1, ICHI2, ICHI3, GAKKAN2_1, GAKKAN2_2, LS1, MEDIA1, MEDIA5].map((m) => [m.id, m]));

// 建物の階（まだ作っていない階は「用事がない」と表示する）
export const BUILDING_FLOORS = {
  shokudo: { name: '食堂', floors: [1, 2] },
  ichi: { name: '第一校舎', floors: [1, 2, 3, 4] },
  gakkan2: { name: '第二学生会館', floors: [1, 2] },
  ls: { name: 'ラーニングスクエア', floors: [1, 2, 3, 4, 5, 6] },
  media: { name: 'メディア棟', floors: [1, 2, 3, 4, 5, 6] },
};
