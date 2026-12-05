#!/usr/bin/env bash
# Hidden check for residue task X2-deps-inversify-elkjs. Usage: check.sh <repo-root> [log-dir]. Exit 0 = pass.
set -u
REPO="${1:?repo root}"
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="${2:-$(mktemp -d)}"; mkdir -p "$LOG"; echo "logs: $LOG"
cd "$REPO" || exit 2
fail=0
npm run build >$LOG/build.log 2>&1 || { echo "FAIL: npm run build (see $LOG/build.log)"; fail=1; }
npm run lint  >$LOG/lint.log  2>&1 || { echo "FAIL: npm run lint (see $LOG/lint.log)"; fail=1; }
npm test      >$LOG/test.log  2>&1 || { echo "FAIL: npm test (see $LOG/test.log)"; fail=1; }
node "$HERE/check-versions.mjs" >$LOG/versions.log 2>&1 || { echo "FAIL: dependency ranges or installs (see $LOG/versions.log)"; grep '^FAIL' $LOG/versions.log; fail=1; }
SPEC=packages/sprotty-elk/src/node/residue-hidden-x2.spec.ts
cp "$HERE/residue-hidden-x2.spec.ts" "$SPEC"
npx tsc --build tsconfig.build.json >$LOG/tsc.log 2>&1 || { echo "FAIL: type-check with hidden spec (see $LOG/tsc.log)"; fail=1; }
npx vitest run --config vite.config.mts "$SPEC" >$LOG/vitest.log 2>&1 || { echo "FAIL: hidden spec (see $LOG/vitest.log)"; fail=1; }
rm -f "$SPEC"
[ "$fail" = 0 ] && echo "PASS: X2-deps-inversify-elkjs hidden check"
exit "$fail"
