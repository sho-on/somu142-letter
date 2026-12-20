// 第一校舎・メディア棟・和泉ラーニングスクエアの各階（ブラウザと Node の両方から使う。DOM に触れない）
//
// パンフレットのフロアマップ（斜めから見た図）を、真上から見た形に直してから写した間取り。
// 外形・部屋の数と並び・階段とエレベーターとお手洗いの位置・入口は、図に合わせている。
// 扉の札は、その教室で実際にやっている企画の内容を短い言葉にしたもの（第142回明大祭の公式サイトとパンフレットから）。
// 教室番号は、部屋と企画を結ぶための鍵としてコードの中だけで使い、画面には出さない。団体名・企画名も出さない。
//
// 間取りは plan() の中で、四角を塗り重ねて作る。
//   floor  … 床（. のほか A 明るい床 / O 吹き抜け / G 舞台 などのタイルも塗れる）
//   out    … 建物の外（_）
//   room   … 中に入れない部屋。扉の位置と札を一緒に決める。札が「お手洗い」ならお手洗いの色になり、札の代わりに扉へ男女のアイコンを描く。
//            札の代わりに { room: '305' } を渡すと、ROOM_PROJECTS のその教室の企画を札にする（企画がなければ empty か空き教室）
//   stair  … 階段（S）。lift … エレベーター（V）。どちらも乗ると階を選べる。同じ id どうしがつながる
//   exit   … 外への出口（E）。esc … エスカレーターの乗り口（Z）。乗るとすぐ 1 つ上（下）の階へ行く
//   flight … 1 階分だけの階段（J）。はしごのように縦に通っていない階段。乗ると 1 つ上（下）の階へ行く
// meta に mirror: true を付けると、書いた間取りを最後に東西反転する（パンフレットの図の東西が逆の建物）。flipNS: true は南北の反転。
// 最後に、建物の外（_）のうち中に接しているマスを、自動で外壁（#）にする。

// 教室ごとの企画（第142回明大祭の公式サイトの企画一覧とパンフレットから）。建物ごとに、教室番号を鍵にする。
// 札は企画の内容を短い一般的な言葉にしたもの。2 教室を使う企画は両方に同じ札を付ける。
export const ROOM_PROJECTS = {
  ichi: {
    205: { label: 'ラウンジ', msg: '保護者向けのラウンジ（2日目）。ひと休みできる。' },
    208: { label: '射的', msg: 'エアガンの射的。本格的なシューティングが体験できる。' },
    209: { label: '射的', msg: 'エアガンの射的。的を倒すと歓声が上がる。' },
    210: { label: '講演会', msg: 'ゲストを招いた講演会やトークイベントの会場。' },
    211: { label: 'トークショー', msg: 'トークショーやお笑いライブの会場。開演前から列ができている。' },
    212: { label: '謎解き', msg: '物語の謎を解く体験企画。' },
    213: { label: 'ベビーカステラ', msg: 'ベビーカステラの喫茶。甘い香りがする。' },
    301: { label: 'ゲーム大会', msg: '対戦ゲームで遊べる部屋。歓声が上がっている。' },
    302: { label: '脱出ゲーム', msg: '脱出ゲーム。中から悲鳴まじりの笑い声が聞こえる。' },
    303: { label: '謎解き', msg: '推理ものの謎解き企画。' },
    304: { label: 'サイダー', msg: 'フルーツサイダーの喫茶。' },
    305: { label: 'チャレンジ', msg: '記録に挑戦したり、実験を体験したりできる。' },
    306: { label: 'チャレンジ', msg: '記録に挑戦したり、実験を体験したりできる。' },
    307: { label: '鉄道展示', msg: '鉄道の展示。模型が走っている。' },
    308: { label: '鉄道展示', msg: '鉄道の展示。写真や部品が並んでいる。' },
    312: { label: '手作り市', msg: '手作りのものが並ぶマーケット。' },
    313: { label: '手作り市', msg: '手作りのものが並ぶマーケット。' },
    314: { label: '的あて', msg: '9 マスの的をボールで撃ち抜くゲーム。' },
    315: { label: 'ペルー喫茶', msg: '南米ペルーの味と文化を紹介する喫茶。' },
    316: { label: '歓迎スペース', msg: '卒業生や保護者を迎える休憩スペース。' },
    317: { label: '歓迎スペース', msg: '卒業生や保護者を迎える休憩スペース。' },
    401: { label: '駄菓子カフェ', msg: '駄菓子をつまみながらボードゲームで遊べる。' },
    402: { label: '似顔絵', msg: '似顔絵を描いてもらえる。' },
    403: { label: 'カフェ', msg: 'ゆっくりできるカフェ。' },
    404: { label: 'ボドゲカフェ', msg: 'コーヒー片手にボードゲームが遊べるカフェ。' },
    405: { label: 'キャップ野球', msg: 'ペットボトルのキャップで野球をする体験企画。' },
    406: { label: '短歌の部誌', msg: '短歌の部誌を頒布している。' },
    411: { label: 'マンガ展示', msg: 'マンガやイラストの展示。' },
    412: { label: '駄菓子カジノ', msg: '駄菓子を賭けて遊ぶゲーム。' },
    415: { label: '寄席', msg: '落語の寄席。笑い声が聞こえる。' },
  },
  media: {
    M302: { label: '講演会', msg: 'ゲストを招いた講演会（3日目）。' },
    M303: { label: 'お笑いライブ', msg: 'お笑いライブ（3日目）。' },
    M402: { label: '謎解き', msg: 'ミッションをクリアしていく謎解きとスタンプラリー。' },
    M403: { label: '射的', msg: '射的で景品をねらえる。' },
    M404: { label: 'ゲーム展示', msg: 'ゲーム作品のファンによる展示。' },
    M405: { label: 'お絵かき', msg: '夜空に夢を描くお絵かき体験。' },
    M406: { label: 'お絵かき', msg: '夜空に夢を描くお絵かき体験。' },
    M502: { label: 'ボッチャ', msg: 'パラスポーツのボッチャが体験できる（2日目）。' },
    M503: { label: '書道展', msg: '書道作品の展示。' },
    M504: { label: '書道展', msg: '書道作品の展示。' },
    M505: { label: '書道展', msg: '書道作品の展示。' },
    M506: { label: 'コラボ展示', msg: '近くの小学校の子どもたちと大学生のコラボ展示。' },
    M507: { label: '未来展', msg: '学生が考えた「未来」の展示。' },
    M508: { label: '歴史展示', msg: '歴史研究の展示。' },
    M509: { label: '能楽体験', msg: '能楽の展示と体験。日によってワークショップもある。' },
    M510: { label: '能楽体験', msg: '能楽の展示と体験。日によってワークショップもある。' },
    M511: { label: '謎解き', msg: '謎解きルーム。' },
    M512: { label: '謎解き', msg: '謎解きルーム。' },
    M513: { label: 'カードゲーム', msg: 'カードゲームの体験会。' },
    M514: { label: 'カードゲーム', msg: 'カードゲームの体験会。' },
    M515: { label: 'スポーツ展', msg: '大学スポーツの展示。' },
    M516: { label: 'スポーツ展', msg: '大学スポーツの展示。' },
    M603: { label: '手話クイズ', msg: '手話のクイズと展示の企画。' },
    M604: { label: '韓国体験', msg: '韓国の文化を体験できる。' },
    M605: { label: 'ミステリ', msg: 'ミステリ小説の展示と頒布。' },
    M606: { label: '麻雀', msg: '模擬雀荘。初心者も歓迎。' },
    M607: { label: 'ファン展示', msg: 'アイドルゲームのファンによる展示。' },
    M608: { label: '文芸誌', msg: '文芸誌の頒布会。' },
  },
  ls: {
    LS202: { label: '教室ライブ', msg: 'ギターや三味線の教室ライブ。' },
    LS204: { label: '美術展', msg: '美術作品の展示。' },
    LS205: { label: '美術展', msg: '美術作品の展示。' },
    LS206: { label: '交流ブース', msg: '明大生と話せる交流ブース。' },
    LS301: { label: 'イラスト展', msg: 'イラストの展示とコンテスト。' },
    LS302: { label: 'イラスト展', msg: 'イラストの展示とコンテスト。' },
    LS303: { label: '模型展示', msg: '模型の展示。' },
    LS304: { label: '受験生向け', msg: '受験生向けの展示。大学生活のことが分かる。' },
    LS305: { label: '受験生向け', msg: '受験生向けの展示。大学生活のことが分かる。' },
    LS306: { label: 'ラウンジ', msg: '保護者向けのラウンジ（2日目）。' },
    LS401: { label: 'お笑いライブ', msg: 'お笑いライブ。日によってダンスのステージもある。' },
    LS402: { label: '教室ライブ', msg: 'バンドやピアノの教室ライブ。' },
    LS403: { label: 'アート展', msg: '芸術祭の展示。' },
    LS404: { label: 'チャレンジ', msg: '子ども向けのチャレンジ企画。' },
    LS405: { label: 'チャレンジ', msg: '子ども向けのチャレンジ企画。' },
    LS406: { label: 'チャレンジ', msg: '子ども向けのチャレンジ企画。' },
    LS407: { label: 'VRゲーム', msg: '学生が作ったゲームの展示。VR 体験もできる。' },
    LS408: { label: 'ボランティア', msg: 'レクリエーションでボランティアを体験できる。' },
    LS501: { label: 'ライブ', msg: 'アカペラやバンドのライブ。' },
    LS502: { label: '教室ライブ', msg: '教室がライブハウスになっている。' },
    LS503: { label: 'ボードゲーム', msg: 'ボードゲームの体験。' },
    LS505: { label: 'フェアトレード', msg: 'フェアトレードとエシカル消費の展示。' },
    LS506: { label: '地学ひろば', msg: '岩石や化石など、地学の展示。' },
    LS601: { label: 'トーク', msg: 'トークショーや音楽ライブの会場。' },
  },
};

const ROOM_MSG = {
  休憩室: '休憩室。ひと休みしている人が多い。',
  お手洗い: 'お手洗い。',
  教員控室: '教員控室。ここから先は入れない。',
  講義室: '大きな講義室。今日は使っていない。',
  空き教室: 'この教室は、今日は使っていない。',
  診療所: '診療所。具合の悪い人は、ここで休める。',
  救護: '救護の部屋。ばんそうこうと保冷剤のストックを確認。',
  落とし物: '落とし物の一時置き場。届いたものは総合インフォメーションに回す。',
};

const UNSIGNED = new Set(['空き教室', '講義室']);

function plan(meta, build) {
  const { w, h } = meta;
  const g = Array.from({ length: h }, () => Array(w).fill('_'));
  const roomId = new Array(w * h).fill(-1);
  const doors = [], stairs = [], escalators = [], flights = [], links = [], props = [];
  let rooms = 0;
  const projects = ROOM_PROJECTS[meta.building] ?? {};
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const fill = (x, y, ww, hh, t) => {
    for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (inb(i, j)) g[j][i] = t;
  };
  const p = {
    floor: (x, y, ww, hh, t = '.') => fill(x, y, ww, hh, t),
    out: (x, y, ww, hh) => fill(x, y, ww, hh, '_'),
    tile: (x, y, t) => fill(x, y, 1, 1, t),
    // label は札の文字か、{ room: 教室番号, empty: 企画がないときの札 }。省くと空き教室
    // お手洗いは、札の代わりに扉に男女のアイコンを描く。toilet は 'women'・'men'・'both'（省くと両方）
    room(x, y, ww, hh, door, label = '空き教室', toilet = 'both') {
      let msg, key;
      if (typeof label === 'object') {
        key = label.room;
        const pj = projects[key];
        msg = pj?.msg;
        label = pj?.label ?? label.empty ?? '空き教室';
      }
      const id = rooms++;
      fill(x, y, ww, hh, label === 'お手洗い' ? 'U' : 'R');
      for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (inb(i, j)) roomId[j * w + i] = id;
      if (door) {
        g[door[1]][door[0]] = 'd';
        const wc = label === 'お手洗い' ? { toilet } : {};
        // 企画のない教室（空き教室・講義室）は札を出さず、ただの扉にする
        const sign = !UNSIGNED.has(label);
        doors.push({ x: door[0], y: door[1], label, room: key, sign, ...wc, msg: [msg ?? ROOM_MSG[label] ?? `${label}。`] });
      }
    },
    stair(id, x, y, spawn) { g[y][x] = 'S'; stairs.push({ id, x, y, spawn: { x: spawn[0], y: spawn[1] } }); },
    lift(id, x, y, spawn) { g[y][x] = 'V'; stairs.push({ id, x, y, spawn: { x: spawn[0], y: spawn[1] }, lift: true }); },
    // エスカレーターの乗り口（1 マス）。dir は 'up' か 'down'。乗るとすぐ 1 つ上（下）の階へ行く
    esc(dir, x, y, spawn) { g[y][x] = 'Z'; escalators.push({ dir, x, y, spawn: { x: spawn[0], y: spawn[1] } }); },
    // 1 階分だけの階段（J）。乗るとすぐ 1 つ上（下）の階へ行き、その階段の向こうの端（逆向きの階段のそば）に着く
    flight(dir, x, y, spawn) { g[y][x] = 'J'; flights.push({ dir, x, y, spawn: { x: spawn[0], y: spawn[1] } }); },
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
  // mirror: 図の東西が逆の建物は、図のとおりに書いてから、ここで東西を反転する。flipNS は南北の反転（両方で 180 度回る）
  if (meta.mirror || meta.flipNS) {
    const mx = (x, ww = 1) => (meta.mirror ? w - ww - x : x);
    const my = (y, hh = 1) => (meta.flipNS ? h - hh - y : y);
    const g0 = g.map((r) => [...r]), id0 = [...roomId];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      g[my(y)][mx(x)] = g0[y][x];
      roomId[my(y) * w + mx(x)] = id0[y * w + x];
    }
    const move = (o) => { o.x = mx(o.x); o.y = my(o.y); if (o.spawn) { o.spawn.x = mx(o.spawn.x); o.spawn.y = my(o.spawn.y); } };
    [...doors, ...stairs, ...escalators, ...flights, ...links].forEach(move);
    for (const o of props) { o.x = mx(o.x, o.w ?? 1); o.y = my(o.y, o.h ?? 1); }
  }
  return { ...meta, tiles: g.map((r) => r.join('')), roomId, doors, stairs, escalators, flights, links, props };
}

// ---------------------------------------------------------------- 第一校舎
// 南北に長い建物。まん中やや西に吹き抜け、南東に東へ張り出した部屋。1F・2F は北へ大きく広がる。
// 階段: 南西（sw）・吹き抜けの南（c）・吹き抜けの北（ne）。1F と 2F のあいだだけは、吹き抜けの北西にもう 1 つ（flight）。エレベーター: 吹き抜けの南（evs）だけ（北にはない）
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
  p.flight('up', 10, 15, [10, 16]);       // 吹き抜けの北西の、2F へだけ上る階段
  p.exit(11, 36, { map: 'outdoor', x: 35, y: 37 }); // 入口は南。屋根の天窓（吹き抜け）の中心の真下
  p.exit(12, 36, { map: 'outdoor', x: 35, y: 37 });
  // 北西の角の国際交流ラウンジ（壁のない明るいスペース）
  p.floor(1, 1, 8, 6, 'A');
  for (const [x, y] of [[2, 2], [3, 2], [6, 2], [7, 2], [2, 5], [3, 5], [6, 5], [7, 5]]) p.tile(x, y, 'b');
  p.prop({ type: 'note', x: 4, y: 1, label: '国際交流ラウンジ', msg: ['国際交流ラウンジ。いろいろな国の言葉が聞こえてくる。'] });
  for (const [x, y] of [[16, 4], [17, 4], [19, 12], [19, 20]]) p.tile(x, y, 'b');
  p.tile(9, 1, 'P'); p.tile(21, 1, 'P');
});

const ICHI2 = plan({ id: 'ichi2', name: '第一校舎 2F', building: 'ichi', floor: 2, w: ICHI_W, h: ICHI_H }, (p) => {
  ichiCore(p, { top: 13 });
  p.flight('down', 10, 15, [10, 16]);     // 1F へだけ下りる階段（吹き抜けの北西）
  p.room(1, 1, 11, 12, [8, 12], { room: '210', empty: '講義室' });
  p.room(12, 1, 10, 12, [15, 12], { room: '211', empty: '講義室' });
  p.room(1, 13, 6, 8, [6, 16], { room: '209' });
  p.room(1, 21, 6, 8, [6, 24], { room: '208' });
  p.room(1, 29, 4, 3, [4, 29], { room: '207' });
  p.room(17, 13, 5, 4, [17, 14], { room: '212' });
  p.room(17, 17, 5, 4, [17, 18], { room: '213' });
  p.room(17, 21, 5, 4, [17, 22], { room: '214' });
  p.room(17, 25, 5, 4, [17, 26], 'お手洗い', 'women');
  p.room(17, 29, 5, 3, [17, 29], 'お手洗い', 'men');
  ichiAnnex(p, '診療所');
  // 南: 西寄りは外のテラス
  p.room(1, 34, 6, 2, [3, 34], { room: '206' });
  p.room(11, 34, 3, 2, [12, 34], { room: '205' });
  for (const [x0, x1, no] of [[14, 17, '204'], [18, 22, '203'], [23, 26, '202'], [27, 31, '201']]) p.room(x0, 34, x1 - x0 + 1, 5, [x0 + 1, 34], { room: no });
});

const ICHI3 = plan({ id: 'ichi3', name: '第一校舎 3F', building: 'ichi', floor: 3, w: ICHI_W, h: ICHI_H }, (p) => {
  ichiCore(p, { top: 11 });
  p.floor(1, 11, 21, 2);                  // 北の廊下
  p.room(1, 13, 6, 8, [6, 16], { room: '314' });
  p.room(1, 21, 6, 4, [6, 22], { room: '313' });
  p.room(1, 25, 6, 4, [6, 26], { room: '312' });
  p.room(1, 29, 4, 3, [4, 29], { room: '311' });
  p.room(17, 13, 5, 4, [17, 14], { room: '315' });
  p.room(17, 17, 5, 4, [17, 18], { room: '316' });
  p.room(17, 21, 5, 4, [17, 22], { room: '317' });
  p.room(17, 25, 5, 4, [17, 26], 'お手洗い', 'women');
  p.room(17, 29, 5, 3, [17, 29], 'お手洗い', 'men');
  ichiAnnex(p, { room: '303' });
  const south = [[1, 3, '310'], [4, 6, '309'], [7, 8, '308'], [9, 11, '307'], [12, 15, '306'], [16, 19, '305'], [20, 23, '304'], [24, 27, '302'], [28, 31, '301']];
  for (const [x0, x1, no] of south) p.room(x0, 34, x1 - x0 + 1, 5, [x0 + 1, 34], { room: no });
});

const ICHI4 = plan({ id: 'ichi4', name: '第一校舎 4F', building: 'ichi', floor: 4, w: ICHI_W, h: ICHI_H }, (p) => {
  ichiCore(p, { top: 12 });
  p.room(1, 12, 6, 7, [6, 15], { room: '413' });
  p.room(1, 19, 6, 6, [6, 21], { room: '412' });
  p.room(1, 25, 6, 4, [6, 26], { room: '411' });
  p.room(1, 29, 4, 3, [4, 29]);
  p.room(17, 12, 5, 7, [17, 15], { room: '414' });
  p.room(17, 19, 5, 6, [17, 21], { room: '415' });
  p.room(17, 25, 5, 4, [17, 26], 'お手洗い', 'women');
  p.room(17, 29, 5, 3, [17, 29], 'お手洗い', 'men');
  ichiAnnex(p, { room: '403' });
  const south = [[1, 6, '408'], [7, 11, '407'], [12, 15, '406'], [16, 19, '405'], [20, 23, '404'], [24, 27, '402'], [28, 31, '401']];
  for (const [x0, x1, no] of south) p.room(x0, 34, x1 - x0 + 1, 5, [x0 + 1, 34], { room: no });
});

// ---------------------------------------------------------------- メディア棟
// 東西に長い建物。上の階は北に教室の列、中央に東西の廊下（光庭・エレベーター・階段・エスカレーター・お手洗い）、南に教室の列。
// パンフレットの図は 180 度回っている（図の東＝実際の西、図の北＝実際の南）。座標と方角のコメントは図のまま書き、
// mirror と flipNS で最後に回す。1F〜3F は形が不規則。エレベーター（ev）は図の西寄り、階段（c）はそのすぐ東。
// 入口は 1F の実際の東（図の西）。
const MEDIA_W = 40, MEDIA_H = 17, MEDIA_TOP = 6;
const media = (floor) => ({ id: `media${floor}`, name: `メディア棟 ${floor}F`, building: 'media', floor, w: MEDIA_W, h: MEDIA_H, mirror: true, flipNS: true });

// 教室番号は、北の列が西から 01・02…、南の列はその続きを東から数える
function mediaUpper(p, floor, north, south, middle) {
  const no = (n) => ({ room: `M${floor}${String(n).padStart(2, '0')}` });
  p.floor(1, 1, 38, 15);
  north.forEach(([x0, x1], i) => p.room(x0, 1, x1 - x0 + 1, 4, [Math.floor((x0 + x1) / 2), 4], no(i + 1)));
  south.forEach(([x0, x1], i) => p.room(x0, 11, x1 - x0 + 1, 5, [Math.floor((x0 + x1) / 2), 11], no(north.length + south.length - i)));
  p.lift('ev', 7, 8, [8, 8]);            // 1F〜3F と同じ縦の位置
  p.stair('c', 12, 8, [12, 9]);
  p.floor(17, 7, 3, 1, 'Y');
  if (floor < MEDIA_TOP) p.esc('up', 16, 7, [15, 7]);
  p.esc('down', 20, 7, [21, 7]);
  p.room(25, 6, 6, 4, [27, 9], 'お手洗い');
  middle?.(p);
}

const MEDIA_NORTH10 = [[1, 4], [5, 8], [9, 12], [13, 16], [17, 19], [20, 23], [24, 27], [28, 31], [32, 34], [35, 38]];
const MEDIA_SOUTH8 = [[1, 3], [4, 7], [15, 18], [19, 22], [23, 26], [27, 29], [30, 33], [34, 38]];

const MEDIA1 = plan(media(1), (p) => {
  p.floor(1, 1, 38, 15);
  p.out(1, 1, 7, 2);                      // 北西の角は外
  p.room(23, 1, 16, 15, [23, 8], '教員控室');  // お手洗いより実際の西（図の東）はすべて教員控室。入れない
  p.room(18, 12, 5, 4, [20, 12], 'お手洗い');
  p.floor(14, 13, 3, 1, 'Y');
  p.esc('up', 13, 13, [12, 13]);
  p.lift('ev', 7, 8, [8, 8]);
  p.stair('c', 12, 8, [12, 9]);
  for (const y of [7, 8]) p.exit(0, y, { map: 'outdoor', x: 38, y: 50 }); // 入口は実際の東（図の西の端）
  for (const [x, y] of [[4, 5], [5, 5]]) p.tile(x, y, 'b');
  p.tile(9, 1, 'P');
});

const MEDIA2 = plan(media(2), (p) => {
  p.floor(9, 1, 30, 15);
  p.floor(7, 7, 2, 3);                    // 西へ突き出した廊下
  p.out(9, 10, 6, 6);                     // 南西は外
  p.room(9, 1, 4, 6, [10, 6]);
  p.room(13, 1, 6, 6, [15, 6]);
  p.room(19, 1, 10, 6, [23, 6]);
  p.room(30, 1, 9, 6, [33, 6], '講義室');
  p.floor(17, 8, 3, 1, 'Y');
  p.esc('up', 16, 8, [15, 8]); p.esc('down', 20, 8, [21, 8]);
  p.room(24, 12, 6, 4, [26, 12], 'お手洗い');
  p.lift('ev', 7, 8, [8, 8]);
  p.stair('c', 12, 8, [12, 9]);
});

const MEDIA3 = plan(media(3), (p) => {
  p.floor(1, 1, 38, 15);
  p.out(1, 10, 14, 6);                    // 南西は外
  p.room(1, 1, 8, 6, [4, 6], '講義室');
  p.room(9, 1, 11, 6, [14, 6], { room: 'M302', empty: '講義室' });
  p.room(20, 1, 9, 6, [24, 6], { room: 'M303' });
  p.room(31, 1, 8, 7, [31, 4]);
  p.room(31, 8, 8, 8, [31, 11]);
  p.room(15, 10, 9, 6, [19, 10]);
  p.room(24, 10, 5, 6, [26, 10], 'お手洗い');
  p.floor(17, 8, 3, 1, 'Y');
  p.esc('up', 16, 8, [15, 8]); p.esc('down', 20, 8, [21, 8]);
  p.lift('ev', 7, 8, [8, 8]);
  p.stair('c', 12, 8, [12, 9]);
});

const MEDIA4 = plan(media(4), (p) => {
  mediaUpper(p, 4, [[1, 4], [5, 8], [9, 12], [13, 16], [17, 19], [20, 23], [24, 27], [28, 32], [33, 38]],
    [[1, 7], [8, 15], [16, 22], [23, 29], [30, 38]], (q) => {
      q.floor(1, 6, 6, 4, 'A');
      q.floor(31, 5, 8, 6, 'A');
      q.prop({ type: 'note', x: 1, y: 6, label: 'A ラウンジ', msg: ['4F の A ラウンジ。写真展をやっている。'] });
      q.prop({ type: 'note', x: 38, y: 7, label: 'B ラウンジ', msg: ['4F の B ラウンジ。この先の連絡通路は、今日は通れない。'] });
    });
});

const MEDIA5 = plan(media(5), (p) => {
  mediaUpper(p, 5, MEDIA_NORTH10, MEDIA_SOUTH8, (q) => {
    q.floor(2, 6, 5, 4, 'O');
    q.floor(31, 6, 6, 4, 'O');
    q.floor(8, 11, 7, 5, 'A');            // ラウンジ（南の窓まで開けている）
    q.tile(9, 14, 'b'); q.tile(10, 14, 'b'); q.tile(12, 14, 'b'); q.tile(13, 14, 'b');
    q.prop({ type: 'note', x: 8, y: 15, label: 'ラウンジ', msg: ['5F のラウンジ。南の窓からキャンパスが見下ろせる。', '今日はここで写真展も開かれている。'] });
  });
});

const MEDIA6 = plan(media(6), (p) => {
  mediaUpper(p, 6, MEDIA_NORTH10, MEDIA_SOUTH8, (q) => {
    q.floor(2, 6, 5, 4, 'O');
    q.floor(31, 6, 6, 4, 'O');
    q.floor(8, 11, 7, 5, 'O');            // 5F のラウンジの吹き抜け
  });
});

// ---------------------------------------------------------------- 和泉ラーニングスクエア
// 東西に長い建物。東の端にエレベーター（ev）と階段（e）とお手洗い。
// 吹き抜けのまわりの階段は 1 階分ずつ別の場所にある（flight）。上の階へは up、下の階へは down の階段に乗る。
// 1F は西に六角形の大教室 LS101（屋内ステージ）、東にセンターアゴラ。入口は北。
const LS_W = 37, LS_H = 13, LS_TOP = 6;

// お手洗いは東西に横長。扉は省くと南西の角。wc: null ならお手洗いを置かない（1F は別の場所にある）
function lsEast(p, { wc = [31, 1, 5, 2], wcDoor, lift = [32, 7], stair = [34, 9] } = {}) {
  if (wc) p.room(wc[0], wc[1], wc[2], wc[3], wcDoor ?? [wc[0], wc[1] + wc[3] - 1], 'お手洗い');
  p.lift('ev', lift[0], lift[1], [lift[0] - 1, lift[1]]);
  p.stair('e', stair[0], stair[1], [stair[0] - 1, stair[1]]);
}

const LS1 = plan({ id: 'ls1', name: 'ラーニングスクエア 1F', building: 'ls', floor: 1, w: LS_W, h: 16 }, (p) => {
  p.floor(1, 1, 35, 14);
  // LS101（六角形。斜めの壁は段々で表す）
  // まわりの廊下は 2 マスあける
  p.floor(1, 3, 16, 10, '#');
  p.floor(6, 4, 10, 1); p.floor(3, 5, 13, 1); p.floor(2, 6, 14, 4); p.floor(3, 10, 13, 1); p.floor(6, 11, 10, 1);
  p.floor(16, 5, 1, 1); p.floor(16, 10, 1, 1);                 // LS101 の出入口
  p.floor(2, 6, 2, 4, 'G');                                    // 舞台（西の壁ぎわ）
  for (const x of [6, 8, 10, 12]) { p.floor(x, 5, 1, 2, 'T'); p.floor(x, 9, 1, 2, 'T'); }
  p.floor(19, 2, 10, 5, 'A');                                  // センターアゴラ
  p.room(18, 13, 5, 2, [18, 13], 'お手洗い');                // 南の壁ぎわに横長。LS101 の出入口をふさがない
  p.floor(26, 11, 3, 1, 'Y');
  p.esc('up', 25, 11, [24, 11]);
  p.flight('up', 25, 6, [25, 7]);                             // センターアゴラから 2F へ
  lsEast(p, { wc: null });                                     // エレベーターと東の階段は、上の階と同じ縦の位置
  p.exit(30, 0, { map: 'outdoor', x: 16, y: 49 }); // 入口は北の東寄り
  p.exit(31, 0, { map: 'outdoor', x: 16, y: 49 });
  for (const [x, y] of [[21, 4], [22, 4], [26, 3], [27, 3]]) p.tile(x, y, 'b');
  p.prop({ type: 'note', x: 9, y: 3, label: 'LS101', msg: ['大教室 LS101。西の壁ぎわが屋内ステージになっている。'] });
  p.prop({ type: 'note', x: 24, y: 1, label: 'センターアゴラ', msg: ['センターアゴラ。吹き抜けの広場で、ひと休みする人が多い。'] });
});

// 2F: パンフレットの図（斜めの図を真上から見た形に直したもの）に合わせる。
// 北に小教室 4 つ、南西に大教室 LS202 B（西・広い）と A、南のまん中に LS201。
// まん中から東は 2F アゴラと吹き抜け（まん中は通れない）。各階をつなぐ階段（c）は吹き抜けの西側にある。廊下は 2 マス以上
const LS2 = plan({ id: 'ls2', name: 'ラーニングスクエア 2F', building: 'ls', floor: 2, w: LS_W, h: LS_H }, (p) => {
  p.floor(1, 1, 35, 11);
  for (const [x0, x1, no] of [[1, 4, 'LS203'], [5, 7, 'LS204'], [8, 11, 'LS205'], [12, 15, 'LS206']]) p.room(x0, 1, x1 - x0 + 1, 3, [Math.floor((x0 + x1) / 2), 3], { room: no });
  p.room(1, 6, 9, 6, [5, 6], { room: 'LS202', empty: '講義室' });  // LS202 B
  p.room(10, 6, 7, 6, [13, 6], { room: 'LS202', empty: '講義室' }); // LS202 A
  p.floor(16, 1, 7, 4, 'A');                                       // 2F アゴラ
  p.floor(17, 5, 6, 2, 'A');
  p.floor(23, 3, 8, 4, 'O');                                       // 吹き抜け
  p.room(19, 8, 5, 4, [21, 8], { room: 'LS201' });
  p.floor(26, 11, 3, 1, 'Y');
  p.esc('up', 25, 11, [24, 11]); p.esc('down', 29, 11, [30, 11]);
  p.flight('up', 23, 4, [22, 4]);                                  // 吹き抜けの西側の階段で 3F へ
  p.flight('down', 28, 6, [28, 7]);                                // 吹き抜けの中の階段で 1F へ
  lsEast(p);
  p.prop({ type: 'note', x: 16, y: 1, label: '2F アゴラ', msg: ['2F のアゴラ。下のセンターアゴラが見下ろせる。'] });
});

const LS3 = plan({ id: 'ls3', name: 'ラーニングスクエア 3F', building: 'ls', floor: 3, w: LS_W, h: LS_H }, (p) => {
  p.floor(1, 1, 35, 11);
  p.room(1, 1, 3, 3, [2, 3], { room: 'LS305' });
  p.room(4, 1, 3, 3, [5, 3], { room: 'LS306' });
  p.floor(1, 4, 15, 4, 'A');                                   // ラーニングプラザ
  for (const [x, y] of [[3, 5], [7, 5], [11, 5], [5, 6], [9, 6]]) p.tile(x, y, 'T');
  p.floor(16, 1, 15, 5, 'O');
  p.room(1, 8, 3, 4, [2, 8], { room: 'LS304' });
  p.room(4, 8, 4, 4, [5, 8], { room: 'LS303' });
  p.out(8, 10, 2, 2);
  p.room(10, 8, 4, 4, [11, 8], { room: 'LS302' });
  p.room(14, 8, 4, 4, [15, 8], { room: 'LS301' });
  p.floor(18, 9, 4, 3, 'O');
  p.floor(25, 11, 3, 1, 'Y');
  p.esc('up', 24, 11, [23, 11]); p.esc('down', 28, 11, [29, 11]);
  p.flight('down', 16, 3, [15, 3]);                                // 吹き抜けの西側の階段で 2F へ
  p.flight('up', 25, 5, [25, 6]);                                  // 吹き抜けの南の階段で 4F へ
  lsEast(p);
  p.prop({ type: 'note', x: 1, y: 4, label: 'ラーニングプラザ', msg: ['ラーニングプラザ。丸いテーブルで勉強や打ち合わせができる。'] });
  p.prop({ type: 'note', x: 36, y: 3, msg: ['この先の連絡通路は、今日は通れない。'] }); // 東の壁に貼った案内（廊下はふさがない）
});

const LS4 = plan({ id: 'ls4', name: 'ラーニングスクエア 4F', building: 'ls', floor: 4, w: LS_W, h: LS_H }, (p) => {
  p.floor(1, 1, 35, 11);
  for (const [x0, x1, no] of [[1, 3, 'LS403'], [4, 7, 'LS404'], [8, 11, 'LS405'], [12, 15, 'LS406']]) p.room(x0, 1, x1 - x0 + 1, 3, [Math.floor((x0 + x1) / 2), 3], { room: no });
  p.out(16, 1, 6, 3);
  p.room(22, 1, 5, 3, [24, 3], { room: 'LS407' });
  p.out(27, 1, 4, 3);
  p.room(31, 1, 5, 3, [32, 3], { room: 'LS408' });
  p.room(1, 6, 9, 6, [5, 6], { room: 'LS402', empty: '講義室' });
  p.room(10, 6, 7, 6, [13, 6], { room: 'LS401', empty: '講義室' });
  lsNorthEscalator(p, 4);                                      // LS401 のすぐ東。北の端から 5F へ上る
  p.floor(24, 4, 8, 6, 'A');                                   // 4F アゴラ
  p.floor(26, 11, 3, 1, 'Y');                                  // 南の帯は 3F へ下るだけ
  p.esc('down', 29, 11, [30, 11]);
  p.flight('down', 27, 7, [27, 8]);                           // アゴラの階段（3F へ・5F へが並ぶ）
  p.flight('up', 28, 7, [28, 8]);
  lsEast(p, { wc: [32, 10, 4, 2], wcDoor: [32, 10] });         // 北は LS408 なので、南東の角に横長
  p.prop({ type: 'note', x: 24, y: 4, label: '4F アゴラ', msg: ['4F のアゴラ。'] });
});

// 4F〜6F の、LS401・501・601 のすぐ東の縦の短いエスカレーター。
// 4F は北の端から 5F へ上る。5F は北の端から 4F へ下り、南の端から 6F へ上る。6F は北の端から下るだけ
function lsNorthEscalator(p, floor) {
  p.floor(19, 7, 1, 2, 'Y');
  if (floor === 4) p.esc('up', 19, 6, [19, 5]);
  else p.esc('down', 19, 6, [19, 5]);
  if (floor > 4 && floor < LS_TOP) p.esc('up', 19, 9, [19, 10]);
}

// north は [西の端, 東の端, 教室番号] の並び。南の 2 つの大教室は、西が x02、東が x01
function lsUpper(p, floor, north) {
  p.floor(1, 1, 35, 11);
  p.out(1, 1, 35, 3);
  for (const [x0, x1, no] of north) p.room(x0, 1, x1 - x0 + 1, 3, [Math.floor((x0 + x1) / 2), 3], { room: `LS${no}` });
  p.room(1, 6, 9, 6, [5, 6], { room: `LS${floor}02`, empty: '講義室' });
  p.room(10, 6, 7, 6, [13, 6], { room: `LS${floor}01`, empty: '講義室' });
  lsNorthEscalator(p, floor);                                      // 4F の真上
  p.floor(26, 6, 4, 3, 'O');
  p.flight('down', 26, 7, [25, 7]);                                // 吹き抜けの西側の階段で下の階へ
  if (floor < LS_TOP) p.flight('up', 29, 7, [30, 7]);              // 吹き抜けの東側の階段で上の階へ
  lsEast(p, { wc: [31, 2, 5, 2] });
}

const LS5 = plan({ id: 'ls5', name: 'ラーニングスクエア 5F', building: 'ls', floor: 5, w: LS_W, h: LS_H }, (p) => {
  lsUpper(p, 5, [[1, 3, 503], [4, 7, 504], [15, 18, 505], [19, 22, 506]]);
});

const LS6 = plan({ id: 'ls6', name: 'ラーニングスクエア 6F', building: 'ls', floor: 6, w: LS_W, h: LS_H }, (p) => {
  lsUpper(p, 6, [[1, 3, 603], [4, 7, 604], [15, 18, 605], [19, 22, 606], [23, 25, 607]]);
});

export const FLOOR_PLANS = [ICHI1, ICHI2, ICHI3, ICHI4, MEDIA1, MEDIA2, MEDIA3, MEDIA4, MEDIA5, MEDIA6, LS1, LS2, LS3, LS4, LS5, LS6];
