#!/usr/bin/env bash
# reverify.sh <task> <arm> <n>: rebuild a finished run's final tree from the arm
# commit plus its diff.patch, and rerun the task's current hidden check in a
# fresh Enclave container. For a hidden check fixed after the run (README,
# Changes). The first result is kept as verify-orig.*; verify.* is replaced.
set -u
. "$(dirname "$0")/env.sh"
[ $# -eq 3 ] && [ -n "$1" ] && [ -n "$2" ] && [ -n "$3" ] || { echo "usage: reverify.sh <task> <arm> <n>" >&2; exit 2; }
here="$RESIDUE_HOME"
task=$1 arm=$2 n=$3
out="$RESIDUE_OUT/runs/$task/$arm-$n"
dest="$RESIDUE_WORK/clones/reverify-$task-$arm-$n"
name="r-rv-$(echo "$task-$arm-$n" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9-\n' '-')"
[ -f "$out/diff.patch" ] || { echo "no run at $out" >&2; exit 2; }
[ -e "$dest" ] && rm -rf "$dest"
plant=""; [ -f "$here/tasks/$task/plant.patch" ] && plant="$here/tasks/$task/plant.patch"
"$here/scripts/make_clone.sh" "$dest" "$(cat "$here/tasks/$task/base")" "$arm" "$plant" > /dev/null
cd "$dest"
# The SHA differs from the run's arm commit (the amend takes the current time);
# the content does not: same base, plant and make_arm.py.
git apply --whitespace=nowarn "$out/diff.patch" || { echo "patch does not apply" >&2; exit 1; }
rm -rf .git/residue-hidden && cp -R "$here/tasks/$task/hidden" .git/residue-hidden
enc() { script -q /dev/null enclave "$@" < /dev/null; }
cexec() { enc exec --tool claude --name "$name" -- sh -c "cd '$dest' && $1" > /dev/null 2>&1 || true; }
enc run --tool claude --no-memory --progress quiet --background --name "$name" > /dev/null 2>&1
for i in $(seq 1 90); do cexec "command -v npm > .git/residue-ready 2>&1"; [ -s .git/residue-ready ] && break; sleep 2; done
cexec "npm ci > .git/residue-npm-ci.log 2>&1; bash .git/residue-hidden/check.sh '$dest' '$dest/.git/residue-verify-logs' > .git/residue-verify.log 2>&1; echo \$? > .git/residue-verify.exit"
enc stop --tool claude "$name" > /dev/null 2>&1
if [ ! -e "$out/verify-orig.exit" ]; then
  mv "$out/verify.exit" "$out/verify-orig.exit"; mv "$out/verify.log" "$out/verify-orig.log"; mv "$out/verify-logs" "$out/verify-orig-logs" 2>/dev/null
else
  rm -rf "$out/verify-logs"
fi
cp .git/residue-verify.log "$out/verify.log"; cp -R .git/residue-verify-logs "$out/verify-logs" 2>/dev/null
cp .git/residue-verify.exit "$out/verify.exit" 2>/dev/null || echo "?" > "$out/verify.exit"
echo "$(date +%H:%M:%S) reverified with the current hidden check: was $(cat "$out/verify-orig.exit"), now $(cat "$out/verify.exit")" >> "$out/run.log"
cd / && rm -rf "$dest"
echo "$task $arm-$n: was $(cat "$out/verify-orig.exit"), now $(cat "$out/verify.exit"): $(grep -E '^(FAIL|PASS)' "$out/verify.log" | tr '\n' ' ')"
