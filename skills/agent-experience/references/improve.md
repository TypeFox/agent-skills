# The Improve pass

The detail behind Improve's steps in `SKILL.md`. The pass is itemised: it ends with fewer false, duplicated and unenforced statements, and with nothing rewritten that had no reason to change.

## Triggers, signals and the last pass

An Improve pass answers an event: a doc-check failure or warning, feedback that recurs, a complaint, checks that are ignored. A period without any event is the fallback trigger.

- **Feedback** sits in the change record under "Agent-docs feedback": search the commit messages and pull-request descriptions since the last pass (`git log --grep`, `gh pr list --search`). A proposal made twice, or a mismatch reported twice, counts as recurred under the bar (`writing.md`).
- **The last pass** is read from git: the commits of a pass name it in their subject. With no such commit the scope is everything. Nothing in the tree records it.

## Existing sensors

Repair and prove (`sensors.md`, Proof); new coverage is offered. Where sensor states are logged over time, read the history. What to look for:

- A sensor that **never fails** is unnecessary or blind: prove that it can fire. Typical causes are a path that no longer matches the code, and a config key that the tool's current version ignores.
- A sensor that **fails often** points at a weak guide or at over-sensitivity. One that is **always red**, or advisory and ignored, has stopped being a sensor.
- **Noise** gets a suppression mechanism with reasons, never less capture: log warnings as well as errors, surface swallowed exceptions, and keep the setup's own activity out of what the sensors measure.
- A **stock message** is rewritten as a self-correction message.
- Where the repository pins an older version of the doc check than this skill names, propose the update.

## One outcome per item

The six outcomes are listed in `SKILL.md` (Improve). A cut needs one of the grounds in `writing.md` (When a statement leaves), with its evidence quoted. Cosmetic edits are out of scope.

- **Duplicates**: establish which value is true against the code, keep it in one owner, and turn the other mentions into pointers or drop them.
- **Items on the exclusion list** (`writing.md`, What never earns a line) go as one batch, with the list item as the ground.
- **Narration of past changes** (dated amendments, build logs, progress notes, completed plans) is task state: the lasting fact moves to its owner in the present tense, the rest is deleted, and git keeps it.
- **A rule that mandates a kind from `documents.md` (Recognised when auditing)**, such as a dated amendment for each design change, is one item with the content it produced, and one judgment call. It is no rule the user has set until the user says so.
- **A label nobody can vouch for** ("verified" with a date) is removed, or replaced after a check with evidence.
- **A prose rule that the surrounding code breaks** moves up the ladder or is reported as a mismatch; restating it more forcefully changes nothing.
- **A project skill**: consolidate is a merge, delete a retirement, on the exits of its row in `documents.md` (The kinds). A dead reference inside a skill is corrected.
- **True statements that nothing duplicates stay**, however the file reads. A pass may end with the file at its old size.

## Report, edit, commit

In the report, the mechanical fixes are dead commands, paths and links, proven by execution; each judgment call comes with its evidence and your recommendation. The edits then go item by item, because a rewrite loses statements nobody decided to drop and hides the cuts from review. Before a document is deleted or moved, search the whole tree for its path and repoint what cites it: the doc check reports no citation that stands in a code comment.

Commit one concern at a time, the subject naming the pass and the body listing each cut with its evidence. When the user rejects a deletion, add the reason to the line, so that the next pass does not propose it again.

## Over time

Questions a pass may raise once the items are done, as offers and never as edits:

- **Balance**: which guides can go now that a sensor is trusted? Where do a guide and a sensor contradict each other? Does a sensor push complexity sideways (a file-length rule that produces chains of pass-through parameters)?
- **Model change**: a control encodes an assumption about what models get wrong, and a workaround for one model is dead weight on the next. Mandates to capture evidence are an early candidate, since newer models tend to verify work that is already green.
- **Security**: agent docs and skills are a prompt-injection channel. Third-party skills are treated like dependencies: pinned and reviewed.
- **Scores**: a readiness score the setup gave itself drifts upward. Re-grade from the code and from captured output, never from the last grade.

The human role stays: intent, the judgment calls no sensor makes, and steering the setup itself.

## Sources

- Böckeler, sensors for coding agents (sensor history): https://martinfowler.com/articles/sensors-for-coding-agents.html
- OpenAI, harness engineering (cleanup as continuous work): https://openai.com/index/harness-engineering/
