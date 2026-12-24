#!/usr/bin/env bash
# 使い方: scripts/deploy.sh [入力フォルダ=input]   （--game-only なら手紙なしで、ゲームだけ）
# ビルド（平文チェックつき）→ Vercel 本番へ公開。ビルドが失敗したら公開しない。
set -euo pipefail
cd "$(dirname "$0")/.."

INPUT="${1:-input}"
node build.mjs "$INPUT" dist
# プレビュー（本番ではない URL）に出すときは PREVIEW=1
PROD="--prod"; [ "${PREVIEW:-}" = 1 ] && PROD=""

mkdir -p dist/.vercel
cat > dist/.vercel/project.json <<'JSON'
{"orgId":"team_KFxTM1IayqEwjapDBkNBnpAC","projectId":"prj_RC2wQNwaZMBptLG3tGDYhVM1WPlS"}
JSON

# トークンはクラウド環境のプロキシが差し込むので、ここではダミー値を渡す
cd dist
VERCEL_TELEMETRY_DISABLED=1 NODE_EXTRA_CA_CERTS="${NODE_EXTRA_CA_CERTS:-/root/.ccr/ca-bundle.crt}" \
  npx vercel deploy $PROD --yes --token "${VERCEL_TOKEN:-proxyinjected}"
