#!/bin/bash
# 실험 15: starter 자산을 대상 NestJS 프로젝트로 이식
#
# Usage:
#   bash scripts/transplant.sh <target-dir>           # starter/ 사용
#   bash scripts/transplant.sh <target-dir> <starter> # 명시적 starter 경로
#
# 동작:
#   - .claude/, scripts/, .github/, rules/, eslint.config.mjs 를 대상에 복사
#   - 이미 존재하면 .bak 으로 백업 후 덮어쓰기
#   - package.json 머지는 수동 (STARTER.md 참고)
#
# 우회/안전:
#   - target-dir 없거나 NestJS 형상이 아니면 즉시 exit
#   - --dry-run 으로 복사 없이 행동만 출력

set -euo pipefail

DRY_RUN=0
ARGS=()
for a in "$@"; do
  if [ "$a" = "--dry-run" ]; then DRY_RUN=1; else ARGS+=("$a"); fi
done

TARGET="${ARGS[0]:-}"
STARTER="${ARGS[1]:-$(cd "$(dirname "$0")/../starter" && pwd)}"

if [ -z "$TARGET" ]; then
  echo "❌ 사용법: bash scripts/transplant.sh <target-dir> [<starter>]"
  exit 2
fi

if [ ! -d "$TARGET" ]; then
  echo "❌ 대상 디렉토리 없음: $TARGET"
  exit 2
fi

if [ ! -d "$STARTER" ]; then
  echo "❌ starter 디렉토리 없음: $STARTER"
  exit 2
fi

echo "📦 starter: $STARTER"
echo "🎯 target:  $TARGET"
echo "🧪 dry-run: $DRY_RUN"
echo ""

# NestJS 형상 사전 검증
bash "$(dirname "$0")/transplant-check.sh" "$TARGET"

backup_if_exists() {
  local path="$1"
  if [ -e "$path" ]; then
    if [ "$DRY_RUN" = "1" ]; then
      echo "  [dry] backup: $path → $path.bak"
    else
      mv "$path" "$path.bak"
      echo "  ↪ backup: $path → $path.bak"
    fi
  fi
}

copy_path() {
  local src="$1"
  local dst="$2"
  backup_if_exists "$dst"
  if [ "$DRY_RUN" = "1" ]; then
    echo "  [dry] cp -r $src → $dst"
  else
    cp -r "$src" "$dst"
    echo "  ✓ $dst"
  fi
}

echo "📁 자산 복사:"
for entry in .claude scripts .github rules eslint.config.mjs; do
  if [ -e "$STARTER/$entry" ]; then
    copy_path "$STARTER/$entry" "$TARGET/$entry"
  fi
done

echo ""
echo "✅ 자산 복사 완료."
echo ""
echo "후속 작업 (수동):"
echo "  1) package.json 의 scripts/devDependencies 머지 — STARTER.md 참고"
echo "  2) cd $TARGET && (필요 시) git init -b main"
echo "  3) cd $TARGET && npm install"
echo "  4) cd $TARGET && npm run hooks:install"
echo "  5) cd $TARGET && npm run pr:gate   # 첫 그린 확인"
