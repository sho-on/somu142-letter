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
    talk: [{ who: '先輩', text: '本部テントは正門から入ってすぐ、エントランスエリアの横だよ。' }],
  },
  {
    id: 'honbu', name: '本部の人', look: 'staff3', map: 'outdoor', x: 44, y: 39, dir: 'down',
    talk: [{ who: '本部', text: '何かあったら、すぐ無線でね。' }],
  },
  {
    id: 'stage_staff', name: 'ステージ担当', look: 'staff', map: 'outdoor', x: 9, y: 34, dir: 'left',
    talk: [{ who: 'ステージ担当', text: '音響さんと進行表を確認中！ 押しはなし！' }],
  },
  {
    id: 'maigo', name: '迷子の子', look: 'kid', map: 'outdoor', x: 41, y: 38, dir: 'down', visible: { from: 'find-maigo', until: 'find-parent' },
    talk: [{ who: '子ども', text: 'おかあさん、どこかなあ……。' }],
  },
  {
    id: 'parent', name: '保護者', look: 'parent', map: 'ichi3', x: 16, y: 4, dir: 'down', visible: { until: 'find-parent' },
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
          '食堂 2F の実行委員控室に、紫の法被がずらりと並ぶ。',
          { who: '先輩', text: 'おはよう！ 法被、ちゃんと着られた？' },
          { who: '先輩', text: '今日から3日間、よろしくね。まずは本部テントに顔を出してきて。' },
          '（行きたい場所をタップすると、そこまで歩きます）',
          '（人や物をタップすると、話しかけたり調べたりできます）',
        ],
        objective: '本部テントに顔を出そう',
        goal: { talk: 'honbu' },
        done: [
          { who: '本部', text: 'おはよう！ 無線の電池、満タンにしてきた？' },
          { who: '本部', text: 'もうすぐ 11:00 の Opening。メインステージの様子を見てきてくれる？' },
        ],
      },
      {
        id: 'opening',
        clock: '10:50',
        start: { map: 'outdoor', x: 44, y: 40, dir: 'up' },
        objective: 'メインステージのステージ担当に会おう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: '来てくれてありがとう！ 音響チェックもばっちり。' },
          '11:00。メインステージに音楽が流れはじめる。',
          { who: '司会', text: '第142回明大祭、開幕です！' },
          '拍手が広場いっぱいに広がった。',
          { who: 'ステージ担当', text: '……始まったね。3日間、あっという間だよ。' },
        ],
      },
      {
        id: 'find-maigo',
        clock: '11:55',
        start: { map: 'outdoor', x: 10, y: 34, dir: 'left' },
        enter: [
          { radio: true, text: '本部より総務。エントランスエリアに迷子の子がいます。対応お願いします。どうぞ。' },
          '（無線に「了解です、向かいます」と返した）',
        ],
        objective: 'エントランスエリアの迷子の子に声をかけよう',
        goal: { talk: 'maigo' },
        done: [
          { who: '子ども', text: '……おかあさん、いなくなっちゃった。' },
          '目線の高さまでしゃがんで、ゆっくり話を聞く。',
          { who: '子ども', text: 'おかあさん、「上の階のお教室を見てくる」って言ってた。' },
          { who: '子ども', text: 'あの大きい建物の、3階……だったと思う。' },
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
          { radio: true, text: '本部了解。ありがとう！ どうぞ。' },
        ],
      },
      {
        id: 'fight-on-the-stage',
        clock: '16:50',
        start: { map: 'ichi3', x: 15, y: 5, dir: 'left' },
        enter: [
          'そのあとも、落とし物の受け取りや道案内に走り回るうちに、空が少しずつ夕方の色になってきた。',
          { radio: true, text: '本部より。17:10 から Fight on the Stage です。メインステージの見守りお願いします。どうぞ。' },
        ],
        objective: '夕方のメインステージへ向かおう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: 'いいところに！ もう始まるよ。' },
          '17:10。Fight on the Stage が始まった。',
          '客席の歓声が、1日目の締めくくりを大きく包む。',
          { who: 'ステージ担当', text: '1日目、無事に終わりそう。おつかれさま！' },
        ],
      },
      {
        id: 'day-end',
        clock: '18:00',
        start: { map: 'outdoor', x: 10, y: 34, dir: 'left' },
        enter: [
          { radio: true, text: '本部より全体。1日目の一般公開は終了です。おつかれさまでした。どうぞ。' },
          '明日も、きっと忙しくなる。',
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
  ['おつかれさま！ 水分とった？'],
  ['無線、ちょっと聞こえにくくない？'],
  ['お昼、食べるタイミングなくなりがち……。'],
  ['ガムテープ持ってる？ あ、あった。'],
  ['今日、何歩あるいたんだろう。'],
];

export const SHOP_LINES = (label) => [
  { who: `${label}のお店`, text: `${label}いかがですかー！` },
  { who: `${label}のお店`, text: '実行委員さん、いつもありがとう！' },
];
