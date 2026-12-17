// スマホ相当のブラウザで一通り操作して確かめる。
// 使い方: node scripts/e2e.mjs <URL> <スクショ保存先> <入力フォルダ>
import { createRequire } from 'node:module';
// 環境に入っている Playwright を使う（ESM の import ではグローバルのものを解決できないため require）
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const [url = 'http://localhost:8142/', shots = 'shots', inputDir = 'input.sample'] = process.argv.slice(2);
await mkdir(shots, { recursive: true });
const config = JSON.parse(await readFile(path.join(inputDir, 'config.json'), 'utf8'));

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (name) => page.screenshot({ path: path.join(shots, `${name}.png`) });
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

// 全角数字に変換（NFKC で吸収されるか確認する用）
const toZenkaku = (s) => s.replace(/[0-9A-Za-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

await page.goto(url);
await page.waitForTimeout(400);
await shot('01-drop-midway');
await page.waitForTimeout(1600);
await page.evaluate(() => document.fonts.ready);
await shot('02-top');
await page.screenshot({ path: path.join(shots, '03-top-full.png'), fullPage: true });

// 空入力
await page.click('#open-btn');
check((await page.textContent('#error')).includes('入力してください'), '空入力でエラーが出る');

// 誤り
await page.fill('#pw', 'まちがいのパスワード1234');
await page.click('#open-btn');
await page.waitForFunction(() => document.querySelector('#error').textContent.length > 0);
check((await page.textContent('#error')).includes('違うようです'), '誤ったパスワードでエラーが出る');
await page.waitForTimeout(150);
await shot('04-wrong');

for (const [n, l] of config.letters.entries()) {
  await page.goto(url);
  await page.waitForTimeout(300);
  // 1通目は全角＋前後スペースで入力して、ゆれを吸収できるか確認
  const typed = n === 0 ? `  ${toZenkaku(l.password)} ` : l.password;
  await page.fill('#pw', typed);
  await page.click('#open-btn');
  await page.waitForSelector('#envelope.ready', { timeout: 15000 });
  check(true, `「${l.id}」のパスワードで封筒が開ける状態になる${n === 0 ? '（全角・空白入り入力）' : ''}`);
  if (n === 0) { await page.waitForTimeout(1500); await shot('05-ready'); }
  await page.click('#seal');
  if (n === 0) { await page.waitForTimeout(700); await shot('06-opening'); }
  await page.waitForSelector('#letter:not([hidden])', { timeout: 5000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.page img')].every((i) => i.complete && i.naturalWidth > 0));
  check((await page.textContent('#to')) === l.to, `宛名「${l.to}」が表示される`);
  check((await page.locator('.page img').count()) === l.images.length, `画像が${l.images.length}枚表示される`);
  if (n === 0) {
    await page.waitForTimeout(700);
    await shot('07-letter');
    await page.screenshot({ path: path.join(shots, '08-letter-full.png'), fullPage: true });
    // 2枚目（EXIF 回転付きのサンプル）が縦向きになっているか
    const dims = await page.evaluate(() => [...document.querySelectorAll('.page img')].map((i) => [i.naturalWidth, i.naturalHeight]));
    check(dims.every(([w, h]) => h > w), `回転が反映され全ページ縦向き ${JSON.stringify(dims)}`);
    // 保存（Chromium は共有シートがないのでダウンロードになる）
    const downloads = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));
    await page.click('#save-all');
    await page.waitForTimeout(1500);
    check(downloads.length === l.images.length, `保存ボタンで${l.images.length}枚ダウンロードされる ${JSON.stringify(downloads)}`);
    // 拡大表示
    await page.click('.page button');
    await page.waitForSelector('#lightbox:not([hidden])');
    await page.waitForTimeout(300);
    await page.dblclick('#lb-stage', { position: { x: 195, y: 300 } });
    await page.waitForTimeout(200);
    const t = await page.$eval('#lb-img', (i) => i.style.transform);
    check(/scale\(2\.5\)/.test(t), `ダブルタップで拡大する (${t})`);
    await shot('09-lightbox');
    // 大きく引っぱっても画像の端が画面の内側に入らない（画面外へ逃げない）
    await page.mouse.move(200, 300);
    await page.mouse.down();
    await page.mouse.move(1200, 1600, { steps: 8 });
    await page.mouse.up();
    const edge = await page.evaluate(() => {
      const r = document.querySelector('#lb-img').getBoundingClientRect();
      const s = document.querySelector('#lb-stage').getBoundingClientRect();
      return { left: r.left - s.left, top: r.top - s.top };
    });
    check(edge.left <= 0.5 && edge.top <= 0.5, `拡大中に引っぱっても画像が画面外へ逃げない ${JSON.stringify(edge)}`);
    await page.click('#lb-close');
    check(await page.$eval('#lightbox', (e) => e.hidden), '拡大表示を閉じられる');
    check(await page.evaluate(() => document.activeElement?.matches('.page button')), '閉じると元の画像にフォーカスが戻る');
  }
}

// LINE のアプリ内ブラウザでは案内が出る
const lineCtx = await browser.newContext({ ...devices['iPhone 13'], userAgent: devices['iPhone 13'].userAgent + ' Line/14.0.0' });
const lp = await lineCtx.newPage();
await lp.goto(url);
await lp.fill('#pw', config.letters[1].password);
await lp.click('#open-btn');
await lp.waitForSelector('#envelope.ready', { timeout: 15000 });
await lp.click('#seal');
await lp.waitForSelector('#letter:not([hidden])');
check(await lp.isVisible('#line-tip'), 'LINE内ブラウザでは「ブラウザで開き直す」案内が出る');

// サーバーエラー（5xx）は「パスワード違い」ではなく「読み込み失敗」と表示する
const ep = await ctx.newPage();
await ep.route('**/data/*.bin', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
await ep.goto(url);
await ep.fill('#pw', config.letters[0].password);
await ep.click('#open-btn');
await ep.waitForFunction(() => document.querySelector('#error').textContent.length > 0);
check((await ep.textContent('#error')).includes('読み込みに失敗'), 'サーバーエラー時は「読み込みに失敗しました」と表示する');

check(errors.length === 0, `ページのJSエラーなし ${errors.join(' / ')}`);
await browser.close();
process.exit(ok ? 0 : 1);
