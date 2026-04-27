#!/bin/bash
# 실험 05: OpenAPI drift 검출 스크립트
# openapi.json을 재생성한 뒤 git 추적 버전과 비교.
# 차이가 있으면 exit 1 → CI에서 게이트 역할.
set -e

echo "=== OpenAPI drift 검출 ==="

# 현재 스펙 재생성
npx ts-node -r tsconfig-paths/register scripts/generate-openapi.ts

# git에 추적 중인 openapi.json과 비교
if git diff --exit-code openapi.json > /dev/null 2>&1; then
  echo "OpenAPI 스펙 변경 없음"
else
  echo "OpenAPI 스펙이 변경됐습니다. 아래 diff를 확인하세요:"
  git diff openapi.json
  echo ""
  echo "→ 'npm run openapi:generate' 후 openapi.json을 커밋하세요."
  exit 1
fi
