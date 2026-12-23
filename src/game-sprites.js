// ドット絵（外部画像は使わず、起動時に一度だけ小さな canvas へ描いておく）

export const T = 16; // 1 マスの大きさ（ゲーム内ピクセル）

export const COLORS = {
  mint: '#86c9bb', mintDark: '#4f9c8c', mintDeep: '#2f7d6f', mintLight: '#d3eee8',
  pink: '#f3b6c2', pinkDark: '#d98799', pinkLight: '#fbe3e8',
  lilac: '#beaecc', lilacDark: '#8f7aa8', lilacLight: '#ebe5f1',
  purple: '#7b5aa6', purpleDark: '#5b3f82',
  ink: '#3b3b44', paper: '#fffdf8',
};

// 乱数（毎回同じ模様になるように種つき）
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

// 部屋（R・U）のふち。edges は隣が別の部屋か部屋でない側
function roomEdges(px, edges, c) {
  if (edges.up) px(c, 0, 0, T, 2);
  if (edges.down) px(c, 0, 14, T, 2);
  if (edges.left) px(c, 0, 0, 2, T);
  if (edges.right) px(c, 14, 0, 2, T);
}

// ---------------------------------------------------------------- 地面のタイル
// edges … 吹き抜け（O）のふちのうち、廊下に接している側 { up, down, left, right }
// 建物ごとの内装。写真で確かめた建物だけ。ほかの建物はいつもの色
//   ラーニングスクエア: 白い床と壁、木の枠のガラス張りの部屋（中は赤・橙・黄）、ガラスの手すり
const BUILDING_THEME = {
  ls: {
    floor: '#ecebe7', floorLine: '#dedcd6', wall: '#b9bbbd', wallTop: '#d6d8da',
    wood: '#c98d55', woodDark: '#a8703f', glass: ['#e9a08f', '#f0bf86', '#f2dc8e', '#f3efe6'],
    rail: '#9fc3cf', railTop: '#e4f1f5', railPost: '#7f8a90',
    festive: ['#f4a3c0', '#c8b3e6', '#9fdcc4'], // 明大祭の飾り（三角旗・垂れ幕）の色
  },
};
// 食堂（各階の共通）: 灰色の石のタイルの床、白い壁、明るい木のテーブルと黄緑の椅子。階ごとの違いは下で上書き
BUILDING_THEME.shokudo = {
  floor: '#bdb9b2', floorLine: '#aaa69f', floorTile: 8, wall: '#ece9e2', wallTop: '#f8f6f1',
  wood: '#c9a77c', woodDark: '#a88659', table: '#eee2cc', tableEdge: '#d2c1a2', chair: '#a9c84a', chairDark: '#86a533',
};
// 食堂 1F: 木の床、明るい木のテーブルと黒い椅子、ベージュのソファ席
BUILDING_THEME.shokudo1 = {
  ...BUILDING_THEME.shokudo,
  floor: '#b97a45', floorLine: '#9f6434', floorTile: 0, plank: '#c98d56',
  chair: '#3a3a3e', chairDark: '#232326', stair: '#e6ded0', stairDark: '#b9ad99', sofa: '#d3c3a8', sofaDark: '#b5a283',
};
// 食堂 2F: 濃い色の木の床、灰色がかったテーブルと黒い椅子、キャメルのソファ、こげ茶の植え込みの箱
BUILDING_THEME.shokudo2 = {
  ...BUILDING_THEME.shokudo1,
  floor: '#6e4b33', floorLine: '#5a3c28', plank: '#7f5a3f', stair: '#d8cfc0', stairDark: '#a99d8a',
  table: '#cfcac0', tableEdge: '#aaa59b', sofa: '#c49a68', sofaDark: '#a37a4b', planter: '#4a3426',
};
// 食堂 3F: 灰色の石のタイルの床、明るい木のテーブル、オレンジと青灰色の椅子、紺のソファ席
BUILDING_THEME.shokudo3 = {
  ...BUILDING_THEME.shokudo,
  floor: '#aaa49c', floorLine: '#97918a',
  table: '#e2cfae', tableEdge: '#c4ad87',
  chairs: [['#e0784a', '#bb5a31'], ['#8fa6b4', '#6f8796']],
  sofa: '#2f3a55', sofaDark: '#c9a77c',
};
let theme = null;

export function drawTile(ctx, t, x, y, seed, edges = {}) {
  const r = rng(seed);
  const px = (c, i, j, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, w, h); };
  if (t === 'J') t = 'S'; // 1 階分の階段も、見た目は階段（向きの矢印は renderMapLayer で重ねる）
  if (theme && drawThemedTile(px, t, edges, theme, ctx, x, y, seed)) return;
  switch (t) {
    case 'g': case 't': {
      px('#a9d9a0', 0, 0, T, T);
      for (let k = 0; k < 7; k++) px(r() < .5 ? '#93c98a' : '#bfe5b5', Math.floor(r() * 15), Math.floor(r() * 15), 1, 2);
      if (t === 't') {
        px('#7a5a3e', 7, 10, 2, 5);
        px('#4f9c6a', 2, 1, 12, 10);
        px('#4f9c6a', 1, 3, 14, 6);
        px('#6fbb83', 3, 2, 8, 6);
        px('#8fd29d', 5, 3, 3, 2);
        px('#3f7d55', 3, 10, 10, 1);
      }
      break;
    }
    case 'p': case 'D': {
      px('#efe9e0', 0, 0, T, T);
      px('#e2dbd0', 0, 15, T, 1); px('#e2dbd0', 15, 0, 1, T);
      if (r() < .3) px('#e6dfd4', Math.floor(r() * 12) + 2, Math.floor(r() * 12) + 2, 2, 1);
      break;
    }
    case 'F': { // 人工芝のグラウンド
      px('#4cb84a', 0, 0, T, T);
      if (r() < .5) px('#5cc65a', Math.floor(r() * 14), Math.floor(r() * 14), 2, 1);
      break;
    }
    case 'c': { // テニスコート（青い面と、まわりの緑）
      px('#3f8fc9', 0, 0, T, T);
      break;
    }
    case 'f': { // 緑のネットのフェンス
      px('#4cb84a', 0, 0, T, T);
      px('#2f7d45', 0, 0, T, T);
      for (let k = 0; k < T; k += 3) { px('#4f9c64', k, 0, 1, T); px('#4f9c64', 0, k, T, 1); }
      px('#1f5a31', 0, 0, T, 1); px('#1f5a31', 0, 0, 1, T);
      break;
    }
    case 'k': { // 板張りのデッキ（ラーニングスクエアの前の広場）。濃い灰色の板が横に並ぶ
      px('#8a8c8e', 0, 0, T, T);
      px('#77797c', 0, 3, T, 1); px('#77797c', 0, 7, T, 1); px('#77797c', 0, 11, T, 1); px('#77797c', 0, 15, T, 1);
      px('#9a9c9e', Math.floor(r() * 10), 1 + Math.floor(r() * 4) * 4, 5, 1);
      break;
    }
    case 'q': {
      px('#f6efe6', 0, 0, T, T);
      px('#eadfd2', 0, 7, T, 1); px('#eadfd2', 7, 0, 1, T);
      px('#eadfd2', 0, 15, T, 1); px('#eadfd2', 15, 0, 1, T);
      break;
    }
    case 'h': {
      px('#a9d9a0', 0, 0, T, T);
      px('#5aa86e', 0, 3, T, 12);
      px('#78c08a', 1, 2, 14, 9);
      for (let k = 0; k < 6; k++) px('#94d2a2', Math.floor(r() * 13) + 1, Math.floor(r() * 7) + 3, 2, 1);
      px('#468a59', 0, 14, T, 2);
      break;
    }
    case 'n': {
      px('#cfe3dc', 0, 0, T, T);
      for (let k = -T; k < T; k += 4) for (let i = 0; i < T; i++) { const j = i + k; if (j >= 0 && j < T) px('#93aea5', i, j); }
      break;
    }
    // 屋内
    case 'G': { // 屋内ステージの床（板張り）
      px('#9a7352', 0, 0, T, T);
      px('#86613f', 0, 5, T, 1); px('#86613f', 0, 11, T, 1);
      px('#b08a64', Math.floor(r() * 10), 2, 5, 1);
      if (r() < .2) px('#f3b6c2', Math.floor(r() * 12) + 2, 8, 2, 1); // バミリ
      break;
    }
    case 'A': { // 吹き抜けの底のホール（1F）。天窓の光でほかの床より明るい
      px('#faf5ec', 0, 0, T, T);
      px('#efe7d8', 0, 15, T, 1); px('#efe7d8', 15, 0, 1, T);
      if (((x + y) / T) % 4 === 0) { px('#fffdf7', 2, 3, 3, 10); px('#fffdf7', 6, 1, 2, 12); }
      break;
    }
    case 'O': { // 吹き抜け（2F 以上）。手すりの向こうに下の階の床が見える。手すりは edges の側（廊下の側）にだけ描く
      px('#cfc6b6', 0, 0, T, T);
      px('#c3b9a8', 0, 15, T, 1); px('#c3b9a8', 15, 0, 1, T);
      if (r() < .15) px('#d8d0c1', Math.floor(r() * 10) + 3, Math.floor(r() * 10) + 3, 3, 1);
      const rail = '#7b5aa6', post = '#5e4485', top = '#a58bc6';
      if (edges.up) { px(rail, 0, 0, T, 3); px(top, 0, 0, T, 1); px(post, 3, 3, 1, 2); px(post, 11, 3, 1, 2); }
      if (edges.down) { px('#b3a998', 0, 10, T, 4); px(rail, 0, 13, T, 3); px(top, 0, 13, T, 1); }
      if (edges.left) { px(rail, 0, 0, 2, T); px(top, 0, 0, 1, T); }
      if (edges.right) { px(rail, 14, 0, 2, T); px(top, 15, 0, 1, T); }
      break;
    }
    case '.': case 'S': case 'E': {
      px('#f3ede2', 0, 0, T, T);
      px('#e7dfd1', 0, 15, T, 1); px('#e7dfd1', 15, 0, 1, T);
      if (t === 'S') {
        for (let k = 0; k < 4; k++) { px('#c9bfae', 1, 2 + k * 4, 14, 3); px('#a99f8e', 1, 4 + k * 4, 14, 1); }
      }
      if (t === 'E') { px('#cfe8e2', 2, 0, 12, T); px('#86c9bb', 2, 13, 12, 3); }
      break;
    }
    case '_': { // 建物の外（四角でない建物の形を出すための余白）。部屋のまわりの背景と同じ色・格子
      px('#4a4358', 0, 0, T, T);
      px('#524a62', 0, 0, T, 1); px('#524a62', 0, 0, 1, T);
      break;
    }
    case '#': {
      px('#6d6875', 0, 0, T, T);
      px('#837d8c', 0, 0, T, 2);
      break;
    }
    case 'U': { // お手洗い（中には入れない）。部屋のふちだけ線を引く
      px('#c9dde6', 0, 0, T, T);
      if ((x / T + y / T) % 4 === 0) { px('#9fbccb', 5, 3, 6, 4); px('#9fbccb', 6, 8, 4, 5); }
      roomEdges(px, edges, '#88a3b2');
      break;
    }
    case 'V': { // エレベーター
      drawTile(ctx, '.', x, y, seed);
      px('#8c8f96', 1, 1, 14, 14); px('#c9ccd2', 2, 2, 5, 13); px('#c9ccd2', 9, 2, 5, 13);
      px('#6d7077', 7, 2, 2, 13); px('#ffe08a', 7, 0, 2, 1);
      break;
    }
    case 'Z': { // エスカレーターの乗り口（金属の板）。上り・下りの矢印は renderMapLayer で重ねる
      px('#b7bcc3', 0, 0, T, T);
      px('#d7dbe0', 1, 1, 14, 14);
      for (let k = 2; k < 14; k += 2) px('#a3a9b1', k, 2, 1, 12);
      px('#5c6168', 0, 0, 1, T); px('#5c6168', 15, 0, 1, T);
      break;
    }
    case 'Y': { // エスカレーター（通れない）
      px('#9aa0a8', 0, 0, T, T);
      for (let k = 0; k < 4; k++) px('#c3c8cf', 1, 1 + k * 4, 14, 2);
      px('#5c6168', 0, 0, 1, T); px('#5c6168', 15, 0, 1, T);
      break;
    }
    case 'R': case 'd': {
      px('#b9b0c4', 0, 0, T, T);
      if (edges.room) roomEdges(px, edges, '#8f84a0');
      else { px('#a79db4', 0, 0, T, 1); px('#a79db4', 0, 0, 1, T); }
      if (t === 'R' && (x / T + y / T) % 3 === 0) px('#c8c0d2', 4, 5, 8, 6);
      if (t === 'd') {
        px('#b48a64', 3, 2, 10, 14);
        px('#9a7352', 3, 2, 10, 1);
        px('#e9d9c3', 5, 4, 6, 4);
        px('#6d5038', 11, 10, 1, 2);
      }
      break;
    }
    case 'T': case 'C': case 'b': case 'W': case 'X': case 'K': case 'P': {
      drawTile(ctx, '.', x, y, seed);
      if (t === 'T') { px('#c8a77f', 0, 3, T, 10); px('#b18f68', 0, 12, T, 2); px('#dcc09b', 0, 3, T, 2); }
      if (t === 'C') { px('#86c9bb', 0, 2, T, 12); px('#6aae9f', 0, 12, T, 2); px('#bfe6dd', 0, 2, T, 2); }
      if (t === 'b') { px('#9b7a5a', 1, 6, 14, 5); px('#7d5f44', 1, 11, 2, 3); px('#7d5f44', 13, 11, 2, 3); }
      if (t === 'W') { px('#fcfcfc', 0, 2, T, 10); px('#9aa0a8', 0, 12, T, 2); px('#6ea7d8', 3, 5, 7, 1); px('#e08a9a', 4, 8, 6, 1); }
      if (t === 'X') { px('#d6b27e', 1, 3, 14, 12); px('#c19a64', 1, 8, 14, 1); px('#e8cc9e', 1, 3, 14, 2); }
      if (t === 'K') { px('#8c8f96', 0, 1, T, 14); px('#b9bcc2', 1, 3, 14, 3); px('#b9bcc2', 1, 9, 14, 3); px('#4c4f56', 3, 4, 2, 2); px('#4c4f56', 8, 4, 2, 2); }
      if (t === 'P') { px('#b57a52', 4, 9, 8, 6); px('#5aa86e', 3, 2, 10, 8); px('#78c08a', 5, 3, 5, 4); }
      break;
    }
    default: px('#efe9e0', 0, 0, T, T);
  }
}

// 内装のある建物のタイル。描いたら true
// 吹き抜けに渡した明大祭の飾り。数行おきに三角旗の列、ところどころに文字のない縦長の垂れ幕
const BUNTING_EVERY = 2, BANNER_EVERY = 5;
function drawFestiveDecor(px, colors, tx, ty, edges) {
  if (ty % BUNTING_EVERY === 1) {
    px('#8b8f94', 0, 4, T, 1);
    for (let k = 0; k < 2; k++) {
      const c = colors[(tx * 2 + k) % colors.length], ox = k * 8 + 1;
      px(c, ox, 5, 6, 1); px(c, ox + 1, 6, 4, 1); px(c, ox + 2, 7, 2, 1);
    }
  }
  if (tx % BANNER_EVERY === 2) {
    // 垂れ幕は手すりの内側に収める（手すりの上には描かない）
    const top = edges.up ? 3 : 0, bottom = edges.down ? 10 : T;
    const c = colors[(tx + ty) % colors.length];
    px('#f7f4ee', 5, top, 6, bottom - top); px(c, 6, top, 4, bottom - top);
    if (ty % 2 === 0) px('#ffffff', 7, top + 2, 2, Math.min(6, bottom - top - 3));
  }
}

function drawThemedTile(px, t, edges, th, ctx, x, y, seed) {
  switch (t) {
    case '.': case 'S': case 'E': case 'A': {
      px(th.floor, 0, 0, T, T);
      px(th.floorLine, 0, 15, T, 1); px(th.floorLine, 15, 0, 1, T);
      if (th.floorTile) { px(th.floorLine, 0, 7, T, 1); px(th.floorLine, 7, 0, 1, T); }
      if (th.plank) { // 横に張った板。継ぎ目は行ごとにずらす
        px(th.floorLine, 0, 7, T, 1);
        const off = ((y / T) % 2) * 8;
        px(th.floorLine, (4 + off) % T, 0, 1, 7); px(th.floorLine, (12 + off) % T, 8, 1, 7);
        px(th.plank, (seed % 9) + 1, 2, 4, 1);
      }
      if (t === 'A' && ((x + y) / T) % 3 === 0) px('#f7f6f3', 3, 3, 10, 10);
      if (t === 'S') for (let k = 0; k < 4; k++) { px(th.stair ?? th.wood, 1, 2 + k * 4, 14, 3); px(th.stairDark ?? th.woodDark, 1, 4 + k * 4, 14, 1); }
      if (t === 'E') { px('#d7e8ee', 2, 0, 12, T); px(th.wood, 2, 13, 12, 3); }
      return true;
    }
    case '#': px(th.wall, 0, 0, T, T); px(th.wallTop, 0, 0, T, 2); return true;
    case 'P': {
      if (!th.planter) return false;
      drawThemedTile(px, '.', edges, th, ctx, x, y, seed);
      px(th.planter, 1, 7, 14, 8); px('#3a281c', 1, 14, 14, 1);
      px('#4f9c6a', 0, 2, 7, 6); px('#6fbb83', 5, 1, 7, 6); px('#8fd29d', 9, 3, 6, 5); px('#3f7d55', 3, 6, 10, 1);
      return true;
    }
    case 'b': {
      if (!th.sofa) return false;
      drawThemedTile(px, '.', edges, th, ctx, x, y, seed);
      px(th.sofaDark, 0, 2, T, 4); px(th.sofa, 0, 6, T, 8); px(th.sofaDark, 0, 13, T, 1); px('#e2d5bf', 0, 6, T, 1);
      return true;
    }
    case 'T': case 'C': {
      if (!th.table) return false;
      drawThemedTile(px, '.', edges, th, ctx, x, y, seed);
      if (t === 'T') {
        // 明るい木のテーブルと、上下の椅子（色が交互に変わる階もある）
        const [c1, d1] = th.chairs ? th.chairs[(x / T) % th.chairs.length] : [th.chair, th.chairDark];
        const [c2, d2] = th.chairs ? th.chairs[(x / T + 1) % th.chairs.length] : [th.chair, th.chairDark];
        px(c1, 3, 0, 4, 3); px(c2, 10, 0, 4, 3); px(d1, 3, 2, 4, 1); px(d2, 10, 2, 4, 1);
        px(th.table, 0, 4, T, 8); px(th.tableEdge, 0, 11, T, 1);
        px(c2, 3, 13, 4, 3); px(c1, 10, 13, 4, 3); px(d2, 3, 15, 4, 1); px(d1, 10, 15, 4, 1);
      } else {
        px(th.table, 0, 2, T, 12); px(th.wood, 0, 11, T, 3); px('#f7f1e4', 0, 2, T, 2);
      }
      return true;
    }
    case 'R': case 'd': {
      if (!th.glass) return false;
      // 木の枠のガラス張りの部屋。部屋ごとに中の色が違う
      const glass = th.glass[(edges.rid ?? 0) % th.glass.length];
      px(glass, 0, 0, T, T);
      if (((x / T) * 5 + (y / T) * 3) % 7 === 0) { px('#fbf8f2', 3, 4, 6, 4); px('#7d6a5a', 4, 8, 4, 1); } // 机
      if (edges.room) {
        if (edges.up) px(th.wood, 0, 0, T, 3);
        if (edges.down) { px(th.wood, 0, 12, T, 4); px(th.woodDark, 0, 15, T, 1); }
        if (edges.left) px(th.wood, 0, 0, 3, T);
        if (edges.right) px(th.wood, 13, 0, 3, T);
      }
      if (t === 'd') { px(th.woodDark, 3, 2, 10, 14); px('#e7f1f4', 5, 4, 6, 9); px('#5b4430', 11, 10, 1, 2); }
      return true;
    }
    case 'O': {
      if (!th.rail) return false;
      px('#d9d8d3', 0, 0, T, T);
      px('#cdccc6', 0, 15, T, 1); px('#cdccc6', 15, 0, 1, T);
      if (edges.up) { px(th.rail, 0, 0, T, 3); px(th.railTop, 0, 0, T, 1); px(th.railPost, 3, 3, 1, 2); px(th.railPost, 11, 3, 1, 2); }
      if (edges.down) { px('#c4c3bd', 0, 10, T, 4); px(th.rail, 0, 13, T, 3); px(th.railTop, 0, 13, T, 1); }
      if (edges.left) { px(th.rail, 0, 0, 2, T); px(th.railTop, 0, 0, 1, T); }
      if (edges.right) { px(th.rail, 14, 0, 2, T); px(th.railTop, 15, 0, 1, T); }
      if (th.festive) drawFestiveDecor(px, th.festive, x / T, y / T, edges);
      return true;
    }
    default: return false;
  }
}

// ---------------------------------------------------------------- 建物（屋上を見下ろした絵）
//   [屋上, 屋上の模様, 屋上のふち（明）, ふち（暗）, 正面の壁, 窓]
const ROOF = {
  mint: ['#86c9bb', '#6fb7a8', '#a7dbcf', '#4f9c8c'],
  gray: ['#c9cbc8', '#b5b8b4', '#dfe1de', '#9a9d99'],
  // ラーニングスクエア: 白いコンクリートの段々のテラスと、木の箱、濃い色のガラス
  ls: ['#e4e5e2', '#c98d55', '#f6f6f3', '#a3a6a3', '#efefec', '#3e4a54'],
  // 第一校舎: 白いタイルの壁と、緑がかったガラスの窓の帯
  ichi: ['#dedfdc', '#cdcfcb', '#f5f5f2', '#a9aca9', '#f2f2ee', '#8db7ab'],
  // 食堂: 銀灰色の小さなタイルの壁と、白い枠の大きなガラス窓
  cafeteria: ['#d6d8d8', '#c4c7c8', '#eeefef', '#a0a4a6', '#c3c6c8', '#4e5e72'],
  // 体育館: 灰色の金属の屋根と白い壁
  gym: ['#aeb2b6', '#9da1a6', '#cdd0d3', '#7f8388', '#f3f3f1', '#8fa7b8'],
  // 第二学生会館・部室センター: 灰色がかった白いコンクリートと、白い手すりの外廊下
  club: ['#d8d9d7', '#c8cac8', '#efefed', '#a4a7a5', '#e8e9e6', '#8f9496'],
  // 明大マート: 白い 2 階建て、緑の日よけ
  mart: ['#d7d8d6', '#c6c8c6', '#efefec', '#a4a7a5', '#efede7', '#4a555b'],
  // メディア棟: ガラスのカーテンウォールと、ベージュがかった灰色のパネル
  media: ['#d3d5d4', '#c2c5c4', '#eceeed', '#9fa3a2', '#d6cfc6', '#a3c0cf'],
  // 和泉図書館: 屋上庭園の緑、白いふち、銀色の横のルーバー
  library: ['#a3b06e', '#8b9a58', '#f3f4f2', '#b4b8b7'],
};
// 凸多角形 poly（タイル単位）を、縦の線 px で切ったときの上端と下端（ピクセル）
function polySpan(poly, px) {
  let top = Infinity, bottom = -Infinity;
  for (let k = 0; k < poly.length; k++) {
    const [x1, y1] = poly[k], [x2, y2] = poly[(k + 1) % poly.length];
    const a = Math.min(x1, x2) * T, b = Math.max(x1, x2) * T;
    if (px < a || px > b) continue;
    const y = a === b ? Math.min(y1, y2) * T : (y1 + ((px / T - x1) / (x2 - x1)) * (y2 - y1)) * T;
    const ys = a === b ? [y1 * T, y2 * T] : [y];
    for (const v of ys) { top = Math.min(top, v); bottom = Math.max(bottom, v); }
  }
  return top < bottom ? [Math.round(top), Math.round(bottom)] : null;
}

// 斜めの辺のある建物。2px 幅の縦の帯ごとに、屋上・ふち・正面の壁を描く（ドット絵らしい段々になる）
function drawPolyBuilding(ctx, b, ox, oy) {
  const [base, shade, light, edge] = ROOF[b.color] ?? ROOF.gray;
  const xs = b.poly.map((p) => p[0] * T);
  const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs));
  const wallH = T;
  const lib = b.color === 'library';
  const fill = (c, x, y, h) => { if (h > 0) { ctx.fillStyle = c; ctx.fillRect(x, y, 2, h); } };
  for (let px = x0; px < x1; px += 2) {
    const span = polySpan(b.poly, px + 1);
    if (!span) continue;
    const [top, bottom] = span;
    const x = px - ox, t0 = top - oy, b0 = bottom - oy, roofH = bottom - top - wallH;
    const col = px - x0;
    if (lib) {
      // 屋上庭園（緑）を白いふちとひさしが囲む。屋上の真ん中を白い屋根の帯が横切る
      fill(light, x, t0, roofH);
      const inset = col < 6 || x1 - px < 8 ? roofH : 0; // 東西の端は白いふち
      if (!inset) {
        fill(base, x, t0 + 5, roofH - 10);
        if ((col * 7) % 23 < 3) fill(shade, x, t0 + 7 + (col % 5), 2); // 植え込みのむら
        fill(light, x, t0 + Math.floor(roofH / 2) - 2, 4);
        fill(edge, x, t0 + Math.floor(roofH / 2) + 2, 1);
      }
      fill(edge, x, b0 - wallH - 2, 2);
      // 正面は銀色の横のルーバー、足もとはガラス
      for (let j = 0; j < wallH - 4; j += 2) fill(j % 4 === 0 ? '#eef0f1' : '#c2c7cb', x, b0 - wallH + j, 2);
      fill('#4c5862', x, b0 - 4, 3);
      fill('#d9d3c8', x, b0 - 1, 1);
      continue;
    }
    fill(base, x, t0, roofH);
    fill(light, x, t0, 2);
    if (col % 24 >= 8 && col % 24 < 18) fill(shade, x, t0 + 6, Math.max(0, roofH - 12));
    fill(edge, x, b0 - wallH - 2, 2);
    fill(col % 8 >= 3 ? '#9cc7d8' : '#f4f1ea', x, b0 - wallH, wallH);
    fill('#f4f1ea', x, b0 - wallH, 3); fill('#f4f1ea', x, b0 - 4, 4);
    fill('#d9d3c8', x, b0 - 1, 1);
  }
}

export function drawBuilding(ctx, b, ox = 0, oy = 0) {
  if (b.poly) { drawPolyBuilding(ctx, b, ox, oy); return; }
  const [base, shade, light, edge, wall = '#f4f1ea', win = '#9cc7d8'] = ROOF[b.color] ?? ROOF.gray;
  const x = b.x * T - ox, y = b.y * T - oy, w = b.w * T, h = b.h * T;
  const wallH = Math.min(T, h / 3);
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h - wallH);
  ctx.fillStyle = light; ctx.fillRect(x, y, w, 2);
  if (b.color === 'ls') {
    // 南へ下がっていく段々のテラス（明るい線）と、ところどころの木の箱
    const roofH = h - wallH;
    for (let j = y + 10; j < y + roofH - 6; j += 12) { ctx.fillStyle = edge; ctx.fillRect(x, j, w, 1); ctx.fillStyle = light; ctx.fillRect(x, j + 1, w, 2); }
    ctx.fillStyle = shade;
    let k = 0;
    for (let j = y + 4; j < y + roofH - 10; j += 12, k++) for (let i = x + 6 + (k % 2) * 14; i < x + w - 12; i += 28) ctx.fillRect(i, j, 10, 6);
  } else {
    ctx.fillStyle = shade;
    for (let i = x + 8; i < x + w - 4; i += 24) ctx.fillRect(i, y + 6, 10, Math.max(4, h - wallH - 12));
  }
  if (b.color === 'media') {
    // 北の広場に面したガラスの面を、屋上のふちの帯で見せる。西の端はベージュのパネルの箱
    const panel = Math.round(w * 0.22);
    ctx.fillStyle = win; ctx.fillRect(x + panel, y, w - panel, 6);
    ctx.fillStyle = '#e3edf2'; for (let i = x + panel; i < x + w; i += 4) ctx.fillRect(i, y, 1, 6);
    ctx.fillStyle = '#d6cfc6'; ctx.fillRect(x, y, panel, h - wallH - 2);
    ctx.fillStyle = '#c3bbb1'; ctx.fillRect(x + panel - 1, y, 1, h - wallH - 2);
  }
  if (b.color === 'cafeteria') {
    // 入口のある東の面のガラス窓を、屋上の東のふちの帯で見せる
    ctx.fillStyle = '#f2f3f3'; ctx.fillRect(x + w - 6, y, 6, h - wallH - 2);
    ctx.fillStyle = win;
    for (let j = y + 2; j < y + h - wallH - 4; j += 10) ctx.fillRect(x + w - 5, j, 4, 8);
  }
  if (b.id === 'ichi') {
    // 中央の吹き抜けの天窓
    const sx = x + Math.round(w * 0.28), sy = y + Math.round(h * 0.42), sw = Math.round(w * 0.3), sh = Math.round(h * 0.26);
    ctx.fillStyle = edge; ctx.fillRect(sx - 2, sy - 2, sw + 4, sh + 4);
    ctx.fillStyle = '#b9d7d6'; ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = '#e4f2f1';
    for (let j = sy + 3; j < sy + sh; j += 8) ctx.fillRect(sx, j, sw, 1);
    ctx.fillRect(sx + Math.floor(sw / 2), sy, 1, sh);
  }
  ctx.fillStyle = edge; ctx.fillRect(x, y + h - wallH - 2, w, 2);
  // 正面の壁と窓
  ctx.fillStyle = wall; ctx.fillRect(x, y + h - wallH, w, wallH);
  ctx.fillStyle = win;
  if (b.color === 'club') {
    // 灰色がかった白いコンクリートの壁に、白い手すりの外廊下
    const wy = y + h - wallH;
    ctx.fillStyle = '#8f9496'; ctx.fillRect(x + 1, wy + 2, w - 2, wallH - 4);
    ctx.fillStyle = '#c9cdce'; for (let i = x + 3; i < x + w - 3; i += 10) ctx.fillRect(i, wy + 3, 6, wallH - 8);
    ctx.fillStyle = '#fbfbfa'; ctx.fillRect(x + 1, wy + wallH - 7, w - 2, 1); ctx.fillRect(x + 1, wy + wallH - 4, w - 2, 2);
    ctx.fillStyle = '#e2e4e2'; for (let i = x + 1; i < x + w - 1; i += 3) ctx.fillRect(i, wy + wallH - 6, 1, 2);
    ctx.fillStyle = '#d9d3c8'; ctx.fillRect(x, y + h - 1, w, 1);
  } else if (b.color === 'cafeteria') {
    // 銀灰色の小さなタイルの壁に、白い枠の大きなガラス窓。窓の下にひさし
    const wy = y + h - wallH;
    ctx.fillStyle = '#a9adb0';
    for (let j = wy + 1; j < wy + wallH; j += 2) ctx.fillRect(x, j, w, 1);
    for (let i = x + 4; i < x + w - 6; i += 14) {
      ctx.fillStyle = '#f2f3f3'; ctx.fillRect(i, wy + 1, 12, 9);
      ctx.fillStyle = win; ctx.fillRect(i + 1, wy + 2, 5, 7); ctx.fillRect(i + 7, wy + 2, 4, 7);
      ctx.fillStyle = '#7d8fa3'; ctx.fillRect(i + 1, wy + 2, 5, 1); ctx.fillRect(i + 7, wy + 2, 4, 1);
    }
    ctx.fillStyle = '#f7f7f5'; ctx.fillRect(x, wy + 11, w, 2);
    ctx.fillStyle = '#6a6e72'; ctx.fillRect(x, wy + 13, w, 2);
    ctx.fillStyle = '#d9d3c8'; ctx.fillRect(x, y + h - 1, w, 1);
  } else if (b.color === 'mart') {
    // 白い壁の 1 階に、緑の日よけのある入口と、閉まった灰色のシャッターが並ぶ
    const wy = y + h - wallH;
    for (let i = x; i < x + w; i += 16) {
      const shop = ((i - x) / 16) % 2 === 1;
      if (shop) {
        ctx.fillStyle = '#3d4a4f'; ctx.fillRect(i + 2, wy + 6, 12, wallH - 7);
        ctx.fillStyle = '#2f8f3e'; ctx.fillRect(i + 1, wy + 3, 14, 4);
        ctx.fillStyle = '#4fb15c'; ctx.fillRect(i + 1, wy + 3, 14, 1);
      } else {
        ctx.fillStyle = '#b9bbbb'; ctx.fillRect(i + 2, wy + 5, 12, wallH - 6);
        ctx.fillStyle = '#a2a5a5'; for (let j = wy + 6; j < wy + wallH - 1; j += 2) ctx.fillRect(i + 2, j, 12, 1);
      }
    }
    ctx.fillStyle = '#d9d3c8'; ctx.fillRect(x, y + h - 1, w, 1);
  } else if (b.color === 'media') {
    // ガラスのカーテンウォール（細かい格子）。西の端はベージュのパネル、足もとは濃い灰色の帯とピロティ
    const wy = y + h - wallH, panel = Math.round(w * 0.22);
    ctx.fillRect(x + panel, wy, w - panel, wallH - 5);
    ctx.fillStyle = '#e3edf2';
    for (let i = x + panel; i < x + w; i += 4) ctx.fillRect(i, wy, 1, wallH - 5);
    for (let j = wy + 3; j < wy + wallH - 5; j += 4) ctx.fillRect(x + panel, j, w - panel, 1);
    ctx.fillStyle = wall; ctx.fillRect(x, wy, panel, wallH - 5);
    ctx.fillStyle = '#c3bbb1'; for (let i = x + 6; i < x + panel; i += 10) ctx.fillRect(i, wy, 1, wallH - 5);
    ctx.fillStyle = '#6b6f74'; ctx.fillRect(x, wy + wallH - 5, w, 4);
    ctx.fillStyle = '#d0d3d6'; for (let i = x + 4; i < x + w; i += 20) ctx.fillRect(i, wy + wallH - 5, 2, 4); // 柱
  } else if (b.color === 'ichi') {
    // 白いタイルの壁に、横に長く続く窓の帯（細い縦の桟）。1 階は柱の並ぶピロティ
    const wy = y + h - wallH;
    ctx.fillRect(x + 2, wy + 2, w - 4, 5);
    ctx.fillStyle = wall;
    for (let i = x + 2; i < x + w - 2; i += 6) ctx.fillRect(i, wy + 2, 1, 5);
    for (let i = x + 2; i < x + w - 2; i += 48) ctx.fillRect(i + 22, wy + 2, 4, 5); // 窓の帯の切れ目
    ctx.fillStyle = '#5d6468'; ctx.fillRect(x + 2, wy + 10, w - 4, wallH - 11);
    ctx.fillStyle = wall;
    for (let i = x + 2; i < x + w - 2; i += 16) ctx.fillRect(i, wy + 10, 3, wallH - 11); // 柱
  } else {
    for (let i = x + 3; i < x + w - 6; i += 8) ctx.fillRect(i, y + h - wallH + 3, 5, Math.max(3, wallH - 7));
  }
  ctx.fillStyle = '#d9d3c8'; ctx.fillRect(x, y + h - 1, w, 1);
}

// 一般公開が終わったあとの、1 マスの模擬店（布をかけて閉め、ところどころに段ボール）
export function drawClosedTent(ctx, o, ox, oy) {
  const x = o.x * T - ox, y = o.y * T - oy;
  const px = (c, i, j, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, w, h); };
  const W = (o.w ?? 1) * T, H = (o.h ?? 1) * T, top = Math.round(9 * H / T);
  px('#7d849c', 2, top, W - 4, H - top); px('#949bb2', 2, top, W - 4, 1); px('#6a7088', Math.floor(W / 2) - 1, top + 1, 1, H - top - 1);
  if ((o.no ?? 0) % 3 === 0) { // 段ボール
    px('#b98a55', 3, H - 5, 6, 5); px('#d4a46b', 3, H - 5, 6, 1); px('#8f6a40', 5, H - 4, 2, 1);
  }
}

// ---------------------------------------------------------------- 置き物
export function drawObject(ctx, o, ox, oy, t) {
  const x = o.x * T - ox, y = o.y * T - oy;
  const px = (c, i, j, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, w, h); };
  switch (o.type) {
    case 'tent': {
      const c = { mint: [COLORS.mint, COLORS.mintDark], pink: [COLORS.pink, COLORS.pinkDark], lilac: [COLORS.lilac, COLORS.lilacDark] }[o.color];
      if (o.no) { // 模擬店のテント（1〜2 マス。となりの店とすき間なく並ぶ）
        const W = o.w * T, H = o.h * T, k = H / T, r = (v) => Math.round(v * k);
        px('#8a8a8a', 1, r(8), 1, H - r(8)); px('#8a8a8a', W - 2, r(8), 1, H - r(8));
        px('#fffaf0', 2, r(10), W - 4, H - r(10)); px('#d8cbb6', 2, r(13), W - 4, H - r(13));
        for (let i = 0; i < W; i += 4) { px(c[0], i, 1, 2, r(7)); px('#ffffff', i + 2, 1, 2, r(7)); }
        px(c[1], 0, r(7), W, 2); px(c[1], 0, 1, W, 1);
        const hx = Math.floor(W / 2) - 2;
        px('#3b2f2f', hx, r(10), 4, 2); px('#f6d2b8', hx, r(10) + 2, 4, 1);
        break;
      }
      px('#8a8a8a', 1, 14, 1, 17); px('#8a8a8a', 30, 14, 1, 17);
      px('#fffaf0', 2, 18, 28, 12);
      px('#d8cbb6', 2, 24, 28, 6);
      for (let i = 0; i < 32; i += 8) { px(c[0], i, 2, 4, 14); px('#ffffff', i + 4, 2, 4, 14); }
      px(c[1], 0, 14, 32, 3);
      px(c[1], 0, 2, 32, 1);
      // 店員さんの頭
      px('#3b2f2f', 13, 19, 6, 3); px('#f6d2b8', 13, 22, 6, 2);
      break;
    }
    case 'stage': {
      const w = o.w * T, h = o.h * T;
      px('#4a4458', 0, 0, w, h);
      px('#5d566e', 2, 2, w - 4, h - 4);
      px('#7a7290', 2, 2, w - 4, 2);
      // ライト
      const on = Math.floor(t / 400) % 2;
      for (let i = 6; i < w - 4; i += 10) px(on ? '#ffe9a8' : '#f3b6c2', i, 4, 3, 3);
      break;
    }
    case 'pitch': { // グラウンドの白い線（外枠・センターライン・円・ゴール前）
      const w = o.w * T, h = o.h * T, L = '#f4f7f2';
      px(L, 6, 6, w - 12, 1); px(L, 6, h - 7, w - 12, 1); px(L, 6, 6, 1, h - 12); px(L, w - 7, 6, 1, h - 12);
      px(L, Math.floor(w / 2), 6, 1, h - 12);
      for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; px(L, Math.round(w / 2 + Math.cos(a) * 18), Math.round(h / 2 + Math.sin(a) * 18)); }
      for (const gx of [6, w - 31]) { px(L, gx, h / 2 - 28, 24, 1); px(L, gx, h / 2 + 28, 24, 1); px(L, gx + (gx === 6 ? 24 : 0), h / 2 - 28, 1, 57); }
      px('#e9d36a', 8, 18, w - 16, 1); px('#e9d36a', 8, h - 19, w - 16, 1); // 別の競技の黄色い線
      break;
    }
    case 'courts': { // テニスコート 2 面
      const w = o.w * T, h = o.h * T, L = '#f4f7f2';
      const ch = Math.floor((h - 6) / 2);
      for (let k = 0; k < 2; k++) {
        const y0 = 2 + k * (ch + 2);
        px('#2f78b0', 3, y0, w - 6, ch); px(L, 3, y0, w - 6, 1); px(L, 3, y0 + ch - 1, w - 6, 1); px(L, 3, y0, 1, ch); px(L, w - 4, y0, 1, ch);
        px(L, 3, y0 + Math.floor(ch / 2), w - 6, 1); px('#20303a', Math.floor(w / 2), y0, 1, ch);
      }
      break;
    }
    case 'info': { // 総合インフォメーションのテント（西向き。西の辺に受付の机、東に紫の屋根）
      const w = o.w * T, h = o.h * T;
      px('#8a8a8a', 1, 2, 1, h - 4); px('#8a8a8a', 1, h - 3, 10, 1);
      px('#fffaf0', 2, 4, 10, h - 8);
      px('#c8a77f', 4, 8, 6, h - 16);
      px(COLORS.purple, 12, 0, w - 12, h - 2);
      px(COLORS.purpleDark, 10, 0, 3, h - 2);
      px('#ffffff', w - 1, 0, 1, h - 2);
      break;
    }
    case 'planter-round': { // 丸い植え込み
      const w = o.w * T, r = w / 2;
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        const d = Math.hypot(i + 0.5 - r, j + 0.5 - r);
        if (d < r - 0.5) px(d > r - 2.5 ? '#c9c2b3' : d > r - 4 ? '#5aa86e' : (i * 7 + j * 13) % 11 === 0 ? '#bfe5b5' : '#8fcf86', i, j);
      }
      px('#4f9c6a', r - 4, r - 5, 8, 7); px('#7a5a3e', r - 1, r + 1, 2, 3); // 中の低い木
      break;
    }
    case 'cafe': { // 白い長いテーブルと赤い椅子
      const w = (o.w ?? 1) * T;
      for (let i = 2; i < w - 4; i += 8) { px('#d8433a', i, 1, 5, 4); px('#d8433a', i, 12, 5, 4); px('#a8302a', i, 4, 5, 1); px('#a8302a', i, 15, 5, 1); }
      px('#fafaf8', 0, 5, w, 7); px('#d9d9d4', 0, 11, w, 1);
      break;
    }
    case 'vending': {
      px('#d9534f', 2, 0, 12, 16); px('#b23f3b', 2, 13, 12, 3);
      px('#e9f2f6', 4, 2, 8, 6); for (let i = 0; i < 4; i++) px(['#86c9bb', '#f3b6c2', '#beaecc', '#ffe08a'][i], 4 + i * 2, 3, 2, 3);
      px('#333', 5, 10, 6, 2);
      break;
    }
    case 'trash': {
      px('#6aa6c9', 1, 4, 4, 11); px('#86c9bb', 6, 4, 4, 11); px('#e3a24f', 11, 4, 4, 11);
      px('#2f4f5f', 1, 3, 14, 2);
      break;
    }
    case 'bench': {
      px('#9b7a5a', 1, 6, 14, 5); px('#b8977a', 1, 6, 14, 1); px('#7d5f44', 2, 11, 2, 4); px('#7d5f44', 12, 11, 2, 4);
      break;
    }
    case 'door': {
      px('#b8a48c', 3, 2, 10, 14); px('#9cc7d8', 4, 3, 3, 10); px('#9cc7d8', 9, 3, 3, 10);
      break;
    }
    case 'hanger': { // ハンガーラック（2 マス）に、紫の法被が 3 着かかっている
      const w = (o.w ?? 1) * T;
      px('#8a8494', 1, 2, w - 2, 1); px('#8a8494', 1, 2, 1, 13); px('#8a8494', w - 2, 2, 1, 13);
      px('#8a8494', 0, 14, 4, 1); px('#8a8494', w - 4, 14, 4, 1);
      for (let i = 0; i < 3; i++) {
        const hx = 4 + i * 8;
        px('#5b4a74', hx + 2, 3, 1, 1);
        px('#7b5aa6', hx, 4, 6, 8); px('#ffffff', hx + 1, 4, 1, 8); px('#4f3a70', hx, 10, 6, 1);
      }
      break;
    }
    default: break;
  }
}

// 飾り（ちょうちん・のぼり）。lit … ちょうちんの明かり（0〜1。夕方から灯る）
export function drawDecor(ctx, d, ox, oy, t, lit = 0) {
  const x = d.x * T - ox, y = d.y * T - oy;
  const px = (c, i, j, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, w, h); };
  if (d.type === 'lantern') {
    const sway = Math.round(Math.sin(t / 600 + d.x) * 1);
    px('#6b5a4a', 0, 1, T, 1);
    px(lit > 0.5 ? '#ff8a5c' : '#e8665a', 6 + sway, 2, 5, 6); px(lit > 0.5 ? '#ffe9a8' : '#ffb4a0', 7 + sway, 3, 2, 3); px('#3b3b44', 7 + sway, 8, 3, 1);
  } else if (d.type === 'illum') {
    // 並木（細い幹と丸い葉）に巻いた電球。灯ると白と金の粒が光る
    px('#6b5a4a', 7, 9, 2, 7);
    px('#4f8a5b', 3, 1, 10, 8); px('#5f9e6a', 4, 2, 8, 5); px('#3f7349', 3, 8, 10, 1);
    if (lit > 0.3) {
      const tw = Math.floor(t / 450 + d.y) % 2;
      for (const [i, j, k] of [[4, 3, 0], [7, 2, 1], [10, 4, 0], [5, 6, 1], [9, 7, 0], [11, 6, 1], [6, 8, 0]]) px(k === tw ? '#fff6c8' : '#ffd98a', i, j);
    }
  } else if (d.type === 'nobori') {
    px('#8a8a8a', 4, -10, 1, 26);
    const wave = Math.round(Math.sin(t / 500 + d.y) * 1);
    px(COLORS.pink, 5, -9 + wave, 6, 16); px('#ffffff', 6, -7 + wave, 4, 1); px('#ffffff', 6, -3 + wave, 4, 1); px(COLORS.lilac, 5, 6 + wave, 6, 2);
  }
}

// ---------------------------------------------------------------- 人（16×24）
// dir: 0 下 1 左 2 右 3 上 / frame: 0 立ち 1・2 歩き
function drawPerson(ctx, look, dir, frame) {
  const P = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const kid = !!look.kid;
  const oy = kid ? 5 : 0; // 子どもは背を低く
  const bodyH = kid ? 5 : 7;
  const legY = 12 + bodyH + oy;
  const legH = kid ? 3 : 4;
  const flip = dir === 2;
  const R = (c, x, y, w = 1, h = 1) => (flip ? P(c, 16 - x - w, y, w, h) : P(c, x, y, w, h));
  const outline = '#2c2833';

  // 影
  P('rgba(0,0,0,.16)', 3, 22, 10, 2);

  // 足
  const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
  if (dir === 0 || dir === 3) {
    R(look.bottom, 5, legY, 2, legH - lUp); R(look.bottom, 9, legY, 2, legH - rUp);
    R('#3a3036', 5, legY + legH - lUp, 2, 1); R('#3a3036', 9, legY + legH - rUp, 2, 1);
  } else {
    const a = frame === 0 ? 0 : (frame === 1 ? -1 : 1);
    R(look.bottom, 6 + a, legY, 2, legH); R(look.bottom, 8 - a, legY, 2, legH);
    R('#3a3036', 6 + a, legY + legH, 3, 1); R('#3a3036', 8 - a, legY + legH, 3, 1);
  }

  // 胴体（法被は少しゆったり）
  const by = 12 + oy;
  const bx = look.happi ? 3 : 4, bw = look.happi ? 10 : 8;
  if (dir === 1 || dir === 2) {
    R(look.top, 5, by, 6, bodyH);
    R(look.happi ? '#ffffff' : look.top, 5, by, 1, bodyH);
    // 腕
    const swing = frame === 0 ? 0 : (frame === 1 ? 1 : -1);
    R(look.top, 7 + swing, by + 1, 2, bodyH - 2); R(look.skin, 7 + swing, by + bodyH - 1, 2, 1);
  } else {
    P(look.top, bx, by, bw, bodyH);
    if (look.happi) {
      P(look.happi && dir === 0 ? '#f4f1ea' : look.top, 7, by, 2, bodyH - 2);
      if (dir === 0) { P('#ffffff', 6, by, 1, bodyH - 1); P('#ffffff', 9, by, 1, bodyH - 1); }
      P(COLORS.purpleDark, bx, by + bodyH - 2, bw, 1); // 帯
    }
    // 腕
    const a = frame === 0 ? 0 : 1;
    P(look.top, bx - 1, by + 1 + (frame === 1 ? a : 0), 1, bodyH - 2); P(look.top, bx + bw, by + 1 + (frame === 2 ? a : 0), 1, bodyH - 2);
    P(look.skin, bx - 1, by + bodyH - 1 + (frame === 1 ? a : 0), 1, 1); P(look.skin, bx + bw, by + bodyH - 1 + (frame === 2 ? a : 0), 1, 1);
  }

  // 首
  P(look.skin, 7, 11 + oy, 2, 1);

  // 頭
  const hy = 2 + oy;
  P(look.skin, 4, hy + 2, 8, 7);
  P(look.hair, 4, hy, 8, 3);
  P(look.hair, 3, hy + 1, 1, 5); P(look.hair, 12, hy + 1, 1, 5);
  if (dir === 3) {
    P(look.hair, 4, hy, 8, 8);
    if (look.longHair) P(look.hair, 4, hy + 8, 8, 2);
  } else if (dir === 0) {
    P(look.hair, 4, hy + 3, 1, 2); P(look.hair, 11, hy + 3, 1, 2);
    P(outline, 6, hy + 5, 1, 2); P(outline, 9, hy + 5, 1, 2);
    P('#f3a7b2', 5, hy + 7, 1, 1); P('#f3a7b2', 10, hy + 7, 1, 1);
    if (look.longHair) { P(look.hair, 3, hy + 6, 1, 4); P(look.hair, 12, hy + 6, 1, 4); }
  } else {
    R(look.hair, 7, hy, 6, 7);
    R(outline, 5, hy + 5, 1, 2);
    R('#f3a7b2', 4, hy + 7, 1, 1);
    if (look.longHair) R(look.hair, 9, hy + 7, 4, 3);
  }
  if (look.cap) { P(look.cap, 3, hy - 1, 10, 3); if (dir === 0) P(look.cap, 4, hy + 2, 8, 1); }
}

const personCache = new Map();
export function personSprite(look, dir, frame) {
  const key = `${JSON.stringify(look)}|${dir}|${frame}`;
  let c = personCache.get(key);
  if (!c) {
    const [cv, ctx] = canvas(16, 24);
    drawPerson(ctx, look, dir, frame);
    personCache.set(key, cv);
    c = cv;
  }
  return c;
}

// お手洗いの扉に付ける男女のアイコン（男性は紺、女性は赤）。両方なら左に男性、右に女性
const TOILET_COLOR = { men: '#2c3f7a', women: '#c9353f' };
function drawPictogram(ctx, kind, cx, y) {
  ctx.fillStyle = TOILET_COLOR[kind];
  ctx.fillRect(cx - 1, y, 2, 2);                                   // 頭
  if (kind === 'women') { ctx.fillRect(cx - 1, y + 3, 2, 1); ctx.fillRect(cx - 2, y + 4, 4, 3); }  // スカート
  else ctx.fillRect(cx - 2, y + 3, 4, 4);                          // 胴
  ctx.fillRect(cx - 1, y + 7, 1, 2); ctx.fillRect(cx, y + 7, 1, 2); // 脚
}
function drawToiletSign(ctx, o) {
  const x = o.x * T, y = o.y * T;
  const kinds = o.toilet === 'both' ? ['men', 'women'] : [o.toilet];
  const w = kinds.length * 6 + 2;
  ctx.fillStyle = '#fffdf8'; ctx.fillRect(x + 8 - w / 2, y + 2, w, 12);
  ctx.fillStyle = '#9fbccb'; ctx.fillRect(x + 8 - w / 2, y + 13, w, 1);
  kinds.forEach((k, i) => drawPictogram(ctx, k, x + 8 - w / 2 + 4 + i * 6, y + 3));
}

// エスカレーターの乗り口の矢印。上りは緑の上向き、下りは橙の下向き
function drawEscalatorArrow(ctx, e) {
  const x = e.x * T, y = e.y * T, up = e.dir === 'up';
  ctx.fillStyle = up ? '#2f8f5b' : '#d0742c';
  for (let k = 0; k < 5; k++) {
    const row = up ? 3 + k : 12 - k, half = k;
    ctx.fillRect(x + 8 - half - 1, y + row, half * 2 + 2, 1);
  }
  ctx.fillRect(x + 7, y + (up ? 8 : 4), 2, 4);
}

// ---------------------------------------------------------------- マップ全体を一枚に描いておく（動かない層）
export function renderMapLayer(map) {
  const [c, ctx] = canvas(map.w * T, map.h * T);
  theme = BUILDING_THEME[map.id] ?? BUILDING_THEME[map.building] ?? null;
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      let t = map.tiles[y][x];
      // 建物のマスは屋上の絵で隠れる。斜めの建物で隠れきらない端は、すぐ下の地面と同じに見せる
      if (t === 'B') { const below = map.tiles[y + 1]?.[x]; t = below && !'BD'.includes(below) ? below : 'p'; }
      const open = (i, j) => map.tiles[j]?.[i] !== undefined && map.tiles[j][i] !== 'O';
      // 部屋の区切り: 隣が別の部屋（roomId が違う）か、部屋でない側
      const rid = (i, j) => (i < 0 || j < 0 || i >= map.w || j >= map.h ? -2 : map.roomId[j * map.w + i]);
      const other = (i, j) => rid(i, j) !== rid(x, y);
      let edges;
      if (t === 'O') edges = { up: open(x, y - 1), down: open(x, y + 1), left: open(x - 1, y), right: open(x + 1, y) };
      else if (map.roomId && rid(x, y) >= 0) edges = { room: true, rid: rid(x, y), up: other(x, y - 1), down: other(x, y + 1), left: other(x - 1, y), right: other(x + 1, y) };
      drawTile(ctx, t, x * T, y * T, x * 7919 + y * 104729, edges);
    }
  }
  theme = null;
  for (const b of map.buildings) drawBuilding(ctx, b);
  // 建物の入口（入れるもの）
  for (const l of map.links) {
    if (!map.outdoor) continue;
    const x = l.x * T, y = l.y * T;
    ctx.fillStyle = '#6d8f88'; ctx.fillRect(x + 2, y + 4, 12, 12);
    ctx.fillStyle = '#bfe6dd'; ctx.fillRect(x + 3, y + 5, 4, 10); ctx.fillRect(x + 9, y + 5, 4, 10);
  }
  for (const e of [...(map.escalators ?? []), ...(map.flights ?? [])]) drawEscalatorArrow(ctx, e);
  for (const o of map.objects) if (o.type === 'room-door' && o.toilet) drawToiletSign(ctx, o);
  for (const o of map.objects) if (o.type === 'door' || o.type === 'hanger' || o.type === 'planter-round' || o.type === 'bench' || o.type === 'vending' || o.type === 'trash' || o.type === 'cafe' || o.type === 'pitch' || o.type === 'courts') drawObject(ctx, o, 0, 0, 0);
  return c;
}
