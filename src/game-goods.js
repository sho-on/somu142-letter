// グッズガチャ（総合インフォメーションの機械）
//
// 新しい発見を 1 つするごとに、グッズコインが 1 枚もらえる。私服のときに 1 枚で 1 回まわせる。
// グッズは 12 種類（ふつう 9・レア 3）。かぶることもある。ぜんぶそろうと、発見ノートの「遊び」に 1 件。
// DOM に触れない（アイコンの絵は、渡された canvas の ctx に描く）ので、Node からも読み込める。

export const COIN_PER_FIND = 1;
// ふつうとレアの出やすさ（重み）
const WEIGHT = { common: 10, rare: 3 };

export const GOODS = [
  { id: 'sticker', name: 'ステッカー', desc: 'ノートパソコンに貼りたくなる、まるいステッカー。' },
  { id: 'badge', name: '缶バッジ', desc: 'かばんに付けると、明大祭に来た感じが出る。' },
  { id: 'file', name: 'クリアファイル', desc: 'パンフレットがちょうど入る大きさ。' },
  { id: 'uchiwa', name: 'うちわ', desc: 'ステージの客席で、あおいだり振ったり。' },
  { id: 'postcard', name: 'ポストカード', desc: '秋のキャンパスの絵。だれかに送りたい。' },
  { id: 'tape', name: 'マスキングテープ', desc: '紫と桃色のしましま。手帳に使える。' },
  { id: 'keyholder', name: 'キーホルダー', desc: '小さなパンフレットの形。鍵につけた。' },
  { id: 'shiori', name: 'しおり', desc: '房の付いた、紫のしおり。' },
  { id: 'towel', name: 'ミニタオル', desc: '手をふくのにちょうどいい。ステージの汗にも。' },
  { id: 'tote', name: 'トートバッグ', desc: 'グッズがぜんぶ入る、しっかりしたバッグ。', rare: true },
  { id: 'tshirt', name: 'Tシャツ', desc: '3日間を思い出す、紫のTシャツ。', rare: true },
  { id: 'happi', name: 'ミニ法被', desc: '手のひらサイズの法被。委員みんながほしがる。', rare: true },
];
export const GOODS_IDS = new Set(GOODS.map((g) => g.id));
export const goodsOf = (id) => GOODS.find((g) => g.id === id) ?? null;

// ぜんぶそろったときの発見
export const GOODS_DISCOVERY = {
  id: 'asobi:goods', cat: 'asobi', title: 'グッズコンプリート', area: '屋外',
  hint: '私服で、総合インフォのグッズガチャ（コインは発見でもらえる）',
};

// 1 回まわして出るグッズの id
export function drawGoods(rand = Math.random) {
  const total = GOODS.reduce((s, g) => s + WEIGHT[g.rare ? 'rare' : 'common'], 0);
  let r = rand() * total;
  for (const g of GOODS) {
    r -= WEIGHT[g.rare ? 'rare' : 'common'];
    if (r < 0) return g.id;
  }
  return GOODS[GOODS.length - 1].id;
}

// owned: { [id]: 個数 }
export const goodsCount = (owned) => GOODS.filter((g) => owned[g.id] > 0).length;
export const goodsComplete = (owned) => goodsCount(owned) === GOODS.length;

// ---------------------------------------------------------------- アイコン（16×16 のドット絵）
const C = { purple: '#7b5aa6', deep: '#4b3470', pink: '#f2b8c6', rose: '#d9879c', mint: '#7cc7b5', mintDeep: '#3f8f7e', cream: '#fff8e8', ink: '#3a3348', gold: '#e8b84a', white: '#ffffff' };

const ICONS = {
  sticker: (r, o) => { o(8, 8, 6, C.pink); o(8, 8, 4, C.white); o(8, 8, 2.5, C.purple); },
  badge: (r, o) => { o(8, 8, 6, C.deep); o(8, 8, 5, C.purple); o(8, 8, 2.5, C.pink); r(5, 4, 2, 1, C.white); },
  file: (r) => { r(3, 2, 10, 12, C.mintDeep); r(4, 3, 8, 10, C.mint); r(4, 3, 3, 10, '#a6dccf'); r(8, 6, 3, 1, C.white); },
  uchiwa: (r, o) => { r(7, 10, 2, 5, C.ink); o(8, 6, 5, C.rose); o(8, 6, 4, C.pink); r(6, 5, 4, 1, C.purple); },
  postcard: (r) => { r(2, 4, 12, 8, C.ink); r(3, 5, 10, 6, C.cream); r(10, 6, 2, 2, C.rose); r(4, 9, 5, 1, C.mint); r(4, 7, 4, 1, C.purple); },
  tape: (r, o) => { o(8, 8, 6, C.purple); o(8, 8, 4.5, C.pink); o(8, 8, 2.5, C.cream); r(13, 8, 2, 3, C.pink); },
  keyholder: (r, o) => { o(8, 3, 2, C.ink); o(8, 3, 1, C.cream); r(7, 5, 2, 2, C.ink); r(5, 7, 6, 7, C.deep); r(6, 8, 4, 5, C.pink); r(6, 9, 4, 1, C.purple); },
  shiori: (r) => { r(6, 1, 4, 12, C.deep); r(7, 2, 2, 10, C.purple); r(7, 13, 2, 1, C.gold); r(6, 14, 1, 2, C.gold); r(9, 14, 1, 2, C.gold); },
  towel: (r) => { r(3, 4, 10, 9, C.mintDeep); r(4, 5, 8, 7, C.mint); r(4, 7, 8, 1, C.white); r(4, 10, 8, 1, C.white); },
  tote: (r) => { r(5, 2, 1, 4, C.purple); r(10, 2, 1, 4, C.purple); r(5, 2, 6, 1, C.purple); r(2, 6, 12, 9, C.ink); r(3, 7, 10, 7, C.cream); r(6, 9, 4, 3, C.pink); },
  tshirt: (r) => { r(1, 3, 14, 4, C.deep); r(4, 3, 8, 12, C.deep); r(2, 4, 12, 2, C.purple); r(5, 4, 6, 10, C.purple); r(7, 3, 2, 1, C.cream); r(6, 7, 4, 2, C.pink); },
  happi: (r) => { r(2, 3, 12, 11, C.deep); r(3, 4, 10, 9, C.purple); r(7, 3, 2, 11, C.cream); r(1, 4, 2, 4, C.purple); r(13, 4, 2, 4, C.purple); r(3, 12, 10, 1, C.pink); },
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
