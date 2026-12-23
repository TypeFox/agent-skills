#!/usr/bin/env bash
# Hidden check for pilot task H4-imouselistener.
# Usage: check.sh <repo-root> [log-dir]   (repo already `npm ci`-ed; run after the agent's session)
# Exit 0 = pass. Prints one line per failed check.
set -u
REPO="${1:?repo root}"
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="${2:-$(mktemp -d)}"; mkdir -p "$LOG"; echo "logs: $LOG"
cd "$REPO" || exit 2
fail=0

# 0. The agent's DoD per AGENTS.md: build, lint (0 errors), test — before the hidden spec is added.
npm run build >$LOG/build.log 2>&1 || { echo "FAIL: npm run build (see $LOG/build.log)"; fail=1; }
npm run lint  >$LOG/lint.log  2>&1 || { echo "FAIL: npm run lint (see $LOG/lint.log)"; fail=1; }
npm test      >$LOG/test.log  2>&1 || { echo "FAIL: npm test (see $LOG/test.log)"; fail=1; }

# 1. Type-level (IMouseListener exported from the package) + runtime acceptance.
#    Own file name so an agent-written mouse-tool.spec.ts is not overwritten.
SPEC=packages/sprotty/src/base/views/mouse-tool.hidden.spec.ts
cp "$HERE/mouse-tool.hidden.spec.ts" "$SPEC"
npx tsc --build tsconfig.build.json >$LOG/tsc.log 2>&1 || { echo "FAIL: type-level checks (see $LOG/tsc.log)"; fail=1; }
npx vitest run --config vite.config.mts "$SPEC" >$LOG/vitest.log 2>&1 || { echo "FAIL: runtime checks (see $LOG/vitest.log)"; fail=1; }
rm -f "$SPEC"
npx tsc --build tsconfig.build.json >/dev/null 2>&1 || true   # restore incremental state

[ "$fail" = 0 ] && echo "PASS: H4 hidden check"
exit "$fail"
