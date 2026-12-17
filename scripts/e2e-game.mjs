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

// ---- 当日編 1日目: 控室から
await page.tap('#btn-day');
await wait(500);
await shot('02-intro');
check((await state()).dialog, '始めると会話が出る');
await readDialog();
let s = await state();
check(s.map === 'shokudo2' && !s.dialog, `控室から始まる（${s.map}）`);
await shot('03-room');

// 階段をタップ → 1F を選ぶ
s = await tapTile(1, 1);
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check(true, '階段に乗ると行き先の階のメニューが出る');
await shot('04-floors');
await page.tap('.floor-btn[data-floor="1"]');
await wait(500);
s = await state();
check(s.map === 'shokudo1', `1F へ移動できる（${s.map}）`);

// 出口から外へ
s = await tapTile(15, 4);
await wait(500);
s = await state();
check(s.map === 'outdoor' && s.x === 9 && s.y === 27, `食堂の出口から外に出られる（${s.map} ${s.x},${s.y}）`);
await shot('05-outdoor');

// 本部の人をタップして話しかける
for (let i = 0; i < 6 && (await state()).dialog === false; i++) {
  s = await tapTile(44, 39);
  await wait(200);
}
check((await state()).dialog, '本部の人まで歩いて話しかけられる');
await shot('06-honbu');
await readDialog();
s = await state();
check(s.step === 1, `次のステップへ進む（step ${s.step}）`);

// ステップ1・2は自動で進める
await page.evaluate(() => window.__game.completeStep());
await page.evaluate(() => window.__game.completeStep());
s = await state();
check(s.step === 3 && s.follower, `迷子の子がついてくる（step ${s.step}）`);

// 途中で再読み込みしても続きから遊べる
await page.reload();
await wait(600);
check(await page.isVisible('#btn-continue'), '再読み込みすると「つづきから」が出る');
await page.tap('#btn-continue');
await wait(400);
await readDialog();
s = await state();
check(s.step === 3 && s.map === 'outdoor' && s.follower, `続きから再開できる（step ${s.step} ${s.map}）`);
check(s.target?.x === 37 && s.target?.y === 26, `案内が第一校舎の入口を指している ${JSON.stringify(s.target)}`);
await shot('07-follower');

// 第一校舎へ入り、階段で 3F へ
s = await tapTile(37, 26);
await wait(500);
s = await state();
check(s.map === 'ichi1', `第一校舎に入れる（${s.map}）`);
check(!!s.follower, '建物に入っても迷子の子がついてくる');
s = await tapTile(1, 4);
await page.waitForSelector('#floors:not([hidden])', { timeout: 3000 });
check(await page.isDisabled('.floor-btn[data-floor="2"]'), '用事のない階は選べない');
await page.tap('.floor-btn[data-floor="3"]');
await wait(500);
s = await state();
check(s.map === 'ichi3', `3F へ移動できる（${s.map}）`);
await shot('08-ichi3');

// 保護者に話しかける
s = await tapTile(16, 4);
await wait(300);
check((await state()).dialog, '保護者に話しかけられる');
await readDialog();
s = await state();
check(s.step === 4 && !s.follower, `迷子の子を送り届けて次へ（step ${s.step}）`);

// 残りは自動で進めて、章の終わりまで
await page.evaluate(() => window.__game.completeStep());
await wait(300);
s = await state();
check(s.end, '1日目の終わりの画面が出る');
await shot('09-end');
await page.tap('#btn-title');
await wait(300);
check(await page.isVisible('#btn-day') && !(await page.isVisible('#btn-continue')), '終わったらタイトルに戻る');

// 横向きでは縦にするよう案内する
await page.setViewportSize({ width: 844, height: 390 });
await wait(200);
check(await page.isVisible('.rotate'), '横向きでは「縦にしてください」と出る');

check(errors.length === 0, `ページのJSエラーなし ${errors.join(' / ')}`);
await browser.close();
process.exit(ok ? 0 : 1);
