#!/bin/bash
# 실험 14: git hooks 설치
# scripts/git-hooks/* 를 .git/hooks/ 로 복사. 한 번만 실행하면 됨.

set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || echo "")"
if [ -z "$ROOT" ]; then
  echo "❌ git repository 가 아님. 먼저 'git init' 실행."
  exit 1
fi

SRC="$ROOT/scripts/git-hooks"
DST="$ROOT/.git/hooks"

if [ ! -d "$SRC" ]; then
  echo "❌ $SRC 디렉토리가 없습니다."
  exit 1
fi

mkdir -p "$DST"

installed=0
for hook in "$SRC"/*; do
  [ -e "$hook" ] || continue
  name="$(basename "$hook")"
  cp "$hook" "$DST/$name"
  chmod +x "$DST/$name"
  echo "✓ $name 설치됨 → $DST/$name"
  installed=$((installed + 1))
done

if [ "$installed" -eq 0 ]; then
  echo "⚠️  설치된 hook 이 없습니다."
  exit 1
fi

echo ""
echo "완료. 우회 시: SKIP_PR_GATE=1 git push"
