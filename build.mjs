// 使い方: node build.mjs [入力フォルダ=input] [出力フォルダ=dist]
//
// 入力フォルダ（Git にもデプロイにも含めない）:
//   config.json  … 差出人・公開終了日・手紙ごとの宛名/パスワード/画像
//   common.md    … 全員へのメッセージ（空行で段落区切り）
//   letters/     … 手紙の写真
//
// 出力: dist/ 以下に静的サイト一式。手紙は 1 通ずつ AES-256-GCM で暗号化し、
// data/<パスワードから導いたID>.bin として置く。宛名もパスワードも平文では出力しない。
import sharp from 'sharp';
import { webcrypto as crypto } from 'node:crypto';
import { readFile, writeFile, mkdir, rm, readdir, cp } from 'node:fs/promises';
import path from 'node:path';

const IN = path.resolve(process.argv[2] ?? 'input');
const OUT = path.resolve(process.argv[3] ?? 'dist');
const SRC = path.resolve('src');

// ブラウザ側 (src/app.js) と必ず同じ値・同じ手順にすること
const ITERATIONS = 310000;
const MAX_EDGE = 2000;

const enc = new TextEncoder();
const hex = (buf) => Buffer.from(buf).toString('hex');

export function normalizePassword(s) {
  // 全角英数→半角、互換文字の統一、空白（全角含む）の除去
  return s.normalize('NFKC').replace(/\s+/gu, '');
}

async function deriveBits(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(normalizePassword(password)), 'PBKDF2', false, ['deriveBits']);
  // 先頭 128bit = 取得用ID、残り 256bit = AES 鍵
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, base, 384);
  return { id: hex(bits.slice(0, 16)), keyBytes: bits.slice(16) };
}

async function processImage(file) {
  const { data, info } = await sharp(file)
    .rotate() // EXIF の向きを反映（以降のメタデータは付けない＝位置情報などは消える）
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { bytes: data, w: info.width, h: info.height };
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function commonToHtml(md) {
  return md.trim().split(/\n\s*\n/).map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('\n          ');
}

function formatCloseDate(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日`;
}

async function main() {
  const config = JSON.parse(await readFile(path.join(IN, 'config.json'), 'utf8'));
  const common = await readFile(path.join(IN, 'common.md'), 'utf8');

  // ---- 入力チェック ----
  const problems = [];
  const seen = new Map();
  for (const l of config.letters) {
    const pw = normalizePassword(l.password ?? '');
    if ([...pw].length < 8) problems.push(`「${l.id}」のパスワードが8文字未満です`);
    if (seen.has(pw)) problems.push(`「${l.id}」と「${seen.get(pw)}」のパスワードが同じです`);
    seen.set(pw, l.id);
    if (!l.images?.length) problems.push(`「${l.id}」に画像がありません`);
  }
  if (problems.length) {
    console.error('入力に問題があります:\n- ' + problems.join('\n- '));
    process.exit(1);
  }

  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(OUT, 'data'), { recursive: true });

  // ビルドごとに新しい salt（前のビルドのファイル名は使い回されない）
  const salt = crypto.getRandomValues(new Uint8Array(16));

  for (const l of config.letters) {
    const images = [];
    for (const name of l.images) images.push(await processImage(path.join(IN, 'letters', name)));

    // 平文の形式: [ヘッダ長 4byte BE][ヘッダ JSON][画像1][画像2]...
    const header = enc.encode(JSON.stringify({ to: l.to, images: images.map(({ bytes, w, h }) => ({ type: 'image/jpeg', size: bytes.length, w, h })) }));
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(header.length);
    const plain = Buffer.concat([lenBuf, header, ...images.map((i) => i.bytes)]);

    const { id, keyBytes } = await deriveBits(l.password, salt);
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    await writeFile(path.join(OUT, 'data', `${id}.bin`), Buffer.concat([iv, Buffer.from(cipher)]));
    console.log(`暗号化: ${l.id}（${images.length}枚, ${(plain.length / 1024).toFixed(0)}KB）`);
  }

  // ---- ページ本体 ----
  let html = await readFile(path.join(SRC, 'index.html'), 'utf8');
  const replacements = {
    '{{COMMON_HTML}}': commonToHtml(common),
    '{{FROM}}': escapeHtml(config.from),
    '{{CLOSE_DATE}}': formatCloseDate(config.closeDate),
    '{{SITE_CONFIG}}': JSON.stringify({ salt: hex(salt), iterations: ITERATIONS, closeDate: config.closeDate }),
  };
  for (const [k, v] of Object.entries(replacements)) html = html.split(k).join(v);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('index.html に置換されていないプレースホルダがあります');
  await writeFile(path.join(OUT, 'index.html'), html);

  for (const f of await readdir(SRC)) {
    if (f !== 'index.html') await cp(path.join(SRC, f), path.join(OUT, f), { recursive: true });
  }
  await writeFile(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  await writeFile(path.join(OUT, 'vercel.json'), JSON.stringify({
    headers: [
      { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/data/(.*)', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ],
  }, null, 2));

  // ---- 自己チェック: 宛名やパスワードの平文が dist に漏れていないか ----
  const secrets = config.letters.flatMap((l) => [l.password, normalizePassword(l.password), l.to.replace(/(さん)?へ$/, '')]).filter((s) => s.length >= 2);
  const leaks = [];
  async function scan(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { await scan(p); continue; }
      const buf = await readFile(p);
      for (const s of secrets) if (buf.includes(Buffer.from(s))) leaks.push(`${path.relative(OUT, p)} に「${s}」`);
    }
  }
  await scan(OUT);
  // 2年生宛ての「2年生の皆さん」などは共通メッセージに出てもおかしくないので警告に留める
  if (leaks.length) console.warn('⚠ 平文が見つかりました（共通メッセージ内の言葉なら問題ありません）:\n- ' + leaks.join('\n- '));
  else console.log('✓ dist に宛名・パスワードの平文はありません');
  console.log(`完了: ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
