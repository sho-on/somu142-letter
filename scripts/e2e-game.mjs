// ゲームをスマホ相当のブラウザで実際にタップして遊び、1 日を過ごして次の日へ進めるか確かめる。
// 使い方: node scripts/e2e-game.mjs <URL> <スクショ保存先>
//   URL はサイトのトップ（例: http://localhost:8142/）
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const [url = 'http://localhost:8142/', shots = 'shots'] = process.argv.slice(2);
await mkdir(shots, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (name) => page.screenshot({ path: path.join(shots, `game-${name}.png`) });
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };
const state = () => page.evaluate(() => window.__game.state());
const wait = (ms) => page.waitForTimeout(ms);

// 会話を最後までタップで送る。読み上げ用の欄に出たセリフを返す
async function readDialog() {
  const heard = [];
  for (let i = 0; i < 120; i++) {
    const s = await state();
    if (!s.dialog) return heard;
    heard.push(await page.textContent('#dialog-live'));
    await page.tap('#dialog');
    await wait(50);
  }
  return heard;
}

// 歩き終わるまで待つ
async function untilStill() {
  for (let i = 0; i < 200; i++) {
    const s = await state();
    if (!s.moving) return s;
    await wait(50);
  }
  return state();
}

// マス (x, y) を画面上でタップする。画面の外なら、その方向の画面の端をタップして近づく
async function tapTile(x, y) {
  const vp = page.viewportSize();
  for (let k = 0; k < 12; k++) {
    // 画面の端をタップしたとき、通りすがりの人に当たって話しかけてしまうことがある。そのときは会話を送ってから続ける
    if ((await state()).dialog) await readDialog();
    const before = await state();
    const p = await page.evaluate(([tx, ty]) => window.__game.tileToScreen(tx, ty), [x, y]);
    const inside = p.x > 8 && p.x < vp.width - 8 && p.y > 110 && p.y < vp.height - 8;
    const tx = Math.max(16, Math.min(vp.width - 16, p.x));
    const ty = Math.max(130, Math.min(vp.height - 30, p.y));
    await page.touchscreen.tap(tx, ty);
    await wait(80);
    const after = await untilStill();
    if (inside) return after;
    if (after.map !== before.map) return after;
  }
  return state();
}

// 選択肢を選ぶ（開いた直後のタップは受けないので、少し待ってから）
async function pick(value) {
  await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
  await wait(400);
  await page.tap(`.floor-btn[data-choice="${value}"]`);
}

// 人や物をタップして、会話が出るまで近づく
async function talkTo(x, y) {
  for (let i = 0; i < 6 && !(await state()).dialog && !(await state()).floors; i++) {
    await tapTile(x, y);
    await wait(250);
  }
  return (await state()).dialog;
}

// ---- トップでゲームが開く
await page.goto(url);
await wait(500);
check((await page.$('#view')) !== null, 'トップ（/）でゲームが開く');
await page.goto(new URL('game.html?debug=1', url).href);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.evaluate(() => document.fonts.ready);
await wait(800);
await shot('01-title');
{
  // 縦のまま名前の入力でキーボードが出て低くなっても「縦にして」は出さず、本当に横向きのときだけ出す
  const size = page.viewportSize();
  const rotate = () => page.evaluate(() => getComputedStyle(document.querySelector('.rotate')).display !== 'none');
  await page.setViewportSize({ width: size.width, height: 300 }); await wait(150);
  const short = await rotate();
  await page.setViewportSize({ width: size.height, height: size.width }); await wait(150);
  const land = await rotate();
  await page.setViewportSize(size); await wait(150);
  check(!short && land, '縦のままキーボードで画面が低くなっても「縦にして」は出ず、横向きのときだけ出る');
}
check(await page.isVisible('#btn-day'), 'タイトル画面が出る');
check(!(await page.isVisible('#btn-continue')), '保存がないときは「つづきから」が出ない');

// ---- はじめから: 名前と学年を決める
await page.tap('#btn-day');
await wait(200);
check(await page.isVisible('#name-form') && !(await page.isVisible('#name-warn')), '名前を決める画面が出る（前の記録がなければ注意は出ない）');
await page.tap('#name-ok');
await wait(200);
check(!(await state()).started, '名前が空のままでは始まらない');
await page.fill('#name-input', '  テスト  ');
check((await page.textContent('#name-preview')) === 'テスト', '呼ばれ方の見本に名前が入る');
await shot('02-name');
await page.tap('#name-ok');
await wait(400);
let s = await state();
check(s.started && s.name === 'テスト' && s.dialog, `名前を決めると 1日目が始まり、会話が出る（${s.name}）`);
await shot('03-intro');
const heard = (await readDialog()).join(' / ');
check(heard.includes('テスト') && !heard.includes('無線') && !heard.includes('運営系統'), '会話に名前が入り、無線の名乗りは出ない');
s = await state();
check(s.map === 'shokudo2' && !s.dialog && s.clock === '10:00', `食堂 2F の控室から始まる（${s.map} ${s.clock}）`);
check(!(await page.textContent('#objective')).includes('発見') && (await page.textContent('#objective')).includes('法被'), '上には発見の数を出さず、姿とコインだけ出る');
{
  const hudBottom = await page.evaluate(() => document.getElementById('hud').getBoundingClientRect().bottom);
  const top = await page.evaluate(() => window.__game.tileToScreen(0, 0));
  check(top.y - 8 > hudBottom - 16, `屋内の部屋が上の表示に隠れない（部屋の上端 ${Math.round(top.y - 8)} / 表示の下端 ${Math.round(hudBottom)}）`);
}

// 階段をタップ → 3F の本部へ
s = await tapTile(14, 1);
check((await state()).tapFx, 'タップした場所に手ごたえ（輪）が出る');
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check(true, '階段に乗ると行き先の階のメニューが出る');
await page.tap('.floor-btn[data-floor="3"]');
await wait(500);
check((await state()).map === 'shokudo3', '3F へ移動できる');
check(await talkTo(8, 6), '本部の人まで歩いて話しかけられる');
await readDialog();
s = await state();
check(s.found.includes('hito:honbu'), `話しかけた人が発見ノートに残る（${s.found}）`);
check((await page.textContent('#place')).includes('発見'), '見つけたときに「発見！」と出る');

// 階段で 1F → 出口から外へ
await tapTile(14, 1);
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
await page.tap('.floor-btn[data-floor="1"]');
await wait(500);
await tapTile(15, 4);
await wait(500);
s = await state();
check(s.map === 'outdoor' && s.x === 15 && s.y === 54, `食堂の出口から外に出られる（${s.map} ${s.x},${s.y}）`);
check(s.minute > 600, `歩いているうちに時計が進む（${s.clock}）`);
await shot('04-outdoor');

// 法被のままでは、模擬店で買えない。テントを調べるだけでは発見にならない
check(await talkTo(18, 57), '模擬店のテントを調べられる');
const tentLines = (await readDialog()).join(' ');
s = await state();
check(tentLines.includes('法被のままでは') && tentLines.includes('ハンガー') && s.found.length === 1, `法被のままでは模擬店で買えず、着替えの場所を教えてくれる（発見 ${s.found.length} 件のまま）`);

// 演目中のステージを調べる（時刻を Opening に合わせる）
// 実行委員会の企画の少し前は、歩くのを止めずに画面の上で知らせる
await page.evaluate(() => window.__game.setClock('10:55'));
await wait(100);
s = await state();
check((await page.textContent('#place')).includes('もうすぐ「Opening」\n11:00〜') && !s.dialog && !s.busy, 'ステージ企画の少し前に、会話を開かずに小さく知らせる');
await page.evaluate(() => window.__game.setClock('11:10'));
s = await state();
check(s.audience >= 8, `演目中のステージの前に人が集まっている（${s.audience} 人）`);
check(await talkTo(14, 65), 'ステージを調べられる');
{
  const seen = (await readDialog()).join(' ');
  s = await state();
  check(seen.includes('ステージは見られない') && !seen.includes('客席のうしろ') && !seen.includes('袖') && !s.found.includes('stage:Opening'), '法被のままでは、ステージは見られない（袖からも見ない）');
}
await page.evaluate(() => { window.__game.setHappi(false); document.activeElement?.blur(); });
check(await talkTo(14, 65), '私服でステージを調べられる');
{
  const seen = (await readDialog()).join(' ');
  check(seen.includes('客席のうしろ') && !seen.includes('おしまい') && !seen.includes('次は'), '私服で演目中のステージを見ると客席のうしろから見て、「次は」「おしまい」は出ない');
}
s = await state();
check(s.found.includes('stage:Opening'), '私服で演目中のステージを見ると、演目が発見ノートに残る');
await page.evaluate(() => window.__game.setHappi(true));
// LS101 で演目をしている間に LS の入口の近くを通ると、音が聞こえる（11:00〜11:20 のバンドライブ）
{
  const back = await state();
  await page.evaluate(() => { window.__game.teleport('outdoor', 24, 71); document.activeElement?.blur(); });
  await wait(1500);
  check((await page.textContent('#place')).includes('LS101'), 'LS101 の演目中に LS の入口の近くを通ると、音が聞こえる');
  await page.evaluate(([x, y]) => window.__game.teleport('outdoor', x, y), [back.x, back.y]);
  await page.evaluate(() => window.__game.setClock('11:10'));
  await wait(200);
}

// 時間で人の数が変わり、お昼は模擬店に行列ができる
{
  await page.evaluate(() => window.__game.setClock('10:20'));
  await wait(100);
  const am = await state();
  await page.evaluate(() => window.__game.setClock('12:10'));
  await wait(100);
  const noon = await state();
  check(am.queue === 0 && noon.queue >= 6, `お昼は模擬店に行列ができる（朝 ${am.queue} 人 → お昼 ${noon.queue} 人）`);
  check(noon.visitors >= am.visitors, `お昼は歩いている人も多い（朝 ${am.visitors} 人 → お昼 ${noon.visitors} 人）`);
  await shot('05-noon-queue');
  check(noon.cleanup === 0, '一般公開の途中は、片付けの委員はいない');
  await page.evaluate(() => window.__game.setClock('18:00'));
  await wait(100);
  const night = await state();
  check(night.cleanup >= 3 && night.queue === 0 && night.visitors < noon.visitors, `一般公開が終わると、行列が消えて人が減り、委員が片付けを始める（片付け ${night.cleanup} 人・来場者 ${night.visitors} 人）`);
  await shot('05-night');
  await page.evaluate(() => window.__game.setClock('11:10'));
  await wait(100);
}

// 寄り道の遊び: ステージ担当に話しかけると、客席誘導に誘われる
check(await talkTo(12, 69), 'ステージ担当に話しかけられる');
check((await state()).talked.includes('stage_staff'), '話しかけた登場人物は、その日はもう吹き出しが出ない');
await readDialog();
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check(true, '話したあとに遊びに誘われる');
await shot('05-offer');
await pick('yes');
await page.waitForSelector('#mg:not([hidden])', { timeout: 3000 });
await page.tap('#mg .btn');
await wait(200);
await shot('06-seat');
// 空いている席を順に押す（座れない組のときは揺れて時間が減る。時間切れでも結果の画面まで進む）
for (let i = 0; i < 60; i++) {
  const more = await page.evaluate((k) => {
    const left = [...document.querySelectorAll('#mg .mg-seats .mg-seat:not(.taken):not(.mine)')];
    if (!left.length) return false;
    left[k % left.length].click();
    return true;
  }, i);
  if (!more) break;
  await wait(120);
}
await page.waitForSelector('#mg .mg-result', { timeout: 45000 });
await page.tap('#mg .btn');
await wait(300);
await readDialog();
check((await state()).found.includes('asobi:seat'), '客席誘導を遊ぶと、遊びが発見ノートに残る');

// 道案内: 来場者がうしろについてきて、行き先まで連れて行くと遊びの発見になる
{
  await page.evaluate(() => { window.__game.teleport('outdoor', 65, 83); window.__game.startEscort(7); });
  await wait(200);
  await readDialog();
  const s1 = await state();
  check(s1.escort?.place === 'メインステージ' && (await page.textContent('#route')).includes('道案内'), '道案内を始めると、来場者がついてきて、行き先が上に出る');
  const goal = await page.evaluate(() => window.__game.escortGoalOf(7));
  await page.evaluate(([x, y]) => window.__game.teleport('outdoor', x, y), [goal.x, goal.y]);
  await wait(400);
  await readDialog();
  const s2 = await state();
  check(!s2.escort && s2.found.includes('asobi:quiz'), '来場者を行き先まで連れて行くと、道案内が発見ノートに残る');
  // 建物の階へ: 来場者は建物の出入りにもついてきて、その階に着けば終わり
  await page.evaluate(() => { window.__game.teleport('outdoor', 65, 83); window.__game.startEscort(0); });
  await wait(200);
  await readDialog();
  const s3 = await state();
  await page.evaluate(() => window.__game.teleport('ls1', 15, 4));
  await wait(200);
  const s4 = await state();
  await page.evaluate(() => window.__game.teleport('ls3', 30, 7));
  await wait(400);
  const s5 = await state();
  const room = await page.evaluate(() => window.__game.escortGoalOf(0));
  await page.evaluate(([x, y]) => window.__game.teleport('ls3', x, y), [room.x, room.y]);
  await wait(400);
  await readDialog();
  check(s3.escort?.place === 'ラーニングスクエア 3F の模型展示' && s4.escort && s5.escort && !(await state()).escort, `建物の中の教室への道案内: 1F でもついてきて、3F に着いただけでは終わらず、教室の前で終わる`);
}

// ひみつの場所: 近くに来ると光り、そのマスに行くと見つかる
await page.evaluate(() => window.__game.teleport('ichi1', 11, 25));
await wait(200);
await tapTile(11, 24);
s = await state();
check(s.items.includes('skylight'), `近くに来ると、ひみつの場所が光る（${s.items}）`);
await shot('07-secret');
await tapTile(11, 22);
await wait(200);
check((await state()).dialog, 'ひみつの場所のマスに行くと見つかる');
await readDialog();
check((await state()).found.includes('himitsu:skylight'), 'ひみつの場所が発見ノートに残る');

// 発見ノート
await page.tap('#btn-note');
await wait(200);
s = await state();
check(s.note && (await page.textContent('#note-total')).startsWith(`${s.found.length} /`), `発見ノートが開き、数が合う（${await page.textContent('#note-total')}）`);
await page.tap('.note-tab[data-cat="himitsu"]');
await wait(100);
check((await page.textContent('#note-list')).includes('天窓の真下'), '種類を切りかえると、見つけたものの名前が並ぶ');
await shot('08-note');
await page.tap('#note-close');
await wait(100);
check(!(await state()).note && !(await state()).busy, '発見ノートを閉じると歩ける');

// 控室のハンガーで法被を脱いで、来場者になる
await page.evaluate(() => window.__game.teleport('shokudo2', 8, 2));
await wait(200);
await talkTo(11, 1);
check((await state()).floors && (await page.textContent('#floors-title')).includes('法被を脱いで'), '控室のハンガーを調べると、着替えるか聞かれる');
await pick('yes');
await wait(700);
s = await state();
check(!s.happi && (await page.textContent('#objective')).includes('私服'), '法被を脱ぐと私服になり、上の表示も変わる');
await shot('09-casual');
// お昼どきに模擬店で買う → ベンチで食べる
await page.evaluate(() => window.__game.setClock('12:10'));
// お昼は行列や人が多いので、テントの南のまわりを空けてから、南に立って北を向いて調べる
await page.evaluate(() => { window.__game.teleport('outdoor', 18, 59); window.__game.clearNear(18, 58, 2); document.activeElement?.blur(); });
await wait(200);
await page.keyboard.press('ArrowUp');
await wait(200);
await page.keyboard.press('Enter');
await wait(200);
check((await state()).dialog, '私服で模擬店に話しかけられる');
await readDialog();
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
await pick('yes');
await wait(150);
await readDialog();
s = await state();
const bought = s.bag.find((id) => id.startsWith('food:'))?.slice(5);
check(bought && s.found.includes('raijo:hiru'), `私服なら模擬店で買え、お昼どきは「お昼のピーク」になる（${s.bag}）`);
await page.tap('#btn-bag');
await wait(150);
check((await state()).bagOpen && (await page.textContent('#note-title')) === '持ち物' && !(await page.isVisible('#note-tabs')), '「持ち物」ボタンで、発見ノートとは別の持ち物の画面が開く');
check(!!bought && (await page.textContent('#note-list')).includes(bought), '持ち物に、買った物が並ぶ');
await shot('10-bag');
await page.tap('#note-close');
await wait(100);
// ベンチの東に立って、西を向いて調べる（タップだと、近くを歩く人に当たることがある）
await page.evaluate(() => { window.__game.teleport('outdoor', 18, 60); document.activeElement?.blur(); });
await page.keyboard.press('ArrowLeft');
await wait(200);
await page.keyboard.press('Enter');
await wait(150);
check((await state()).floors && (await page.textContent('#floors-title')).includes('食べる'), 'ベンチを調べると、買った物を食べるか聞かれる');
await pick('yes');
await wait(150);
await readDialog();
s = await state();
check(!s.bag.some((id) => id.startsWith('food:')) && s.found.includes('raijo:bench'), '買った物をベンチで食べると「ベンチでひと休み」になる');

// 差し入れ: 食べ物を渡せるのは食堂 2F の控室だけ。外の人には聞かれず、控室の同期には渡せる
await page.evaluate(() => { window.__game.gain('food:クレープ'); window.__game.teleport('outdoor', 64, 75); window.__game.clearNear(64, 75, 1); document.activeElement?.blur(); });
await page.keyboard.press('ArrowRight');
await wait(200);
await page.keyboard.press('Enter');
await wait(150);
await readDialog();
check(!(await state()).floors && (await state()).bag.includes('food:クレープ'), '控室の外の人には、食べ物を渡すか聞かれない');
await page.evaluate(() => { window.__game.teleport('shokudo2', 10, 7); window.__game.clearNear(10, 7, 1); document.activeElement?.blur(); });
await page.keyboard.press('ArrowRight');
await wait(200);
await page.keyboard.press('Enter');
await wait(150);
await readDialog();
check((await state()).floors && (await page.textContent('#floors-title')).includes('クレープを、同期に渡す'), '控室で食べ物を持って話しかけると、渡すか聞かれる');
await pick('give');
await wait(150);
const thanks = (await readDialog()).join('');
s = await state();
check(!s.bag.includes('food:クレープ') && s.found.includes('sashiire:douki') && thanks.includes('ありがとう'), '渡すとお礼を言われ、発見になる');

// 私服で総合インフォメーションへ: パンフレットをもらい、公式グッズのガチャガチャを回す
const coinsBefore = (await state()).coins;
check(coinsBefore === (await state()).found.length, `発見 1 つごとにグッズコインが 1 枚（${coinsBefore} 枚）`);
async function examine(x, y, key) {
  await page.evaluate(([px, py]) => { window.__game.teleport('outdoor', px, py); document.activeElement?.blur(); }, [x, y]);
  await page.keyboard.press(key);
  await wait(200);
  await page.keyboard.press('Enter');
  await wait(150);
}
await examine(65, 72, 'ArrowRight');
await readDialog();
{
  const { bag } = await state();
  check(['pamphlet', 'manual', 'phone'].every((id) => bag.includes(id)), `はじめからパンフレット・マニュアル・スマホを持っている（${bag}）`);
}
// 続けて、公式グッズのガチャガチャを回すか聞かれる
await pick('yes');
await page.waitForSelector('#mg:not([hidden]) .mg-gacha', { timeout: 3000 });
await page.tap('#mg .mg-gacha-btns .btn');
await page.waitForSelector('#mg .mg-prize:not([hidden])', { timeout: 3000 });
s = await state();
check(s.coins === coinsBefore - 1 && Object.keys(s.goods).length === 1, `ガチャガチャを回すとコインが 1 枚減り、公式グッズが 1 つ出る（${JSON.stringify(s.goods)}）`);
check((await page.textContent('#mg .mg-prize-tag')).includes('NEW'), 'はじめて出たグッズには NEW と出る');
await shot('11-gacha');
// もう 1 回まわす
await wait(150);
await page.tap('#mg .mg-gacha-btns .btn');
await page.waitForSelector('#mg .mg-gacha:not(.turn)', { timeout: 3000 });
await wait(1100);
s = await state();
check(s.coins === coinsBefore - 2 && Object.values(s.goods).reduce((x, y) => x + y, 0) === 2, '「もう 1 回」で続けて回せる');
const kinds = Object.keys(s.goods).length;
await page.tap('#mg .mg-replay');
await wait(200);
await readDialog();
s = await state();
check(!s.minigame && s.bag.includes('ticket'), '回したあとのアンケートで、大抽選会の抽選券がもらえる');
await page.tap('#btn-bag');
await wait(150);
const bagText = await page.textContent('#note-list');
check(bagText.includes(`グッズ　${kinds}/9`) && bagText.includes('パンフレット　'), `持ち物に、グッズのコレクションと今日の時間表が出る（${kinds}/9）`);
await shot('12-goods');
await page.tap('#note-close');
await wait(100);

// 途中で再読み込みしても、同じ時刻・同じ場所から続けられる
const before = await state();
await page.reload();
await wait(600);
check(await page.isVisible('#btn-continue') && (await page.textContent('#btn-continue')).includes('テスト'), '再読み込みすると「つづきから」が出る');
await page.tap('#btn-continue');
await wait(400);
s = await state();
check(s.map === before.map && s.x === before.x && s.y === before.y && !s.dialog, `続きから再開すると同じ場所に立ち、朝の会話は出ない（${s.map} ${s.x},${s.y}）`);
check(s.found.length === before.found.length && Math.abs(s.minute - before.minute) <= 10, `発見と時刻が残る（${s.found.length} 件 ${s.clock}）`);
check(s.happi === before.happi && s.coins === before.coins && JSON.stringify(s.goods) === JSON.stringify(before.goods), '続きから再開すると、法被を脱いだままの姿・コイン・グッズが残る');

// 控室の先輩に話しかけて、今日はあがる
await page.evaluate(() => window.__game.teleport('shokudo2', 8, 6));
await wait(200);
check(await talkTo(8, 4), '先輩に話しかけられる');
await readDialog();
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check((await page.textContent('#floors-title')).includes('あがる'), '先輩に「今日はあがる？」と聞かれる');
await pick('end');
await wait(200);
await readDialog();
s = await state();
check(s.end && (await page.textContent('#end-found')).includes(`今日の発見 ${s.today} 件`) && s.today >= 7, `1日目の終わりの画面に、再読み込みの前の分も含めた今日の発見が出る（${s.today} 件）`);
await shot('13-end');
check(await page.isVisible('#btn-next') && (await page.textContent('#btn-next')).includes('2日目'), '「2日目へ」のボタンが出る');
await page.tap('#btn-title');
await wait(300);
check((await page.textContent('#btn-continue')).includes('2日目の朝'), 'タイトルの「つづきから」が 2日目の朝になる');
check(!(await page.isVisible('#day-pick')), '3日間を終えるまでは、日を選ぶボタンは出ない（「つづきから」だけ）');

// ---- 2日目・3日目: 発見ノートを持ったまま進み、最後の日を終える
const found1 = (await state()).found.length;
await page.tap('#btn-continue');
await wait(400);
s = await state();
check(s.day === 2 && s.dialog && s.found.length === found1, `2日目が始まり、発見ノートが続いている（${s.day}日目 ${s.found.length} 件）`);
await readDialog(); // 朝の会話と、続けて流れる朝の無線
// 法被で、開場のころに正門のアーチを通ると「開場の瞬間」
await page.evaluate(() => { window.__game.setClock('10:10'); window.__game.teleport('outdoor', 63, 85); document.activeElement?.blur(); });
await wait(150);
await page.keyboard.press('ArrowDown');
await wait(500);
{
  const seen = (await readDialog()).join(' ');
  check(seen.includes('正門が開く') && (await state()).found.includes('iin:kaijo'), '法被で開場のころに正門を通ると、「開場の瞬間」が発見ノートに残る');
}
for (const m of ['ichi2', 'ichi3', 'ichi4', 'media1', 'media3', 'media5', 'media6', 'ls2', 'ls4', 'ls6']) {
  await page.evaluate((id) => window.__game.teleport(id, ...window.__game.spawnOf(id)), m);
  await wait(100);
  check((await state()).map === m, `${m} を表示できる`);
}
await page.evaluate(() => window.__game.endDay());
await wait(100);
await page.evaluate(() => window.__game.skipDialog());
await wait(100);
check((await state()).end && (await page.textContent('#btn-next')).includes('3日目'), '2日目の終わりに「3日目へ」が出る');
await page.tap('#btn-next');
await wait(300);
await readDialog();
await page.evaluate(() => window.__game.setClock('18:00'));
await wait(300);
check(!(await state()).dialog, '18:00 になっても、会話は勝手に開かない');
check((await state()).route.includes('先輩'), '一般公開が終わると、控室へ戻る案内が出る');
await page.evaluate(() => window.__game.endDay());
await wait(100);
await page.evaluate(() => window.__game.skipDialog());
await wait(100);
{
  const st = await state();
  check(st.note && !st.end && (await page.textContent('#note-total')).includes('/'), '3日目の終わりには、まず発見ノートが開く');
  await page.tap('#note-close');
  await wait(200);
}
check((await state()).end && (await page.textContent('#end-title')).includes('3日間'), '発見ノートを閉じると、「3日間、おつかれさまでした」が出る');
check(!(await page.isVisible('#btn-next')) && await page.isVisible('#btn-end-note') && (await page.textContent('#end-found')).startsWith('3日間の発見'), '最後の日には「次へ」が出ず、3日間の発見の数と「発見ノートをもう一度見る」が出る');
await shot('14-final');
await page.tap('#btn-title');
await wait(300);
check(!(await page.isVisible('#btn-continue')) && await page.isVisible('#day-pick button[data-day="3"]'), '全部終えたら「つづきから」は消え、好きな日を選べる');
check((await page.textContent('#day-pick')).includes('歩き直す'), '日を選ぶボタンに「歩き直す」の見出しがある');
await page.tap('#day-pick button[data-day="2"]');
await wait(300);
s = await state();
check(s.day === 2 && s.found.length >= found1, `選んだ日を、発見ノートを持ったまま歩き直せる（${s.day}日目）`);
await page.evaluate(() => window.__game.skipDialog());
await page.tap('#btn-note').catch(() => {});
await wait(100);
await page.keyboard.press('Escape');
await wait(100);
await page.evaluate(() => { document.getElementById('btn-title').click(); });
await wait(200);
await page.evaluate(() => window.__game.skipDialog());

// 横向きでは縦にするよう案内する
await page.setViewportSize({ width: 844, height: 390 });
await wait(200);
check(await page.isVisible('.rotate'), '横向きでは「縦にしてください」と出る');

// ---- キーボードだけで遊べる（パソコン）
{
  const kctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  const kp = await kctx.newPage();
  kp.on('pageerror', (e) => errors.push(String(e)));
  const ks = () => kp.evaluate(() => window.__game.state());
  await kp.goto(new URL('game.html?debug=1', url).href);
  await kp.evaluate(() => localStorage.clear());
  await kp.reload();
  await kp.waitForTimeout(500);
  await kp.focus('#btn-day');
  await kp.keyboard.press('Enter');
  await kp.waitForTimeout(200);
  check(await kp.evaluate(() => document.activeElement.id === 'name-input'), 'Enter で名前の欄へ進む');
  await kp.keyboard.type('キー');
  await kp.keyboard.press('Enter');
  await kp.waitForTimeout(400);
  let k = await ks();
  check(k.started && k.dialog && k.name === 'キー', '名前を打って Enter で始まり、会話が出る');
  const live = await kp.textContent('#dialog-live');
  check(live && live.length > 2, `会話が読み上げ用の欄にも入る（${live?.slice(0, 20)}…）`);
  for (let i = 0; i < 80 && (await ks()).dialog; i++) { await kp.keyboard.press('Enter'); await kp.waitForTimeout(40); }
  k = await ks();
  check(!k.dialog, 'Enter で会話を最後まで送れる');
  const start = [k.x, k.y];
  for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp']) {
    await kp.keyboard.press(key);
    await kp.waitForTimeout(260);
    k = await ks();
    if (k.x !== start[0] || k.y !== start[1]) break;
  }
  check(k.x !== start[0] || k.y !== start[1], `矢印キーで 1 マス歩ける（${start} → ${k.x},${k.y}）`);
  // 総合インフォメーションの人の西に立って、東を向いて Enter
  await kp.evaluate(() => window.__game.teleport('outdoor', 64, 75));
  await kp.keyboard.press('ArrowRight');
  await kp.waitForTimeout(260);
  k = await ks();
  check(k.x === 64 && k.y === 75, '人のいるマスには歩いて入らない');
  await kp.keyboard.press('Enter');
  await kp.waitForTimeout(200);
  check((await ks()).dialog, 'Enter で目の前の人に話しかけられる');
  for (let i = 0; i < 80 && (await ks()).dialog; i++) { await kp.keyboard.press(' '); await kp.waitForTimeout(40); }
  check(!(await ks()).dialog, 'スペースでも会話を送れる');
  // 発見ノートを Enter で開き、矢印キーで種類を切りかえ、Escape で閉じる
  await kp.focus('#btn-note');
  await kp.keyboard.press('Enter');
  await kp.waitForTimeout(150);
  check((await ks()).note, 'Enter で発見ノートを開ける');
  await kp.keyboard.press('ArrowRight');
  await kp.waitForTimeout(100);
  check(await kp.evaluate(() => document.activeElement.dataset.cat === 'raijo'), '矢印キーで種類を切りかえられる');
  await kp.keyboard.press('Escape');
  await kp.waitForTimeout(100);
  check(!(await ks()).note && !(await ks()).busy, 'Escape で発見ノートを閉じられる');
  // 階段に乗って、Escape で階の選択をやめる
  await kp.evaluate(() => window.__game.teleport('ichi1', 16, 29));
  await kp.keyboard.press('ArrowDown');
  await kp.waitForTimeout(400);
  check((await ks()).floors, '矢印キーで階段に乗ると階の選択が出る');
  await kp.keyboard.press('Escape');
  await kp.waitForTimeout(100);
  k = await ks();
  check(!k.floors && !k.busy && k.x === 16 && k.y === 29, 'Escape で階の選択をやめて階段の横に戻る');
  await kctx.close();
}

check(errors.length === 0, `ページのJSエラーなし ${errors.join(' / ')}`);
await browser.close();
process.exit(ok ? 0 : 1);
