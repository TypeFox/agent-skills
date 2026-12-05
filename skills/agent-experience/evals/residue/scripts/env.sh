# Sourced by the shell scripts: the locations of one residue-eval setup.
#   RESIDUE_OUT   run artifacts (default: skills/agent-experience-workspace/residue-wp2 in this repository)
#   RESIDUE_WORK  scratch clones, the Sprotty mirror and the graders' empty directory; must lie outside
#                 this repository so no session sees its instruction files (default: $TMPDIR/agent-experience-residue)
#   SPROTTY_SRC   where the base commits are fetched from (default: the public GitHub repository; a local
#                 checkout path works too and is only read)
#   RESIDUE_MODEL, RESIDUE_EFFORT  the session model and effort (default: sonnet, medium)
#   RESIDUE_CLAUDE_VERSION  the Claude Code version that runs each session, installed from npm into the
#                 clone's .git/ (default: 2.1.336, the version of the WP1 pilot and the WP2 runs; empty: the
#                 container's own, which moves with Enclave's image)
RESIDUE_HOME=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)
REPO_ROOT=$(cd "$RESIDUE_HOME/../../../.." && pwd)
RESIDUE_OUT=${RESIDUE_OUT:-$REPO_ROOT/skills/agent-experience-workspace/residue-wp2}
RESIDUE_WORK=${RESIDUE_WORK:-${TMPDIR:-/tmp}/agent-experience-residue}
RESIDUE_WORK=${RESIDUE_WORK%/}
SPROTTY_SRC=${SPROTTY_SRC:-https://github.com/eclipse-sprotty/sprotty.git}
RESIDUE_MODEL=${RESIDUE_MODEL:-sonnet}
RESIDUE_EFFORT=${RESIDUE_EFFORT:-medium}
RESIDUE_CLAUDE_VERSION=${RESIDUE_CLAUDE_VERSION-2.1.336}
case "$RESIDUE_WORK/" in "$REPO_ROOT"/*) echo "RESIDUE_WORK must lie outside $REPO_ROOT" >&2; exit 2;; esac
export RESIDUE_HOME REPO_ROOT RESIDUE_OUT RESIDUE_WORK SPROTTY_SRC RESIDUE_MODEL RESIDUE_EFFORT RESIDUE_CLAUDE_VERSION
