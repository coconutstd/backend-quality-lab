#!/bin/bash
# 실험 15: 이식 대상이 NestJS 프로젝트 형상인지 검증
#
# Usage: bash scripts/transplant-check.sh <target-dir>
# Exit 0: 형상 OK / Exit 1: 부족

set -euo pipefail

TARGET="${1:-}"
if [ -z "$TARGET" ] || [ ! -d "$TARGET" ]; then
  echo "❌ 사용법: bash scripts/transplant-check.sh <target-dir>"
  exit 2
fi

echo "🔍 NestJS 형상 검증: $TARGET"

errors=0

require_file() {
  if [ ! -f "$TARGET/$1" ]; then
    echo "  ❌ 누락: $1"
    errors=$((errors + 1))
  else
    echo "  ✓ $1"
  fi
}

require_dir() {
  if [ ! -d "$TARGET/$1" ]; then
    echo "  ❌ 누락 디렉토리: $1"
    errors=$((errors + 1))
  else
    echo "  ✓ $1/"
  fi
}

require_in_package() {
  local key="$1"
  if ! grep -q "\"$key\"" "$TARGET/package.json"; then
    echo "  ⚠ package.json 에 '$key' 의존성 없음 — 이식 후 설치 필요"
  else
    echo "  ✓ package.json 의존성: $key"
  fi
}

require_file "package.json"
require_file "tsconfig.json"
require_dir "src"

# Nest 의존성 (있으면 좋음 — 없어도 starter 는 동작)
if [ -f "$TARGET/package.json" ]; then
  require_in_package "@nestjs/core"
  require_in_package "@nestjs/common"
fi

if [ "$errors" -gt 0 ]; then
  echo ""
  echo "❌ 검증 실패: $errors 건. starter 이식 전에 NestJS 앱 스캐폴드 (e.g. 'nest new') 필요."
  exit 1
fi

echo ""
echo "✅ NestJS 형상 OK — 이식 진행 가능."
