#!/bin/bash
# 실험 07: 멀티 쓰기 탐지 스크립트
# 단일 서비스 파일에서 복수의 DB 쓰기 호출(.save/.insert/.update/.delete)이
# 트랜잭션 없이 존재할 가능성을 경고한다.
#
# 한계: 메서드 경계를 파악하지 못하는 파일 단위 휴리스틱.
#       실험 14에서 PR 게이트로 통합 예정.

set -euo pipefail

echo "=== 멀티 쓰기 탐지 (트랜잭션 없는 복수 save/insert/update/delete) ==="

found=0

for file in $(find src -name "*.service.ts" 2>/dev/null); do
  write_count=$(grep -cE "\.(save|insert|update|delete)\(" "$file" 2>/dev/null || true)
  tx_count=$(grep -cE "(startTransaction|QueryRunner|dataSource\.transaction)" "$file" 2>/dev/null || true)

  if [ "${write_count:-0}" -ge 2 ] && [ "${tx_count:-0}" -eq 0 ]; then
    echo "WARNING  $file — DB 쓰기 ${write_count}건, 트랜잭션 패턴 없음. 경계 확인 필요."
    found=1
  elif [ "${write_count:-0}" -ge 2 ]; then
    echo "OK       $file — DB 쓰기 ${write_count}건, 트랜잭션 패턴 확인됨."
  fi
done

echo ""
if [ "$found" -eq 1 ]; then
  echo "탐지 완료: 트랜잭션 없는 멀티 쓰기 패턴이 발견되었습니다. 위 파일을 확인하세요."
  exit 1
else
  echo "탐지 완료: 트랜잭션 없는 멀티 쓰기 패턴이 발견되지 않았습니다."
  exit 0
fi
