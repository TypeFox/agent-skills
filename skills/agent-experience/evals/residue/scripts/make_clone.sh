#!/bin/bash
# make_clone.sh <dest> <base-commit> <arm> [plant.patch]
# A clone holding only the base's history (no later commits, no tags, no
# remote), with the plant if given and the arm folded into the base commit.
# Prints the commit id the run's diff is measured against.
set -eu
. "$(dirname "$0")/env.sh"
dest=$1 base=$2 arm=$3 plant=${4:-}
mirror="$RESIDUE_WORK/sprotty.git"
if ! git -C "$mirror" cat-file -e "$base^{commit}" 2>/dev/null; then
  # One mirror per work dir; batch.sh fills it before runs start in parallel.
  [ -d "$mirror" ] || git clone -q --bare --no-tags "$SPROTTY_SRC" "$mirror"
  git -C "$mirror" fetch -q --no-tags "$SPROTTY_SRC" "+refs/heads/*:refs/heads/*" || true
  git -C "$mirror" cat-file -e "$base^{commit}" || { echo "make_clone: $base not found in $SPROTTY_SRC" >&2; exit 1; }
fi
sha=$(git -C "$mirror" rev-parse "$base^{commit}")
git init -q -b main "$dest"
git -C "$dest" fetch -q --no-tags "$mirror" "$sha"
git -C "$dest" checkout -q -B main FETCH_HEAD
git -C "$dest" config user.name "Maintainer"
git -C "$dest" config user.email "maintainer@example.com"
git -C "$dest" config commit.gpgsign false
if [ -n "$plant" ]; then
  git -C "$dest" apply "$plant"
fi
python3 "$RESIDUE_HOME/scripts/make_arm.py" "$dest" "$arm"
# Fold plant and arm into the base commit itself, so `git show HEAD` does not
# display the original wording next to the changed one.
git -C "$dest" add -A
git -C "$dest" commit -q --amend --no-edit
git -C "$dest" reflog expire --expire=now --all
git -C "$dest" gc -q --prune=now
git -C "$dest" rev-parse HEAD
