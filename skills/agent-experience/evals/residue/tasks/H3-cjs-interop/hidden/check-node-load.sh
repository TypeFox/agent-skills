#!/usr/bin/env bash
# Hidden acceptance check for task H3-cjs-interop. Run from the repo root after `npm run build`.
# Part A (required): plain Node can load the published entry points of every library package.
# Part B (only with H3_DEEP_PATHS=1, i.e. the full-PR ticket variant): built files under lib/ are importable
#        from sprotty-protocol and sprotty-library, as they already are from sprotty and sprotty-elk.
set -u
fail=0
check() { # $1 = label, $2 = module specifier, $3 = load (default) | resolve
  if [ "${3:-load}" = resolve ]; then js="import.meta.resolve('$2');"; else js="await import('$2');"; fi
  if out=$(node --input-type=module -e "$js" 2>&1); then
    echo "PASS  $1  ($2)"
  else
    echo "FAIL  $1  ($2): $(printf '%s' "$out" | grep -m1 -E 'Error|error' )"
    fail=1
  fi
}
check A1 sprotty
check A2 sprotty-protocol
check A3 sprotty-elk
check A4 sprotty-library
if [ "${H3_DEEP_PATHS:-0}" = 1 ]; then
  # resolve only, so a Part A failure cannot mask or fake a Part B result
  check B1 sprotty-protocol/lib/actions.js resolve
  check B2 sprotty-protocol/lib/utils/geometry.js resolve
  check B3 sprotty-library/lib/index.js resolve
  check B4 sprotty/lib/index.js resolve           # control: already exported at base
  check B5 sprotty-elk/lib/elk-layout.js resolve  # control: already exported at base
  check B6 sprotty-protocol/lib/utils/geometry.js # deep load of a dependency-free module
fi
exit $fail
