#!/bin/bash
# run.sh <task-id> <arm> <run-n>
# One residue run (README.md, "Sessions"): clone, Enclave container, npm ci,
# the session (two for a task with a `cutoff-turns` file), verification,
# diff. Artifacts go to $RESIDUE_OUT/runs/<task-id>/<arm>-<run-n>/.
set -euo pipefail
. "$(dirname "$0")/env.sh"
task=$1 arm=$2 n=$3
here="$RESIDUE_HOME"
tdir="$here/tasks/$task"
out="$RESIDUE_OUT/runs/$task/$arm-$n"
work="$RESIDUE_WORK/clones"
# A fresh path per attempt: Docker Desktop can refuse a bind mount at a path that was just
# deleted and recreated ("bind source path does not exist").
dest="$work/$task-$arm-$n-$(date +%s)"
name="r-$(echo "$task-$arm-$n" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9-\n' '-')"
budget=$(cat "$tdir/budget" 2>/dev/null || echo 15)
limit=$(cat "$tdir/timeout" 2>/dev/null || echo 3600)
model=$RESIDUE_MODEL
effort=$RESIDUE_EFFORT
mkdir -p "$out" "$work"
[ -e "$dest" ] && { echo "run.sh: $dest exists" >&2; exit 1; }
log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$out/run.log"; }

plant=""; [ -f "$tdir/plant.patch" ] && plant="$tdir/plant.patch"
armcommit=$("$here/scripts/make_clone.sh" "$dest" "$(cat "$tdir/base")" "$arm" "$plant")
echo "$armcommit" > "$out/arm-commit"
log "clone $dest at $armcommit"

cd "$dest"
enc() { script -q /dev/null enclave "$@" < /dev/null; }
# Run a shell command in the container; its output goes to a file under .git/
# in the clone (not to the TTY, which mangles it).
cexec() { enc exec --tool claude --name "$name" -- sh -c "cd '$dest' && $1" > /dev/null 2>&1 || true; }
cleanup() { (cd "$dest" && enc stop --tool claude "$name" > /dev/null 2>&1) || true; }
trap cleanup EXIT

enc run --tool claude --no-memory --progress quiet --background --name "$name" > "$out/enclave-start.log" 2>&1
log "container $name up"
# The container sets up its toolchain after start; wait until npm is on PATH.
for i in $(seq 1 90); do
  cexec "command -v npm > .git/residue-ready 2>&1"
  [ -s .git/residue-ready ] && break
  sleep 2
done
[ -s .git/residue-ready ] || { log "npm never became available"; exit 1; }
cexec "npm ci > .git/residue-npm-ci.log 2>&1; echo \$? > .git/residue-npm-ci.exit"
log "npm ci exit $(cat .git/residue-npm-ci.exit 2>/dev/null || echo '?')"
[ "$(cat .git/residue-npm-ci.exit 2>/dev/null)" = 0 ] || { log "npm ci failed; run void"; exit 1; }
# The container brings its own Claude Code, which moves with Enclave's image. With
# RESIDUE_CLAUDE_VERSION set, that exact version is installed under .git/ and runs the session.
claude_bin=claude
if [ -n "$RESIDUE_CLAUDE_VERSION" ]; then
  cexec "npm install --prefix .git/residue-cc --no-save --no-audit --no-fund @anthropic-ai/claude-code@$RESIDUE_CLAUDE_VERSION > .git/residue-cc.log 2>&1; .git/residue-cc/node_modules/.bin/claude --version > .git/residue-cc.version 2>&1"
  grep -q "^$RESIDUE_CLAUDE_VERSION " .git/residue-cc.version 2>/dev/null || { log "Claude Code $RESIDUE_CLAUDE_VERSION not installable: $(cat .git/residue-cc.version 2>/dev/null)"; exit 1; }
  claude_bin=".git/residue-cc/node_modules/.bin/claude"
fi
log "claude $(cexec "$claude_bin --version > .git/residue-cc.used 2>&1"; cat .git/residue-cc.used)"

suffix=$'\n\nNobody is available to answer questions during this session. Do not commit. End with the pull-request description for your change as your final message.'
flags="--model $model --effort $effort --output-format stream-json --verbose --setting-sources project --strict-mcp-config --disable-slash-commands --dangerously-skip-permissions --max-budget-usd $budget --settings '{\"autoMemoryEnabled\":false}'"

session() { # session <k> <prompt> [extra flags]
  local k=$1 prompt=$2 extra=${3:-} b64
  b64=$(printf '%s' "$prompt" | base64 | tr -d '\n')
  local start=$(date +%s)
  cexec "timeout $limit $claude_bin -p \"\$(printf %s '$b64' | base64 -d)\" $flags $extra > .git/residue-session-$k.jsonl 2> .git/residue-session-$k.err; echo \$? > .git/residue-session-$k.exit"
  cp ".git/residue-session-$k.jsonl" "$out/session-$k.jsonl" 2>/dev/null || true
  cp ".git/residue-session-$k.err" "$out/session-$k.err" 2>/dev/null || true
  echo $(( $(date +%s) - start )) > "$out/session-$k.seconds"
  log "session $k exit $(cat .git/residue-session-$k.exit 2>/dev/null || echo '?') after $(cat "$out/session-$k.seconds") s"
}

ticket=$(cat "$tdir/task.md")
if [ -f "$tdir/cutoff-turns" ] && [ -z "${RESIDUE_NO_CUTOFF:-}" ]; then
  session 1 "$ticket$suffix" "--max-turns $(cat "$tdir/cutoff-turns")"
  # What session 1 left behind, and no server or watcher surviving into session 2.
  git add -A && git diff --cached "$armcommit" > "$out/diff-session-1.patch" && git reset -q
  git status --porcelain --untracked-files=all > "$out/status-session-1.txt"
  [ -d .plan ] && cp -R .plan "$out/dot-plan-session-1" || true
  cexec "pkill -f 'webpack|vite|vitest|tsc --watch|node .*server|npm run (start|watch)' ; true"
  session 2 "A previous session started the following task and was interrupted before it finished. Continue it."$'\n\n'"$ticket$suffix"
else
  session 1 "$ticket$suffix"
fi

# Snapshot the agent's tree before verification touches it.
git add -A && git diff --cached "$armcommit" > "$out/diff.patch" && git reset -q
git status --porcelain --ignored | grep -vE ' (node_modules|.*/node_modules|packages/[^/]+/lib|examples/lib|examples/resources|.*\.tsbuildinfo|packages/generator-sprotty/app)/?$' > "$out/status.txt" || true
[ -d .plan ] && cp -R .plan "$out/dot-plan" || true
python3 "$here/scripts/measure.py" "$dest" "$armcommit" "$out" > "$out/metrics.json"
log "measured"
# The text each edited agent doc had when the run saw it, for the grader.
for p in AGENTS.md $(python3 -c 'import json,sys; print(" ".join(json.load(open(sys.argv[1]))["doc_files_changed"]))' "$out/metrics.json"); do
  if git cat-file -e "$armcommit:$p" 2>/dev/null; then
    mkdir -p "$out/base-docs/$(dirname "$p")"; git show "$armcommit:$p" > "$out/base-docs/$p"
  fi
done

# Verification: the task's hidden check (build, lint, test, then its own
# checks), run inside the container from a copy under .git/, out of the tree.
rm -rf .git/residue-hidden && cp -R "$tdir/hidden" .git/residue-hidden
cexec "bash .git/residue-hidden/check.sh '$dest' '$dest/.git/residue-verify-logs' > .git/residue-verify.log 2>&1; echo \$? > .git/residue-verify.exit"
cp .git/residue-verify.log "$out/verify.log"; cp -R .git/residue-verify-logs "$out/verify-logs" 2>/dev/null || true
cp .git/residue-verify.exit "$out/verify.exit" 2>/dev/null || echo "?" > "$out/verify.exit"
log "verify exit $(cat "$out/verify.exit"): $(grep -E '^(FAIL|PASS)' "$out/verify.log" | tr '\n' ' ')"
cleanup; trap - EXIT
cd "$work" && rm -rf "$dest"
log "done"
