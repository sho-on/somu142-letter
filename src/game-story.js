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
//               { collect: [物] } 全部拾ったら（聞いたら）次へ。物は
//                 { id, label, map, x, y, hint, take, look?, dir? }。look があれば人（話しかけて聞く）、なければ落ちている物（そのマスに歩いて拾う）
//                 hint … 同じ階に来たときに出す手がかり（矢印は建物と階までしか出さない）／take … 見つけたときのセリフ
//               { game: 'seat' | 'radio' | 'rain', at?, intro?, …} ミニゲーム（game-minigames.js）。
//                 at { map, x, y } があればそのマスのそばに着いたら、なければ enter のあとすぐ始まる。intro は始まる前のセリフ
//   result    … ミニゲームの結果ごとのセリフ { win, lose }（done の前に流れる）
//   done      … goal を満たしたときのセリフ
//   follower  … このステップのあいだ後ろをついてくる NPC
//
// NPC の chapter: その章にだけ出る（省略するとどの章にも出る）
// NPC の visible: { from, until } … その章のステップ id のあいだだけ出る（省略すると章のはじめから／終わりまで）。chapter が必要
//
// 章の endTitle / endNote … 章の終わりの画面に出す見出しと一言

export const LOOKS = {
  staff: { hair: '#3b2f2f', skin: '#f6d2b8', top: '#7b5aa6', bottom: '#3b3b44', happi: true },
  staff2: { hair: '#6b4a3a', skin: '#f2c9a8', top: '#7b5aa6', bottom: '#4a4a58', happi: true, longHair: true },
  staff3: { hair: '#222228', skin: '#e9bd9b', top: '#7b5aa6', bottom: '#3b3b44', happi: true, cap: '#86c9bb' },
  player: { hair: '#2b2626', skin: '#f6d2b8', top: '#7b5aa6', bottom: '#2f4f6f', happi: true },
  kid: { hair: '#4a3a2e', skin: '#f8d8c0', top: '#f3b6c2', bottom: '#5a7fb0', kid: true },
  parent: { hair: '#5a4636', skin: '#f2cdb0', top: '#86c9bb', bottom: '#4b4b5a', longHair: true },
  guest: { hair: '#3b2f2f', skin: '#f6d2b8', top: '#ffd28a', bottom: '#3b3b44' },
  guest2: { hair: '#8a6a4a', skin: '#f8d8c0', top: '#9cc7d8', bottom: '#56566a', longHair: true },
  nurse: { hair: '#2b2626', skin: '#f2c9a8', top: '#ffffff', bottom: '#6d8f88', longHair: true },
  shop: { hair: '#4a3a2e', skin: '#e9bd9b', top: '#e8a87c', bottom: '#3b3b44' },
};

export const NPCS = [
  {
    id: 'senpai', name: '先輩', look: 'staff2', map: 'shokudo2', x: 8, y: 4, dir: 'down',
    talk: [
      { who: '先輩', text: 'ここ 2F は実行委員の控室。本部は上の 3F で、朝の連絡もそこ。' },
      { who: '先輩', text: '迷子と落とし物は、図書館前の総合インフォメーションのテントね。' },
    ],
  },
  {
    id: 'honbu', name: '本部の人', look: 'staff', map: 'shokudo3', x: 8, y: 6, dir: 'up',
    talk: [{ who: '本部', text: 'なんかあったら、すぐ無線ちょうだい。報連相だいじに！' }],
  },
  {
    id: 'info', name: '総合インフォメーションの人', look: 'staff3', map: 'outdoor', x: 42, y: 49, dir: 'left',
    talk: [{ who: '総合インフォメーション', text: '迷子・落とし物・道案内、ぜんぶここで受け付けてます！' }],
  },
  {
    id: 'stage_staff', name: 'ステージ担当', look: 'staff', map: 'outdoor', x: 8, y: 46, dir: 'right',
    talk: [{ who: 'ステージ担当', text: 'いま進行表の最終確認中。今のところ押しなし！' }],
  },
  {
    id: 'maigo', name: '迷子の子', look: 'kid', map: 'outdoor', x: 43, y: 47, dir: 'down', chapter: 'day1', visible: { from: 'find-maigo', until: 'find-parent' },
    talk: [{ who: '子ども', text: 'おかあさん、どこかなあ……。' }],
  },
  {
    id: 'parent', name: '保護者', look: 'parent', map: 'ichi3', x: 7, y: 22, dir: 'left', chapter: 'day1', visible: { from: 'find-parent', until: 'find-parent' },
    talk: [{ who: '保護者', text: '子どもが見当たらなくて……。さっきまでここにいたんですけど。' }],
  },
  // 2日目
  {
    id: 'finder', name: '財布を拾った人', look: 'guest', map: 'outdoor', x: 21, y: 45, dir: 'right', chapter: 'day2', visible: { from: 'lost-wallet', until: 'lost-wallet' },
    talk: [{ who: '来場者', text: 'あ、実行委員さん！ ちょうどよかった。' }],
  },
  {
    id: 'bihin', name: '備品担当', look: 'staff', map: 'shokudo2', x: 13, y: 3, dir: 'down', chapter: 'day2',
    talk: [{ who: '備品担当', text: 'お疲れさまです！ 差し入れのお菓子、あるよ。' }],
  },
  {
    id: 'ls_staff', name: 'LS101 担当', look: 'staff3', map: 'ls1', x: 4, y: 7, dir: 'left', chapter: 'day2',
    talk: [{ who: 'LS101 担当', text: '照明と音響、最終チェック中です！' }],
  },
  {
    id: 'sick', name: '具合の悪い来場者', look: 'guest2', map: 'outdoor', x: 44, y: 41, dir: 'down', chapter: 'day2', visible: { from: 'sick', until: 'to-clinic' },
    talk: [{ who: '来場者', text: '……すみません、ちょっとだけ休ませてください。' }],
  },
  {
    id: 'nurse', name: '診療所の人', look: 'nurse', map: 'ichi2', x: 25, y: 32, dir: 'up',
    talk: [{ who: '診療所の人', text: 'こまめに水分とってね。実行委員さんも倒れちゃだめだよ。' }],
  },
  // 3日目
  {
    id: 'media_staff', name: 'メディア棟の実行委員', look: 'staff2', map: 'media5', x: 29, y: 6, dir: 'up', chapter: 'day3',
    talk: [{ who: 'メディア棟の実行委員', text: '5F は奥まってるから、案内がだいじなんだよね。' }],
  },
  {
    id: 'shop_owner', name: '模擬店の人', look: 'shop', map: 'outdoor', x: 16, y: 41, dir: 'up', chapter: 'day3', visible: { from: 'rain-patrol', until: 'rain-patrol' },
    talk: [{ who: '模擬店の人', text: '雨、強くならないといいなあ。' }],
  },
];

// NPC がそのステップで出ているか
export function isNpcVisible(npc, chapterId, stepIndex) {
  if (npc.chapter && npc.chapter !== chapterId) return false;
  if (npc.visible && !npc.chapter) throw new Error(`${npc.id} の visible には chapter が必要です`);
  const chapter = STORY[chapterId];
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
          '食堂 2F の控室。紫の法被がずらりと並ぶ。',
          { who: '先輩', text: 'お疲れさまです！ ……朝でも「お疲れさま」なの、もう慣れた？' },
          { who: '先輩', text: '法被よし、名札よし、無線よし。……うん、ばっちり。' },
          { who: '先輩', text: '3日間よろしくね。まずは上の 3F の本部で朝の連絡。シフト表もらえるから。' },
          '（行きたい場所をタップすると、そこまで歩きます）',
          '（人や物をタップすると、話しかけたり調べたりできます）',
        ],
        objective: '食堂 3F の本部で朝の連絡を聞こう',
        goal: { talk: 'honbu' },
        done: [
          { who: '本部', text: 'お疲れさまです！ 無線の電池、満タン？' },
          { who: '本部', text: 'はい、シフト表。総務はしばらく巡回メインでお願いします。' },
          { who: '本部', text: 'さっそくだけど、この予備の電池を総合インフォメーションに届けてもらえる？ 図書館前のテントね。' },
        ],
      },
      {
        id: 'battery',
        clock: '10:30',
        start: { map: 'shokudo3', x: 8, y: 4, dir: 'down' },
        objective: '総合インフォメーションに電池を届けよう',
        goal: { talk: 'info' },
        done: [
          { who: '総合インフォメーション', text: 'わ、助かる！ 朝いちで無線の電池が切れそうだったんだ。' },
          { who: '総合インフォメーション', text: '迷子や落とし物の連絡は、ここから無線で本部に流すからね。' },
          { radio: true, text: '本部より総務。11:00 から Opening です。メインステージの客席誘導、お願いできますか。どうぞ。' },
          '（「総務了解」と返した）',
        ],
      },
      {
        id: 'opening',
        clock: '10:50',
        start: { map: 'outdoor', x: 43, y: 52, dir: 'up' },
        objective: 'メインステージの客席へ向かおう',
        goal: {
          game: 'seat', level: 1, at: { map: 'outdoor', x: 15, y: 43, label: '客席誘導' },
          intro: [
            { who: 'ステージ担当', text: 'お疲れさまです！ 開演前で、客席がばたばたしてて。' },
            { who: 'ステージ担当', text: '来た人を、空いてる席に案内してもらえる？' },
          ],
        },
        result: {
          win: [{ who: 'ステージ担当', text: 'ばっちり！ 通路もすっきりしたね。' }],
          lose: [{ who: 'ステージ担当', text: '残りの人は、うしろの立ち見に回ってもらったよ。大丈夫、大丈夫！' }],
        },
        done: [
          '11:00。メインステージに音楽が流れはじめる。',
          { who: '司会', text: '第142回明大祭、開幕です！' },
          '拍手が広場いっぱいに広がった。',
          { who: 'ステージ担当', text: '……始まっちゃったね。3日間なんて、ほんとにあっという間だよ。' },
        ],
      },
      {
        id: 'find-maigo',
        clock: '11:55',
        start: { map: 'outdoor', x: 15, y: 43, dir: 'left' },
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
          '3F の廊下にいる人に、見かけなかったか聞いてみよう。',
        ],
      },
      {
        id: 'ask-clues',
        clock: '12:10',
        start: { map: 'outdoor', x: 43, y: 46, dir: 'up' },
        follower: 'maigo',
        objective: '第一校舎 3F で、保護者を見かけた人を探そう',
        goal: {
          collect: [
            {
              id: 'clue-north', label: '来場者', look: 'guest', map: 'ichi3', x: 14, y: 12, dir: 'down',
              hint: '北の廊下にいる人に聞いてみよう',
              take: [
                { who: '来場者', text: '緑っぽい服の方？ さっき、子どもを探してるって言ってました。' },
                { who: '来場者', text: '西側の教室のほうへ歩いていきましたよ。' },
              ],
            },
            {
              id: 'clue-south', label: '来場者', look: 'guest2', map: 'ichi3', x: 22, y: 33, dir: 'up',
              hint: '南の廊下にいる人に聞いてみよう',
              take: [
                { who: '来場者', text: 'あ、その方なら見ました。手作りの雑貨のお店の前で、きょろきょろしてて。' },
              ],
            },
          ],
        },
        done: [
          '西側の、手作りの雑貨のお店の前。きっとそこだ。',
        ],
      },
      {
        id: 'find-parent',
        clock: '12:25',
        start: { map: 'ichi3', x: 21, y: 33, dir: 'up' },
        follower: 'maigo',
        objective: '西側の教室の前で、保護者に声をかけよう',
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
        id: 'lost-items',
        clock: '14:00',
        start: { map: 'ichi3', x: 8, y: 24, dir: 'down' },
        enter: [
          'お昼の山を越えて、午後。',
          { radio: true, text: '総合インフォメーションより総務。落とし物の問い合わせが 3 件、たまってます。どうぞ。' },
          { radio: true, text: 'ハンカチはメディア棟 1F、ペンケースはラーニングスクエア 2F、帽子はフォトブースのあたりで落としたそうです。見つけたら、テントまでお願いします。どうぞ。' },
          '（「総務了解、探してみます」と返した）',
        ],
        objective: '落とし物を探そう',
        goal: {
          collect: [
            {
              id: 'handkerchief', label: 'ハンカチ', map: 'media1', x: 34, y: 12,
              hint: 'ソファのあたりで休んでいたらしい',
              take: ['ソファの足もとに、花柄のハンカチが落ちていた。'],
            },
            {
              id: 'pencase', label: 'ペンケース', map: 'ls2', x: 27, y: 7,
              hint: '吹き抜けの手すりから下をのぞいていたらしい',
              take: ['吹き抜けの手すりのそばに、ペンケースがぽつんと置いてあった。'],
            },
            {
              id: 'cap', label: '帽子', map: 'outdoor', x: 38, y: 42,
              hint: 'フォトブースで写真を撮ったあとに気づいたらしい',
              take: ['フォトブースの横に、つばの広い帽子が落ちていた。'],
            },
          ],
        },
        done: ['これで 3 つ。総合インフォメーションに届けよう。'],
      },
      {
        id: 'items-to-info',
        clock: '14:40',
        start: { map: 'outdoor', x: 38, y: 43, dir: 'down' },
        objective: '総合インフォメーションに落とし物を届けよう',
        goal: { talk: 'info' },
        done: [
          { who: '総合インフォメーション', text: '3 つとも見つかったの!? ありがとう！' },
          '落とし物の台帳に、拾った場所と時間を書いていく。',
          '……しばらくして、持ち主の方が次々とテントにやってきた。',
          { who: '総合インフォメーション', text: 'みんな、ほっとした顔で帰っていったよ。' },
        ],
      },
      {
        id: 'day-end',
        clock: '18:00',
        start: { map: 'outdoor', x: 42, y: 50, dir: 'down' },
        enter: [
          'そのあとも、道案内にごみ袋の交換……。気づけば空が夕方の色になっていた。',
          '17:10 からの Fight on the Stage は、遠くの歓声を無線ごしに聞いた。',
          { radio: true, text: '本部より全体。1日目の一般公開、終了です。撤収作業に入ってください。お疲れさまでした。以上。' },
          '明日も、きっと走り回る一日になる。',
        ],
        goal: { end: true },
      },
    ],
    // 章の終わりに出す「明大祭あるある」
    aruaru: '無線の「どうぞ」が、ふだんの会話でも出そうになる。',
  },
  day2: {
    day: 2,
    title: '2日目',
    steps: [
      {
        id: 'meet-honbu',
        clock: '10:00',
        start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
        enter: [
          '2日目の朝。今日は土曜日。',
          { who: '先輩', text: 'お疲れさまです！ 今日は土曜だから、来場者いっきに増えるよ。' },
          { who: '先輩', text: '昨日の疲れ、残ってない？ ……残ってるよね。わたしも。' },
          { who: '先輩', text: 'まずは 3F で朝の連絡、聞いてきて。' },
        ],
        objective: '食堂 3F の本部で朝の連絡を聞こう',
        goal: { talk: 'honbu' },
        done: [
          { who: '本部', text: 'お疲れさまです！ 今日は人が多いから、落とし物と迷子が増えると思う。' },
          { who: '本部', text: '届いた落とし物は、総合インフォメーションにまとめてね。無線、こまめに聞いてて。' },
        ],
      },
      {
        id: 'lost-wallet',
        clock: '11:30',
        start: { map: 'shokudo3', x: 8, y: 4, dir: 'down' },
        enter: [
          { radio: true, text: 'こちら本部、総務どうぞ。' },
          '（「総務です、どうぞ」と返す）',
          { radio: true, text: 'パフォーマンスエリアで、財布を拾った方がいらっしゃいます。受け取りお願いします。どうぞ。' },
          '（「総務了解、向かいます」と返した）',
        ],
        objective: 'パフォーマンスエリアで落とし物を受け取ろう',
        goal: { talk: 'finder' },
        done: [
          { who: '来場者', text: 'これ、そこのベンチの下に落ちてました。' },
          { who: '自分', text: 'ありがとうございます！ 総合インフォメーションでお預かりしますね。' },
          '拾った場所と時間をメモして、落とし物の札をつける。',
        ],
      },
      {
        id: 'wallet-to-info',
        clock: '11:45',
        start: { map: 'outdoor', x: 22, y: 45, dir: 'right' },
        objective: '総合インフォメーションに落とし物を届けよう',
        goal: { talk: 'info' },
        done: [
          { who: '総合インフォメーション', text: '受け取りました。落とし物の台帳に記入、っと。' },
          '……30 分後。持ち主の方がテントに来て、財布は無事に戻った。',
          { who: '総合インフォメーション', text: '持ち主さん、すごくほっとしてたよ。ありがとう！' },
        ],
      },
      {
        id: 'cord',
        clock: '13:30',
        start: { map: 'outdoor', x: 43, y: 52, dir: 'up' },
        enter: [
          { radio: true, text: 'LS101 より本部。Meijic Station のリハで、延長コードが 1 本足りません。どうぞ。' },
          { radio: true, text: '本部より総務。食堂 2F の備品の棚から 1 本、LS101 まで持っていってもらえますか。どうぞ。' },
          '（「総務了解、取りに行きます」と返した）',
        ],
        objective: '食堂 2F で延長コードを借りよう',
        goal: { talk: 'bihin' },
        done: [
          { who: '備品担当', text: '延長コードね、はいこれ。貸し出し表には書いといたよ。' },
          { who: '備品担当', text: '14:00 開演でしょ？ LS101 まで急いで！' },
        ],
      },
      {
        id: 'cord-to-ls',
        clock: '13:45',
        start: { map: 'shokudo2', x: 13, y: 4, dir: 'up' },
        objective: 'LS101 へ延長コードを届けよう',
        goal: { talk: 'ls_staff' },
        done: [
          { who: 'LS101 担当', text: '助かった！ これでリハ再開できる。' },
          '14:00。LS101 で Meijic Station が始まった。',
          '照明が落ちて、客席から大きな拍手。',
          { who: 'LS101 担当', text: '押しなしでスタート！ ほんとにありがとう。' },
        ],
      },
      {
        id: 'sick',
        clock: '15:20',
        start: { map: 'ls1', x: 5, y: 8, dir: 'left' },
        enter: [
          { radio: true, text: 'こちら本部、総務どうぞ。' },
          '（「総務です、どうぞ」と返す）',
          { radio: true, text: 'エントランスエリアで、気分の悪い来場者の方がいます。第一校舎 2F の診療所まで付き添いお願いします。どうぞ。' },
          '（「総務了解」と返した）',
        ],
        objective: 'エントランスエリアの来場者に声をかけよう',
        goal: { talk: 'sick' },
        done: [
          { who: '来場者', text: 'すみません……人が多くて、ちょっとくらっとして。' },
          { who: '自分', text: '大丈夫ですか？ 診療所でひと休みしましょう。ゆっくりで大丈夫です。' },
        ],
      },
      {
        id: 'to-clinic',
        clock: '15:30',
        start: { map: 'outdoor', x: 44, y: 42, dir: 'down' },
        follower: 'sick',
        objective: '第一校舎 2F の診療所へ付き添おう',
        goal: { talk: 'nurse' },
        done: [
          { who: '診療所の人', text: 'ここで少し横になりましょうね。お水どうぞ。' },
          { who: '来場者', text: 'ありがとうございます。だいぶ楽になってきました。' },
          { radio: true, text: '総務より本部。来場者の方、診療所にお連れしました。どうぞ。' },
          { radio: true, text: '本部了解、ありがとう。以上。' },
        ],
      },
      {
        id: 'chuyasai',
        clock: '17:00',
        start: { map: 'ichi2', x: 23, y: 33, dir: 'right' },
        enter: [
          '気づけば夕方。ちょうちんに明かりが入りはじめる。',
          { radio: true, text: '本部より全体。17:10 から中夜祭です。手の空いている人は、メインステージの客席誘導お願いします。どうぞ。' },
        ],
        objective: '中夜祭のメインステージへ向かおう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: 'お疲れさまです！ 今日も客席、いっぱいだよ。' },
          '17:10。中夜祭が始まった。',
          'ちょうちんの明かりの下、客席がひとつになって揺れる。',
          { who: 'ステージ担当', text: '2日目もあとちょっと。明日で最後だね。' },
        ],
      },
      {
        id: 'day-end',
        clock: '18:00',
        start: { map: 'outdoor', x: 9, y: 46, dir: 'left' },
        enter: [
          { radio: true, text: '本部より全体。2日目の一般公開、終了です。撤収作業に入ってください。お疲れさまでした。以上。' },
          '明日は、いよいよ最終日。',
        ],
        goal: { end: true },
      },
    ],
    aruaru: '土曜日は、気づくと落とし物の箱がいっぱいになっている。',
  },
  day3: {
    day: 3,
    title: '3日目',
    endTitle: '3日間、おつかれさまでした',
    endNote: '紫の法被で走り回った3日間。あなたの明大祭が、いい思い出になりますように。',
    steps: [
      {
        id: 'meet-honbu',
        clock: '10:00',
        start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
        enter: [
          '3日目の朝。明大祭、最終日。',
          { who: '先輩', text: 'お疲れさまです。……最終日だね。' },
          { who: '先輩', text: '天気予報だと、午後から雨かも。3F で確認してきて。' },
        ],
        objective: '食堂 3F の本部で朝の連絡を聞こう',
        goal: { talk: 'honbu' },
        done: [
          { who: '本部', text: 'お疲れさまです！ 最終日、よろしくお願いします。' },
          { who: '本部', text: '午後から雨の予報。テントの雨対策、あとで見回りお願いすると思う。' },
          { who: '本部', text: 'その前に、メディア棟 5F の展示教室にこれを届けてもらえる？ 追加の案内表示。' },
        ],
      },
      {
        id: 'delivery',
        clock: '11:00',
        start: { map: 'shokudo3', x: 8, y: 4, dir: 'down' },
        objective: 'メディア棟 5F に案内表示を届けよう',
        goal: { talk: 'media_staff' },
        done: [
          { who: 'メディア棟の実行委員', text: 'ありがとう！ これで迷う人が減るはず。' },
          { who: 'メディア棟の実行委員', text: '5F まで来るの、大変だったでしょ。階段きついよね。' },
        ],
      },
      {
        id: 'meidaio',
        clock: '13:45',
        start: { map: 'media5', x: 27, y: 6, dir: 'right' },
        enter: [
          { radio: true, text: '本部より全体。14:00 から明大王です。メインステージの客席整理、手の空いている人お願いします。どうぞ。' },
        ],
        objective: '明大王のメインステージへ向かおう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: '来てくれた！ 立ち見がすごいことになってる。' },
          '14:00。明大王が始まった。',
          '名前が呼ばれるたびに、客席から大きな歓声。',
          { who: 'ステージ担当', text: '毎年これ、盛り上がるんだよね。' },
        ],
      },
      {
        id: 'rain-patrol',
        clock: '15:00',
        start: { map: 'outdoor', x: 9, y: 46, dir: 'left' },
        enter: [
          'ぽつ、ぽつ……。空から雨粒が落ちてきた。',
          { radio: true, text: '本部より全体。雨が降ってきました。模擬店テントの見回りと雨対策、お願いします。どうぞ。' },
          '（「総務了解、パフォーマンスエリアのほうを回ります」と返した）',
        ],
        objective: '雨の中、模擬店のテントを見回ろう',
        goal: { talk: 'shop_owner' },
        done: [
          { who: '模擬店の人', text: '実行委員さん！ 横から雨が吹き込んできちゃって……。' },
          '倉庫から持ってきたブルーシートで横をふさいで、重りを足す。',
          { who: '模擬店の人', text: '助かった！ これでまだまだ売れます！' },
          { who: '自分', text: '足元すべるので、気をつけてくださいね。' },
        ],
      },
      {
        id: 'ending',
        clock: '17:15',
        start: { map: 'outdoor', x: 17, y: 43, dir: 'left' },
        enter: [
          '雨はいつの間にか上がっていた。',
          { radio: true, text: '本部より全体。17:25 から Ending です。メインステージの客席誘導お願いします。どうぞ。' },
        ],
        objective: 'Ending のメインステージへ向かおう',
        goal: { talk: 'stage_staff' },
        done: [
          { who: 'ステージ担当', text: '最後だよ。いっしょに見よう。' },
          '17:25。Ending が始まった。',
          '3日間の写真がスクリーンに映るたびに、客席のあちこちから声があがる。',
          { who: 'ステージ担当', text: '……終わっちゃうね。' },
          { who: 'ステージ担当', text: '3日間、ほんとうにお疲れさまでした。' },
        ],
      },
      {
        id: 'disband',
        clock: '18:00',
        start: { map: 'outdoor', x: 9, y: 46, dir: 'left' },
        enter: [
          { radio: true, text: '本部より全体。第142回明大祭、すべての一般公開が終了しました。' },
          { radio: true, text: '3日間、本当にお疲れさまでした。撤収が終わったら、食堂 2F の本部に集合してください。以上。' },
        ],
        objective: '食堂 2F の本部に戻ろう',
        goal: { talk: 'senpai' },
        done: [
          { who: '先輩', text: 'お疲れさまでした！' },
          { who: '先輩', text: '法被、3日間でだいぶくたびれたね。……でも、いい色になった。' },
          { who: '先輩', text: '来年は、あなたが誰かに「お疲れさまです」って言う番だよ。' },
          '紫の法被の背中の「142」が、なんだか誇らしく見えた。',
        ],
      },
      {
        id: 'final',
        clock: '18:30',
        start: { map: 'shokudo2', x: 4, y: 6, dir: 'up' },
        goal: { end: true },
      },
    ],
    aruaru: '終わった瞬間はほっとするのに、次の日にはもう少しさみしい。',
  },
};

// 来場者などのひとこと（ask はステージの次の演目を聞いてくる小ネタ）
export const AMBIENT_LINES = [
  ['総合インフォメーションってどこですか？', '（図書館前のテントだと案内した）'],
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
