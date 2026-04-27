#!/usr/bin/env node
// 실험 11: 라벨 → 게이트 매핑 실행 러너
//
// Usage:
//   node scripts/run-risk-gate.mjs --label=risk:tx
//   node scripts/run-risk-gate.mjs --label=risk:read,risk:contract
//   node scripts/run-risk-gate.mjs --auto                          # suggest 결과 사용
//   node scripts/run-risk-gate.mjs --label=risk:tx --dry-run       # 실행 명령만 표시
//
// 매핑은 rules/11-risk-based-gate.md 와 동기화. 변경 시 양쪽 같이 갱신.

import { execSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

const GATE_BY_LABEL = {
  'risk:read': ['lint', 'typecheck', 'security:check'],
  'risk:write-single': ['lint', 'typecheck', 'security:check', 'test', 'test:e2e'],
  'risk:tx': [
    'lint',
    'typecheck',
    'security:check',
    'test',
    'test:e2e',
    'detect:multi-write',
    'test:property',
  ],
  'risk:migration': [
    'lint',
    'typecheck',
    'security:check',
    'test',
    'test:e2e',
    'detect:multi-write',
    'test:property',
    'migration:dry',
  ],
  'risk:contract': [
    'lint',
    'typecheck',
    'security:check',
    'test',
    'test:e2e',
    'openapi:check',
    'test:pact:consumer',
  ],
};

const KNOWN_LABELS = new Set(Object.keys(GATE_BY_LABEL));
const args = parseArgs(process.argv.slice(2));

const labels = resolveLabels(args);
if (labels.length === 0) {
  console.error('[run-risk-gate] 라벨을 찾지 못했습니다. --label 또는 --auto 를 사용하세요.');
  process.exit(2);
}

const gates = unionGates(labels);
console.log(`[run-risk-gate] 라벨: ${labels.join(', ')}`);
console.log(`[run-risk-gate] 실행할 게이트: ${gates.join(' → ')}`);

if (args.dryRun) {
  console.log('[run-risk-gate] --dry-run: 실제 실행 안함.');
  process.exit(0);
}

let failed = null;
const start = Date.now();
for (const gate of gates) {
  const t0 = Date.now();
  console.log(`\n[run-risk-gate] ▶ ${gate}`);
  const r = spawnSync('npm', ['run', '--silent', gate], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  const dt = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.status !== 0) {
    console.error(`[run-risk-gate] ✗ ${gate} 실패 (${dt}s, exit ${r.status})`);
    failed = gate;
    break;
  }
  console.log(`[run-risk-gate] ✓ ${gate} (${dt}s)`);
}

const total = ((Date.now() - start) / 1000).toFixed(1);
if (failed) {
  console.error(`\n[run-risk-gate] 게이트 실패: ${failed} (총 ${total}s)`);
  process.exit(1);
}
console.log(`\n[run-risk-gate] 모든 게이트 통과 (총 ${total}s)`);

// ---

function parseArgs(argv) {
  const out = { labels: [], auto: false, dryRun: false };
  for (const a of argv) {
    if (a === '--auto') out.auto = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--label=')) {
      out.labels.push(...a.slice('--label='.length).split(',').filter(Boolean));
    }
  }
  return out;
}

function resolveLabels(args) {
  const collected = new Set();
  for (const l of args.labels) {
    if (!KNOWN_LABELS.has(l)) {
      console.error(`[run-risk-gate] 알 수 없는 라벨: ${l} (허용: ${[...KNOWN_LABELS].join(', ')})`);
      process.exit(2);
    }
    collected.add(l);
  }
  if (args.auto) {
    try {
      const out = execSync('node scripts/suggest-risk-label.mjs --json', {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).toString();
      const parsed = JSON.parse(out);
      for (const l of parsed.labels) collected.add(l);
      if (parsed.fallback) {
        console.warn('[run-risk-gate] 자동 제안이 비어 있어 risk:tx 로 fallback 됨.');
      }
    } catch (e) {
      console.error('[run-risk-gate] 자동 제안 실패:', e.message);
      process.exit(2);
    }
  }
  return [...collected];
}

function unionGates(labels) {
  const seen = new Set();
  const ordered = [];
  for (const l of labels) {
    for (const g of GATE_BY_LABEL[l]) {
      if (!seen.has(g)) {
        seen.add(g);
        ordered.push(g);
      }
    }
  }
  return ordered;
}
