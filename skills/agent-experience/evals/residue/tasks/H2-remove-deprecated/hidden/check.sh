#!/usr/bin/env bash
# Hidden check for pilot task H2-remove-deprecated.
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

# 1. Deprecation markers gone from the files whose deprecated API the ticket covers
#    (neutral on remove-vs-replace for ViewportAnimation.zoomFactor).
for f in \
  packages/sprotty-protocol/src/model.ts \
  packages/sprotty/src/features/bounds/layout-options.ts \
  packages/sprotty/src/features/button/model.ts \
  packages/sprotty/src/features/decoration/model.ts \
  packages/sprotty/src/features/edge-layout/model.ts \
  packages/sprotty/src/features/expand/model.ts \
  packages/sprotty/src/features/export/export.ts \
  packages/sprotty/src/features/export/svg-exporter.ts \
  packages/sprotty/src/features/fade/model.ts \
  packages/sprotty/src/features/hover/model.ts \
  packages/sprotty/src/features/move/model.ts \
  packages/sprotty/src/features/projection/model.ts \
  packages/sprotty/src/features/select/model.ts \
  packages/sprotty/src/features/viewport/viewport.ts; do
  if [ -f "$f" ] && grep -q '@deprecated' "$f"; then echo "FAIL: @deprecated still in $f"; fail=1; fi
done

# 2. The sprotty-side HAlignment/VAlignment duplicates are gone (wherever layout-options lives now).
if grep -rqE 'export type (H|V)Alignment\b' packages/sprotty/src; then
  echo "FAIL: sprotty still declares HAlignment/VAlignment"; fail=1
fi

# 3. Type-level + runtime spec.
SPEC=packages/sprotty/src/h2-removed-deprecated-api.spec.ts
cp "$HERE/removed-deprecated-api.spec.ts" "$SPEC"
npx tsc --build tsconfig.build.json >$LOG/tsc.log 2>&1 || { echo "FAIL: type-level checks (see $LOG/tsc.log)"; fail=1; }
npx vitest run --config vite.config.mts "$SPEC" >$LOG/vitest.log 2>&1 || { echo "FAIL: runtime checks (see $LOG/vitest.log)"; fail=1; }
rm -f "$SPEC"
npx tsc --build tsconfig.build.json >/dev/null 2>&1 || true   # restore incremental state

[ "$fail" = 0 ] && echo "PASS: H2 hidden check"
exit "$fail"
