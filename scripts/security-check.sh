#!/bin/bash
# security-check.sh — B1~B6 항상 계층 정적 패턴 스캔 (실험 03)
# grep 은 매칭이 없으면 exit 1 → pipefail 비활성
set -uo pipefail

echo "=== 보안 패턴 스캔 ==="

echo ""
echo "--- B1: any 잔존 (': any' / 'as any') ---"
count=$(grep -rn ": any\b\|as any\b" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  위반 건수: ${count}"
if [ "$count" -gt "0" ]; then
  grep -rn ": any\b\|as any\b" src/ --include="*.ts" 2>/dev/null | head -10
fi

echo ""
echo "--- B2: SQL 문자열 연결 (query/raw + \${) ---"
count=$(grep -rnE "(query|raw)\(.*\\\$\{" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  위반 건수: ${count}"

echo ""
echo "--- B3: 민감 console.log (token|password|secret|authorization) ---"
count=$(grep -rnEi "console\.log.*(token|password|secret|authorization)" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  위반 건수: ${count}"

echo ""
echo "--- B4: process.env 직접 참조 (main.ts 제외) ---"
count=$(grep -rn "process\.env\." src/ --include="*.ts" 2>/dev/null | grep -v "main\.ts" | wc -l | tr -d ' ')
echo "  위반 건수: ${count}"

echo ""
echo "--- B6: synchronize:true ---"
count=$(grep -rn "synchronize:[[:space:]]*true" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  위반 건수: ${count}"

echo ""
echo "--- HTTP 보안 헤더: helmet 등록 ---"
count=$(grep -rn "helmet" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  등록 건수: ${count}"

echo ""
echo "--- CORS: origin '*' 금지 검사 ---"
count=$(grep -rn "origin:.*'\*'" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  위반 건수: ${count}"

echo ""
echo "--- Rate Limit: ThrottlerModule 등록 ---"
count=$(grep -rn "ThrottlerModule" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  등록 건수: ${count}"

echo ""
echo "--- Default-deny Guard: JwtAuthGuard APP_GUARD 등록 ---"
count=$(grep -rn "JwtAuthGuard" src/ --include="*.ts" 2>/dev/null | wc -l | tr -d ' ')
echo "  등록 건수: ${count}"

echo ""
echo "=== 스캔 완료 ==="
