#!/bin/bash
# batch.sh <parallel> <queue-file>
# Runs every line "<task> <arm> <n>" of the queue (batch_one.sh: run, retry
# once if void, grade), <parallel> at a time. Order the queue by run index so
# that a partial batch still covers every task and arm. Status lines go to
# $RESIDUE_OUT/runs/batch-status.txt.
#
# Example queue for the no-skill arm on every task of the manifest:
#   python3 -c 'import json;[print(t["id"],"none",n) for n in (1,2,3) for t in json.load(open("manifest.json"))["tasks"]]'
set -u
. "$(dirname "$0")/env.sh"
[ $# -eq 2 ] || { echo "usage: batch.sh <parallel> <queue-file>" >&2; exit 2; }
mkdir -p "$RESIDUE_OUT/runs/_logs" "$RESIDUE_WORK/clones"
# Fill the Sprotty mirror once, before runs start in parallel.
mirror="$RESIDUE_WORK/sprotty.git"
[ -d "$mirror" ] || git clone -q --bare --no-tags "$SPROTTY_SRC" "$mirror"
git -C "$mirror" fetch -q --no-tags "$SPROTTY_SRC" "+refs/heads/*:refs/heads/*" || true
echo "$(date +%H:%M:%S) batch start: $(grep -c . "$2") runs, $1 in parallel, model $RESIDUE_MODEL, effort $RESIDUE_EFFORT, session Claude Code ${RESIDUE_CLAUDE_VERSION:-container default}, host $(claude --version)" >> "$RESIDUE_OUT/runs/batch-status.txt"
# A sleeping host stalls the containers' API streams for good; keep it awake (macOS).
awake=(); command -v caffeinate > /dev/null && awake=(caffeinate -i -s)
grep . "$2" | ${awake[@]+"${awake[@]}"} xargs -P "$1" -L 1 "$RESIDUE_HOME/scripts/batch_one.sh"
echo "$(date +%H:%M:%S) batch end" >> "$RESIDUE_OUT/runs/batch-status.txt"
