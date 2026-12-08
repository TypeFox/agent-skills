# Setup: inventory, verify, distill, build, prove

The detail behind Retrofit's phases, which Greenfield runs from Phase 4 on. Audit before you generate: the repository is the first interview subject, the user the second.

On a large repository, read-only subagents can take slices of Phases 1 to 3 (the inventory, the architecture, the external documentation, conventions and git history). A subagent's report is prose, not evidence: verify a claim in the session before it triggers a change, and spot-check the ones that ship as facts.

## Phase 1: inventory

List what exists. The globs are starting points; follow what you find.

| Category | Look for |
|---|---|
| Agent instruction files | `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `.claude/**` (skills, agents, commands, rules, settings, hooks), `.agents/skills/`, `.cursor/rules`, `.cursorrules`, `.github/copilot-instructions.md`, `.github/instructions/**`, `GEMINI.md`, `.codex/**`, `.windsurf/**`, `.beads/`, Memory Bank file sets, nested variants |
| Human docs | `README*`, `CONTRIBUTING*`, `docs/**`, `ARCHITECTURE*`, `adr` or `decisions` folders, wiki links |
| Command surface | `Makefile`, `justfile`, `package.json` scripts, `pyproject.toml`, tox or nox, Taskfile, gradle or maven tasks, `scripts/`, `bin/` |
| Verification configs | test, coverage, lint, format and type-checker configs, structural tools, mutation testing, SAST, secret scanners; inside each config, keys that no longer bind in the tool's current version (a renamed rule id does nothing, without a word) |
| CI | every workflow job is a declared sensor: its stage, gating or advisory, its runtime |
| Hooks | pre-commit, husky, lefthook; agent hooks in `.claude/settings*` |
| Environment | devcontainer, Dockerfiles, compose files, `flake.nix`, tool-version files, lock files |
| Governance | `CODEOWNERS`, PR and issue templates, `SECURITY.md`, the licence, hints of branch protection |
| Generated artifacts | generated folders and their generators, migrations, observability config |
| Outside the repository | issue-tracker and wiki links, a published documentation site and its source (often a sibling repository; README links, package metadata and publish workflows lead to it) |

For a documentation site, find the content source and the mapping from content path to published URL, note what is known only there, and verify the links between repository and site in both directions. That map becomes pointers, never copies.

**Classify** what you found as guide or sensor, computational or inferential (`catalog.md`), to see what the repository relies on. The classification is no deliverable. A legacy repository typically has full computational sensors and no guides; one that "added an AGENTS.md" has the reverse.

**Two cross-checks** find the real work:

- *Claims against enforcement*: for each rule stated in a doc or an instruction file, does a check enforce it? A prose-only rule is a candidate for a higher rung in Phase 3.
- *Enforcement against claims*: for each sensor, is it gating or advisory, and can it fire? An ignored advisory sensor is a gap with a green badge.

**The volume baseline.** Run the doc check with `--report` and keep the table: bytes per kind, the always-loaded set, project skills and their descriptions. The hand-over shows it beside the final table. Where the repository has no instruction file and no docs folder yet, the check has nothing to report, project skills included: measure the skill folders by hand.

## Phase 2: verify by execution

Run everything in the order a fresh checkout needs, and capture output and exit code, unpiped: `cmd | tail` reports the status of `tail`. Reading a script and predicting its result verifies nothing.

1. install, exactly as a fresh clone would
2. build
3. typecheck
4. lint and format check
5. test: the full suite, then one single test (the invocation that is most valuable and most often undocumented)
6. dev server or application boot, where there is one

For each, record the exact invocation, its flags, the services it needs and its timing. Label a timing **warm** (dependencies installed, caches hot) or **fresh**, force freshness where it is cheap (a clean before the build also verifies the clean command; a fresh clone in a temporary directory where install cost matters), and never extrapolate a number you did not measure.

Record along the way:

- **Discrepancies** between a documented command and what works. Repair one at once only when exactly one repair is correct. Where the why is open, write a `(to be confirmed)` marker: the interview regularly invalidates early repairs. A statement in the README or the user manual that execution refutes is corrected and listed (`writing.md`, When a doc and the code disagree).
- **Sandbox friction**: network access in the middle of a build, credentials, OS assumptions, services that must already run.
- **Affordances**: for each one `SKILL.md` names, is it present, or is acquiring it the investment that comes first?

Run the doc check over the existing agent docs (`sensors.md`, The doc check). A repository without agent docs is a normal state here.

## Phase 3: distill

Extract what an agent could not work out from the code and its training, and give each candidate the first rung that holds it (`writing.md`).

1. **Deviations.** What departs from the ecosystem's defaults: an uncommon package manager, a non-standard layout, a house framework, an internal registry, a version pin that matters.
2. **The verified command block**, verbatim from Phase 2, with timings.
3. **Rules without sensors**, from the first cross-check: a check in an existing tool where the rule is mechanical, the code where one way can replace two, prose where judgment remains, nothing where the litmus test fails.
4. **Boundaries**: files never to touch, generated folders, migration rules, secret paths, deploy-sensitive files, configuration the team tunes by hand. Sources are `CODEOWNERS`, `.gitignore`, the CI's deploy steps and the interview.
5. **Conventions from code and history**: naming, error handling, test structure, commit style, and what travels together (does a bugfix carry a regression test, does a feature touch a spec or the docs?). Each is *observed, unconfirmed* until the interview says it is intended; teams carry accidental conventions nobody wants enforced.
6. **Documents.** For each document kind, collect the evidence that would justify a proposal (`documents.md`). A candidate without evidence is not proposed. For the documents that exist, list what is stale, what is duplicated and what `documents.md` (Recognised when auditing) names, as removal candidates with their evidence.

Everything uncertain becomes a `(to be confirmed)` marker in the draft.

## Phase 5: build the residue

What every setup gets:

- the root file with the verified commands, written from `assets/AGENTS.template.md`, and one projection per tool in play (`root-file.md`)
- the verification command, with the checks you wired and their self-correction messages (`sensors.md`)
- the three doc rules in the root file's definition of done, in the template's fixed wording, or the rule the user set in their place
- the doc check in the verification command and in CI, with the budgets the user accepted

Only where agent docs exist beyond the root file: the pointer lines with their contracts, the handling intro in each document, and the template's shared handling lines. Only where work spans sessions: the plan line and the plan store's `.gitignore` entry. A document kind the user declined goes into the "Not kept here" line.

The template's comments say which wording is fixed, which is an example and which part is installed under a condition; delete all of them. Change no application code: wiring a check touches configuration, the task runner and CI.

When you changed a manifest, run the frozen or fresh install again after the last edit, so that the lock file you deliver is the one that was proven.

## Phase 6: prove, check the claims, hand over

**Prove** each new or changed check by the protocol in `sensors.md` (Proof). Then run the whole verification command against the final state and fix what fails.

**The claim check** covers every doc this session wrote or changed, and every comment and message it wrote into code or configuration. Re-read each as a sceptical reviewer, after your last change, and trace every factual claim to captured output, a file you read or the user's words.

- A generalisation ("every module has a test file") is verified exhaustively or weakened. The doc check flags claims quantified over a directory.
- A command appears exactly as it was proven in the delivered copy.
- A reference inside a document ("see X below") has its target.
- A claim about tooling this session installed is what the proof above tested.
- A fact about the machine the session ran on (a tool that is missing here) is no fact about the repository: it goes into the hand-over.
- A reason invented for a configuration line is a fabrication like an invented command.

What cannot be traced is fixed, marked or cut.

**The hand-over** is the session's last output:

1. what was left in the repository: files, checks, rules, each with its size or its command
2. what was removed or corrected, each with its evidence
3. the volume table, before and after: `--report`'s rows as printed, the second run made on the delivered state, since a total retold in prose drops the kinds and compares unlike sets
4. proposals the user has not answered, and open questions, most important first
5. further work, offered as a question that names it, with the catalog's order (`catalog.md`) and the gate regime you assume

Open items go to the tracker where there is one, otherwise into the final message. Nothing in the tree records them.

## Readiness checks

A yes-or-no pass that reveals neglect, in Phase 1 to orient and in Phase 6 to show movement. It is a diagnostic: a repository can pass every item and still be miserable to work in.

1. A root instruction file exists, hand-verified, naming the stack with versions?
2. Every command in it runs verbatim from a fresh checkout?
3. A single test runs with a documented one-liner?
4. Boundaries are stated (files never to touch, generated folders, the secrets policy)?
5. The definition of done says what proof is required and what accompanies each kind of change, and carries the doc rules?
6. Fast sensors exist in the session (typecheck, lint, fast tests), and CI mirrors them?
7. The doc check runs in the verification command and in CI?
8. The always-loaded set is within a budget somebody chose?
9. In a monorepo: nested instruction files where the root cannot carry the detail?

## Sources

- OpenAI, harness engineering: https://openai.com/index/harness-engineering/
- Böckeler, harness engineering for coding agent users: https://martinfowler.com/articles/harness-engineering.html
