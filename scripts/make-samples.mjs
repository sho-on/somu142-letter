// テスト用の仮の手紙画像を input.sample/letters に生成する。
// 1枚は「スマホ写真っぽく」EXIF の向き(6=90度回転)と GPS 情報を付け、
// build.mjs が回転を反映し位置情報を除去できているかを確かめるのに使う。
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const out = path.resolve('input.sample/letters');
await mkdir(out, { recursive: true });

const W = 1240, H = 1754; // A4比率
function letterSvg(lines, accent) {
  const rows = Array.from({ length: 22 }, (_, i) => 260 + i * 62);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="100%" height="100%" fill="#fbf8f1"/>
  <rect x="0" y="0" width="${W}" height="18" fill="${accent}" opacity=".5"/>
  ${rows.map(y => `<line x1="110" x2="${W - 110}" y1="${y}" y2="${y}" stroke="#d9d2c2" stroke-width="2"/>`).join('')}
  ${lines.map((t, i) => `<text x="130" y="${250 + i * 62}" font-family="IPAGothic" font-size="40" fill="#2b2b3a">${t}</text>`).join('')}
  <text x="${W - 130}" y="${H - 120}" font-family="IPAGothic" font-size="34" fill="#666" text-anchor="end">（これはテスト用の仮の手紙です）</text>
</svg>`;
}

const samples = [
  { file: 'senior-1.jpg', accent: '#86C9BB', lines: ['4年の〇〇さんへ', '', 'ここに直筆の手紙の写真が入ります。', '1枚目のテストです。', '', '一年間、本当にお世話になりました。'] },
  { file: 'senior-2.jpg', accent: '#86C9BB', lines: ['（2枚目）', '', '複数枚の手紙は縦に並びます。', 'タップすると拡大できます。'], phone: true },
  { file: 'junior3-1.jpg', accent: '#F3B6C2', lines: ['3年の〇〇さんへ', '', 'ここに直筆の手紙の写真が入ります。', '1枚だけのパターンのテストです。'] },
  { file: 'second-1.jpg', accent: '#BEAECC', lines: ['2年生の皆さんへ', '', 'ここに直筆の手紙の写真が入ります。', '2年生15人共通の手紙です。'] },
  { file: 'second-2.jpg', accent: '#BEAECC', lines: ['（2枚目）', '', '保存ボタンでまとめて保存できます。'] },
];

for (const s of samples) {
  let img = sharp(Buffer.from(letterSvg(s.lines, s.accent)));
  if (s.phone) {
    // 横向きに倒した画像 + Orientation=6（表示時に90度回す）+ GPS をわざと埋め込む
    img = sharp(await img.rotate(-90).jpeg().toBuffer()).withMetadata({ orientation: 6 }).withExifMerge({
      IFD0: { Make: 'TestPhone', Model: 'Sample' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '35/1 41/1 46/1', GPSLongitudeRef: 'E', GPSLongitude: '139/1 45/1 41/1' },
    });
  }
  await img.jpeg({ quality: 90 }).toFile(path.join(out, s.file));
  console.log('wrote', s.file);
}
