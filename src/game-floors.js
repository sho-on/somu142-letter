// 第一校舎・メディア棟・和泉ラーニングスクエアの各階（ブラウザと Node の両方から使う。DOM に触れない）
//
// パンフレットのフロアマップ（斜めから見た図）を、真上から見た形に直してから写した間取り。
// 外形・部屋の数と並び・階段とエレベーターとお手洗いの位置・入口は、図に合わせている。
// 教室番号やサークル名は出さず、扉の札は企画のジャンルだけにする。
//
// 間取りは plan() の中で、四角を塗り重ねて作る。
//   floor  … 床（. のほか A 明るい床 / O 吹き抜け / G 舞台 などのタイルも塗れる）
//   out    … 建物の外（_）
//   room   … 中に入れない部屋。扉の位置と札を一緒に決める。札が「お手洗い」ならお手洗いの色になる
//   stair  … 階段（S）。lift … エレベーター（V）。どちらも乗ると階を選べる。同じ id どうしがつながる
//   exit   … 外への出口（E）
// 最後に、建物の外（_）のうち中に接しているマスを、自動で外壁（#）にする。

// 階ごとの企画ジャンルの数（第142回明大祭公式サイトの企画一覧を、建物・階ごとに数えたもの）。
// ジャンル名はゲーム内の札の言葉に直している（参加体験→体験、音楽→ライブ、ゲスト→トーク）。
// 札の数より部屋が多い階は、残りを「空き教室」にする。
const FLOOR_GENRES = {
  ichi1: { 休憩室: 1 },
  ichi2: { トーク: 6, 体験: 2, 喫茶: 2, 休憩室: 1 },
  ichi3: { 体験: 7, 喫茶: 2, 展示: 2, 休憩室: 1 },
  ichi4: { 体験: 2, 喫茶: 3, 展示: 3, パフォーマンス: 1, 休憩室: 1 },
  media1: { 休憩室: 1 },
  media3: { トーク: 1, パフォーマンス: 1 },
  media4: { 体験: 4, 展示: 2, 休憩室: 1 },
  media5: { 体験: 4, 展示: 6 },
  media6: { 体験: 3, 展示: 4 },
  ls2: { 体験: 1, 展示: 2, ライブ: 2 },
  ls3: { 展示: 3 },
  ls4: { ダンス: 1, パフォーマンス: 1, 体験: 2, 展示: 2, ライブ: 3 },
  ls5: { パフォーマンス: 1, 体験: 1, 展示: 3, ライブ: 5 },
  ls6: { トーク: 1, ライブ: 1 },
};

// 同じジャンルが隣どうしに固まらないよう、多いジャンルから一つずつ順に取り出して並べる
export function genrePool(counts = {}) {
  const left = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const pool = [];
  while (left.some(([, n]) => n > 0)) for (const e of left) if (e[1] > 0) { pool.push(e[0]); e[1]--; }
  return pool;
}

const ROOM_MSG = {
  展示: '展示企画。写真やパネルが並んでいる。',
  体験: '体験企画。にぎやかな声が聞こえる。',
  喫茶: '喫茶企画。いい香りがする。',
  休憩室: '休憩室。ひと休みしている人が多い。',
  トーク: 'トーク企画。笑い声が聞こえる。',
  ライブ: 'ライブ企画。演奏の音が廊下まで響いている。',
  パフォーマンス: 'パフォーマンス企画。拍手が聞こえる。',
  ダンス: 'ダンス企画。音楽に合わせて床が少し揺れている。',
  お手洗い: 'お手洗い。',
  講義室: '大きな講義室。今日は使っていない。',
  空き教室: 'この教室は、今日は使っていない。',
  診療所: '診療所。具合の悪い人は、ここで休める。',
  救護: '救護の部屋。ばんそうこうと保冷剤のストックを確認。',
  落とし物: '落とし物の一時置き場。届いたものは総合インフォメーションに回す。',
};

function plan(meta, build) {
  const { w, h } = meta;
  const g = Array.from({ length: h }, () => Array(w).fill('_'));
  const roomId = new Array(w * h).fill(-1);
  const doors = [], stairs = [], links = [], props = [];
  let rooms = 0;
  const pool = genrePool(FLOOR_GENRES[meta.id]);
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const fill = (x, y, ww, hh, t) => {
    for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (inb(i, j)) g[j][i] = t;
  };
  const p = {
    floor: (x, y, ww, hh, t = '.') => fill(x, y, ww, hh, t),
    out: (x, y, ww, hh) => fill(x, y, ww, hh, '_'),
    tile: (x, y, t) => fill(x, y, 1, 1, t),
    // label を省くと、その階の企画のジャンルを順に割り当てる（尽きたら空き教室）
    room(x, y, ww, hh, door, label) {
      label ??= pool.shift() ?? '空き教室';
      const id = rooms++;
      fill(x, y, ww, hh, label === 'お手洗い' ? 'U' : 'R');
      for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (inb(i, j)) roomId[j * w + i] = id;
      if (door) {
        g[door[1]][door[0]] = 'd';
        doors.push({ x: door[0], y: door[1], label, msg: [ROOM_MSG[label] ?? `${label}。`] });
      }
    },
    stair(id, x, y, spawn) { g[y][x] = 'S'; stairs.push({ id, x, y, spawn: { x: spawn[0], y: spawn[1] } }); },
    lift(id, x, y, spawn) { g[y][x] = 'V'; stairs.push({ id, x, y, spawn: { x: spawn[0], y: spawn[1] }, lift: true }); },
    exit(x, y, to) { g[y][x] = 'E'; links.push({ x, y, to }); },
    prop(o) { props.push(o); },
  };
  build(p);
  // 外壁
  const inside = (x, y) => inb(x, y) && g[y][x] !== '_' && g[y][x] !== '#';
  const walls = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g[y][x] !== '_') continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy)) { near = true; break; }
      if (near) walls.push([x, y]);
    }
  }
  for (const [x, y] of walls) g[y][x] = '#';
  return { ...meta, tiles: g.map((r) => r.join('')), roomId, doors, stairs, links, props };
}

// ---------------------------------------------------------------- 第一校舎
// 南北に長い建物。まん中やや西に吹き抜け、南東に東へ張り出した部屋。1F・2F は北へ大きく広がる。
// 階段: 南西（sw）・吹き抜けの南（c）・吹き抜けの北（ne）。エレベーター: 吹き抜けの南（evs）と北（evn）
const ICHI_W = 33, ICHI_H = 40;

// 2F〜4F に共通の、吹き抜けのまわり（西の廊下・東の廊下・南の帯）と南の廊下
function ichiCore(p, { top }) {
  p.floor(7, top, 10, 31 - top + 1);      // 西の廊下〜東の廊下（吹き抜けを含む枠）
  p.floor(9, 17, 6, 11, 'O');             // 吹き抜け
  p.floor(5, 29, 2, 3);                   // 南西の階段のまわり
  p.floor(1, 32, 31, 2);                  // 南の廊下
  p.stair('sw', 5, 30, [6, 30]);
  p.lift('evs', 14, 30, [13, 30]);
  p.stair('c', 16, 30, [16, 29]);
  p.stair('ne', 13, 15, [13, 16]);
  p.lift('evn', 11, 15, [11, 16]);
}

// 東の張り出し（面取りした北東の角）と、その東の小部屋
function ichiAnnex(p, label) {
  p.room(22, 25, 8, 7, [25, 31], label);
  p.out(28, 25, 2, 1); p.out(29, 26, 1, 1);
  p.room(30, 29, 2, 3, [30, 31]);
}

const ICHI1 = plan({ id: 'ichi1', name: '第一校舎 1F', building: 'ichi', floor: 1, w: ICHI_W, h: ICHI_H }, (p) => {
  p.floor(1, 1, 21, 24);                  // 北の広いホールと北東のホール（L 字）
  p.floor(1, 25, 24, 11);                 // 南の広がり
  p.floor(9, 17, 6, 11, 'A');             // 吹き抜けの底
  // 西の小部屋
  p.room(1, 8, 6, 7, [6, 11], '休憩室');
  p.room(1, 15, 6, 3, [6, 16], '救護');
  p.room(1, 18, 4, 7, [4, 21]);
  p.room(1, 28, 3, 4, [3, 29]);
  p.room(1, 32, 3, 4, [3, 33], '落とし物');
  // 南: お手洗いの並び
  p.room(18, 28, 6, 4, [20, 28], 'お手洗い');
  p.stair('sw', 5, 30, [6, 30]);
  p.lift('evs', 14, 30, [13, 30]);
  p.stair('c', 16, 30, [16, 29]);
  p.stair('ne', 13, 15, [13, 16]);
  p.lift('evn', 11, 15, [11, 16]);
  p.exit(19, 36, { map: 'outdoor', x: 39, y: 37 });
  p.exit(20, 36, { map: 'outdoor', x: 39, y: 37 });
  for (const [x, y] of [[4, 4], [5, 4], [16, 4], [17, 4], [19, 12], [19, 20]]) p.tile(x, y, 'b');
  p.tile(1, 1, 'P'); p.tile(21, 1, 'P');
  p.prop({ type: 'counter-sign', x: 15, y: 34, w: 2, label: '受付', msg: ['校舎の受付。パンフレットの残りが少なくなってきた。'] });
  p.tile(15, 34, 'C'); p.tile(16, 34, 'C');
});

const ICHI2 = plan({ id: 'ichi2', name: '第一校舎 2F', building: 'ichi', floor: 2, w: ICHI_W, h: ICHI_H }, (p) => {
  ichiCore(p, { top: 13 });
  p.room(1, 1, 11, 12, [8, 12], '講義室');
  p.room(12, 1, 10, 12, [15, 12], '講義室');
  p.room(1, 13, 6, 8, [6, 16]);
  p.room(1, 21, 6, 8, [6, 24]);
  p.room(1, 29, 4, 3, [4, 29]);
  p.room(17, 13, 5, 4, [17, 14]);
  p.room(17, 17, 5, 4, [17, 18]);
  p.room(17, 21, 5, 4, [17, 22]);
  p.room(17, 25, 5, 4, [17, 26], 'お手洗い');
  p.room(17, 29, 5, 3, [17, 29], 'お手洗い');
  ichiAnnex(p, '診療所');
  // 南: 西寄りは外のテラス
  p.room(1, 34, 6, 2, [3, 34]);
  p.room(11, 34, 3, 2, [12, 34]);
  for (const [x0, x1] of [[14, 17], [18, 22], [23, 26], [27, 31]]) p.room(x0, 34, x1 - x0 + 1, 5, [x0 + 1, 34]);
});

const ICHI3 = plan({ id: 'ichi3', name: '第一校舎 3F', building: 'ichi', floor: 3, w: ICHI_W, h: ICHI_H }, (p) => {
  ichiCore(p, { top: 11 });
  p.floor(1, 11, 21, 2);                  // 北の廊下
  p.room(1, 13, 6, 8, [6, 16]);
  p.room(1, 21, 6, 4, [6, 22]);
  p.room(1, 25, 6, 4, [6, 26]);
  p.room(1, 29, 4, 3, [4, 29]);
  p.room(17, 13, 5, 4, [17, 14]);
  p.room(17, 17, 5, 4, [17, 18]);
  p.room(17, 21, 5, 4, [17, 22]);
  p.room(17, 25, 5, 4, [17, 26], 'お手洗い');
  p.room(17, 29, 5, 3, [17, 29], 'お手洗い');
  ichiAnnex(p, '展示');
  for (const [x0, x1] of [[1, 3], [4, 6], [7, 8], [9, 11], [12, 15], [16, 19], [20, 23], [24, 27], [28, 31]]) p.room(x0, 34, x1 - x0 + 1, 5, [x0 + 1, 34]);
});

const ICHI4 = plan({ id: 'ichi4', name: '第一校舎 4F', building: 'ichi', floor: 4, w: ICHI_W, h: ICHI_H }, (p) => {
  ichiCore(p, { top: 12 });
  p.room(1, 12, 6, 7, [6, 15]);
  p.room(1, 19, 6, 6, [6, 21]);
  p.room(1, 25, 6, 4, [6, 26]);
  p.room(1, 29, 4, 3, [4, 29]);
  p.room(17, 12, 5, 7, [17, 15]);
  p.room(17, 19, 5, 6, [17, 21]);
  p.room(17, 25, 5, 4, [17, 26], 'お手洗い');
  p.room(17, 29, 5, 3, [17, 29], 'お手洗い');
  ichiAnnex(p);
  for (const [x0, x1] of [[1, 6], [7, 11], [12, 15], [16, 19], [20, 23], [24, 27], [28, 31]]) p.room(x0, 34, x1 - x0 + 1, 5, [x0 + 1, 34]);
});

// ---------------------------------------------------------------- メディア棟
// 東西に長い建物。上の階は北に教室の列、中央に東西の廊下（光庭・エレベーター・階段・エスカレーター・お手洗い）、南に教室の列。
// 1F〜3F は形が不規則。エレベーター（ev）は西寄り、階段（c）はそのすぐ東。入口は 1F の東。
const MEDIA_W = 40, MEDIA_H = 17;

function mediaUpper(p, north, south, middle) {
  p.floor(1, 1, 38, 15);
  for (const [x0, x1] of north) p.room(x0, 1, x1 - x0 + 1, 4, [Math.floor((x0 + x1) / 2), 4]);
  for (const [x0, x1] of south) p.room(x0, 11, x1 - x0 + 1, 5, [Math.floor((x0 + x1) / 2), 11]);
  p.lift('ev', 7, 7, [8, 7]);
  p.stair('c', 12, 8, [12, 9]);
  p.floor(16, 7, 7, 2, 'Y');
  p.room(25, 6, 6, 4, [27, 9], 'お手洗い');
  middle?.(p);
}

const MEDIA_NORTH10 = [[1, 4], [5, 8], [9, 12], [13, 16], [17, 19], [20, 23], [24, 27], [28, 31], [32, 34], [35, 38]];
const MEDIA_SOUTH8 = [[1, 3], [4, 7], [15, 18], [19, 22], [23, 26], [27, 29], [30, 33], [34, 38]];

const MEDIA1 = plan({ id: 'media1', name: 'メディア棟 1F', building: 'media', floor: 1, w: MEDIA_W, h: MEDIA_H }, (p) => {
  p.floor(1, 1, 38, 15);
  p.out(1, 1, 7, 2);                      // 北西の角は外
  p.room(31, 1, 8, 6, [31, 4], '休憩室');
  p.room(23, 10, 16, 6, [25, 10]);
  p.room(18, 12, 5, 4, [20, 12], 'お手洗い');
  p.floor(14, 13, 3, 2, 'Y');
  p.lift('ev', 7, 8, [8, 8]);
  p.stair('c', 12, 8, [12, 9]);
  for (const y of [7, 8]) p.exit(39, y, { map: 'outdoor', x: 38, y: 50 }); // 入口は東（北東と南東の部屋のあいだの通路の先）
  for (const [x, y] of [[4, 5], [5, 5], [26, 6], [27, 6]]) p.tile(x, y, 'b');
  p.tile(9, 1, 'P'); p.tile(29, 1, 'P');
});

const MEDIA2 = plan({ id: 'media2', name: 'メディア棟 2F', building: 'media', floor: 2, w: MEDIA_W, h: MEDIA_H }, (p) => {
  p.floor(9, 1, 30, 15);
  p.floor(7, 7, 2, 3);                    // 西へ突き出した廊下
  p.out(9, 10, 6, 6);                     // 南西は外
  p.room(9, 1, 4, 6, [10, 6]);
  p.room(13, 1, 6, 6, [15, 6]);
  p.room(19, 1, 10, 6, [23, 6]);
  p.room(30, 1, 9, 6, [33, 6], '講義室');
  p.floor(17, 8, 5, 1, 'Y');
  p.room(24, 12, 6, 4, [26, 12], 'お手洗い');
  p.lift('ev', 7, 8, [8, 8]);
  p.stair('c', 12, 8, [12, 9]);
});

const MEDIA3 = plan({ id: 'media3', name: 'メディア棟 3F', building: 'media', floor: 3, w: MEDIA_W, h: MEDIA_H }, (p) => {
  p.floor(1, 1, 38, 15);
  p.out(1, 10, 14, 6);                    // 南西は外
  p.room(1, 1, 8, 6, [4, 6], '講義室');
  p.room(9, 1, 11, 6, [14, 6], '講義室');
  p.room(20, 1, 9, 6, [24, 6]);
  p.room(31, 1, 8, 7, [31, 4]);
  p.room(31, 8, 8, 8, [31, 11]);
  p.room(15, 10, 9, 6, [19, 10]);
  p.room(24, 10, 5, 6, [26, 10], 'お手洗い');
  p.floor(16, 8, 7, 1, 'Y');
  p.lift('ev', 7, 8, [8, 8]);
  p.stair('c', 12, 8, [12, 9]);
});

const MEDIA4 = plan({ id: 'media4', name: 'メディア棟 4F', building: 'media', floor: 4, w: MEDIA_W, h: MEDIA_H }, (p) => {
  mediaUpper(p, [[1, 4], [5, 8], [9, 12], [13, 16], [17, 19], [20, 23], [24, 27], [28, 32], [33, 38]],
    [[1, 7], [8, 15], [16, 22], [23, 29], [30, 38]], (q) => {
      q.floor(1, 6, 6, 4, 'A');
      q.floor(31, 5, 8, 6, 'A');
      q.prop({ type: 'note', x: 1, y: 6, label: 'A ラウンジ', msg: ['4F の A ラウンジ。'] });
      q.prop({ type: 'note', x: 38, y: 7, label: 'B ラウンジ', msg: ['4F の B ラウンジ。この先の連絡通路は、今日は通れない。'] });
    });
});

const MEDIA5 = plan({ id: 'media5', name: 'メディア棟 5F', building: 'media', floor: 5, w: MEDIA_W, h: MEDIA_H }, (p) => {
  mediaUpper(p, MEDIA_NORTH10, MEDIA_SOUTH8, (q) => {
    q.floor(2, 6, 5, 4, 'O');
    q.floor(31, 6, 6, 4, 'O');
    q.floor(8, 11, 7, 5, 'A');            // ラウンジ（南の窓まで開けている）
    q.tile(9, 14, 'b'); q.tile(10, 14, 'b'); q.tile(12, 14, 'b'); q.tile(13, 14, 'b');
    q.prop({ type: 'note', x: 8, y: 15, label: 'ラウンジ', msg: ['5F のラウンジ。南の窓からキャンパスが見下ろせる。'] });
  });
});

const MEDIA6 = plan({ id: 'media6', name: 'メディア棟 6F', building: 'media', floor: 6, w: MEDIA_W, h: MEDIA_H }, (p) => {
  mediaUpper(p, MEDIA_NORTH10, MEDIA_SOUTH8, (q) => {
    q.floor(2, 6, 5, 4, 'O');
    q.floor(31, 6, 6, 4, 'O');
    q.floor(8, 11, 7, 5, 'O');            // 5F のラウンジの吹き抜け
  });
});

// ---------------------------------------------------------------- 和泉ラーニングスクエア
// 東西に長い建物。東の端にエレベーター（ev）と階段（e）とお手洗い、まん中に各階をつなぐ階段（c）。
// 1F は西に六角形の大教室 LS101（屋内ステージ）、東にセンターアゴラ。入口は北。
const LS_W = 37, LS_H = 13;

function lsEast(p, { wc = [33, 2, 3, 4], lift = [32, 7], stair = [34, 9] } = {}) {
  p.room(wc[0], wc[1], wc[2], wc[3], [wc[0], wc[1] + wc[3] - 1], 'お手洗い');
  p.lift('ev', lift[0], lift[1], [lift[0] - 1, lift[1]]);
  p.stair('e', stair[0], stair[1], [stair[0] - 1, stair[1]]);
}

const LS1 = plan({ id: 'ls1', name: 'ラーニングスクエア 1F', building: 'ls', floor: 1, w: LS_W, h: 16 }, (p) => {
  p.floor(1, 1, 35, 14);
  // LS101（六角形。斜めの壁は段々で表す）
  p.floor(1, 2, 16, 12, '#');
  p.floor(6, 3, 10, 1); p.floor(3, 4, 13, 1); p.floor(2, 5, 14, 6); p.floor(3, 11, 13, 1); p.floor(6, 12, 10, 1);
  p.floor(16, 4, 1, 1); p.floor(16, 11, 1, 1);                 // LS101 の出入口
  p.floor(2, 5, 2, 6, 'G');                                    // 舞台（西の壁ぎわ）
  for (const x of [6, 8, 10, 12]) { p.floor(x, 4, 1, 2, 'T'); p.floor(x, 10, 1, 2, 'T'); }
  p.floor(19, 2, 10, 5, 'A');                                  // センターアゴラ
  p.room(17, 8, 5, 6, [19, 8], 'お手洗い');
  p.floor(26, 11, 4, 2, 'Y');
  p.stair('c', 25, 6, [25, 7]);
  p.lift('ev', 32, 9, [31, 9]);
  p.stair('e', 34, 11, [33, 11]);
  p.exit(22, 0, { map: 'outdoor', x: 12, y: 49 });
  p.exit(23, 0, { map: 'outdoor', x: 12, y: 49 });
  for (const [x, y] of [[21, 4], [22, 4], [26, 3], [27, 3]]) p.tile(x, y, 'b');
  p.prop({ type: 'note', x: 9, y: 2, label: 'LS101', msg: ['大教室 LS101。西の壁ぎわが屋内ステージになっている。'] });
  p.prop({ type: 'note', x: 24, y: 1, label: 'センターアゴラ', msg: ['センターアゴラ。吹き抜けの広場で、ひと休みする人が多い。'] });
});

const LS2 = plan({ id: 'ls2', name: 'ラーニングスクエア 2F', building: 'ls', floor: 2, w: LS_W, h: LS_H }, (p) => {
  p.floor(1, 1, 35, 11);
  for (const [x0, x1] of [[1, 4], [5, 7], [8, 10], [11, 14]]) p.room(x0, 1, x1 - x0 + 1, 3, [Math.floor((x0 + x1) / 2), 3]);
  p.room(1, 5, 7, 7, [4, 5], '講義室');
  p.room(8, 5, 7, 7, [11, 5], '講義室');
  p.floor(15, 1, 7, 7, 'A');
  p.floor(22, 2, 9, 6, 'O');
  p.room(18, 8, 5, 4, [20, 8]);
  p.floor(25, 10, 4, 2, 'Y');
  p.stair('c', 17, 4, [17, 5]);
  lsEast(p);
  p.prop({ type: 'note', x: 15, y: 1, label: '2F アゴラ', msg: ['2F のアゴラ。下のセンターアゴラが見下ろせる。'] });
});

const LS3 = plan({ id: 'ls3', name: 'ラーニングスクエア 3F', building: 'ls', floor: 3, w: LS_W, h: LS_H }, (p) => {
  p.floor(1, 1, 35, 11);
  p.room(1, 1, 3, 3, [2, 3]);
  p.room(4, 1, 3, 3, [5, 3]);
  p.floor(1, 4, 15, 4, 'A');                                   // ラーニングプラザ
  for (const [x, y] of [[3, 5], [7, 5], [11, 5], [5, 6], [9, 6]]) p.tile(x, y, 'T');
  p.floor(16, 1, 15, 5, 'O');
  p.room(1, 8, 3, 4, [2, 8]);
  p.room(4, 8, 4, 4, [5, 8]);
  p.out(8, 10, 2, 2);
  p.room(10, 8, 4, 4, [11, 8]);
  p.room(14, 8, 4, 4, [15, 8]);
  p.floor(18, 9, 4, 3, 'O');
  p.floor(25, 10, 4, 2, 'Y');
  p.stair('c', 26, 7, [26, 8]);
  lsEast(p);
  p.prop({ type: 'note', x: 1, y: 4, label: 'ラーニングプラザ', msg: ['ラーニングプラザ。丸いテーブルで勉強や打ち合わせができる。'] });
  p.prop({ type: 'note', x: 35, y: 1, msg: ['この先の連絡通路は、今日は通れない。'] });
});

const LS4 = plan({ id: 'ls4', name: 'ラーニングスクエア 4F', building: 'ls', floor: 4, w: LS_W, h: LS_H }, (p) => {
  p.floor(1, 1, 35, 11);
  for (const [x0, x1] of [[1, 3], [4, 7], [8, 11], [12, 15]]) p.room(x0, 1, x1 - x0 + 1, 3, [Math.floor((x0 + x1) / 2), 3]);
  p.out(16, 1, 6, 3);
  p.room(22, 1, 5, 3, [24, 3]);
  p.out(27, 1, 4, 3);
  p.room(31, 1, 5, 3, [32, 3]);
  p.room(1, 6, 9, 6, [5, 6], '講義室');
  p.room(10, 6, 8, 6, [13, 6], '講義室');
  p.room(18, 6, 4, 6, [19, 6]);
  p.floor(22, 7, 1, 2, 'Y');
  p.floor(24, 4, 8, 6, 'A');                                   // 4F アゴラ
  p.floor(26, 11, 4, 1, 'Y');
  p.stair('c', 27, 7, [27, 8]);
  lsEast(p, { wc: [33, 4, 3, 4] });
  p.prop({ type: 'note', x: 24, y: 4, label: '4F アゴラ', msg: ['4F のアゴラ。'] });
});

function lsUpper(p, north) {
  p.floor(1, 1, 35, 11);
  p.out(1, 1, 35, 3);
  for (const [x0, x1] of north) p.room(x0, 1, x1 - x0 + 1, 3, [Math.floor((x0 + x1) / 2), 3]);
  p.room(1, 6, 10, 6, [5, 6], '講義室');
  p.room(11, 6, 10, 6, [15, 6], '講義室');
  p.floor(26, 6, 4, 3, 'O');
  p.floor(26, 11, 4, 1, 'Y');
  p.stair('c', 25, 7, [24, 7]);
  lsEast(p, { wc: [33, 4, 3, 4] });
}

const LS5 = plan({ id: 'ls5', name: 'ラーニングスクエア 5F', building: 'ls', floor: 5, w: LS_W, h: LS_H }, (p) => {
  lsUpper(p, [[1, 3], [4, 7], [15, 18], [19, 22]]);
});

const LS6 = plan({ id: 'ls6', name: 'ラーニングスクエア 6F', building: 'ls', floor: 6, w: LS_W, h: LS_H }, (p) => {
  lsUpper(p, [[1, 3], [4, 7], [15, 18], [19, 22], [23, 25]]);
});

export const FLOOR_PLANS = [ICHI1, ICHI2, ICHI3, ICHI4, MEDIA1, MEDIA2, MEDIA3, MEDIA4, MEDIA5, MEDIA6, LS1, LS2, LS3, LS4, LS5, LS6];
