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

// 日本語を文節（自立語＋後ろに続くひらがな・記号）に区切り、文節の間にだけ <wbr> を入れる。
// CSS の word-break: keep-all と組み合わせ、「メッセ／ージ」のような単語途中の改行を防ぐ。
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const STARTS_PHRASE = /^[\p{Script=Han}\p{Script=Katakana}ーA-Za-z0-9０-９Ａ-Ｚａ-ｚ「『（(【〈《]/u;
const NO_BREAK_BEFORE = /^[、。，．・：；？！ー」』）)】〉》…]/u;

const ENDS_WITH_OPEN = /[「『（(【〈《]$/u;
const ENDS_WITH_PUNCT = /[、。，．！？!?]$/u;
const COMPOUND = /[\p{Script=Han}\p{Script=Katakana}ー]$/u; // 「総務」+「局」、「テスト」+「用」は1語として扱う

function startsNewPhrase(prev, segment) {
  if (prev === undefined) return true;
  if (NO_BREAK_BEFORE.test(segment) || ENDS_WITH_OPEN.test(prev)) return false;
  if (ENDS_WITH_PUNCT.test(prev)) return true; // 読点・句点の後は区切ってよい
  if (COMPOUND.test(prev) && /^\p{Script=Han}/u.test(segment)) return false;
  if (/[\p{Script=Katakana}ー]$/u.test(prev) && /^\p{Script=Katakana}/u.test(segment)) return false; // 「スマ」+「ホ」
  return STARTS_PHRASE.test(segment);
}

function toPhrases(text) {
  const phrases = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = phrases.length - 1;
    if (startsNewPhrase(phrases[last], segment)) phrases.push(segment);
    else phrases[last] += segment;
  }
  return phrases;
}

function phraseHtml(text) {
  return toPhrases(text).map(escapeHtml).join('<wbr>');
}

function commonToHtml(md) {
  return md.trim().split(/\n\s*\n/)
    .map((p) => `<p>${p.trim().split('\n').map(phraseHtml).join('<br>')}</p>`)
    .join('\n          ');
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

  // ---- 自己チェック: 秘密の平文が漏れていたらビルドを失敗させる ----
  // パスワードはどのファイルにも出てはいけない。
  // 宛名は共通メッセージに名前が出ることがあり得るので、暗号化データ（data/）の中だけを調べる。
  const passwords = config.letters.flatMap((l) => [l.password, normalizePassword(l.password)]);
  const names = config.letters.map((l) => l.to.replace(/(さん)?へ$/, '')).filter((s) => [...s].length >= 2);
  const leaks = [];
  async function scan(dir, secrets) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { await scan(p, secrets); continue; }
      const buf = await readFile(p);
      for (const s of secrets) if (buf.includes(Buffer.from(s))) leaks.push(`${path.relative(OUT, p)} に「${s}」`);
    }
  }
  await scan(OUT, passwords);
  await scan(path.join(OUT, 'data'), names);
  if (leaks.length) {
    console.error('✗ 平文の秘密が見つかりました。dist を公開しないでください:\n- ' + leaks.join('\n- '));
    await rm(OUT, { recursive: true, force: true });
    process.exit(1);
  }
  console.log('✓ パスワード・宛名の平文はありません');
  console.log(`完了: ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
