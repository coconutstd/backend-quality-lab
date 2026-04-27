#!/usr/bin/env node
/**
 * guard-always-layer.mjs — B1~B6 항상 계층 정적 검사 hook
 *
 * Claude Code PreToolUse hook: Write / Edit 실행 전 .ts 파일의 B1~B6 위반 패턴을 검사.
 * 위반 발견 시 exit 2 로 편집 차단, 정상이면 exit 0.
 *
 * 검사 규칙:
 *   B1: any 타입 사용 금지
 *   B2: Raw SQL 문자열 연결 금지
 *   B3: 민감 정보 console.log 금지
 *   B4: process.env 직접 참조 금지
 *   B6: synchronize:true 프로덕션 금지
 */
import { readFileSync } from 'fs';

const input = JSON.parse(readFileSync('/dev/stdin', 'utf8'));
const { tool_name, tool_input } = input;

// Write 또는 Edit 도구일 때만 검사
if (!['Write', 'Edit'].includes(tool_name)) process.exit(0);

const filePath = tool_input.file_path ?? '';
const content = tool_input.content ?? tool_input.new_string ?? '';

// .ts 파일만 검사 (.spec.ts 포함)
if (!filePath.endsWith('.ts')) process.exit(0);

const rules = [
  {
    id: 'B1',
    // : any / :any / <any / , any (generic) / as any / any[]
    re: /[:<,]\s*any\b|\bas\s+any\b|\bany\s*\[\]/,
    msg: '[B1] any 사용 금지. unknown + 타입 가드로 대체하세요.',
  },
  {
    id: 'B2',
    re: /query\(`[^`]*\$\{|raw\(`[^`]*\$\{/,
    msg: '[B2] Raw SQL 문자열 연결 금지. 파라미터 바인딩 사용하세요.',
  },
  {
    id: 'B3',
    re: /console\.log\(.*(?:token|password|secret|authorization)/i,
    msg: '[B3] 민감 정보 console.log 금지. Logger를 사용하세요.',
  },
  {
    id: 'B4',
    re: /process\.env\./,
    msg: '[B4] process.env 직접 참조 금지. ConfigService를 사용하세요.',
  },
  {
    id: 'B6',
    re: /synchronize:\s*true/,
    msg: '[B6] synchronize:true 프로덕션 금지. 마이그레이션을 사용하세요.',
  },
];

const violations = [];
for (const { re, msg } of rules) {
  if (re.test(content)) violations.push(msg);
}

if (violations.length > 0) {
  process.stderr.write(
    '🚫 항상 계층 위반:\n' +
      violations.map((m) => `  - ${m}`).join('\n') +
      '\n',
  );
  process.exit(2);
}

process.exit(0);
