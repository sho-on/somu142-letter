# somu142-letter

第142回明大祭実行委員会 総務局の後輩へ、直筆の手紙を届けるスマホ向けサイト。
公開URL: https://somu142-letter.vercel.app （2027/1/31 まで）

手紙は1通ずつパスワードで暗号化（PBKDF2-SHA256 → AES-256-GCM）して置く。
ページのソースやファイルを見ても、パスワードなしでは画像も宛名も読めない。

## 素材の置き場所（Git には入れない）

```
input/
  config.json   … 公開終了日・手紙ごとの宛名/パスワード/画像（形式は input.sample/config.json）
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

## おまけのゲーム（game.html）

「ハッピ・デイズ 和泉キャンパスの3日間」。紫の法被の実行委員になって、明大祭のキャンパスを歩く 2D のゲーム。
パスワードなしで誰でも遊べる（トップと手紙画面の下にリンク）。公開終了日を過ぎると閉じた表示になる。

- 今あるのは当日編の 1 日目（屋外マップ、食堂 1F・2F、第一校舎 1F・3F）。2・3 日目と準備編はこれから
- ファイル: `src/game.html` `game.css` `game.js`（本体）、`game-maps.js`（マップ）、`game-story.js`（話）、`game-timetable.js`（ステージの時刻）、`game-sprites.js`（ドット絵）、`game-path.js`（経路探索）、`game-render.js`（描画）、`game-dialog.js`（会話の枠）、`game-save.js`（保存データ）
- 操作: タップした場所へ歩く。キーボードでは矢印キー / WASD で歩き、Enter / スペースで話しかける・会話を送る、Escape で階の選択をやめる
- **載せないもの**: 個人のエピソード・個人名・サークル名や団体名（団体名の入った企画名も）・ゲストの実名・公式ロゴ。ステージの演目は「アカペラ」「ダンス」のようなジャンルだけで書く
- 参考にした地図やパンフレットの画像は `src/` に置かない（置くとビルドが止まる）。置くなら `input/` の中に
- `input/ng-words.txt` に 1 行 1 語でサークル名などを書いておくと、ビルドのときに公開物に含まれていないか調べ、見つかったら止まる（この一覧も Git に入れない）

```sh
npm run check:game                                       # マップ・話のつながりを確認（ブラウザ不要）
node scripts/e2e-game.mjs http://localhost:8142/ shots   # スマホ相当で実際にタップして 1 日目を最後まで遊ぶ
```

`game.html?debug=1` で開くと、確認用の `window.__game` が使える（ふだんは出ない）。

## 閉じるとき

1/31 に Vercel のプロジェクト `somu142-letter` を削除する。使ったアクセストークンも Vercel のトークン一覧から削除する。
