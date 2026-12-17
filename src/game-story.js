// ストーリー（ブラウザと Node の両方から使う。DOM に触れない）
//
// 中身は誰にでも当てはまる「実行委員あるある」だけ。個人の思い出・個人名・団体名は書かない。
//
// セリフの書き方
//   '文字列'                     … ナレーション
//   { who: '名前', text: '…' }  … 人のセリフ
//   { radio: true, text: '…' }  … 本部からの無線
//
// ステップ
//   clock     … このステップ中のゲーム内時刻
//   start     … このステップから再開するときの立ち位置
//   enter     … ステップが始まったときに自動で流れるセリフ
//   objective … 画面上部に出す目的
//   id        … ステップの名前（NPC の visible などから参照する。番号で参照しない）
//   goal      … { talk: NPC の id } その人に話しかけたら次へ／{ end: true } 章の終わり
//   done      … goal を満たしたときのセリフ
//   follower  … このステップのあいだ後ろをついてくる NPC
//
// NPC の visible: { from, until } … そのステップ id のあいだだけ出る（省略すると章のはじめから／終わりまで）

export const LOOKS = {
  staff: { hair: '#3b2f2f', skin: '#f6d2b8', top: '#7b5aa6', bottom: '#3b3b44', happi: true },
  staff2: { hair: '#6b4a3a', skin: '#f2c9a8', top: '#7b5aa6', bottom: '#4a4a58', happi: true, longHair: true },
  staff3: { hair: '#222228', skin: '#e9bd9b', top: '#7b5aa6', bottom: '#3b3b44', happi: true, cap: '#86c9bb' },
  player: { hair: '#2b2626', skin: '#f6d2b8', top: '#7b5aa6', bottom: '#2f4f6f', happi: true },
  kid: { hair: '#4a3a2e', skin: '#f8d8c0', top: '#f3b6c2', bottom: '#5a7fb0', kid: true },
  parent: { hair: '#5a4636', skin: '#f2cdb0', top: '#86c9bb', bottom: '#4b4b5a', longHair: true },
};

export const NPCS = [
  {
    id: 'senpai', name: '先輩', look: 'staff2', map: 'shokudo2', x: 8, y: 4, dir: 'down',
    talk: [{ who: '先輩', text: '本部テントは正門入ってすぐ、エントランスエリアの横ね。迷ったら無線で聞いて！' }],
  },
  {
    id: 'honbu', name: '本部の人', look: 'staff3', map: 'outdoor', x: 44, y: 39, dir: 'down',
    talk: [{ who: '本部', text: 'なんかあったら、すぐ無線ちょうだい。報連相だいじに！' }],
  },
  {
    id: 'stage_staff', name: 'ステージ担当', look: 'staff', map: 'outdoor', x: 9, y: 34, dir: 'left',
    talk: [{ who: 'ステージ担当', text: 'いま進行表の最終確認中。今のところ押しなし！' }],
  },
  {
    id: 'maigo', name: '迷子の子', look: 'kid', map: 'outdoor', x: 41, y: 38, dir: 'down', visible: { from: 'find-maigo', until: 'find-parent' },
    talk: [{ who: '子ども', text: 'おかあさん、どこかなあ……。' }],
  },
  {
    id: 'parent', name: '保護者', look: 'parent', map: 'ichi3', x: 6, y: 5, dir: 'left', visible: { until: 'find-parent' },
    talk: [{ who: '保護者', text: '子どもが見当たらなくて……。さっきまでここにいたんですけど。' }],
  },
];

// NPC がそのステップで出ているか
export function isNpcVisible(npc, chapter, stepIndex) {
  const at = (id) => {
    const i = chapter.steps.findIndex((s) => s.id === id);
    if (i < 0) throw new Error(`ステップ ${id} がありません（${npc.id} の visible）`);
    return i;
  };
  const from = npc.visible?.from ? at(npc.visible.from) : 0;
  const until = npc.visible?.until ? at(npc.visible.until) : Infinity;
  return stepIndex >= from && stepIndex <= until;
}

export const STORY = {
  day1: {
    day: 1,
    title: '1日目',
    steps: [
      {
        id: 'meet-honbu',
        clock: '10:00',
        start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
        enter: [
          '第142回明大祭、1日目の朝。',
          '食堂 2F の実行委員控室。紫の法被がずらりと並ぶ。',
          { who: '先輩', text: 'お疲れさまです！ ……朝でも「お疲れさま」なの、もう慣れた？' },
          { who: '先輩', text: '法被よし、名札よし、無線よし。……うん、ばっちり。' },
          { who: '先輩', text: '3日間よろしくね。まずは本部に顔出してきて。シフト表もらえるから。' },
          '（行きたい場所をタップすると、そこまで歩きます）',
          '（人や物をタップすると、話しかけたり調べたりできます）',
        ],
        objective: '本部テントに顔を出そう',
        goal: { talk: 'honbu' },
        done: [
          { who: '本部', text: 'お疲れさまです！ 無線の電池、満タン？' },
          { who: '本部', text: 'はい、シフト表。総務はしばらく巡回メインでお願いします。' },
          { who: '本部', text: 'で、11:00 から Opening。メインステージの様子、見てきてもらえる？' },
        ],
      },
      {
        id: 'opening',
        clock: '10:50',
        start: { map: 'outdoor', x: 44, y: 40, dir: 'up' },
        objective: 'メインステージのステージ担当に会おう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: 'お疲れさまです！ 音響チェック、ばっちり終わってます。' },
          { who: 'ステージ担当', text: '進行表どおり、押しなしでいけそう！' },
          '11:00。メインステージに音楽が流れはじめる。',
          { who: '司会', text: '第142回明大祭、開幕です！' },
          '拍手が広場いっぱいに広がった。',
          { who: 'ステージ担当', text: '……始まっちゃったね。3日間なんて、ほんとにあっという間だよ。' },
        ],
      },
      {
        id: 'find-maigo',
        clock: '11:55',
        start: { map: 'outdoor', x: 10, y: 34, dir: 'left' },
        enter: [
          { radio: true, text: 'こちら本部、総務どうぞ。' },
          '（「総務です、どうぞ」と返す）',
          { radio: true, text: 'エントランスエリアに迷子の子がいます。対応お願いします。どうぞ。' },
          '（「総務了解、向かいます」と返した）',
        ],
        objective: 'エントランスエリアの迷子の子に声をかけよう',
        goal: { talk: 'maigo' },
        done: [
          { who: '子ども', text: '……おかあさん、いなくなっちゃった。' },
          '目線の高さまでしゃがんで、ゆっくり話を聞く。',
          { who: '子ども', text: 'おかあさん、「上の階のお教室を見てくる」って言ってた。' },
          { who: '子ども', text: 'あの大きい建物の、3階……だったと思う。' },
          { radio: true, text: '総務より本部。迷子の子の保護者、第一校舎 3F にいるかもしれません。一緒に向かいます。どうぞ。' },
          { radio: true, text: '本部了解。気をつけて。どうぞ。' },
          '第一校舎の 3F へ、いっしょに探しに行こう。',
        ],
      },
      {
        id: 'find-parent',
        clock: '12:10',
        start: { map: 'outdoor', x: 41, y: 37, dir: 'up' },
        follower: 'maigo',
        objective: '第一校舎 3F で保護者を探そう',
        goal: { talk: 'parent' },
        done: [
          { who: '子ども', text: 'おかあさん！' },
          { who: '保護者', text: 'よかった……！ 本当にありがとうございます。' },
          { who: '子ども', text: 'おにいさんおねえさん、ありがとう！ はっぴ、かっこいいね！' },
          { radio: true, text: '総務より本部。迷子の子、保護者の方と合流できました。どうぞ。' },
          { radio: true, text: '本部了解、ありがとう！ 以上。' },
        ],
      },
      {
        id: 'fight-on-the-stage',
        clock: '16:50',
        start: { map: 'ichi3', x: 6, y: 6, dir: 'down' },
        enter: [
          'そのあとも、落とし物の受け渡しに道案内、ごみ袋の交換……。気づけば空が夕方の色になってきた。',
          { radio: true, text: '本部より全体。17:10 から Fight on the Stage です。手の空いている人は、メインステージの客席誘導お願いします。どうぞ。' },
        ],
        objective: '夕方のメインステージへ向かおう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: 'ナイスタイミング！ 客席の誘導、手伝ってもらえる？' },
          '17:10。Fight on the Stage が始まった。',
          '客席の歓声が、1日目の締めくくりを大きく包む。',
          { who: 'ステージ担当', text: '1日目、ちょっと巻きで終われそう。お疲れさまでした！' },
        ],
      },
      {
        id: 'day-end',
        clock: '18:00',
        start: { map: 'outdoor', x: 10, y: 34, dir: 'left' },
        enter: [
          { radio: true, text: '本部より全体。1日目の一般公開、終了です。撤収作業に入ってください。お疲れさまでした。以上。' },
          '明日も、きっと走り回る一日になる。',
        ],
        goal: { end: true },
      },
    ],
    // 章の終わりに出す「明大祭あるある」
    aruaru: '無線の「どうぞ」が、ふだんの会話でも出そうになる。',
  },
};

// 来場者などのひとこと（ask はステージの次の演目を聞いてくる小ネタ）
export const AMBIENT_LINES = [
  ['本部ってどこですか？', '（エントランスエリアの横だと案内した）'],
  ['焼きそばのお店、どこにありました？'],
  ['パンフレット、まだもらえますか？'],
  ['明大祭、毎年来てるんですよ。'],
  ['写真撮ってもらってもいいですか？', '（はい、チーズ！）'],
  { ask: 'main' },
  { ask: 'perf' },
  { ask: 'entrance' },
];

export const STAFF_LINES = [
  ['お疲れさまです！ 水分とった？'],
  ['無線、ちょっと聞こえにくくない？ 電池かなあ。'],
  ['お昼？ 気づいたら 15 時とかあるよね……。'],
  ['養生テープ持ってる？ ……あ、腰に巻いてた。'],
  ['今日だけで何歩あるいたんだろう。'],
  ['さっき友だちとの電話で「どうぞ」って言っちゃった。'],
  ['巡回おわったら、本部に一報いれとこ。'],
];

export const SHOP_LINES = (label) => [
  { who: `${label}のお店`, text: `${label}いかがですかー！` },
  { who: `${label}のお店`, text: '実行委員さん、いつもお疲れさまです！' },
];
