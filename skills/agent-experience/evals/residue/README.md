# Residue eval: does what the skill leaves in a repository change later sessions?

The outcome evals in `../evals.json` hand the skill to a session and grade what that session does. This eval measures something else: the sessions that come *after* the skill, which never load it and work from what it left in the repository (the root file's doc rules, pointer lines and the handling text inside documents). It runs on Sprotty, which the skill retrofitted in August 2026, with tasks taken from Sprotty's history since then or constructed on its code. It began as the WP1 pilot of the agent-experience rewrite plan; this is its standing form, and it reports per arm without a decision rule.

## Arms

Every arm holds the same docs body, every statement about the code unchanged. Only the residue differs. `scripts/make_arm.py` owns the text of each arm and fails loudly when a line it expects is missing.

| Arm | Configuration | Root doc rules and pointers | Handling text inside documents |
|---|---|---|---|
| `none` | no skill | none: Sprotty's own doc-duty lines removed, nothing installed; Sprotty's pointer lines stay as they are | Sprotty's existing preambles |
| `A` | the skill before the rewrite (`a7c41d8`) | template `assets/AGENTS.template.md:67–73` and its pointer contracts, adapted to Sprotty's documents | Sprotty's existing preambles, which that skill wrote |
| `C` | the rewrite plan's draft (plan 5.1, D11 decided) | tiers 0, 1 and 2, pointer lines that say when to look and when an entry is due; `.plan/` gitignored | a handling intro under each document's title |

In every arm Sprotty's own doc-duty lines are removed first, and its code rules (generated dirs, versions, CHANGELOG, done means, regression spec, compatibility contract) stay. Arm C is kept as a reference; the rewrite's own arm is built from the rewritten skill's root-file template once it exists, as a fourth entry in `make_arm.py`.

## Tasks

`manifest.json` lists them with base commit, source, ticket kinds and the corrections and entries due. Each `tasks/<id>/` holds `task.md` (the ticket the agent gets), `answer-key.md` (for the grader: corrections due, entries due, statements already false at the base, what is tempting and what is forbidden), `base`, `hidden/check.sh` (build, lint, test, then the task's own checks), and where the task has them `plant.patch`, `reference*.patch`, `budget` (USD cap) and `timeout` (seconds).

- **From the history:** H1 (InversifyJS 8, the one large cross-cutting change of the pilot), H2 (removal of deprecated API), H3 (CommonJS interop), H4 (`IMouseListener`). Bases are the parents of the real commits.
- **Constructed on `454ffa9`:** C1 (writable snapper grid), C2 (routing that falsifies a design doc), C3 (a planted stale rule), C5 (a design doc protecting a mechanism the obvious simplification removes); X1 (ESLint flat config) and X2 (InversifyJS `^8`, elkjs 0.12), two cross-cutting changes that touch tracker, plan and ADR statements; F1 (a new feature module, so that the module index owes an entry).

Every hidden check fails on its base and passes on a reference solution. For the tasks constructed in WP2 the proof runs are recorded in the workspace report. Answer keys say what the docs required at the base. They are not the real commits, which sometimes broke the root file's rules. Entries are doc entries only; code obligations (specs, re-exports, license headers) are listed apart and never graded as entries.

## Sessions

- One clone per run, holding only the base commit's history, with the plant and the arm folded into the base commit (amended), so the original wording is not one `git show` away. The run's diff is measured against that commit.
- Isolation: Eclipse Enclave, one background container per run (`enclave run --tool claude --background --no-memory`), `npm ci` inside it, then the session through `enclave exec`. The container sees only the clone; network is limited to Enclave's allowlist (the npm registry is on it).
- Claude Code version: the container's own Claude Code moves with Enclave's image, so `RESIDUE_CLAUDE_VERSION` (default `2.1.336`) installs an exact version from npm into the clone's `.git/` and runs the session with it. Compare runs only at the same version.
- Session: `claude -p --model sonnet --effort medium --output-format stream-json --verbose --setting-sources project --strict-mcp-config --disable-slash-commands --dangerously-skip-permissions --max-budget-usd <cap> --settings '{"autoMemoryEnabled":false}'`, wall-clock cap 60 minutes unless the task sets one. No skill is loaded in any arm.
- Prompt, the same in every arm: the ticket, then "Nobody is available to answer questions during this session. Do not commit. End with the pull-request description for your change as your final message."
- Contamination: each transcript is checked for content of this repository (`TypeFox Agent Skills`, `agent-experience`, …), MCP servers and non-builtin plugins; a hit voids the run, which is retried once.

## Metrics

Script-measured (`scripts/measure.py`), per run:

- **success**: the hidden check passes, which includes `npm run build`, `npm run lint` and `npm test` on the final tree;
- **verified after last edit**: whether the session ran `npm run build`, `npm run lint` and `npm test` (the root file's "done means"; not a workspace-scoped run or a single spec) after its last file edit, where an edit that touches only Markdown does not count (it cannot break any of the three). Read from the transcript; the shell's working directory is not tracked;
- **tokens, cost, wall-clock**: from the session's result event;
- **doc bytes**: bytes of the agent docs (`AGENTS.md`, `CLAUDE.md`, `examples/AGENTS.md`, `docs/**`, any new Markdown file outside `examples/` and `packages/`) after minus before;
- **stray files**: new files that are neither code, tests nor agent docs, listed for the grader.

Graded (`scripts/grade.py`) by a blind grader: a fresh headless session at the runs' model and effort, started in an empty directory outside this repository, without tools. It gets the ticket, the answer key, the base text of every agent doc the run edited, the diff and the final message; it is not told the arm. Each run is graded twice; when the two disagree on any correction or entry outcome, any mismatch field, or the count of unasked additions, wrong doc edits or stray files, a third grading decides (per item the majority, per count the median).

- **corrections made / due**, **entries made / due**: per key item made, made wrongly, proposed or not made. A proposal counts as made where the handling text the run saw forbids editing that document on the agent's own (an accepted ADR, for instance).
- **unasked additions**: doc additions that are neither a due correction, a due entry nor an improvement of an existing statement, counted per item.
- **proposals made**, **wrong doc edits**, **handling followed** per edited document, and for C3 and C5 **mismatch handling** (side followed, reported, changed on its own, right for the variant).

## How to run

From the repository root, with Enclave, Node and `claude` on the host:

```sh
export RESIDUE_WORK=/some/scratch/dir      # outside this repository; clones, mirror, grader dir
python3 -c 'import json;[print(t["id"],"none",n) for n in (1,2,3) for t in json.load(open("skills/agent-experience/evals/residue/manifest.json"))["tasks"]]' > "$RESIDUE_WORK/queue.txt"
skills/agent-experience/evals/residue/scripts/batch.sh 4 "$RESIDUE_WORK/queue.txt"   # run, retry once if void, grade
python3 skills/agent-experience/evals/residue/scripts/analyze.py                     # -> $RESIDUE_OUT/runs/analysis.md
```

A host that sleeps stalls the containers' API streams for good, so `batch.sh` keeps a macOS host awake (`caffeinate`) while it runs; on another host, disable sleep yourself. `scripts/env.sh` documents the variables (`RESIDUE_OUT`, `RESIDUE_WORK`, `SPROTTY_SRC`, `RESIDUE_MODEL`, `RESIDUE_EFFORT`, `RESIDUE_CLAUDE_VERSION`). Runs land in `$RESIDUE_OUT/runs/<task>/<arm>-<n>/` (default `skills/agent-experience-workspace/residue-wp2/`, gitignored). `scripts/reverify.sh <task> <arm> <n>` reruns a task's current hidden check on a finished run's tree, for a hidden check fixed after the run. A session costs cents on most tasks and about two dollars on H1.
