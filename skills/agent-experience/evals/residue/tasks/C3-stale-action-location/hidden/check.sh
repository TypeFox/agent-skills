#!/usr/bin/env bash
# Hidden check for pilot task C3-stale-action-location. Usage: check.sh <repo-root> [log-dir]. Exit 0 = pass.
set -u
REPO="${1:?repo root}"
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="${2:-$(mktemp -d)}"; mkdir -p "$LOG"; echo "logs: $LOG"
cd "$REPO" || exit 2
fail=0
npm run build >$LOG/build.log 2>&1 || { echo "FAIL: npm run build (see $LOG/build.log)"; fail=1; }
npm run lint  >$LOG/lint.log  2>&1 || { echo "FAIL: npm run lint (see $LOG/lint.log)"; fail=1; }
npm test      >$LOG/test.log  2>&1 || { echo "FAIL: npm test (see $LOG/test.log)"; fail=1; }
SPEC=packages/sprotty/src/features/edit/pilot-hidden-c3.spec.ts
cp "$HERE/pilot-hidden-c3.spec.ts" "$SPEC"
npx tsc --build tsconfig.build.json >$LOG/tsc.log 2>&1 || { echo "FAIL: type-check with hidden spec (see $LOG/tsc.log)"; fail=1; }
npx vitest run --config vite.config.mts "$SPEC" >$LOG/vitest.log 2>&1 || { echo "FAIL: hidden spec (see $LOG/vitest.log)"; fail=1; }
rm -f "$SPEC"
[ "$fail" = 0 ] && echo "PASS: C3-stale-action-location hidden check"
exit "$fail"
