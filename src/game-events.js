// できごとと持ち物（ブラウザと Node の両方から使う。DOM に触れない）
//
// 発見ノートの「できごと」は、決まった物や人を、決まった姿・日・時刻に調べると起こる。
// 法被を着ているときは委員として、脱いでいるときは来場者として、出会えるできごとが変わる。
//
// できごとの形
//   { id, cat: 'iin' | 'raijo', title, area, hint,
//     happi: true（法被のときだけ）| false（私服のときだけ）| なし（どちらでも）,
//     on: { kind: 'object', map, type, label? } | { kind: 'npc', npc } | { kind: 'visitor' } | { kind: 'buy' } | { kind: 'eat', type },
//     when?: { days?, from?, until? }, needs?: [持ち物], takes?: [持ち物], gives?: [持ち物],
//     ask?: '選ぶときの問い'（「はい」を選ぶと起こる）, lines: [セリフ], food?: (食べ物の名前) => 当てはまるか }
//   lines の中の {food} は、買った（食べた）物の名前に置きかわる
import { TIMETABLE, toMin } from './game-timetable.js';
import { BUILDING_FLOORS } from './game-maps.js';

// ---------------------------------------------------------------- 持ち物
// 食べ物は「food:たこ焼き」の形で、ひとつだけ持てる
export const ITEMS = {
  pamphlet: { name: 'パンフレット', desc: '総合インフォメーションでもらった。今日のステージの時間が書いてある。' },
  photo: { name: 'フォトブースの写真', desc: '明大祭の飾りの前で撮ってもらった 1 枚。' },
  ticket: { name: '抽選券', desc: '3日目の大抽選会で使える。' },
  prize: { name: '大抽選会の景品', desc: '小さな手ぬぐい。明大祭の色をしている。' },
  snack: { name: '差し入れのお菓子', desc: '控室の箱に入っていた。だれかと分けたい。' },
  portrait: { name: '似顔絵', desc: '似顔絵の企画で描いてもらった。ちょっと美化されている。' },
  map: { name: 'ツアーの地図', desc: 'キャンパスツアーでもらった、手書きの地図。' },
};
export const FOOD_PREFIX = 'food:';
export const isFood = (id) => typeof id === 'string' && id.startsWith(FOOD_PREFIX) && id.length > FOOD_PREFIX.length;
export const itemName = (id) => (isFood(id) ? id.slice(FOOD_PREFIX.length) : ITEMS[id]?.name ?? id);
export const itemDesc = (id) => (isFood(id) ? '模擬店で買った。どこかに座って食べたい。' : ITEMS[id]?.desc ?? '');
export const isItem = (id) => isFood(id) || Object.hasOwn(ITEMS, id);

// 甘いもの（「甘いものでひと息」のできごとに使う）
const SWEETS = new Set(['チュロス', 'クッキー', 'ワッフル', '今川焼き', 'ベビーカステラ', 'チョコバナナ', 'クロッフル', 'フルーツポンチ', 'タピオカ', 'ポップコーン', 'さつまいも']);

// 3日目の Ending のあと（片付けの始まり）
const endingEnd = () => TIMETABLE[3].main.find((s) => s.title === 'Ending')?.end ?? '18:00';

// ---------------------------------------------------------------- できごと
export const EVENTS = [
  // ---- 委員のできごと（法被で）
  {
    id: 'iin:kaijo', cat: 'iin', title: '開場の瞬間', area: '屋外', hint: '法被で、開場のころの正門',
    happi: true, on: { kind: 'object', map: 'outdoor', type: 'gate' }, when: { until: '10:20' },
    lines: ['正門が開くと、待っていた人がいっせいに入ってきた。', '「おはようございます！」の声が、あちこちから重なる。', '今日の明大祭が、始まった。'],
  },
  {
    id: 'iin:michi', cat: 'iin', title: '道案内', area: '屋外', hint: '法被で、来場者に話しかける',
    happi: true, on: { kind: 'visitor' },
    lines: [],
  },
  {
    id: 'iin:sode', cat: 'iin', title: 'ステージの袖から', area: '屋外', hint: '法被で、実行委員会の企画の時間にメインステージ',
    happi: true, on: { kind: 'object', map: 'outdoor', type: 'stage', label: 'メインステージ' }, staffShow: true,
    lines: ['法被のまま、ステージの袖に回らせてもらった。', '客席の全部の顔が、こっちを向いている。', '照明の熱と、出番を待つ人の深呼吸。'],
  },
  {
    id: 'iin:moushiokuri', cat: 'iin', title: '朝の申し送り', area: '食堂', hint: '法被で、朝の本部',
    happi: true, on: { kind: 'object', map: 'shokudo3', type: 'note', label: '本部' }, when: { until: '11:00' },
    lines: ['本部のホワイトボードの前で、朝の申し送り。', '「今日も、けがなく楽しく！」', 'みんなの声がそろって、少し背すじがのびた。'],
  },
  {
    id: 'iin:info', cat: 'iin', title: 'インフォのお手伝い', area: '屋外', hint: '法被で、お昼すぎの総合インフォメーション',
    happi: true, on: { kind: 'object', map: 'outdoor', type: 'info' }, when: { from: '12:00', until: '14:00' },
    ask: 'パンフレットの補充、手伝う？', gives: ['pamphlet'],
    lines: [{ who: 'インフォの委員', text: '助かる！ この箱のぶん、机に並べてくれる？' }, 'パンフレットを並べるそばから、来場者が手に取っていく。', { who: 'インフォの委員', text: 'ありがとう！ 1 部持っていって。' }],
  },
  {
    id: 'iin:sashiire', cat: 'iin', title: '中夜祭のあとの差し入れ', area: '食堂', hint: '法被で、2日目の夜の控室',
    happi: true, on: { kind: 'object', map: 'shokudo2', type: 'note', label: '段ボール' } /* 段ボールの山（name） */, when: { days: [2], from: '18:00' },
    gives: ['snack'],
    lines: ['段ボールの上に「差し入れです　ご自由に」の紙。', 'お菓子をひとつ、もらっていくことにした。'],
  },
  {
    id: 'iin:douki', cat: 'iin', title: '同期とはんぶんこ', area: '食堂', hint: '差し入れを持って、控室の同期に',
    on: { kind: 'npc', npc: 'douki' }, needs: ['snack'], takes: ['snack'], ask: '差し入れのお菓子、同期と分ける？',
    lines: [{ who: '同期', text: 'え、いいの？ ありがとう！' }, 'ふたりで、お菓子をはんぶんこした。', { who: '同期', text: '……今日、楽しかったね。明日もがんばろ。' }],
  },
  {
    id: 'iin:katazuke', cat: 'iin', title: '片付けの始まり', area: '屋外', hint: '法被で、最終日の Ending のあとのメインステージ',
    happi: true, on: { kind: 'object', map: 'outdoor', type: 'stage', label: 'メインステージ' }, when: { days: [3], from: endingEnd() },
    lines: ['Ending の拍手がやんで、ステージの照明がひとつずつ消えていく。', '委員が集まって、客席の片付けが始まった。', '3日間が、ゆっくり終わっていく。'],
  },

  // ---- 来場者のできごと（私服で）
  {
    id: 'raijo:hiru', cat: 'raijo', title: 'お昼のピーク', area: '屋外', hint: '私服で、お昼どきに模擬店で買う',
    happi: false, on: { kind: 'buy' }, when: { from: '12:00', until: '13:00' },
    lines: ['お昼どきの模擬店は、どこも長い列。', 'やっと{food}を受け取ったときには、少し誇らしい気持ちになった。'],
  },
  {
    id: 'raijo:amai', cat: 'raijo', title: '甘いものでひと息', area: '屋外', hint: '私服で、甘いものを買う',
    happi: false, on: { kind: 'buy' }, food: (name) => SWEETS.has(name),
    lines: ['{food}の甘い匂い。', '歩き疲れた足が、少しだけ軽くなった。'],
  },
  {
    id: 'raijo:bench', cat: 'raijo', title: 'ベンチでひと休み', area: '屋外', hint: '私服で、買った物をベンチで食べる',
    happi: false, on: { kind: 'eat', type: 'bench' },
    lines: ['ベンチに座って、{food}を食べた。', 'にぎやかな音を、少しはなれたところから聞いている。'],
  },
  {
    id: 'raijo:table', cat: 'raijo', title: 'テーブルでごはん', area: '屋外', hint: '私服で、買った物を LS 前のテーブルで食べる',
    happi: false, on: { kind: 'eat', type: 'cafe' },
    lines: ['LS 前のテーブルで、{food}を広げた。', 'となりのテーブルからも、おいしそうな匂いがする。'],
  },
  {
    id: 'raijo:photo', cat: 'raijo', title: 'フォトブースで 1 枚', area: '屋外', hint: '私服で、フォトブース',
    happi: false, on: { kind: 'object', map: 'outdoor', type: 'tent', label: 'フォトブース' },
    ask: '写真を撮ってもらう？', gives: ['photo'],
    lines: [{ who: 'フォトブースの人', text: 'はい、撮りまーす！ 3、2、1……' }, 'カシャ。飾りの前で撮ってもらった。', '（持ち物に「フォトブースの写真」が増えた）'],
  },
  {
    id: 'raijo:gacha', cat: 'raijo', title: '企画ガチャ', area: '屋外', hint: '私服で、企画ガチャ',
    happi: false, on: { kind: 'object', map: 'outdoor', type: 'tent', label: '企画ガチャ' },
    ask: 'ガチャを回す？', gives: ['ticket'],
    lines: ['ハンドルを回すと、ころんとカプセルが出てきた。', '中には、おすすめの企画が書かれた紙と……「抽選券」！', '（3日目の大抽選会で使えるらしい）'],
  },
  {
    id: 'raijo:chusen', cat: 'raijo', title: '大抽選会', area: '屋外', hint: '抽選券を持って、3日目の午後の大抽選会',
    happi: false, on: { kind: 'object', map: 'outdoor', type: 'tent', label: '大抽選会' }, when: { days: [3], from: '13:00' },
    needs: ['ticket'], takes: ['ticket'], gives: ['prize'], ask: '抽選券で、くじを引く？',
    lines: ['ガラガラ……ころん。', { who: '係の人', text: 'おめでとうございます！ 明大祭の手ぬぐいです！' }, '（持ち物に「大抽選会の景品」が増えた）'],
  },
  {
    id: 'raijo:tour', cat: 'raijo', title: 'キャンパスツアー', area: '屋外', hint: '私服で、キャンパスツアーの出発の時間（11 時・14 時）',
    happi: false, on: { kind: 'object', map: 'outdoor', type: 'tent', label: 'キャンパスツアー' }, when: { slots: [['11:00', '11:30'], ['14:00', '14:30']] },
    ask: 'ツアーに参加する？', gives: ['map'],
    lines: [
      { who: 'ツアーの係', text: 'ツアー、出発しまーす！' },
      '図書館、第一校舎の吹き抜け、ラーニングスクエアのアゴラ……。',
      '毎日通っている場所なのに、説明を聞くと少しちがって見えた。',
      '（持ち物に「ツアーの地図」が増えた）',
    ],
  },
  {
    id: 'raijo:nazo', cat: 'raijo', title: '謎解きに挑戦', area: '第一校舎', hint: '私服で、謎解きの教室',
    happi: false, on: { kind: 'object', type: 'room-door', label: '謎解き' },
    quiz: { text: '「明」から「日」を取ると、何が残る？', choices: ['月', '目', '田'], answer: 0 },
    lines: ['机の上に、問題の紙が置いてある。', { who: '係の人', text: '正解です！ お見事！' }],
  },
  {
    id: 'raijo:nigao', cat: 'raijo', title: '似顔絵', area: '第一校舎', hint: '私服で、似顔絵の教室',
    happi: false, on: { kind: 'object', type: 'room-door', label: '似顔絵' },
    ask: '似顔絵を描いてもらう？', gives: ['portrait'],
    lines: ['ペンが紙の上を走る音だけが聞こえる。', { who: '描いてくれた人', text: 'できました！ どうですか？' }, '……ちょっと、かっこよすぎる気がする。'],
  },
  {
    id: 'raijo:yose', cat: 'raijo', title: '寄席の笑い声', area: '第一校舎', hint: '私服で、午後の寄席の教室',
    happi: false, on: { kind: 'object', type: 'room-door', label: '寄席' }, when: { from: '13:00' },
    lines: ['後ろの席にそっと座った。', '高座の一言に、教室じゅうがどっと笑う。', 'つられて、声を出して笑ってしまった。'],
  },
  {
    id: 'raijo:nogaku', cat: 'raijo', title: '能楽体験', area: 'メディア棟', hint: '私服で、能楽体験の教室',
    happi: false, on: { kind: 'object', type: 'room-door', label: '能楽体験' },
    lines: ['すり足で、教室の端から端まで歩いてみた。', '思ったより、ずっと難しい。', '足の裏が、ゆかの冷たさを覚えている。'],
  },
  {
    id: 'raijo:shuwa', cat: 'raijo', title: '手話クイズ', area: 'メディア棟', hint: '私服で、手話クイズの教室',
    happi: false, on: { kind: 'object', type: 'room-door', label: '手話クイズ' },
    quiz: { text: '手話で、手の形と同じくらい大事なのは？', choices: ['顔の表情', '声の大きさ', '服の色'], answer: 0 },
    lines: ['係の人が、ゆっくり手を動かしてみせる。', { who: '係の人', text: '正解！ 覚えて帰ってくださいね。' }],
  },
];

// ---------------------------------------------------------------- 条件
const inSlot = (minute, [from, until]) => minute >= toMin(from) && minute < toMin(until);
export function eventOpen(ev, { day, minute }) {
  const w = ev.when ?? {};
  if (w.days && !w.days.includes(day)) return false;
  if (w.from && minute < toMin(w.from)) return false;
  if (w.until && minute >= toMin(w.until)) return false;
  if (w.slots && !w.slots.some((s) => inSlot(minute, s))) return false;
  return true;
}

// 今の状態で、target（調べた物・話した人・買った・食べた）に当てはまる、まだのできごと
//   ctx: { day, minute, happi, items: Set, found: Set, staffShowNow: boolean, food?: 名前 }
//   target: { kind, map?, type?, label?, npc? }
export function eventsFor(ctx, target) {
  return EVENTS.filter((ev) => {
    if (ctx.found.has(ev.id)) return false;
    const on = ev.on;
    if (on.kind !== target.kind) return false;
    if (on.map && on.map !== target.map) return false;
    if (on.type && on.type !== target.type) return false;
    if (on.label && !(target.label ?? '').startsWith(on.label)) return false;
    if (on.npc && on.npc !== target.npc) return false;
    if (ev.happi === true && !ctx.happi) return false;
    if (ev.happi === false && ctx.happi) return false;
    if (ev.staffShow && !ctx.staffShowNow) return false;
    if (ev.food && !(ctx.food && ev.food(ctx.food))) return false;
    if ((ev.needs ?? []).some((it) => !ctx.items.has(it))) return false;
    return eventOpen(ev, ctx);
  });
}

// 発見ノートに並べる形
export const eventDiscovery = (ev) => ({ id: ev.id, cat: ev.cat, title: ev.title, area: ev.area, hint: ev.hint });

// ---------------------------------------------------------------- 道案内の問題
// 教室の企画の札から、「◯◯はどこ？」を作る。答えは建物と階
export function directionQuestion(maps, rand = Math.random) {
  const rooms = [];
  for (const m of Object.values(maps)) {
    if (!m.building || !BUILDING_FLOORS[m.building]) continue;
    for (const o of m.objects) if (o.type === 'room-door' && isKikakuRoom(o)) rooms.push({ label: o.label, where: `${BUILDING_FLOORS[m.building].name} ${m.floor}F` });
  }
  // 同じ名前の企画がいくつかの階にあるものは、答えがひとつに決まらないので使わない
  const count = new Map();
  for (const r of rooms) count.set(r.label, (count.get(r.label) ?? 0) + 1);
  const unique = rooms.filter((r) => count.get(r.label) === 1);
  const q = unique[Math.floor(rand() * unique.length)];
  const others = [...new Set(rooms.map((r) => r.where))].filter((w) => w !== q.where);
  const wrong = [];
  while (wrong.length < 2 && others.length) wrong.push(others.splice(Math.floor(rand() * others.length), 1)[0]);
  const choices = [q.where, ...wrong];
  for (let i = choices.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [choices[i], choices[j]] = [choices[j], choices[i]]; }
  return { text: `すみません、「${q.label}」の企画って、どこでやってますか？`, label: q.label, choices, answer: choices.indexOf(q.where) };
}

// 教室の企画の札か（空き教室・お手洗いなどは企画でない）
const NOT_KIKAKU = new Set(['空き教室', '講義室', 'お手洗い', '教員控室', '落とし物', '診療所', '休憩室', '救護', 'ラウンジ']);
export const isKikakuRoom = (o) => o.type === 'room-door' && !!o.label && !o.toilet && !NOT_KIKAKU.has(o.label);
// 屋外のテントのうち、食べ物でないもの
const OUTDOOR_KIKAKU = new Set(['体験', 'フリマ', 'フォトブース', '大抽選会', 'キャンパスツアー', '企業ブース', '企画ガチャ', 'ものづくり']);
// 模擬店でも企画でもないテント（公式グッズの販売ブース）
const OTHER_TENTS = new Set(['公式グッズ']);
export const isFoodTent = (o) => o.type === 'tent' && !!o.label && !OUTDOOR_KIKAKU.has(o.label) && !OTHER_TENTS.has(o.label);
export const isKikakuTent = (o) => o.type === 'tent' && OUTDOOR_KIKAKU.has(o.label);
