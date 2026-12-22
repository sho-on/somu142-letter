// 明大祭公式グッズ（和泉図書館前の販売ブース）
//
// 新しい発見を 1 つするごとに、グッズコインが 1 枚もらえる。私服のときに、図書館前の販売ブースのガチャガチャで
// コイン 1 枚で 1 回まわすと、公式グッズが 1 つ出る（かぶることもある）。ぜんぶそろうと、発見ノートの「遊び」に 1 件。
// DOM に触れない（アイコンの絵は、渡された canvas の ctx に描く）ので、Node からも読み込める。

export const COIN_PER_FIND = 1;

// 品目は第142回明大祭の公式グッズ（和泉図書館前の販売ブース）のとおり。缶バッジは絵で再現できないので入れない。
// 絵は色と形だけをまねたドット絵で、ロゴやキャラクターは描かない。どれも同じ出やすさ。
export const GOODS = [
  { id: 'keyholder', name: 'アクリルキーホルダー', desc: 'すき通ったアクリルの、ピンクとミントのキーホルダー。' },
  { id: 'pen', name: 'ボールペン', desc: '銀色の軸に、明大祭の文字。' },
  { id: 'band1', name: 'ラバーバンド（ミント）', desc: 'ミント色に、黒い模様のラバーバンド。' },
  { id: 'band2', name: 'ラバーバンド（ピンク）', desc: 'ピンク色に、白と黒の文字のラバーバンド。' },
  { id: 'band3', name: 'ラバーバンド（ラベンダー）', desc: 'ラベンダー色に、月と星のラバーバンド。' },
  { id: 'file1', name: 'クリアファイル（表紙ver.）', desc: 'パンフレットの表紙の絵。ミント色。' },
  { id: 'file2', name: 'クリアファイル（華鳴ver.）', desc: 'ピンクのダイヤの模様。' },
  { id: 'file3', name: 'クリアファイル（玼燿ver.）', desc: '紫に、きらきらの星。' },
  { id: 'tattoo', name: 'タトゥーシール', desc: 'ハートや星の、小さなシールがいっぱい。' },
];
export const GOODS_IDS = new Set(GOODS.map((g) => g.id));
export const goodsOf = (id) => GOODS.find((g) => g.id === id) ?? null;
// 販売ブースの札（game-maps.js のテントの label）
export const GOODS_BOOTH = '公式グッズ';

// ぜんぶそろったときの発見
export const GOODS_DISCOVERY = {
  id: 'asobi:goods', cat: 'asobi', title: '公式グッズコンプリート', area: '屋外',
  hint: '私服で、図書館前の公式グッズのガチャガチャ（コインは発見でもらえる）',
};

// ガチャガチャを 1 回まわして出るグッズの id
export const drawGoods = (rand = Math.random) => GOODS[Math.min(GOODS.length - 1, Math.floor(rand() * GOODS.length))].id;

// owned: { [id]: 個数 }
export const goodsCount = (owned) => GOODS.filter((g) => owned[g.id] > 0).length;
export const goodsComplete = (owned) => goodsCount(owned) === GOODS.length;

// ---------------------------------------------------------------- アイコン（16×16 のドット絵）
const C = { lilac: '#beaecc', purple: '#7b5aa6', deep: '#4b3470', pink: '#f2b8c6', rose: '#d9879c', mint: '#7cc7b5', mintDeep: '#3f8f7e', cream: '#fff8e8', ink: '#3a3348', gold: '#e8b84a', white: '#ffffff' };

const ICONS = {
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
