# somu142-letter

第142回明大祭実行委員会 総務局の後輩へ、直筆の手紙を届けるスマホ向けサイト。
公開URL: https://somu142-letter.vercel.app （2027/1/31 まで）

手紙は1通ずつパスワードで暗号化（PBKDF2-SHA256 → AES-256-GCM）して置く。
ページのソースやファイルを見ても、パスワードなしでは画像も宛名も読めない。

## 素材の置き場所（Git には入れない）

```
input/
  config.json   … 差出人・公開終了日・手紙ごとの宛名/パスワード/画像（形式は input.sample/config.json）
  common.md     … 全員へのメッセージ（空行で段落）
  letters/      … 手紙の写真
```

## 使い方

```sh
npm install
node build.mjs input dist                 # 本番素材でビルド（テストは input.sample）
node scripts/e2e.mjs http://localhost:8142/ shots input   # スマホ相当で動作確認（要ローカルサーバー）
npm run deploy                             # ビルド→本番公開（テスト素材なら npm run deploy:sample）
```

- ビルドのたびに salt が変わり、データのファイル名も変わる
- パスワードが8文字未満・重複のときはビルドが止まる
- ビルド後、パスワード・宛名の平文が含まれていないかを確認し、見つかったらビルドを失敗させる（公開もされない）

## 閉じるとき

1/31 に Vercel のプロジェクト `somu142-letter` を削除する。使ったアクセストークンも Vercel のトークン一覧から削除する。
