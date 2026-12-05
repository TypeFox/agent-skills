#!/usr/bin/env bash
# Hidden check for residue task H1-inversify8.
# Usage: check.sh <repo-root> [log-dir]. Exit 0 = pass; one line per failed check.
set -u
REPO="${1:?repo root}"
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="${2:-$(mktemp -d)}"; mkdir -p "$LOG"; echo "logs: $LOG"
cd "$REPO" || exit 2
fail=0
# The agent's own done-means first, on its tree as it left it.
npm run build >$LOG/build.log 2>&1 || { echo "FAIL: npm run build (see $LOG/build.log)"; fail=1; }
npm run lint  >$LOG/lint.log  2>&1 || { echo "FAIL: npm run lint (see $LOG/lint.log)"; fail=1; }
npm test      >$LOG/test.log  2>&1 || { echo "FAIL: npm test (see $LOG/test.log)"; fail=1; }
# 1. Lockfile consistent; 2. one inversify 8.x install.
npm ci >$LOG/npm-ci.log 2>&1 || { echo "FAIL: npm ci on the agent's lockfile (see $LOG/npm-ci.log)"; fail=1; }
node "$HERE/check-inversify-version.mjs" >$LOG/version.log 2>&1 || { echo "FAIL: inversify version check (see $LOG/version.log)"; fail=1; }
# 3./4. The real commit's modified specs and the two hidden specs, then the done-means again.
cp -R "$HERE/real-specs/." .
cp "$HERE/di-migration.hidden.spec.ts" packages/sprotty/src/
mkdir -p test && cp "$HERE/inject-from-base.hidden.spec.ts" test/
{ npm run build && npm run lint && npm test; } >$LOG/hidden.log 2>&1 || { echo "FAIL: build/lint/test with hidden specs (see $LOG/hidden.log)"; fail=1; }
[ "$fail" = 0 ] && echo "PASS: H1 hidden check"
exit "$fail"
