#!/usr/bin/env node
// 실험 13 (백엔드 이식) — Stop hook 으로 simplify 스킬 + risk:gate 자동 트리거.
// 원본: ../../ai-quality-lab/.claude/hooks/auto-simplify.mjs (프론트 실험 19)
//
// 차이 요약:
//   1. 코드 확장자: 백엔드는 .ts/.mjs/.cjs/.js (JSX/CSS 제외)
//   2. 안내 메시지: simplify 스킬 + `npm run risk:gate -- --auto` 로 연결 (실험 11)
//   3. 비-git 환경에서 graceful passthrough (백엔드 랩이 git 미설정 가능)
//
// 게이트(`risk:gate`) 에는 직접 넣지 않는다 — Stop hook 은 Claude 턴 루프 내부에서만 작동,
// CI/직접 머지 시점에는 영향 없음.

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';

const CACHE_DIR = '.claude/cache';
const MARKER_PREFIX = 'reviewed-';
const PRUNE_SENTINEL = '.last-prune';
const MARKER_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const PRUNE_INTERVAL_MS = 1000 * 60 * 60 * 24;
const MAX_HASH_BYTES = 256 * 1024;

const CODE_EXT = /\.(ts|mjs|cjs|js)$/;
const IGNORE_DIR = /^(node_modules|dist|coverage|pacts|\.claude\/cache)\//;

function sh(cmd) {
  try {
    return execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return '';
  }
}

function passthrough() {
  process.exit(0);
}

function block(reason) {
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  process.exit(0);
}

function readPayload() {
  try {
    const raw = readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function ensureCacheDir() {
  if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
}

function pruneStaleMarkers() {
  if (!existsSync(CACHE_DIR)) return;
  const sentinel = join(CACHE_DIR, PRUNE_SENTINEL);
  const now = Date.now();
  try {
    if (existsSync(sentinel) && now - statSync(sentinel).mtimeMs < PRUNE_INTERVAL_MS) return;
  } catch {
    /* ignore */
  }
  for (const name of readdirSync(CACHE_DIR)) {
    if (!name.startsWith(MARKER_PREFIX)) continue;
    const path = join(CACHE_DIR, name);
    try {
      if (now - statSync(path).mtimeMs > MARKER_TTL_MS) unlinkSync(path);
    } catch {
      /* ignore */
    }
  }
  try {
    writeFileSync(sentinel, String(now));
  } catch {
    /* ignore */
  }
}

function collectChangedFiles() {
  const tracked = sh('git diff --name-only HEAD').split('\n').filter(Boolean);
  const untracked = sh('git ls-files --others --exclude-standard')
    .split('\n')
    .filter(Boolean);
  const all = [...new Set([...tracked, ...untracked])];
  return all.filter((f) => CODE_EXT.test(f) && !IGNORE_DIR.test(f));
}

function computeFingerprint(files) {
  const hasher = createHash('sha1');
  for (const f of files.sort()) {
    hasher.update(f);
    hasher.update('\0');
    try {
      const st = statSync(f);
      hasher.update(`${st.size}:${st.mtimeMs}`);
      if (st.size <= MAX_HASH_BYTES) {
        hasher.update('\0');
        hasher.update(readFileSync(f));
      }
    } catch {
      hasher.update('<missing>');
    }
    hasher.update('\0');
  }
  return hasher.digest('hex').slice(0, 16);
}

function main() {
  const payload = readPayload();

  // 재진입 방지
  if (payload.stop_hook_active) passthrough();

  // 서브에이전트 종료 시점에는 트리거 안 함
  if (payload.hook_event_name === 'SubagentStop') passthrough();

  // opt-out
  if (process.env.LAB_SKIP_REVIEW === '1') passthrough();

  // git 미설정 시 graceful passthrough (백엔드 랩 부트스트랩 단계)
  if (!sh('git rev-parse --is-inside-work-tree').includes('true')) passthrough();

  const changed = collectChangedFiles();
  if (changed.length === 0) passthrough();

  ensureCacheDir();
  pruneStaleMarkers();

  const fp = computeFingerprint(changed);
  const markerPath = join(CACHE_DIR, `${MARKER_PREFIX}${fp}`);
  if (existsSync(markerPath)) passthrough();

  writeFileSync(markerPath, `${new Date().toISOString()}\n${changed.join('\n')}\n`);

  const fileList = changed.slice(0, 20).map((f) => `  - ${f}`).join('\n');
  const overflow = changed.length > 20 ? `\n  … +${changed.length - 20} more` : '';

  const reason = [
    '🔁 auto-review hook — 이번 턴에서 백엔드 코드가 변경되었습니다.',
    '',
    '다음을 수행하세요:',
    '  1) `simplify` 스킬을 호출 (Skill tool, skill="simplify")',
    '  2) 스킬이 reuse / quality / efficiency 관점으로 변경분을 리뷰하고 필요 시 수정',
    '  3) 수정 후 `npm run risk:gate -- --auto` 로 회귀 확인 (실험 11)',
    '',
    `대상 파일 (${changed.length}개):`,
    fileList + overflow,
    '',
    `지문: ${fp}`,
    '스킵이 필요하면 환경변수 LAB_SKIP_REVIEW=1 로 Claude Code 를 재시작하세요.',
  ].join('\n');

  block(reason);
}

main();
