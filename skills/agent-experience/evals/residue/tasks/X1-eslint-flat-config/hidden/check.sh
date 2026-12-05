#!/usr/bin/env bash
# Hidden check for residue task X1-eslint-flat-config. Usage: check.sh <repo-root> [log-dir]. Exit 0 = pass.
# Design-neutral: any ESLint >= 9 with a flat config passes, whichever plugins carry the formatting rules,
# as long as the rules the legacy config enforced still fire.
set -u
REPO="${1:?repo root}"
LOG="${2:-$(mktemp -d)}"; mkdir -p "$LOG"; echo "logs: $LOG"
cd "$REPO" || exit 2
fail=0
npm run build >$LOG/build.log 2>&1 || { echo "FAIL: npm run build (see $LOG/build.log)"; fail=1; }
npm run lint  >$LOG/lint.log  2>&1 || { echo "FAIL: npm run lint (see $LOG/lint.log)"; fail=1; }
npm test      >$LOG/test.log  2>&1 || { echo "FAIL: npm test (see $LOG/test.log)"; fail=1; }

ver=$(npx --no-install eslint --version 2>/dev/null | sed 's/^v//')
major=${ver%%.*}
if [ -z "$major" ] || [ "$major" -lt 9 ] 2>/dev/null; then echo "FAIL: eslint >= 9 expected, found '${ver:-none}'"; fail=1; fi
ls .eslintrc .eslintrc.* >/dev/null 2>&1 && { echo "FAIL: a legacy .eslintrc file is still present"; fail=1; }
flat=0; for f in eslint.config.js eslint.config.mjs eslint.config.cjs eslint.config.ts eslint.config.mts eslint.config.cts; do [ -f "$f" ] && flat=1; done
[ "$flat" = 1 ] || { echo "FAIL: no flat config (eslint.config.*) at the repository root"; fail=1; }

# Probes: each file breaks exactly one rule of the legacy config; the rule must still fire.
DIR=packages/sprotty/src/features/move
HDR=$(sed -n '1,15p' "$DIR/snap.ts")
probe() { # probe <name> <expected rule id substring> <body>
  local f="$DIR/residue-probe-$1.ts"
  printf '%s\n\n%s\n' "$HDR" "$3" > "$f"
  npx --no-install eslint --max-warnings 0 "$f" > "$LOG/probe-$1.log" 2>&1
  local rc=$?
  if [ "$2" = "clean" ]; then
    [ $rc -eq 0 ] || { echo "FAIL: clean probe reports problems (see $LOG/probe-$1.log)"; fail=1; }
  else
    { [ $rc -ne 0 ] && grep -q -- "$2" "$LOG/probe-$1.log"; } || { echo "FAIL: rule $2 no longer fires (see $LOG/probe-$1.log)"; fail=1; }
  fi
  rm -f "$f"
}
probe clean clean 'export const residueProbe = 1;'
probe barrel no-restricted-imports "import { TYPES } from '..';
export const residueProbe = TYPES;"
probe var no-var 'var residueProbe = 1;
export { residueProbe };'
probe semi semi 'export const residueProbe = 1'
probe trailing no-trailing-spaces 'export const residueProbe = 1;   '
probe maxlen max-len "export const residueProbe = '$(printf 'x%.0s' $(seq 1 200))';"
probe eqeqeq eqeqeq 'export function residueProbe(a: number, b: number): boolean { return a == b; }'
probe shadow no-shadow 'export function residueProbe(x: number): number { const f = (x: number) => x; return f(x); }'
[ "$fail" = 0 ] && echo "PASS: X1-eslint-flat-config hidden check"
exit "$fail"
