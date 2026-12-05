#!/bin/bash
# batch_one.sh <task> <arm> <n>: one measured run, retried once if void
# (run.sh failed before verification, or a session was contaminated), then
# graded. Skips a run that already has verify.exit; grade.py reuses gradings
# already on disk. Appends one status line to runs/batch-status.txt.
set -u
. "$(dirname "$0")/env.sh"
task=$1 arm=$2 n=$3
runs="$RESIDUE_OUT/runs"
out="$runs/$task/$arm-$n"
status() { echo "$(date +%H:%M:%S) $task $arm-$n $*" >> "$runs/batch-status.txt"; }
clean() {  # exit 0 when no session of the run was contaminated
  python3 -c "import json,sys;m=json.load(open(sys.argv[1]));sys.exit(1 if any(s.get('contaminated') for s in m['sessions']) else 0)" "$out/metrics.json"
}
for attempt in 1 2; do
  [ -f "$out/verify.exit" ] && break
  mkdir -p "$runs/_void" "$runs/_logs"
  [ -e "$out" ] && mv "$out" "$runs/_void/$task-$arm-$n-$(date +%s)"
  rm -rf "$RESIDUE_WORK/clones/$task-$arm-$n"-*  # scratch clones a void attempt left behind
  "$RESIDUE_HOME/scripts/run.sh" "$task" "$arm" "$n" > /dev/null 2> "$runs/_logs/$task-$arm-$n.stderr"
  if [ ! -f "$out/verify.exit" ]; then status "void (attempt $attempt): $(tail -1 "$out/run.log" 2>/dev/null)"; continue; fi
  if ! clean; then status "contaminated (attempt $attempt)"; mv "$out" "$runs/_void/$task-$arm-$n-contaminated-$(date +%s)"; continue; fi
done
[ -f "$out/verify.exit" ] || { status "GAVE UP"; exit 1; }
status "ran, verify exit $(cat "$out/verify.exit")"
if python3 "$RESIDUE_HOME/scripts/grade.py" "$out" "$RESIDUE_HOME/tasks/$task" > "$out/grade-summary.json" 2> "$runs/_logs/$task-$arm-$n.grade.stderr"; then
  status "graded $(cat "$out/grade-summary.json")"
else
  status "GRADING FAILED"
fi
