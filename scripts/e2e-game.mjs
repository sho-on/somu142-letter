// ゲームをスマホ相当のブラウザで実際にタップして遊び、最後まで進めるか確かめる。
// 使い方: node scripts/e2e-game.mjs <URL> <スクショ保存先>
//   URL は手紙サイトのトップ（例: http://localhost:8142/）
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

// 会話を最後までタップで送る
async function readDialog() {
  for (let i = 0; i < 80; i++) {
    const s = await state();
    if (!s.dialog) return;
    await page.tap('#dialog');
    await wait(60);
  }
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

// ---- 手紙のページからゲームへ
await page.goto(url);
await wait(500);
check(await page.isVisible('.game-link'), 'トップにゲームへのリンクがある');
await page.goto(new URL('game.html?debug=1', url).href);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.evaluate(() => document.fonts.ready);
await wait(800);
await shot('01-title');
check(await page.isVisible('#btn-day'), 'タイトル画面が出る');
check(!(await page.isVisible('#btn-continue')), '保存がないときは「つづきから」が出ない');

// ---- 当日編 1日目: 食堂 2F の本部から
await page.tap('#btn-day');
await wait(500);
await shot('02-intro');
check((await state()).dialog, '始めると会話が出る');
await readDialog();
let s = await state();
check(s.map === 'shokudo2' && !s.dialog, `食堂 2F から始まる（${s.map}）`);
await shot('03-room');
{
  const hudBottom = await page.evaluate(() => document.getElementById('hud').getBoundingClientRect().bottom);
  const top = await page.evaluate(() => window.__game.tileToScreen(0, 0));
  check(top.y - 8 > hudBottom - 16, `屋内の部屋が上の表示に隠れない（部屋の上端 ${Math.round(top.y - 8)} / 表示の下端 ${Math.round(hudBottom)}）`);
}

// 階段をタップ → 3F の本部へ
s = await tapTile(1, 1);
check((await state()).tapFx, 'タップした場所に手ごたえ（輪）が出る');
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check(true, '階段に乗ると行き先の階のメニューが出る');
await shot('04-floors');
await page.tap('.floor-btn[data-floor="3"]');
await wait(500);
s = await state();
check(s.map === 'shokudo3', `3F へ移動できる（${s.map}）`);

// 本部の人をタップして話しかける
for (let i = 0; i < 6 && (await state()).dialog === false; i++) {
  s = await tapTile(8, 6);
  await wait(200);
}
check((await state()).dialog, '本部の人まで歩いて話しかけられる');
await shot('05-honbu');
await readDialog();
s = await state();
check(s.step === 1, `次のステップへ進む（step ${s.step}）`);

// 階段で 1F へ
s = await tapTile(1, 1);
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
await page.tap('.floor-btn[data-floor="1"]');
await wait(500);
s = await state();
check(s.map === 'shokudo1', `1F へ移動できる（${s.map}）`);

// 出口から外へ
s = await tapTile(15, 4);
await wait(500);
s = await state();
check(s.map === 'outdoor' && s.x === 10 && s.y === 36, `食堂の出口から外に出られる（${s.map} ${s.x},${s.y}）`);
await shot('05-outdoor');

// 図書館前の総合インフォメーションの人をタップして話しかける
//   食堂から広場を東へ抜けてから向かう（画面の端をタップして近づくので、遠回りの経路に入らないように）
s = await tapTile(36, 38);
for (let i = 0; i < 6 && (await state()).dialog === false; i++) {
  s = await tapTile(43, 51);
  await wait(200);
}
check((await state()).dialog, '総合インフォメーションの人まで歩いて話しかけられる');
await shot('06-info');
await readDialog();
s = await state();
check(s.step === 2, `次のステップへ進む（step ${s.step}）`);

// Opening と迷子の子は自動で進める
await page.evaluate(() => window.__game.completeStep());
await page.evaluate(() => window.__game.completeStep());
s = await state();
check(s.step === 4 && s.follower, `迷子の子がついてくる（step ${s.step}）`);
check(s.audience >= 8, `演目中のステージの前に人が集まっている（${s.audience} 人）`);

// 途中で再読み込みしても続きから遊べる
await page.reload();
await wait(600);
check(await page.isVisible('#btn-continue'), '再読み込みすると「つづきから」が出る');
await page.tap('#btn-continue');
await wait(400);
await readDialog();
s = await state();
check(s.step === 4 && s.map === 'outdoor' && s.follower, `続きから再開できる（step ${s.step} ${s.map}）`);
check(s.target?.x === 39 && s.target?.y === 36, `案内が第一校舎の入口を指している ${JSON.stringify(s.target)}`);
await shot('07-follower');

// 第一校舎へ入り、階段で 3F へ
s = await tapTile(39, 36);
await wait(500);
s = await state();
check(s.map === 'ichi1', `第一校舎に入れる（${s.map}）`);
check(!!s.follower, '建物に入っても迷子の子がついてくる');
s = await tapTile(16, 30);
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check(!(await page.isDisabled('.floor-btn[data-floor="4"]')), '用事のない 4F にも行ける');
await page.tap('.floor-btn[data-floor="3"]');
await wait(500);
s = await state();
check(s.map === 'ichi3' && s.x === 16 && s.y === 29, `3F の同じ位置の階段に出る（${s.map} ${s.x},${s.y}）`);
await shot('08-ichi3');

// 保護者に話しかける
for (let i = 0; i < 6 && (await state()).dialog === false; i++) {
  s = await tapTile(7, 22);
  await wait(300);
}
check((await state()).dialog, '保護者に話しかけられる');
await readDialog();
s = await state();
check(s.step === 5 && !s.follower, `迷子の子を送り届けて次へ（step ${s.step}）`);

// 残りは自動で進めて、章の終わりまで
await page.evaluate(() => window.__game.completeStep());
await wait(300);
s = await state();
check(s.end, '1日目の終わりの画面が出る');
await shot('09-end');
check(await page.isVisible('#btn-next') && (await page.textContent('#btn-next')).includes('2日目'), '「2日目へ」のボタンが出る');
await page.tap('#btn-title');
await wait(300);
check(await page.isVisible('#btn-continue') && (await page.textContent('#btn-continue')).includes('2日目'), 'タイトルの「つづきから」が 2日目になる');
check(await page.isVisible('#day-pick button[data-chapter="day2"]'), 'タイトルで 2日目を選べる');

// ---- 2日目・3日目: 新しい建物に入れて、最後まで進める
await page.tap('#btn-continue');
await wait(400);
s = await state();
check(s.chapter === 'day2' && s.step === 0, `2日目が始まる（${s.chapter} step ${s.step}）`);
await page.evaluate(() => window.__game.skipDialog());
for (const m of ['shokudo3', 'gakkan2_1', 'gakkan2_2', 'ichi1', 'ichi2', 'ichi3', 'ichi4', 'media1', 'media2', 'media3', 'media4', 'media5', 'media6', 'ls1', 'ls2', 'ls3', 'ls4', 'ls5', 'ls6']) {
  await page.evaluate((id) => window.__game.teleport(id, ...window.__game.spawnOf(id)), m);
  await wait(120);
  s = await state();
  check(s.map === m, `${m} を表示できる`);
}
await shot('10-day2-map');
async function playChapter(id) {
  for (let i = 0; i < 20; i++) {
    s = await state();
    if (s.end || s.chapter !== id) return;
    await page.evaluate(() => window.__game.skipDialog());
    await page.evaluate(() => window.__game.completeStep());
    await wait(80);
  }
}
await page.evaluate(() => window.__game.goto(0));
await playChapter('day2');
s = await state();
check(s.end && (await page.textContent('#btn-next')).includes('3日目'), '2日目の終わりに「3日目へ」が出る');
await page.tap('#btn-next');
await wait(400);
await playChapter('day3');
s = await state();
check(s.end && (await page.textContent('#end-title')).includes('3日間'), '3日目の終わりに「3日間、おつかれさまでした」が出る');
check(!(await page.isVisible('#btn-next')), '最後の日には「次へ」が出ない');
await shot('11-final');
await page.tap('#btn-title');
await wait(300);
check(!(await page.isVisible('#btn-continue')) && await page.isVisible('#day-pick button[data-chapter="day3"]'), '全部終えたら「つづきから」は消え、日を選べる');

// ---- 散策モード（テスト用）: 話を進めず、日・時刻・場所を自由に変えられる。保存は変わらない
{
  const saved = await page.evaluate(() => localStorage.getItem('happi-days-save'));
  await page.tap('#btn-free');
  await wait(400);
  s = await state();
  check(s.started && s.map === 'outdoor' && !s.dialog && !s.target, `散策モードは会話も目的地もなしで始まる（${s.map}）`);
  check(await page.isVisible('#free-bar'), '散策モードの操作が出る');
  const t0 = s.clock;
  await page.tap('#free-time');
  await wait(150);
  check((await state()).clock !== t0, `時刻を変えられる（${t0} → ${(await state()).clock}）`);
  await page.tap('#free-day');
  await wait(150);
  check((await state()).chapter === 'day2', '日を変えられる');
  await page.tap('#free-warp');
  await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
  await page.tap('.floor-btn[data-map="ls4"]');
  await wait(600);
  check((await state()).map === 'ls4', 'ワープで好きな階へ行ける');
  await page.tap('#free-warp');
  await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
  await page.tap('#floors-cancel');
  await wait(150);
  s = await state();
  check(s.map === 'ls4' && !s.busy && !s.floors, 'ワープの一覧は「やめる」で閉じられる');
  check(await page.evaluate(() => localStorage.getItem('happi-days-save')) === saved, '散策モードでは保存が変わらない');
  await page.tap('#free-exit');
  await wait(300);
  check(await page.isVisible('#btn-day') && !(await page.isVisible('#hud')), '散策モードからタイトルへ戻れる');
}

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
  await kp.waitForTimeout(400);
  let k = await ks();
  check(k.started && k.dialog, 'Enter で当日編を始めると会話が出る');
  const live = await kp.textContent('#dialog-live');
  check(live && live.length > 2, `会話が読み上げ用の欄にも入る（${live?.slice(0, 20)}…）`);
  for (let i = 0; i < 80 && (await ks()).dialog; i++) { await kp.keyboard.press('Enter'); await kp.waitForTimeout(40); }
  k = await ks();
  check(!k.dialog, 'Enter で会話を最後まで送れる');
  const before = [k.x, k.y];
  for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp']) {
    await kp.keyboard.press(key);
    await kp.waitForTimeout(260);
    k = await ks();
    if (k.x !== before[0] || k.y !== before[1]) break;
  }
  check(k.x !== before[0] || k.y !== before[1], `矢印キーで 1 マス歩ける（${before} → ${k.x},${k.y}）`);
  // 総合インフォメーションの人の下に立って、上を向いて Enter
  await kp.evaluate(() => window.__game.goto(1));
  await kp.evaluate(() => window.__game.skipDialog());
  await kp.evaluate(() => window.__game.teleport('outdoor', 43, 52));
  await kp.keyboard.press('ArrowUp');
  await kp.waitForTimeout(260);
  k = await ks();
  check(k.x === 43 && k.y === 52, '人のいるマスには歩いて入らない');
  await kp.keyboard.press('Enter');
  await kp.waitForTimeout(200);
  check((await ks()).dialog, 'Enter で目の前の人に話しかけられる');
  for (let i = 0; i < 80 && (await ks()).dialog; i++) { await kp.keyboard.press(' '); await kp.waitForTimeout(40); }
  check(!(await ks()).dialog, 'スペースでも会話を送れる');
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
