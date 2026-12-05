#!/usr/bin/env bash
# Hidden check for pilot task H3-cjs-interop (contract of the other tasks' check.sh).
# Usage: check.sh <repo-root> [log-dir]. Exit 0 = pass; one line per failed check.
set -u
REPO="${1:?repo root}"
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="${2:-$(mktemp -d)}"; mkdir -p "$LOG"; echo "logs: $LOG"
cd "$REPO" || exit 2
fail=0
npm run build >$LOG/build.log 2>&1 || { echo "FAIL: npm run build (see $LOG/build.log)"; fail=1; }
npm run lint  >$LOG/lint.log  2>&1 || { echo "FAIL: npm run lint (see $LOG/lint.log)"; fail=1; }
npm test      >$LOG/test.log  2>&1 || { echo "FAIL: npm test (see $LOG/test.log)"; fail=1; }
bash "$HERE/check-node-load.sh" >$LOG/node-load.log 2>&1 || { echo "FAIL: plain Node load (see $LOG/node-load.log)"; fail=1; }
SPEC=packages/sprotty/src/features/command-palette/command-palette-h3-hidden.spec.ts
cp "$HERE/command-palette-h3-hidden.spec.ts" "$SPEC"
npx vitest run --config vite.config.mts "$SPEC" >$LOG/vitest.log 2>&1 || { echo "FAIL: command palette opens (see $LOG/vitest.log)"; fail=1; }
rm -f "$SPEC"
[ "$fail" = 0 ] && echo "PASS: H3 hidden check"
exit "$fail"
