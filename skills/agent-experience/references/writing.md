# Writing to the agent docs

Every statement in the agent docs is paid for by each later session that loads it: in tokens, in attention, and in obedience when it is wrong. This file owns the rules for adding, changing and removing statements.

## The ladder

A lesson takes the first rung that holds it, at the narrowest scope that still reaches the decision:

1. **The code stops misleading**: one way to do each thing, a name that tells the truth, a finished migration.
2. **A check in a tool the repository already runs**, with a message that says what to do instead.
3. **A bespoke check**, where the mistakes cost more than its upkeep (`sensors.md`, Which tool).
4. **A comment at the site**, saying why.
5. **A scoped agent doc**: a nested instruction file, a path-scoped rule, an on-demand document, a project skill.
6. **A line in the root file.**

Walking it:

- The fix for a mistake and the rung that prevents it travel in one change.
- When a higher rung takes over, delete the prose it replaces in the same change. The check's message recaps the rule, so nothing is lost.
- What must not be skipped stays in the root file, because guidance behind a pointer gets missed.
- A statement that has to win against the surrounding code needs rung 2 or 3: where the code around an edit breaks a prose rule, an agent tends to follow the code (`evidence.md`).
- Judgment stays prose. State the boundary, enforce what is mechanical, leave the how open.
- A rule every task must follow never goes into a project skill, which is read only when it triggers.

## Four kinds of write

- A **correction** replaces a statement that a change made false. It is a duty, made in the same change, unasked. Correct the statement; delete it only when nothing true replaces it.
- A **required entry** completes a document's own contract, such as the purpose line of a new module. It is a duty too, and the pointer line to that document says when one is due.
- An **improvement** makes what a document already says truer, clearer or shorter: updating, tightening, merging duplicates. It needs no permission and is no duty.
- Something **substantially new** is a new document, section, rule or project skill, and equally a new topic or convention inside an existing one. It needs the yes of the user in the session or of the reviewer, unless the user has set another rule for this repository. Propose it with options and a recommendation; for a document, `documents.md` says how.

A proposal passes four tests: without the statement an agent would make a mistake it would not otherwise make (the litmus test); that mistake has recurred or would be costly; the statement has no other home, and the code counts as a home; it carries its reason in one clause.

**Feedback** is what a task learned about the agent docs and may not write on its own: a proposal, or a mismatch. It goes to whoever is there when the task ends, the user in the session or the reviewer of the pull request, and its text stays in the change record under "Agent-docs feedback". A proposal is warranted when verified work corrected a wrong belief about how something behaves. Naming, style and preference do not count, and work that went as planned produces none.

## The bar

| Situation | Action |
|---|---|
| The user asks for a rule | The request passes. Walk the ladder, and say so if a higher rung holds it. |
| A mistake observed once | Fix the instance. Check how the task was framed, and rerun before concluding anything. Tell the user what was seen and why no rule follows. |
| Observed once, and rung 1 or 2 holds it inside the task's own diff | Act now. Beyond the diff, propose it. |
| Observed once, and a recurrence would be costly (data loss, security, an irreversible operation) | Act now, at the first rung that holds. |
| Recurred, or corroborated by a reviewer | Walk the ladder. |

## What goes on the line

The rule and its reason in one clause. A bare issue or pull-request number where one exists, never the hash or subject of a branch's commit, which a squash merge drops. The outside condition the rule depends on, where there is one. A prohibition names its alternative ("don't construct HTTP clients; use `apiClient` from `lib/http`"), because a bare don't makes an agent cautious and over-exploratory. Dates, model names and the incident's story go into the commit message, which `git log -S` finds from the line.

## What never earns a line

- generic engineering advice ("write clean code", "be careful")
- what the README says: the pitch, the feature list, install boilerplate
- style that a linter or formatter enforces: name the tool and its config file, never the values
- directory listings and file trees, which drift and do not speed up navigation
- large code samples
- task state ("currently migrating X"): that belongs in a plan
- precision that drifts: table names, row counts, patch versions
- ecosystem defaults: a deviation earns a line, a default never does

## When a statement leaves

A statement leaves the agent docs on one of four grounds: the code contradicts it; a higher rung now carries it; a named artifact states the same thing and can be quoted; it is on the list above. Removal is itemised, each cut with its evidence quoted, and never a purge: a purged file regrows, and removed instructions come back (`evidence.md`). Topical overlap is not a second owner, and unverifiable is not false.

## When a doc and the code disagree

If the task asks to change neither, change neither: new code follows the surrounding code, and the mismatch is reported to the user, who decides which side is right. A spec the code falls short of is not improved by rewriting the promise. Execution is the exception: a command or path that fails when run is corrected.

In this skill's own sessions the exception is wider. A statement that running the tool or its tests refutes is corrected and listed in the hand-over, in the user manual too. Where only a reading of the code disagrees, report it and ask.

## Acceptance

Changes to agent docs travel as their own commit, so that a reviewer sees them apart from the code. A cut in Improve needs no prior consent when the commit body quotes its evidence: version control restores a wrong cut.
