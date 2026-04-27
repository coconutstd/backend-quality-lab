#!/usr/bin/env node
// 실험 11: 변경분 분석 → risk:* 라벨 추천
//
// Usage:
//   node scripts/suggest-risk-label.mjs                     # git diff (HEAD) 기반
//   node scripts/suggest-risk-label.mjs --base=main         # 지정 base 와 비교
//   node scripts/suggest-risk-label.mjs --files=a.ts,b.ts   # 명시적 파일 목록
//   node scripts/suggest-risk-label.mjs --json              # JSON 출력
//
// 출력: 추천 라벨(공백 구분) 또는 JSON. 라벨이 비어있으면 risk:tx 가 fallback.

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

const WRITE_VERBS = ['save', 'insert', 'update', 'delete', 'softDelete', 'softRemove', 'remove'];
const WRITE_RE = new RegExp(`\\.(${WRITE_VERBS.join('|')})\\s*\\(`);
const WRITE_RE_GLOBAL = new RegExp(`\\.(${WRITE_VERBS.join('|')})\\s*\\(`, 'g');
const NON_GET_DECORATOR_RE = /@(Post|Put|Patch|Delete)\(/;
const TX_RE = /QueryRunner|DataSource\.transaction|dataSource\.transaction|@Transaction/;
const SWAGGER_RE = /@Api(Response|Operation|OkResponse|CreatedResponse|Body|Query|Param)/;

const args = parseArgs(process.argv.slice(2));

const changed = collectChangedFiles(args);
const labels = analyze(changed);
const final = labels.size === 0 ? new Set(['risk:tx']) : labels;
const fallback = labels.size === 0;

if (args.json) {
  console.log(
    JSON.stringify(
      {
        labels: [...final].sort(),
        fallback,
        files: changed.map((c) => c.path),
      },
      null,
      2,
    ),
  );
} else {
  console.log([...final].sort().join(' '));
  if (fallback) {
    console.error('[suggest-risk-label] 변경 시그널 없음 → risk:tx 로 보수적 fallback');
  }
}

// ---

function parseArgs(argv) {
  const out = { base: null, files: null, json: false };
  for (const a of argv) {
    if (a === '--json') out.json = true;
    else if (a.startsWith('--base=')) out.base = a.slice('--base='.length);
    else if (a.startsWith('--files=')) out.files = a.slice('--files='.length).split(',').filter(Boolean);
  }
  return out;
}

function collectChangedFiles(args) {
  let paths = [];
  if (args.files) {
    paths = args.files;
  } else {
    try {
      // git diff --name-only HEAD 는 staged + unstaged 변경을 모두 포함하므로 별도 호출 불필요.
      const baseRef = args.base ? `${args.base}...HEAD` : 'HEAD';
      const out = gitOut(`git diff --name-only ${baseRef}`);
      if (out) paths.push(...out.split('\n'));
      const untracked = gitOut('git ls-files --others --exclude-standard');
      if (untracked) paths.push(...untracked.split('\n'));
    } catch {
      console.error('[suggest-risk-label] git 사용 불가 — --files 로 명시적 파일 목록을 전달하세요.');
      process.exit(2);
    }
  }
  paths = [...new Set(paths)].filter(Boolean);
  return paths.map((p) => ({
    path: p,
    content: safeRead(resolve(ROOT, p)),
  }));
}

function gitOut(cmd) {
  return execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
}

function safeRead(p) {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return '';
  }
}

function analyze(files) {
  const labels = new Set();

  for (const { path, content } of files) {
    if (path.startsWith('migrations/')) labels.add('risk:migration');
    if (path.includes('.entity.ts')) labels.add('risk:migration');

    if (NON_GET_DECORATOR_RE.test(content) || WRITE_RE.test(content)) {
      labels.add('risk:write-single');
    }

    if (TX_RE.test(content)) labels.add('risk:tx');
    if (multiWriteInOneMethod(content)) labels.add('risk:tx');

    if (path.endsWith('.controller.ts') && SWAGGER_RE.test(content)) labels.add('risk:contract');
    if (path.includes('/dto/') && path.endsWith('.dto.ts')) labels.add('risk:contract');
    if (path.includes('pacts/') || path.includes('test/pact/')) labels.add('risk:contract');
    if (path === 'openapi.json' || path.endsWith('/openapi.json')) labels.add('risk:contract');
  }

  if (labels.size === 0 && files.length > 0 && files.every(isReadOnlyHandlerFile)) {
    labels.add('risk:read');
  }

  return labels;
}

function isReadOnlyHandlerFile({ path, content }) {
  const isHandler =
    path.endsWith('.controller.ts') || path.endsWith('.service.ts') || path.endsWith('.module.ts');
  if (!isHandler) return true;
  return !NON_GET_DECORATOR_RE.test(content) && !WRITE_RE.test(content);
}

// 주의: 휴리스틱 — 화살표 메서드, 데코레이터 다음 줄, 멀티라인 시그니처는 false-negative 가능.
// 정확도가 필요해지면 @typescript-eslint/parser 또는 ts-morph 로 교체.
function multiWriteInOneMethod(src) {
  if (!src) return false;
  const methods = src.split(/^\s*(?:async\s+)?\w+\s*\([^)]*\)\s*[:{]/m);
  return methods.some((chunk) => {
    const matches = chunk.match(WRITE_RE_GLOBAL);
    return matches && matches.length >= 2 && !/QueryRunner|transaction\(/.test(chunk);
  });
}
