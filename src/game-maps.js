// マップのデータ（ブラウザと Node の両方から使う。DOM に触れない）
//
// 屋外は第142回明大祭のキャンパスマップに格子を重ねて写したもの（建物の位置・形・広場の植え込み・立入禁止の柵）。
// 屋内のうち第一校舎・メディア棟・ラーニングスクエアは、パンフのフロアマップに合わせた間取り（game-floors.js）。
// 食堂は架空の間取り。第二学生会館には入らない。教室番号やサークル名は出さない。
//
// タイル（1 文字）
//   屋外: p 舗装 / q 広場 / k 板張りのデッキ / g 芝 / F 人工芝のグラウンド / c テニスコート / f フェンス / h 植え込み / n 立入禁止の柵 / t 木 / w 泉 / B 建物 / D 建物の入口
//   屋内: . 床 / # 壁 / _ 建物の外 / R 教室（中には入れない） / U お手洗い / d 教室の扉 / S 階段 / V エレベーター / E 出口
//         A 明るい床（吹き抜けの底・ラウンジ） / O 吹き抜け / G 舞台 / Y エスカレーター / Z エスカレーターの乗り口 / J 1 階分の階段
//         T 机 / C カウンター / b ベンチ / W ホワイトボード / X 段ボール / K 棚 / P 鉢植え

import { FLOOR_PLANS } from './game-floors.js';
import { NPCS, SECRETS } from './game-story.js';

const SOLID = new Set(['h', 'n', 'f', 't', 'B', '#', 'R', 'U', 'd', 'T', 'C', 'b', 'W', 'X', 'K', 'P', 'O', 'G', 'Y', '_']);
const TRIGGER = new Set(['D', 'S', 'V', 'E', 'Z', 'J']);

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
  map.escalators ??= [];
  map.flights ??= [];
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

  // 北側（体育館のまわり）は芝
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
  rect(0, 47, 38, 1, 'n'); // 南のふち（守衛所の下からは正門）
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

  // 中央の広場（パフォーマンスエリア・エントランスエリア）
  rect(10, 25, 22, 12, 'q');
  rect(32, 29, 13, 8, 'q');
  rect(10, 29, 3, 4, 'g'); // 泉の西の植え込み
  rect(16, 29, 4, 4, 'g');
  rect(21, 27, 7, 6, 'g'); // X 字の通路で区切られた植え込み
  rect(21, 29, 7, 1, 'q');
  for (let k = 0; k < 7; k++) { dot(27 - k, 27 + k, 'q'); dot(21 + k, 27 + k, 'q'); }
  rect(29, 30, 3, 3, 'g');
  rect(33, 30, 4, 3, 'g');
  rect(16, 34, 4, 1, 'g'); rect(21, 34, 7, 1, 'g');

  // 木
  for (const [x, y] of [[9, 12], [20, 12], [47, 19], [52, 22], [60, 15], [62, 25], [9, 37], [20, 38], [13, 19], [23, 19]]) dot(x, y, 't');


  // 和泉図書館は斜めの平行四辺形。下の辺に沿って立ち入り禁止の帯、その外は芝
  const libTop = (x) => 35.8 - (x - 45.3) * 0.49;
  const libBottom = (x) => 44 - (x - 45.3) * 0.57;
  band(45, 61, libBottom, (x) => libBottom(x) + 2, 'n');
  band(45, 63, (x) => libBottom(x) + 2, (x) => libBottom(x) + 5, 'g');
  band(45, 63, (x) => libBottom(x) + 5, () => H + 1, 'g');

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
    { id: 'guard', name: '守衛所', x: 38, y: 46, w: 2, h: 1, color: 'gray' },
  ];
  for (const b of buildings) {
    if (b.poly) band(45, 59, libTop, libBottom, 'B');
    else rect(b.x, b.y, b.w, b.h, 'B');
  }

  // 入れる入口（D）と、まだ用事のない入口（扉の置き物）
  const links = [];
  const objects = [];
  const door = (x, y, to, outside) => { dot(x, y, 'D'); links.push({ x, y, to, outside }); };
  door(35, 26, { map: 'ichi1', x: 11, y: 35 }, { x: 35, y: 27 }); // 第一校舎は南。屋根の天窓の中心の真下
  door(9, 26, { map: 'shokudo1', x: 14, y: 4 }, { x: 10, y: 26 }); // 食堂は広場に面した東
  door(37, 40, { map: 'media1', x: 38, y: 8 }, { x: 38, y: 40 }); // メディア棟の入口は東
  door(16, 40, { map: 'ls1', x: 30, y: 1 }, { x: 16, y: 39 }); // ラーニングスクエアは北の東寄り
  const closed = (x, y, name, msg) => objects.push({ type: 'door', x, y, name, walkable: false, msg });
  closed(13, 24, '明大マート', ['明大マートは大にぎわい。', 'レジに長い列。買い物はまたあとで。']);
  closed(45, 42, '和泉図書館', ['図書館は明大祭のあいだもしずか。', '3日目は、中のホールでトークセッションがある。']);
  closed(13, 10, '体育館', ['体育館。中は今日はしずか。']);
  closed(13, 17, '第二学生会館', ['第二学生会館。1F のラウンジでは、ダンスや演奏の企画をやっている。', '中は人でいっぱい。また今度のぞいてみよう。']);
  closed(8, 16, '部室センター B 棟', ['部室センター B 棟の多目的ホール。', '中からバンドの演奏が聞こえる。']);

  // ステージ・総合インフォメーション・模擬店など（置き物）
  objects.push(
    { type: 'stage', id: 'main', name: 'メインステージ', x: 8, y: 32, w: 2, h: 4, face: 'east' },
    { type: 'stage', id: 'perf', name: 'パフォーマンスエリア', x: 28, y: 34, w: 3, h: 2, face: 'north' },
    { type: 'stage', id: 'entrance', name: 'エントランスエリア', x: 40, y: 33, w: 3, h: 2, face: 'south' },
    { type: 'info', name: '総合インフォメーション', x: 43, y: 38, w: 2, h: 3, nudge: [1, 0] }, // 西向き（正門からの通路に受付を向ける）
    { type: 'planter-round', name: '丸い植え込み', x: 40, y: 30, w: 3, h: 3, msg: ['エントランスエリアの後ろの、丸い植え込み。', '待ち合わせの目印になっている。'] },
    { type: 'gate', name: '第142回明大祭', x: 38, y: 47, w: 7, h: 1, walkable: true }, // 正門は守衛所の西の端まで
    { type: 'place-sign', name: '北門', x: 31, y: 12, walkable: true },
    { type: 'place-sign', name: '西門', x: 1, y: 17, walkable: true },
    { type: 'place-sign', name: '和泉のへそ', x: 27, y: 19, walkable: true },
  );
  // 模擬店のテント 1〜51番。位置は第142回明大祭パンフレットの「模擬店を探す」の配置図どおり（ここの座標に写して、通路・出入口・観客のマスだけ少しずらした）。
  // 札は、パンフレットの各模擬店の品目（1〜4番は公式サイトの企画一覧）から食べ物の種類だけを取り出したもの。店名は出さない。
  // 2・10・13番は参加体験、11番はフリーマーケット
  const tents = [
    [12, 26, 'さつまいも', 'lilac'], [13, 26, '体験', 'mint'], [14, 26, 'フルーツポンチ', 'pink'], [15, 26, 'ドリンク', 'lilac'],
    [11, 28, 'チョコバナナ', 'mint'], [12, 28, 'ソーダ', 'pink'], [17, 28, 'ポップコーン', 'lilac'], [10, 39, 'タピオカ', 'mint'],
    [11, 39, 'クッキー', 'pink'], [12, 39, '体験', 'lilac'], [13, 39, 'フリマ', 'mint'], [32, 28, '中国のお菓子', 'pink'],
    [34, 30, '体験', 'lilac'], [26, 24, 'チュロス', 'mint'], [28, 24, 'ポテト', 'pink'], [24, 27, 'チュロス', 'lilac'],
    [23, 27, '焼肉', 'mint'], [21, 27, 'たこ焼き', 'pink'], [20, 27, '焼き鳥', 'lilac'], [20, 28, 'たこ焼き', 'mint'],
    [22, 29, '餃子ドッグ', 'pink'], [23, 29, '小籠包', 'lilac'], [27, 28, 'たこ焼き', 'mint'], [28, 27, '焼き鳥', 'pink'],
    [29, 27, 'たこ焼き', 'lilac'], [30, 27, 'オムそば', 'mint'], [28, 28, 'クロッフル', 'pink'], [29, 28, '焼き鳥', 'lilac'],
    [30, 28, 'プルコギドッグ', 'mint'], [20, 30, 'バーガー', 'pink'], [20, 31, 'チュロス', 'lilac'], [22, 33, 'スープ餃子', 'mint'],
    [23, 33, 'キューバサンド', 'pink'], [24, 33, 'たこ焼き', 'lilac'], [22, 32, 'ベビーカステラ', 'mint'], [22, 31, 'チュロス', 'pink'],
    [25, 30, 'たこ焼き', 'lilac'], [26, 29, 'ポテト', 'mint'], [29, 30, 'はしまき', 'pink'], [29, 29, 'チーズボール', 'lilac'],
    [32, 32, '焼きラーメン', 'mint'], [34, 33, 'ポテト', 'pink'], [45, 25, 'たこ焼き', 'lilac'], [45, 24, 'フランクフルト', 'mint'],
    [46, 23, '焼き鳥', 'pink'], [47, 23, 'ワッフル', 'lilac'], [48, 23, '目玉焼きパン', 'mint'], [47, 24, '揚げたこ焼き', 'pink'],
    [48, 24, '水餃子', 'lilac'], [47, 25, '焼き鳥', 'mint'], [48, 25, '今川焼き', 'pink'],
  ];
  tents.forEach(([x, y, label, color], i) => objects.push({ type: 'tent', no: i + 1, x, y, w: 1, h: 1, label, color }));
  // 屋外の企画のブース（公式サイトの企画一覧の場所どおり）。札は内容を短くした言葉だけで、企画名は出さない
  const booths = [
    [37, 30, 'フォトブース', 'pink', ['センターサークルの前のフォトブース。', '明大祭の思い出を 1 枚に残せる。']],
    [38, 44, '大抽選会', 'lilac', ['守衛所とメディア棟のあいだの、明大祭大抽選会のブース。', '景品の引き換えに列ができている。']],
    [43, 43, 'キャンパスツアー', 'mint', ['図書館の前の受付。', 'ここから和泉キャンパスを案内するツアーが出発する。']],
    [57, 44, '企業ブース', 'mint', ['図書館の横に、企業のブースが並んでいる。']],
    [42, 27, '企画ガチャ', 'pink', ['第一校舎の前のカプセルガチャ。', '回すと、おすすめの企画が出てくる。迷ったときにちょうどいい。']],
    [34, 9, 'ものづくり', 'lilac', ['体育館と第一校舎のあいだのブース。', 'ひもを結んで、記念の小物を作っている。']],
  ];
  for (const [x, y, label, color, msg] of booths) objects.push({ type: 'tent', x, y, w: 2, h: 2, label, color, msg });
  objects.push(
    { type: 'cafe', name: 'LS 前のテーブル', x: 8, y: 38, w: 3, walkable: false, msg: ['白い長テーブルと赤い椅子。', 'ラーニングスクエアの前は、ひと休みする人でいっぱい。'] },
    // 屋外の休憩所・ごみステーション（GS）・自販機は、明大祭公式サイトのキャンパスマップの説明どおりの場所に置く
    { type: 'bench', name: '和泉のへそのベンチ', x: 28, y: 23, walkable: false, msg: ['ベンチ。和泉のへそでひと休み。', '模擬店のいい匂いがする。'] },
    { type: 'bench', name: '第二学生会館前のベンチ', x: 16, y: 18, walkable: false, msg: ['第二学生会館の前のベンチ。', 'ここでひと息ついている人が多い。'] },
    { type: 'bench', name: 'メインステージ横のベンチ', x: 11, y: 30, walkable: false, msg: ['メインステージのそばのベンチ。', 'ステージの音がよく聞こえる。'] },
    { type: 'bench', name: '図書館横の休憩所', x: 55, y: 44, walkable: false, msg: ['図書館の横の芝生の休憩所。', 'ここは少し静か。'] },
    { type: 'vending', name: '第一校舎前の自販機', x: 44, y: 29, walkable: false, msg: ['自動販売機。', '売り切れのランプが増えてきている……。'] },
    { type: 'trash', x: 38, y: 27, walkable: false, msg: ['第一校舎前のごみステーション。', '分別の案内が、ちゃんと守られている。'] },
    { type: 'trash', x: 37, y: 44, walkable: false, msg: ['メディア棟の横のごみステーション。', '正門から入ってきた人がよく使う。'] },
    { type: 'trash', x: 20, y: 44, walkable: false, msg: ['ラーニングスクエアとメディア棟のあいだのごみステーション。', '模擬店のごみで、容器がいっぱいになってきた。'] },
    { type: 'trash', x: 53, y: 44, walkable: false, msg: ['図書館の休憩所のごみステーション。'] },
    { type: 'trash', x: 16, y: 24, walkable: false, msg: ['明大マートの横のごみステーション。', '容器がいっぱいになったら回収を呼ぼう。'] },
  );
  // ちょうちん・並木のイルミネーション・のぼり（通れる飾り）。正門からエントランスエリアまでの通りは、ちょうちんではなく並木のイルミネーション（夜に灯る）
  const decor = [];
  for (let x = 12; x <= 30; x += 2) decor.push({ type: 'lantern', x, y: 26 });
  // 並木は通りの両側から 1 マス内側（39 と 43）。テントと重なる所だけ、外側（38 と 44）に
  const tentAt = (x, y) => objects.some((o) => o.type === 'tent' && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);
  for (const y0 of [29, 32, 35, 41, 44]) {
    const yr = y0 === 29 ? 28 : y0;
    decor.push({ type: 'illum', x: 39, y: y0 }, { type: 'illum', x: tentAt(43, yr) ? 44 : 43, y: yr });
  }
  // 総合インフォメーションを 1 マス東に寄せて空いた所にも、並木のイルミネーションを 1 本
  // 通りの西側にも同じ高さに 1 本（左右対称に）
  decor.push({ type: 'illum', x: 43, y: 38, nudge: [0, 1] }, { type: 'illum', x: 39, y: 38, nudge: [0, 1] });
  for (const [x, y] of [[37, 29], [45, 28], [9, 36], [20, 36], [31, 26], [16, 26]]) decor.push({ type: 'nobori', x, y });

  // テントと重なるちょうちん・のぼりは外す
  const onTent = (d) => objects.some((o) => o.type === 'tent' && d.x >= o.x && d.x < o.x + o.w && d.y >= o.y && d.y < o.y + o.h);
  for (let i = decor.length - 1; i >= 0; i--) if (onTent(decor[i])) decor.splice(i, 1);

  // 実行委員（通りすがり）が見回りをする場所
  const staffSpots = [[12, 27], [32, 34], [41, 44], [20, 19]];

  // 北へ NORTH 行広げて、体育館の北のグラウンドとテニスコートを足す（ここより上はフェスのマップどおりの座標で書き、最後にまとめてずらす）
  const NORTH = 10;
  const sh = (o) => { o.y += NORTH; return o; };
  buildings.forEach((b) => { sh(b); if (b.poly) b.poly = b.poly.map(([x, y]) => [x, y + NORTH]); });
  objects.forEach(sh); decor.forEach(sh);
  links.forEach((l) => { sh(l); sh(l.outside); });
  staffSpots.forEach((p) => { p[1] += NORTH; });
  const top = Array.from({ length: NORTH }, () => Array(W).fill('g'));
  const all = [...top, ...g];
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
  const tiles = all.map((r) => r.join(''));
  return finalize(scaleCampus({
    id: 'outdoor', name: '和泉キャンパス', outdoor: true, w: W, h: H + NORTH, tiles, buildings, objects, decor, links, staffSpots,
  }));
}

// 模擬店のテントは、どれも同じ 2×2 にそろえる。パンフレットの位置に入らなければ、近くの空いている所へ少しずらす
const STALL = 2;
const STALL_GROUND = new Set(['p', 'q', 'k', 'g']); // 第一校舎の東の店のように、芝の上に並ぶ所もある
const STALL_REACH = 3; // 何マスまでずらしてよいか
function growStalls(objects, rows, W, H) {
  const used = new Uint8Array(W * H);
  const mark = (o) => { for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) used[y * W + x] = 1; };
  const stalls = objects.filter((t) => t.type === 'tent' && t.no);
  for (const o of objects) if (!o.walkable && !stalls.includes(o)) mark({ w: 1, h: 1, ...o });
  // 登場人物とひみつの場所のマスには置かない
  for (const p of [...NPCS, ...SECRETS]) if (p.map === 'outdoor') used[p.y * W + p.x] = 1;
  // 置いても、正門から行ける所が減らない（通路を切らない）か
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !used[y * W + x] && !SOLID.has(rows[y][x]);
  const gate = objects.find((o) => o.type === 'gate');
  const reachable = () => {
    const seen = new Uint8Array(W * H), q = [[gate.x, gate.y]];
    seen[gate.y * W + gate.x] = 1;
    let n = 1;
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!open(nx, ny) || seen[ny * W + nx]) continue;
        seen[ny * W + nx] = 1; n++; q.push([nx, ny]);
      }
    }
    return n;
  };
  let reach = reachable();
  const fits = (x, y) => {
    for (let j = 0; j < STALL; j++) for (let i = 0; i < STALL; i++) {
      const cx = x + i, cy = y + j;
      if (cx < 0 || cy < 0 || cx >= W || cy >= H || used[cy * W + cx] || !STALL_GROUND.has(rows[cy][cx])) return false;
    }
    return true;
  };
  const offsets = [];
  for (let dy = -STALL_REACH; dy <= STALL_REACH; dy++) for (let dx = -STALL_REACH; dx <= STALL_REACH; dx++) offsets.push([dx, dy]);
  offsets.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (const o of stalls) {
    const at = offsets.map(([dx, dy]) => [o.x + dx, o.y + dy]).find(([x, y]) => {
      if (!fits(x, y)) return false;
      const cut = { x, y, w: STALL, h: STALL };
      const before = [];
      for (let j = 0; j < STALL; j++) for (let i = 0; i < STALL; i++) before.push(open(x + i, y + j));
      mark(cut);
      const n = reachable();
      if (n === reach - before.filter(Boolean).length) { reach = n; return true; }
      for (let j = 0; j < STALL; j++) for (let i = 0; i < STALL; i++) used[(y + j) * W + x + i] = 0;
      return false;
    });
    if (!at) throw new Error(`模擬店 ${o.no} 番の 2×2 のテントを置ける所がありません`);
    [o.x, o.y] = at; o.w = STALL; o.h = STALL;
  }
}

// ---------------------------------------------------------------- キャンパスを広げる
// 上の座標はキャンパスマップの格子のまま書き、最後に CAMPUS_SCALE 倍に広げる（人が入るように）。
// 地面・建物・ステージは広げ、テント・ベンチなどの置き物と木・入口は大きさを変えずに位置だけ広げる（あいだに通り道ができる）
export const CAMPUS_SCALE = 1.5;
const up = (v) => Math.ceil(v * CAMPUS_SCALE); // 格子のマス v が始まる、広げたあとのマス
const spanOf = (v, n) => [up(v), up(v + n) - up(v)];
// 格子のマス v のうち、向き dir（+1 なら大きい側、-1 なら小さい側）の端のマス
const edge = (v, dir) => (dir > 0 ? up(v + 1) - 1 : up(v));
const GROWS = new Set(['stage', 'pitch', 'courts']);
const KEEP_ONE = new Set(['t', 'D']);

function scaleCampus(m) {
  const W = up(m.w), H = up(m.h);
  const at = (x, y) => m.tiles[y]?.[x];
  const ground = (x, y) => {
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const t = at(x + dx, y + dy);
      if (t && !KEEP_ONE.has(t) && t !== 'B') return t;
    }
    return 'p';
  };
  const rows = [];
  for (let j = 0; j < H; j++) {
    let r = '';
    for (let i = 0; i < W; i++) {
      const ox = Math.floor(i / CAMPUS_SCALE), oy = Math.floor(j / CAMPUS_SCALE);
      let t = at(ox, oy);
      if (t === 'D') t = 'B'; // 入口は下で 1 マスだけ置き直す
      else if (KEEP_ONE.has(t) && (i !== up(ox) || j !== up(oy))) t = ground(ox, oy);
      r += t;
    }
    rows.push(r.split(''));
  }
  // 建物の入口は、外に出るマスの側の 1 マスだけ
  const exits = new Map(); // 格子の「出たマス」→ 広げたあとの出たマス（屋内の出口の行き先を合わせるため）
  for (const l of m.links) {
    const dx = Math.sign(l.outside.x - l.x), dy = Math.sign(l.outside.y - l.y);
    const door = { x: edge(l.x, dx), y: edge(l.y, dy) };
    const out = { x: dx ? edge(l.outside.x, -dx) : door.x, y: dy ? edge(l.outside.y, -dy) : door.y };
    exits.set(`${l.outside.x},${l.outside.y}`, out);
    Object.assign(l, door); l.outside = out;
    rows[door.y][door.x] = 'D';
  }
  for (const b of m.buildings) {
    [b.x, b.w] = spanOf(b.x, b.w); [b.y, b.h] = spanOf(b.y, b.h);
    if (b.poly) b.poly = b.poly.map(([x, y]) => [x * CAMPUS_SCALE, y * CAMPUS_SCALE]);
  }
  for (const o of m.objects) {
    const w = o.w ?? 1, h = o.h ?? 1;
    if (GROWS.has(o.type)) { [o.x, o.w] = spanOf(o.x, w); [o.y, o.h] = spanOf(o.y, h); continue; }
    // 模擬店のテント（番号つき）は、広げる前の 1 マスぶんいっぱいに大きくする（となりの店とすき間なく並ぶ）
    if (o.type === 'tent' && o.no) { [o.x, o.w] = spanOf(o.x, w); [o.y, o.h] = spanOf(o.y, h); continue; }
    if (o.type === 'gate') { [o.x, o.w] = spanOf(o.x, w); o.y = up(o.y); continue; } // 正門は通りの幅に合わせる
    if (w === 1 && h === 1 && at(o.x, o.y) === 'B') {
      // 建物の壁にある扉は、外に面した側の端に
      const [dx, dy] = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([dx, dy]) => at(o.x + dx, o.y + dy) !== 'B') ?? [0, 0];
      o.x = edge(o.x, dx); o.y = edge(o.y, dy);
      continue;
    }
    o.x = up(o.x); o.y = up(o.y);
  }
  growStalls(m.objects, rows, W, H);
  for (const d of m.decor) { d.x = up(d.x); d.y = up(d.y); }
  // nudge: 広げたあとに、マス単位で少しずらす（格子の 1 マスより細かく位置を合わせたいとき）
  for (const o of [...m.objects, ...m.decor]) if (o.nudge) { o.x += o.nudge[0]; o.y += o.nudge[1]; delete o.nudge; }
  // 広げたテントの下になったちょうちん・並木は外す
  m.decor = m.decor.filter((d) => !m.objects.some((o) => o.type === 'tent' && d.x >= o.x && d.x < o.x + o.w && d.y >= o.y && d.y < o.y + o.h));
  for (const p of m.staffSpots) { p[0] = up(p[0]); p[1] = up(p[1]); }
  return { ...m, w: W, h: H, tiles: rows.map((r) => r.join('')), exits };
}

// ---------------------------------------------------------------- 屋内
function indoor(def) {
  const tiles = def.tiles ?? def.ascii.trim().split('\n').map((r) => r.trim());
  const h = tiles.length, w = tiles[0].length;
  for (const r of tiles) if (r.length !== w) throw new Error(`${def.id}: 行の長さがそろっていません`);
  const objects = [];
  for (const d of def.doors ?? []) objects.push({ type: 'room-door', x: d.x, y: d.y, label: d.label, sign: d.sign, toilet: d.toilet, msg: d.msg, walkable: false });
  for (const o of def.props ?? []) objects.push({ walkable: false, ...o });
  return finalize({ outdoor: false, objects, decor: [], buildings: [], ...def, tiles, w, h });
}

const SHOKUDO1 = indoor({
  id: 'shokudo1', name: '食堂 1F', building: 'shokudo', floor: 1,
  ascii: `
    ################
    #......CCCCC..S#
    #..............#
    #.TT..TT..TT...#
    #..............E
    #.TT..TT..TT...#
    #.bb..bb..bb...#
    #.TT..TT..TT..P#
    #..............#
    ################`,
  stairs: [{ x: 14, y: 1, spawn: { x: 14, y: 2 } }], // 階段は北東
  links: [{ x: 15, y: 4, to: { map: 'outdoor', x: 10, y: 36 } }],
  props: [{ type: 'counter-sign', x: 7, y: 1, w: 5, label: '食堂', msg: ['今日は模擬店に人が流れて、食堂はすこし静か。'] }],
});

const SHOKUDO2 = indoor({
  id: 'shokudo2', name: '食堂 2F 控室', building: 'shokudo', floor: 2,
  ascii: `
    ################
    #KKK.WWWW.....S#
    #..............#
    #..TTTTTTTT....#
    #..............#
    #..TTTTTTTT..XX#
    #..............#
    #P...........XX#
    #..............#
    ################`,
  stairs: [{ x: 14, y: 1, spawn: { x: 14, y: 2 } }], // 階段は北東
  props: [
    { type: 'note', x: 5, y: 1, w: 4, label: 'ホワイトボード', msg: ['ホワイトボードに、3日間のステージの時間がびっしり。', '委員のひとことメモや、差し入れのお礼も書いてある。'] },
    { type: 'note', x: 1, y: 1, w: 3, msg: ['棚には無線機の充電器がずらり。', '充電を忘れると一日がつらい。'] },
    { type: 'note', x: 13, y: 5, w: 2, h: 3, name: '段ボール', msg: ['段ボールの山。', '中身は予備のガムテープと軍手と養生テープ。'] },
    // 法被を脱いだり着たりするハンガーラック（階段のすぐそば。出入りのついでに着替えられる）
    { type: 'hanger', x: 11, y: 1, w: 2, name: 'ハンガーラック' },
  ],
});

const SHOKUDO3 = indoor({
  id: 'shokudo3', name: '食堂 3F 本部', building: 'shokudo', floor: 3,
  ascii: `
    ################
    #KKK.WWWW.....S#
    #..............#
    #..TTTTTTTT....#
    #..............#
    #..TTTTTTTT..XX#
    #..............#
    #P...........XX#
    #..............#
    ################`,
  stairs: [{ x: 14, y: 1, spawn: { x: 14, y: 2 } }], // 階段は北東
  props: [
    { type: 'note', x: 5, y: 1, w: 4, label: '本部', msg: ['本部のホワイトボード。各局の動きと、今日のステージの時間がびっしり。'] },
    { type: 'note', x: 1, y: 1, w: 3, msg: ['無線機の充電器がずらり。', '充電を忘れると一日がつらい。'] },
    { type: 'note', x: 13, y: 5, w: 2, h: 3, msg: ['予備の備品の段ボール。'] },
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

export const MAPS = Object.fromEntries([buildOutdoor(), SHOKUDO1, SHOKUDO2, SHOKUDO3, ...FLOOR_PLANS.map(indoor)].map((m) => [m.id, m]));
// 屋内の出口の行き先（格子の座標で書いてある）を、広げたキャンパスの出たマスに合わせる
for (const m of Object.values(MAPS)) {
  for (const l of m.outdoor ? [] : m.links) {
    if (l.to?.map !== 'outdoor') continue;
    const out = MAPS.outdoor.exits.get(`${l.to.x},${l.to.y}`);
    if (!out) throw new Error(`${m.id}: 出口の行き先 (${l.to.x},${l.to.y}) が屋外の入口の外ではありません`);
    l.to = { ...l.to, ...out };
  }
}

// 建物の階（まだ作っていない階は「用事がない」と表示する）
export const BUILDING_FLOORS = {
  shokudo: { name: '食堂', floors: [1, 2, 3] },
  ichi: { name: '第一校舎', floors: [1, 2, 3, 4] },
  ls: { name: 'ラーニングスクエア', floors: [1, 2, 3, 4, 5, 6] },
  media: { name: 'メディア棟', floors: [1, 2, 3, 4, 5, 6] },
};
