// 登場人物・ひみつの場所・1 日の流れのセリフ（ブラウザと Node の両方から使う。DOM に触れない）
//
// 中身は誰にでも当てはまる「明大祭あるある」だけ。個人の思い出・個人名・団体名は書かない。
// やらなければいけないことはなく、キャンパスを歩いて「発見」を集める（game-world.js）。
//
// セリフの書き方
//   '文字列'                     … ナレーション
//   { who: '名前', text: '…' }  … 人のセリフ
//   文中の {name} は遊ぶ人の名前に置きかわる
//
// 人の talk: そのまま配列ならいつも同じ。{ 0: [...], 2: [...] } なら日ごと（ない日は 0 のセリフ）

export const LOOKS = {
  staff: { hair: '#3b2f2f', skin: '#f6d2b8', top: '#7b5aa6', bottom: '#3b3b44', happi: true },
  staff2: { hair: '#6b4a3a', skin: '#f2c9a8', top: '#7b5aa6', bottom: '#4a4a58', happi: true, longHair: true },
  staff3: { hair: '#222228', skin: '#e9bd9b', top: '#7b5aa6', bottom: '#3b3b44', happi: true, cap: '#86c9bb' },
  staff4: { hair: '#8a6a4a', skin: '#f8d8c0', top: '#7b5aa6', bottom: '#2f4f6f', happi: true },
  player: { hair: '#2b2626', skin: '#f6d2b8', top: '#7b5aa6', bottom: '#2f4f6f', happi: true },
  playerCasual: { hair: '#2b2626', skin: '#f6d2b8', top: '#f2efe6', bottom: '#2f4f6f' }, // 法被を脱いだとき
  guest2: { hair: '#8a6a4a', skin: '#f8d8c0', top: '#9cc7d8', bottom: '#56566a', longHair: true },
  nurse: { hair: '#2b2626', skin: '#f2c9a8', top: '#ffffff', bottom: '#6d8f88', longHair: true },
};

// 話しかけられる人（いつも同じ場所にいる）
//   game    … 話したあとに誘ってくる寄り道の遊び（GAMES の id）
//   endsDay … 話したあとに「今日はあがる？」と聞いてくる
export const NPCS = [
  {
    id: 'senpai', name: '先輩', look: 'staff2', map: 'shokudo2', x: 8, y: 4, dir: 'down', endsDay: true,
    talk: {
      0: [{ who: '先輩', text: 'おかえり！ 何か面白いもの、見つかった？' }, { who: '先輩', text: '法被のままだと、模擬店も企画も楽しめないからね。ハンガーで着替えていってもいいよ。' }],
      3: [{ who: '先輩', text: 'おかえり。最終日、ちゃんと楽しめてる？' }],
    },
  },
  {
    id: 'honbu', name: '本部の人', look: 'staff', map: 'shokudo3', x: 8, y: 6, dir: 'up',
    talk: {
      0: [{ who: '本部', text: 'お疲れさまです！ 朝はここで申し送りをしてるよ。' }, { who: '本部', text: '実行委員会の企画のときは、ステージの袖から見られるかも。法被を着ていればね。' }],
      3: [{ who: '本部', text: '最終日だね。Ending、いい場所で見られるといいね。' }],
    },
  },
  {
    id: 'douki', name: '同期', look: 'staff4', map: 'shokudo2', x: 11, y: 7, dir: 'left', game: 'radio',
    talk: {
      0: [{ who: '同期', text: 'お疲れ！ ねえ、無線の聞き取りの練習しない？ 雑音まじりのやつ。' }],
      2: [{ who: '同期', text: '昨日、寝る前に「どうぞ」って言っちゃった。……練習、もう一回やる？' }, { who: '同期', text: '中夜祭のあと、控室に差し入れが届くんだって。楽しみ！' }],
    },
  },
  {
    id: 'info', name: '総合インフォメーションの人', look: 'staff3', map: 'outdoor', x: 42, y: 49, dir: 'left',
    talk: [{ who: '総合インフォメーション', text: 'どの建物も、上の階まで企画が続いてるよ。' }, { who: '総合インフォメーション', text: 'お昼すぎは、パンフレットの補充が追いつかないんだよね……。' }],
  },
  {
    id: 'stage_staff', name: 'ステージ担当', look: 'staff', map: 'outdoor', x: 8, y: 46, dir: 'right', game: 'seat',
    talk: [{ who: 'ステージ担当', text: 'お疲れさまです！ 開演前は、客席がばたばたするんだよね。' }],
  },
  {
    id: 'tour_staff', name: 'ツアーの係', look: 'staff3', map: 'outdoor', x: 44, y: 55, dir: 'left', game: 'quiz',
    talk: [{ who: 'ツアーの係', text: '和泉キャンパス、ぐるっと回ると意外と広いんですよ。' }, { who: 'ツアーの係', text: 'ツアーは 11 時と 14 時に出発します。法被を脱いで、来場者として参加してみては？' }],
  },
  {
    id: 'ls_staff', name: 'LS101 の係', look: 'staff3', map: 'ls1', x: 4, y: 7, dir: 'left',
    talk: {
      0: [{ who: 'LS101 の係', text: 'ここ、屋内のステージなんです。照明が落ちると、雰囲気ががらっと変わりますよ。' }],
      2: [{ who: 'LS101 の係', text: '今日は Meijic Station があるんです！ 開演前から、もうどきどき。' }],
    },
  },
  {
    id: 'nurse', name: '診療所の人', look: 'nurse', map: 'ichi2', x: 25, y: 32, dir: 'up',
    talk: [{ who: '診療所の人', text: 'こまめに水分とってね。歩き回る日は、思ったより疲れるから。' }],
  },
  {
    id: 'media_staff', name: 'メディア棟の委員', look: 'staff2', map: 'media5', x: 29, y: 6, dir: 'up',
    talk: [{ who: 'メディア棟の委員', text: '5F まで来た人だけが見られる景色があるんだよ。夕方、ラウンジの窓をのぞいてみて。' }, { who: 'メディア棟の委員', text: 'この階の能楽体験、すり足がむずかしいんだって。' }],
  },
  {
    id: 'ls_upper', name: 'LS 4F の委員', look: 'staff', map: 'ls4', x: 21, y: 9, dir: 'down',
    talk: [{ who: 'LS 4F の委員', text: 'ここから上のエスカレーター、片方しか動いてないの。いい運動になるよ。' }],
  },
  {
    id: 'ichi_upper', name: '第一校舎 4F の委員', look: 'staff4', map: 'ichi4', x: 16, y: 32, dir: 'up',
    talk: [{ who: '第一校舎 4F の委員', text: '4F まで上がってくる人、意外と少ないんだよね。ここの企画、穴場だよ。' }, { who: '第一校舎 4F の委員', text: '寄席は午後がいちばん盛り上がるよ。似顔絵も人気。' }],
  },
  {
    id: 'regular', name: '常連の来場者', look: 'guest2', map: 'ls2', x: 25, y: 9, dir: 'up',
    talk: [{ who: '来場者', text: '毎年来てるんです。吹き抜けの上から見る飾り、きれいですよね。' }, { who: '来場者', text: '企画ガチャ、回しました？ 抽選券が入ってることがあるんですよ。' }],
  },
];

// ひみつの場所（そのマスに行くと見つかる。近くに来ると、きらっと光る）
//   when … { days?, from?, until? } その日・その時刻のあいだだけ（なければいつでも）
//   hint … ノートの「？？？」の横に出す手がかり
export const SECRETS = [
  {
    id: 'skylight', title: '天窓の真下', map: 'ichi1', x: 11, y: 22, hint: '第一校舎のまんなか',
    text: ['見上げると、吹き抜けのずっと上に天窓。', '4 階ぶんの廊下が、光の中に重なって見える。'],
  },
  {
    id: 'ls6-window', title: 'いちばん上の窓', map: 'ls6', x: 34, y: 5, hint: 'ラーニングスクエアのいちばん上',
    text: ['6F の窓から、キャンパス中のテントの屋根が見える。', 'ここまで上がってくると、音が少し遠い。'],
  },
  {
    id: 'media-sunset', title: '5F の夕焼け', map: 'media5', x: 28, y: 1, hint: 'メディア棟の上の階・夕方', when: { from: '16:00' },
    text: ['ラウンジの南の窓が、オレンジ色にそまっている。', '下の広場のちょうちんに、ひとつずつ明かりが入っていく。'],
  },
  {
    id: 'lantern-dusk', title: '夕暮れのちょうちん', map: 'outdoor', x: 27, y: 37, hint: '模擬店の通り・夕方', when: { from: '16:30' },
    text: ['ちょうちんの明かりが、模擬店の通りにずらりと並ぶ。', '昼とはまるで別の場所みたい。'],
  },
  {
    id: 'quiet-corner', title: '静かな芝生', map: 'outdoor', x: 58, y: 51, hint: '図書館の横のほう',
    text: ['芝生に座ると、ステージの音がかすかに聞こえる。', 'ひと休みするには、ちょうどいい場所。'],
  },
  {
    id: 'shokudo-seat', title: '食堂のいちばん奥の席', map: 'shokudo1', x: 1, y: 8, hint: '食堂の 1F',
    text: ['食堂の奥の席。窓の外を、模擬店の袋を持った人が通っていく。', 'ここだけ、ふだんの大学の空気が残っている。'],
  },
  {
    id: 'chuyasai-lights', title: '中夜祭の明かり', map: 'outdoor', x: 14, y: 47, hint: '2日目の夕方・メインステージのそば', when: { days: [2], from: '17:10' },
    text: ['ステージの照明が、客席の頭の上で揺れている。', 'ちょうちんの明かりと混ざって、広場がひとつの部屋みたい。'],
  },
  {
    id: 'last-morning', title: '最終日の朝', map: 'outdoor', x: 30, y: 40, hint: '3日目の朝いちばん・広場', when: { days: [3], until: '10:40' },
    text: ['まだ人の少ない広場に、模擬店の仕込みのいい匂い。', '今日で最後。そう思うと、いつもの景色が少しちがって見える。'],
  },
  {
    id: 'gate-night', title: '日が暮れた正門', map: 'outdoor', x: 42, y: 55, hint: '一般公開が終わったあと', when: { from: '18:00' },
    text: ['正門の看板に、明かりがともっている。', '最後のお客さんを見送って、今日も一日おしまい。'],
  },
  {
    id: 'honbu-night', title: '夜の本部', map: 'shokudo3', x: 12, y: 8, hint: '一般公開が終わったあとの本部', when: { from: '18:00' },
    text: ['本部の机に、今日の記録と差し入れのお菓子。', '「お疲れさまでした」の声が、あちこちから聞こえる。'],
  },
];

// 寄り道の遊び（人に話しかけると誘われる。遊ぶと「遊び」の発見になる）
export const GAMES = {
  seat: {
    title: '客席誘導', area: 'メインステージ', ask: '客席誘導、ちょっと手伝ってみる？',
    def: (day) => ({ game: 'seat', level: day }),
    win: [{ who: 'ステージ担当', text: 'ばっちり！ 通路もすっきりしたね。ありがとう！' }],
    lose: [{ who: 'ステージ担当', text: '残りの人は、うしろの立ち見で見てもらうね。手伝ってくれてありがとう！' }],
  },
  radio: {
    title: '無線の聞き取り', area: '食堂 2F 控室', ask: '無線の聞き取り、やってみる？',
    def: () => ({ game: 'radio', rounds: pick(RADIO_ROUNDS, 3) }),
    win: [{ who: '同期', text: 'すご、ぜんぶ聞き取れてる！ 無線の耳、できてきたね。' }],
    lose: [{ who: '同期', text: '雑音ひどいよね。本番は「もう一度お願いします」で大丈夫！' }],
  },
  quiz: {
    title: '道案内クイズ', area: 'キャンパスツアーのテント', ask: '来場者さんの道案内、クイズで答えてみる？',
    def: () => ({ game: 'radio', noise: false, title: '道案内クイズ', rounds: pick(QUIZ_ROUNDS, 3) }),
    win: [{ who: 'ツアーの係', text: 'すごい、全部すらすら！ キャンパス、すっかり詳しくなったね。' }],
    lose: [{ who: 'ツアーの係', text: '迷ったら、パンフレットの地図をいっしょに見れば大丈夫！' }],
  },
};

// 無線の聞き取りの問題（answer は choices の番号）
export const RADIO_ROUNDS = [
  { text: '本部より控室。メインステージの客席、前のほうが空いています。見に行くならいまです。', choices: ['メインステージ', 'パフォーマンスエリア', '図書館前'], answer: 0 },
  { text: 'ラーニングスクエア 2F の吹き抜けで、飾りの写真を撮りたい方がいます。案内お願いします。', choices: ['第一校舎 3F', 'ラーニングスクエア 2F', '食堂 1F'], answer: 1 },
  { text: 'メディア棟 5F のラウンジで、写真展が始まりました。見に行きたい人はどうぞ。', choices: ['正門', '第一校舎 1F', 'メディア棟 5F'], answer: 2 },
  { text: '控室に差し入れのお菓子が届きました。手の空いた人から取りに来てください。', choices: ['食堂 2F の控室', 'LS101', '総合インフォメーション'], answer: 0 },
  { text: 'エントランスエリアで、まもなくジャグリングが始まります。前の通路をあけてください。', choices: ['メインステージ', 'エントランスエリア', 'パフォーマンスエリア'], answer: 1 },
  { text: 'キャンパスツアーの次の回は、図書館前のテントから出発します。', choices: ['食堂の前', '第一校舎の前', '図書館前のテント'], answer: 2 },
];

// 道案内クイズの問題
export const QUIZ_ROUNDS = [
  { text: 'キャンパスの地図やパンフレットって、どこでもらえますか？', choices: ['総合インフォメーション', '体育館', 'メディア棟 6F'], answer: 0 },
  { text: 'ちょっと疲れちゃって……休めるところはありますか？', choices: ['ラーニングスクエア 6F', '第一校舎 2F の診療所', '正門'], answer: 1 },
  { text: '吹き抜けの広場で、ひと休みできるところは？', choices: ['メディア棟 1F', '体育館', 'ラーニングスクエアのセンターアゴラ'], answer: 2 },
  { text: 'キャンパスを見下ろせる窓があるって聞いたんですけど……？', choices: ['メディア棟 5F のラウンジ', '食堂 1F', '第一校舎 1F'], answer: 0 },
  { text: '待ち合わせの目印になるところ、ありますか？', choices: ['明大マートの中', 'エントランスエリアの後ろの丸い植え込み', '体育館の前'], answer: 1 },
  { text: '屋内のステージは、どこにありますか？', choices: ['メディア棟 2F', '第一校舎 4F', 'ラーニングスクエアの LS101'], answer: 2 },
];

// 配列から n 個を、順番をまぜて取り出す
function pick(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

// 1 日の流れ
//   start … 朝に立つ場所／enter … 朝のセリフ／endLines … 先輩に「今日はあがる」と言ったあとのセリフ
//   aruaru … 終わりの画面の「明大祭あるある」／endTitle・endNote … 終わりの画面の見出しと一言
export const DAY_START = '10:00';
export const DAY_CLOSE = '18:00'; // 一般公開の終わり。この時刻で時計が止まる
export const DAY_TEXT = {
  1: {
    start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
    enter: [
      '第142回明大祭、1日目の朝。食堂 2F の控室。',
      { who: '先輩', text: 'お疲れさまです！ {name}、今日は決まった仕事はなし。好きに回って、明大祭を見てきて！' },
      { who: '先輩', text: 'その時・その場所でしか出会えないことは「発見ノート」に残るよ。' },
      { who: '先輩', text: '模擬店や企画は、そこのハンガーで法被を脱いでからね。帰ってきて声をかけたら、今日はおしまい。' },
      '（タップした場所へ歩きます。人や物をタップすると、話しかけたり調べたりできます）',
    ],
    endLines: [
      { who: '先輩', text: '1日目、お疲れさまでした！' },
      { who: '先輩', text: '明日は土曜日。来場者さん、いっきに増えるよ。' },
    ],
    aruaru: '無線の「どうぞ」が、ふだんの会話でも出そうになる。',
  },
  2: {
    start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
    enter: [
      '2日目の朝。今日は土曜日。',
      { who: '先輩', text: 'おはよう、{name}。昨日の疲れ、残ってない？ ……残ってるよね。わたしも。' },
      { who: '先輩', text: '今日は夕方に中夜祭があるよ。ちょうちんの明かりの中で見るの、いいんだよね。' },
    ],
    endLines: [
      { who: '先輩', text: '2日目、お疲れさまでした！' },
      { who: '先輩', text: '明日は、いよいよ最終日だね。' },
    ],
    aruaru: '土曜日は、気づくとパンフレットの地図がしわしわになっている。',
  },
  3: {
    start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
    enter: [
      '3日目の朝。明大祭、最終日。',
      { who: '先輩', text: 'おはよう、{name}。……最終日だね。' },
      { who: '先輩', text: '夕方の Ending は、3日間の写真が映るんだよ。見のがさないでね。' },
    ],
    // style … 3日間、法被と私服のどちらで長くいたか（'happi' | 'plain' | 'mix'）
    endLines: (style) => [
      { who: '先輩', text: '3日間、お疲れさまでした！' },
      { who: '先輩', text: {
        happi: '法被、3日間でだいぶくたびれたね。……でも、いい色になった。',
        plain: '来場者の目で見た明大祭、どうだった？ きっと、委員の仕事が少し違って見えるよ。',
        mix: '法被を着たり脱いだり、いそがしかったね。どっちの明大祭も見られたのは、{name}ならではだよ。',
      }[style] },
      { who: '先輩', text: '来年は、{name}が誰かに「お疲れさまです」って言う番だよ。' },
      'ハンガーにかけた紫の法被が、なんだか誇らしく見えた。',
    ],
    endTitle: '3日間、おつかれさまでした',
    endNote: '好きな日を選んで、またキャンパスを歩けます。',
    aruaru: '終わった瞬間はほっとするのに、次の日にはもう少しさみしい。',
  },
};

// 来場者などのひとこと（ask はステージの次の演目を聞いてくる小ネタ）
// 来場者のひとこと。{ happi, plain } は、法被のとき（委員に聞く）と私服のとき（来場者どうし）で変える
export const AMBIENT_LINES = [
  { happi: ['総合インフォメーションってどこですか？', '（図書館前のテントだと案内した）'], plain: ['総合インフォメーションって、図書館の前にあるんですね。'] },
  { happi: ['オムそばのお店、どこにありました？'], plain: ['オムそばのお店、すごい行列でしたよ。'] },
  { happi: ['パンフレット、まだもらえますか？'], plain: ['パンフレット、インフォでもらえましたよ。'] },
  ['明大祭、毎年来てるんですよ。'],
  ['写真撮ってもらってもいいですか？', '（はい、チーズ！）'],
  { ask: 'main' },
  { ask: 'perf' },
  { ask: 'entrance' },
];

// 実行委員のひとこと（法被のとき）
export const STAFF_LINES = [
  ['お疲れさまです！ 水分とった？'],
  ['無線、ちょっと聞こえにくくない？ 電池かなあ。'],
  ['お昼？ 気づいたら 15 時とかあるよね……。'],
  ['養生テープ持ってる？ ……あ、腰に巻いてた。'],
  ['今日だけで何歩あるいたんだろう。'],
  ['さっき友だちとの電話で「どうぞ」って言っちゃった。'],
  ['上の階の企画、行ってみた？ けっこう穴場だよ。'],
];
// 私服のときに実行委員に話しかけたとき
export const STAFF_PLAIN_LINES = [
  ['お、私服だ。休憩中？ 楽しんできてね！'],
  ['私服だと、一瞬だれだかわからなかった！'],
  ['模擬店、どこがおいしかった？ あとで教えて。'],
  ['来場者として回るの、新鮮でしょ。'],
];

export const SHOP_LINES = (label, happi = true) => [
  { who: `${label}のお店`, text: `${label}いかがですかー！` },
  { who: `${label}のお店`, text: happi ? '実行委員さん、いつもお疲れさまです！' : 'できたてですよー！' },
];

// 人のセリフを、その日のものにする
export function talkFor(npc, day) {
  if (Array.isArray(npc.talk)) return npc.talk;
  return npc.talk[day] ?? npc.talk[0];
}
