// 明大祭公式グッズ（和泉図書館前の販売ブース）
//
// 新しい発見を 1 つするごとに、グッズコインが 1 枚もらえる。私服のときに、図書館前の販売ブースで使える。
// ガチャガチャ（缶バッジ 6 種類・シークレットあり。かぶることもある）と、選んで買うグッズ 9 種類。
// ぜんぶそろうと、発見ノートの「遊び」に 1 件。
// DOM に触れない（アイコンの絵は、渡された canvas の ctx に描く）ので、Node からも読み込める。

export const COIN_PER_FIND = 1;
// ガチャガチャの出やすさ（重み）。シークレットは出にくい
const WEIGHT = { normal: 10, secret: 3 };

// 品目は第142回明大祭の公式グッズ（和泉図書館前の販売ブース）のとおり。絵は色と形だけをまねたドット絵で、
// ロゴやキャラクターは描かない。値段の代わりに、どれもコイン 1 枚。
//   kind: 'gacha' … ガチャガチャ（缶バッジ 6 種類から 1 つ）／'shop' … 選んで買う
export const GOODS = [
  { id: 'badge1', kind: 'gacha', name: '缶バッジ 1', desc: '白地に、ミントとピンクの模様。' },
  { id: 'badge2', kind: 'gacha', name: '缶バッジ 2', desc: 'ラベンダー色の夜空に、小さな星。' },
  { id: 'badge3', kind: 'gacha', name: '缶バッジ 3', desc: 'ミントと紫の、あざやかな 1 個。' },
  { id: 'badge4', kind: 'gacha', name: '缶バッジ 4', desc: '白地に、ピンクと緑の花。' },
  { id: 'badge5', kind: 'gacha', name: '缶バッジ 5', desc: 'うすいミント色の、やさしい色合い。' },
  { id: 'badge6', kind: 'gacha', name: 'シークレット缶バッジ', desc: 'なかなか出ない、銀色のシークレット。', secret: true },
  { id: 'keyholder', kind: 'shop', name: 'アクリルキーホルダー', desc: 'すき通ったアクリルの、ピンクとミントのキーホルダー。' },
  { id: 'pen', kind: 'shop', name: 'ボールペン', desc: '銀色の軸に、明大祭の文字。' },
  { id: 'band1', kind: 'shop', name: 'ラバーバンド（ミント）', desc: 'ミント色に、黒い模様のラバーバンド。' },
  { id: 'band2', kind: 'shop', name: 'ラバーバンド（ピンク）', desc: 'ピンク色に、白と黒の文字のラバーバンド。' },
  { id: 'band3', kind: 'shop', name: 'ラバーバンド（ラベンダー）', desc: 'ラベンダー色に、月と星のラバーバンド。' },
  { id: 'file1', kind: 'shop', name: 'クリアファイル（表紙ver.）', desc: 'パンフレットの表紙の絵。ミント色。' },
  { id: 'file2', kind: 'shop', name: 'クリアファイル（華鳴ver.）', desc: 'ピンクのダイヤの模様。' },
  { id: 'file3', kind: 'shop', name: 'クリアファイル（玼燿ver.）', desc: '紫に、きらきらの星。' },
  { id: 'tattoo', kind: 'shop', name: 'タトゥーシール', desc: 'ハートや星の、小さなシールがいっぱい。' },
];
export const GOODS_IDS = new Set(GOODS.map((g) => g.id));
export const goodsOf = (id) => GOODS.find((g) => g.id === id) ?? null;
export const GACHA_GOODS = GOODS.filter((g) => g.kind === 'gacha');
export const SHOP_GOODS = GOODS.filter((g) => g.kind === 'shop');
// 販売ブースの札（game-maps.js のテントの label）
export const GOODS_BOOTH = '公式グッズ';

// ぜんぶそろったときの発見
export const GOODS_DISCOVERY = {
  id: 'asobi:goods', cat: 'asobi', title: '公式グッズコンプリート', area: '屋外',
  hint: '私服で、図書館前の公式グッズ販売ブース（コインは発見でもらえる）',
};

// ガチャガチャを 1 回まわして出る缶バッジの id
export function drawGoods(rand = Math.random) {
  const w = (g) => WEIGHT[g.secret ? 'secret' : 'normal'];
  const total = GACHA_GOODS.reduce((s, g) => s + w(g), 0);
  let r = rand() * total;
  for (const g of GACHA_GOODS) {
    r -= w(g);
    if (r < 0) return g.id;
  }
  return GACHA_GOODS[GACHA_GOODS.length - 1].id;
}

// owned: { [id]: 個数 }
export const goodsCount = (owned) => GOODS.filter((g) => owned[g.id] > 0).length;
export const goodsComplete = (owned) => goodsCount(owned) === GOODS.length;

// ---------------------------------------------------------------- アイコン（16×16 のドット絵）
const C = { lilac: '#beaecc', purple: '#7b5aa6', deep: '#4b3470', pink: '#f2b8c6', rose: '#d9879c', mint: '#7cc7b5', mintDeep: '#3f8f7e', cream: '#fff8e8', ink: '#3a3348', gold: '#e8b84a', white: '#ffffff' };

// 缶バッジ: 縁・地・模様の色
const badge = (rim, base, a1, a2, kind) => (r, o) => {
  o(8, 8, 7, rim); o(8, 8, 6, base);
  if (kind === 'stars') { r(5, 5, 1, 1, a1); r(10, 4, 1, 1, a1); r(11, 9, 1, 1, a2); r(4, 10, 1, 1, a2); o(8, 9, 2.5, a2); }
  else if (kind === 'flower') { o(6, 7, 2, a1); o(10, 7, 2, a1); o(8, 10, 2, a1); o(8, 8, 1.3, a2); r(4, 11, 3, 1, a2); }
  else if (kind === 'split') { r(2, 8, 12, 5, a1); o(8, 6, 2.5, a2); }
  else { o(6, 7, 2.5, a1); o(10, 10, 2.5, a2); }
  r(5, 3, 2, 1, C.white);
};
const ICONS = {
  badge1: badge(C.mintDeep, C.white, C.mint, C.pink),
  badge2: badge(C.purple, '#c9b8e0', C.white, C.pink, 'stars'),
  badge3: badge(C.deep, C.mint, C.purple, C.cream, 'split'),
  badge4: badge(C.rose, C.white, C.pink, C.mintDeep, 'flower'),
  badge5: badge(C.mintDeep, '#bfe6dc', C.white, C.mint),
  badge6: (r, o) => { o(8, 8, 7, '#6b6b78'); o(8, 8, 6, '#c8c8d2'); o(8, 8, 4, '#e6e6ee'); r(7, 4, 2, 1, C.gold); r(4, 7, 1, 2, C.gold); r(11, 7, 1, 2, C.gold); r(7, 11, 2, 1, C.gold); r(5, 3, 2, 1, C.white); },
  keyholder: (r, o) => { o(11, 3, 2, '#9aa'); o(11, 3, 1, C.white); r(3, 5, 10, 9, '#d8eef0'); r(4, 6, 4, 4, C.pink); r(8, 6, 4, 4, C.mint); r(4, 10, 8, 3, C.lilac); r(6, 8, 4, 3, C.purple); },
  pen: (r) => { for (let k = 0; k < 11; k++) { r(2 + k, 12 - k, 3, 3, '#8a8a98'); r(2 + k, 12 - k, 2, 2, '#d6d6de'); } r(1, 13, 2, 2, C.ink); r(13, 1, 2, 2, C.ink); r(11, 2, 1, 4, C.ink); r(6, 9, 3, 1, C.mint); },
  band1: (r) => { r(1, 5, 14, 6, C.mintDeep); r(1, 6, 14, 4, C.mint); r(3, 7, 2, 2, C.ink); r(7, 7, 3, 1, C.ink); r(12, 7, 1, 2, C.ink); },
  band2: (r) => { r(1, 5, 14, 6, C.rose); r(1, 6, 14, 4, C.pink); r(5, 7, 6, 2, C.ink); r(6, 7, 4, 1, C.white); r(2, 7, 1, 2, C.white); },
  band3: (r) => { r(1, 5, 14, 6, C.purple); r(1, 6, 14, 4, '#c9b8e0'); r(4, 7, 1, 1, C.white); r(9, 7, 2, 2, C.white); r(10, 7, 1, 1, '#c9b8e0'); r(13, 8, 1, 1, C.white); },
  file1: (r) => { r(3, 1, 10, 14, C.mintDeep); r(4, 2, 8, 12, C.mint); r(6, 5, 4, 5, '#c9b8e0'); r(7, 6, 2, 2, C.pink); r(4, 2, 2, 12, '#a6dccf'); },
  file2: (r) => { r(3, 1, 10, 14, C.rose); r(4, 2, 8, 12, '#fbe3ea'); r(6, 4, 1, 1, C.pink); r(9, 6, 1, 1, C.pink); r(6, 9, 1, 1, C.pink); r(9, 11, 1, 1, C.pink); r(7, 7, 2, 2, C.rose); },
  file3: (r) => { r(3, 1, 10, 14, C.deep); r(4, 2, 8, 12, C.purple); r(6, 4, 1, 1, C.white); r(10, 5, 1, 1, C.gold); r(7, 9, 2, 2, C.lilac); r(5, 12, 1, 1, C.white); },
  tattoo: (r, o) => { r(2, 2, 12, 12, C.lilac); r(3, 3, 10, 10, C.white); o(6, 6, 1.5, C.pink); o(10, 6, 1.5, C.mint); r(5, 9, 1, 1, C.purple); r(8, 10, 2, 1, C.rose); r(11, 9, 1, 2, C.gold); },
};

// size … 描く大きさ（ピクセル）。id が null なら「？」の空き枠
export function drawGoodsIcon(ctx, id, size = 32) {
  const s = size / 16;
  ctx.clearRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = false;
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x * s), Math.round(y * s), Math.round(w * s), Math.round(h * s)); };
  const o = (x, y, rad, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x * s, y * s, rad * s, 0, Math.PI * 2); ctx.fill(); };
  (ICONS[id] ?? ((rr) => { rr(3, 3, 10, 10, '#d9d3e2'); rr(4, 4, 8, 8, '#ece8f1'); rr(7, 5, 2, 1, '#a99cbc'); rr(9, 6, 1, 2, '#a99cbc'); rr(7, 8, 2, 1, '#a99cbc'); rr(7, 10, 2, 1, '#a99cbc'); }))(r, o);
}
