// 使い方: node build.mjs [出力フォルダ=dist]
//
// ゲーム「和泉キャンパスの3日間」の静的サイトを dist/ に書き出す。
// トップ（/）と game.html のどちらでもゲームが開く。
// 公開物に出してはいけない言葉（サークル名など）は input/ng-words.txt に 1 行 1 語で書く（Git には入れない）。
// 見つかったらビルドを失敗させる（公開もされない）。
import { readFile, writeFile, mkdir, rm, readdir, cp } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] ?? 'dist');
const SRC = path.resolve('src');
// 公開終了日（README の「閉じるとき」と同じ日）
const CLOSE_DATE = '2027-01-31';

async function main() {
  // 参考にした地図・パンフレットなどの画像を誤って公開しないよう、src に画像があれば止める
  const srcFiles = await readdir(SRC);
  const images = srcFiles.filter((f) => /\.(png|jpe?g|gif|webp|svg|pdf|heic)$/i.test(f));
  if (images.length) throw new Error(`src に画像ファイルがあります（公開されてしまうので置かないでください）: ${images.join(', ')}`);

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const f of srcFiles) {
    if (f !== 'game.html') { await cp(path.join(SRC, f), path.join(OUT, f), { recursive: true }); continue; }
    const html = (await readFile(path.join(SRC, f), 'utf8')).split('{{CLOSE_DATE_ISO}}').join(CLOSE_DATE);
    if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error(`${f} に置換されていないプレースホルダがあります`);
    await writeFile(path.join(OUT, 'game.html'), html);
    await writeFile(path.join(OUT, 'index.html'), html);
  }
  await writeFile(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  await writeFile(path.join(OUT, 'vercel.json'), JSON.stringify({
    headers: [
      { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
    ],
  }, null, 2));

  // ---- 自己チェック: 出してはいけない言葉が公開物に入っていたら止める ----
  const ngWords = (await readFile(path.resolve('input', 'ng-words.txt'), 'utf8').catch(() => ''))
    .split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  const hits = [];
  async function scan(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { await scan(p); continue; }
      const buf = await readFile(p);
      for (const w of ngWords) if (buf.includes(Buffer.from(w))) hits.push(`${path.relative(OUT, p)} に「${w}」`);
    }
  }
  if (ngWords.length) await scan(OUT);
  if (hits.length) {
    console.error('✗ 出してはいけない言葉が見つかりました。dist を公開しないでください:\n- ' + hits.join('\n- '));
    await rm(OUT, { recursive: true, force: true });
    process.exit(1);
  }
  if (ngWords.length) console.log(`✓ NG語（${ngWords.length}件）は入っていません`);
  console.log(`完了（公開終了 ${CLOSE_DATE}）: ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
