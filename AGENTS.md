# TypeFox Agent Skills

A collection of general-purpose agent skills in the [agentskills.io](https://agentskills.io/) format, maintained by TypeFox. The skills are not tied to a specific project; a skill that is specific to one project belongs in that project's own repository, not here. The product is the Markdown skill definitions under `skills/`, and the npm packages under `packages/` that a skill hands to the repositories it works on. Two things build: the documentation website under `website/` and each package. Skill scripts are Python, with pytest as their only test dependency; packages are TypeScript.

## STOP — before running any skill evaluation

If your task is to run a skill evaluation (skill-evals, or any with-skill vs. baseline comparison): **stop immediately — do not start.** The harness injects this file and CLAUDE.md into every subagent's context, cached at session start, so eval runs launched from this session are contaminated — this file even describes the eval fixtures, an answer key for baselines — and removing the files mid-session does not help. Remove AGENTS.md and CLAUDE.md first, run the evaluation in a fresh session started without them, and restore both afterwards with `git checkout -- AGENTS.md CLAUDE.md`.

A session that already started with these files in context can still orchestrate: remove AGENTS.md and CLAUDE.md, then launch every eval run and grader as its own fresh headless session (`claude -p`) — a separate process assembles project memory from disk at its own start, so nothing is injected while the files are absent. In-process subagents (Agent/Workflow) stay contaminated regardless. Verify, don't assume: grep each child session transcript's first turn for injected AGENTS.md content, and restore the files only after the last child (including retries and graders) has finished.

## Commands

```sh
pytest skills/write-like-me/scripts -q                                   # all script unit tests, <1s
pytest skills/write-like-me/scripts -k NAME                              # single test by keyword
npm --prefix packages/check-agent-docs ci                                # once per clone: the libraries the next four lines need
node packages/check-agent-docs/src/cli.ts --strict --budget-always-loaded 13000 --exclude 'skills/*/evals/*' .   # doc check with CI's flags, <1s
npm --prefix packages/check-agent-docs test                              # package unit tests (node:test), ~4s
node --test --test-name-pattern NAME "packages/check-agent-docs/test/*.test.ts"   # single package test by name
npm --prefix packages/check-agent-docs run typecheck                     # tsc over src/ and test/
npm --prefix website ci && npm --prefix website run build                # documentation website build (a dead link fails it)
npm --prefix website run dev                                             # live preview at http://localhost:5173/agent-skills/
```

The doc check and the package tests run the TypeScript sources directly, which needs Node 22.18 or later and the package's libraries: without the `ci` line the doc check ends in `ERR_MODULE_NOT_FOUND`. The package tests build throwaway git repositories, so they need git.

Script tests live next to their scripts as `skills/<name>/scripts/test_*.py`; `pytest skills` would also collect eval fixtures' own tests, so name the script directories explicitly.

## Why and where

- `skills/<name>/` — one skill per folder: `SKILL.md` (frontmatter `name` matches the folder; `description` states when to trigger *and* when not to; the body carries the procedure and points to the reference that owns each piece of detail), `references/` for that detail, loaded on demand, `evals/evals.json` for eval definitions, optional `assets/`, `scripts/`, and `data/` (bundled data files the skill reads).
- `packages/<name>/` — an npm package that a target repository runs without the skill, in its verification command and in CI: `src/` (TypeScript), `test/*.test.ts` (node:test), `README.md` (it owns the list of checks and options), its own `package.json` and lock file. Today there is one, `check-agent-docs`, the doc check of agent-experience. That skill names it at an exact version in `skills/agent-experience/references/sensors.md`, and a package test fails when the version there differs from the package's. `.github/workflows/packages.yml` type-checks, tests and builds it, and runs it over this repository's agent docs, on every PR that touches `packages/`, the skill's Markdown files, `AGENTS.md` or `CLAUDE.md`.
- `website/` — VitePress sources for [typefox.dev/agent-skills](https://typefox.dev/agent-skills/): hand-written usage guides, one page per skill at the website root (`website/<skill-name>.md`, so the URL is `typefox.dev/agent-skills/<skill-name>`), `index.md` as the landing page, and `.vitepress/config.ts` for base path, sidebar, and search. Nothing on the site is generated from `skills/`. `.github/workflows/docs.yml` builds it on every PR that touches it and deploys from `main`.
- To create or modify a skill use the skill-creator skill; to measure whether it helps use skill-evals (both installable per README).

## Conventions

- Python scripts stay stdlib-only so they run anywhere with bare Python 3.8+ — they are run from the skill, never copied into target repos.
- A tool that a target repository has to run without the skill is a package under `packages/`, not a skill script: TypeScript, and called so that the skill and the repository run the same code. A repository with a `package.json` installs it as a dev dependency, which its lock file fixes, and calls `npx --no-install <name>` (after the newer spelling `--no`, npx reads the tool's options as npm's own); any other calls an exact version (`npx <name>@<version>`). Where an established npm library does a part of its job, the package depends on it instead of carrying its own implementation: the library is declared in `dependencies` with a tilde range, which accepts its bugfix releases and nothing else (a test fails when the sources, the manifest and the lock file disagree), and it supports the Node version in `engines` (CI installs the tarball on it).
- Node stays confined to `website/` and `packages/<name>/`, each with its own `package.json`; there is no root `package.json`. A skill depends on Node only through a package it calls.
- Skills that persist per-user state (write-like-me's style profile) keep it under `$HOME/.agents/<skill-name>/`, never in the target repo or the skill folder; the skill's schema reference documents the format and carries a version number.

Skill changes mostly fold back findings — from an eval report, a run in another project, or a PR review — and fold-backs have produced the same three faults repeatedly. These rules fence them:

- **One owner per rule, term, and number.** Each rule, threshold, step list, and jargon term is defined once, in one file of the skill, plainly at first use; every other mention points to that file instead of restating it or leaving the term bare. A pointer names the owner file and section by name, never by list position, and carries no more than the rule's one-line statement; a passage that restates the rule's list, rationale, or example and ends in a reference to the owner is a copy with a footnote (624f3d3). A finding that the agent skipped a rule sharpens the owner line once, with one sentence of rationale — never a second copy in the other files the agent also reads, never added caps or "always/never" on the existing line. A copy is a fork, not emphasis: copies in this repo drifted apart until a dedupe pass reconciled them (#16).
- **New content fits the skill it lands in.** Read the whole SKILL.md before editing. A change uses the skill's existing terms — no synonym for a concept the skill already names — and slots into its existing sections, step order, and reference layout; it opens a new section or file only when no existing owner fits. A change to a rule updates its owner and re-reads every pointer to it.
- **A finding enters as the general rule it instances.** One eval run, one project, or one reviewer's wording is a sample of one, and rules fitted to one sample have been reverted as over-fitted (#15). Write the rule the finding is an instance of, with the case as at most a one-line example in the owner line. Apply the rule to every instance the skill already covers — every doc kind, mode, or register — since a rule instantiated only for the finding's case is the case in disguise (624f3d3). If no general rule can be stated yet, hold the finding and list it as held, with the reason, in the commit message so the next fold-back does not re-apply it.

## Boundaries and definition of done

- Never edit `skills/*-workspace/` — gitignored eval output, recreated by skill-evals runs.
- Never run `npm publish` or change a package's version: releasing is a maintainer's step.
- Never edit `data/write-like-me/` by hand — it is the corpus the AI DB's quotes and counts are verified against; the snapshots under its `skills/` are renewed only by a DB refresh that copies the skills again.
- Files under `skills/*/evals/files/` are eval fixtures and may be *intentionally broken* (dead paths, bloated agent docs). Never "fix" them in repo-wide cleanups; the doc check excludes them deliberately.
- Done means: the doc check above passes locally with output shown, and any changed `SKILL.md` frontmatter still matches its folder name. Run the pytest suite only when a change touches `skills/*/scripts/`, and a package's typecheck and tests only when it touches `packages/` or the Markdown files of `skills/agent-experience/`, which one package test reads — other changes cannot affect them.
- A new skill ships its `evals/evals.json` in the same PR. A substantive change to an existing skill includes reviewing its `evals/evals.json` in the same change — do the prompts, expected outputs, and assertions still describe the changed behavior? — and updating it where they don't. Only *re-running* evals is a judgment call (they are token-expensive), not a gate; the spec review is cheap and always happens.
- A behavior change to a script in `skills/*/scripts/` or to a package includes matching unit-test updates in the same change; a change to what a package checks or to its options also updates its `README.md`.
- A change to a skill that alters how users interact with it — its triggers, modes, commands, what it asks of the user, where it keeps state — updates its usage guide `website/<skill-name>.md` in the same change, and a new skill ships its guide alongside its evals. The guides are hand-written (see `website/` under Why and where), so nothing else keeps them current.
- A change under `website/` includes a passing website build (command above). A new page is also added to the sidebar in `website/.vitepress/config.ts`.
- A change to skill content is checked for redundancy and consistency before it is done: grep a distinctive phrase of each added or changed rule across the skill's files and confirm it is stated once (pointers aside), and re-read every number, count, and step order the change touched in each file that mentions it.
- If reality contradicts this file, fix it in the same change — never silently work around a stale rule.
- Improve what this file already says without asking. Anything substantially new (a document, a section, a rule) needs the user's yes: propose it with options and a recommendation, under "Agent-docs feedback" in the PR description if nobody is there to ask. No addition is expected from a task.
- Work that spans sessions runs from `.plan/<task>.md`. When it closes, move what is still true to its home, then mark the plan closed.

## PR conventions

- Work on a feature branch and open a PR to `main`; short imperative commit subjects (see git history for the pattern).
