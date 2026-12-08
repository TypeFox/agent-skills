<!--
A drafting scaffold, not boilerplate. Fill each line from a verified fact, or mark it
`(to be confirmed)` for the interview. Before commit, delete every section that would only
restate an ecosystem default, every (placeholder) and every comment, this one included.
The comments mark three kinds of content:
  FIXED    wording that ships as written
  EXAMPLE  a line that shows the shape: replace it or delete it
  ONLY IF  a part that is installed only under the condition named
Content model and drafting procedure: references/root-file.md.
-->

# (project name)

<!-- The snapshot, as item 1 of the content model defines it. EXAMPLE line: -->
(to be confirmed: one-sentence purpose). (Stack: language and version, framework and version, package manager.)

## Commands

<!-- Only commands you ran, verbatim, with their flags, and a timing where it changes what
an agent should run. Always the single-test form. Where a task runner fronts the verbs,
cite its targets. EXAMPLE lines: -->

```sh
(install command)        # (timing, warm or fresh)
(build command)
(typecheck command)
(lint command)
(test command)           # full suite, (timing)
(single-test command)    # one file or one case
(dev-server command)     # port, prerequisite services
(verification command)   # what "done" requires: the checks above and the doc check
```

## Why and where

<!-- The purpose of the key parts, then one line per directory purpose. No file tree.
Name the utility an agent should reach for. EXAMPLE lines: -->

- `(dir)/`: (purpose, e.g. "business logic; keep handlers thin")
- Use (canonical utility, e.g. "the typed client in `src/api/client.ts`"), not (the hand-rolled alternative).

## Conventions

<!-- Only what no linter or formatter enforces and an agent would otherwise get wrong.
Each line is the rule and its reason in one clause; a prohibition names its alternative.
EXAMPLE line: -->

- Don't (prohibited thing); use (concrete alternative), because (reason). (to be confirmed)

## Boundaries and definition of done

<!-- Files never to touch, generated directories, the secrets policy, destructive
commands. Then the proof "done" requires, and the couplings that hold in this repository.
EXAMPLE lines: -->

- Never edit `(generated dir)/` by hand; regenerate with `(command)`.
- Never commit secrets; (secrets policy). (to be confirmed)
- Done means: `(verification command)` passes locally with output shown.
- A (kind of change: bugfix / feature) includes (what accompanies it: a regression test / a test). (to be confirmed)
<!-- ONLY IF the repository has user documentation. It is product, so the doc rules
below do not restrain it. -->
- A change to user-facing behaviour updates the matching page under `(user-docs path)/` in the same change.
<!-- FIXED: the three doc rules, in every setup. A rule the user has set for this
repository replaces the default it changes. Where this file gets no Pointers section,
the first rule ends at "in the same change.": its last clause refers to the lines there. -->
- Keep this file and the docs it points to true: when a change makes a statement false, correct it in the same change; add the entry a pointer below asks for.
- Improve what this file and the docs it points to already say without asking. Anything substantially new (a document, a section, a rule, a project skill) needs the user's yes: propose it with options and a recommendation, under "Agent-docs feedback" in the PR description if nobody is there to ask. No addition is expected from a task.
- If a statement here disagrees with the code and the task asks to change neither, change neither: new code follows the surrounding code; report the mismatch. A command or path that fails is corrected.
<!-- FIXED, ONLY IF agent docs exist beyond this file: -->
- A document's intro says how to edit it. Read it first.
- What a task did or measured belongs in the task's plan and the PR description, never in these docs.
- One fact, one document: point to the document that owns it.
<!-- FIXED, ONLY IF work in this repository spans sessions. Name the plan store this
repository uses; `.plan/` is the default. For a plan committed on its branch the line
ends "then delete the plan": the doc check fails while a plan is tracked. -->
- Work that spans sessions runs from `.plan/<task>.md`. When it closes, move what is still true to its home, then delete the plan or mark it closed.
<!-- ONLY IF the user declined a kind of document: one clause per kind. -->
- Not kept here: (kind), (kind).

## PR conventions

- (title format / commit convention / what to exclude) (to be confirmed)

## Pointers

<!-- ONLY IF agent docs exist beyond this file: one line per document or folder that
exists, carrying the target's contract (references/documents.md, Pointer lines).
EXAMPLE lines: -->

- `docs/ARCHITECTURE.md`: boundaries and invariants, one purpose line per module; no mechanisms, no reasons. A new or moved module gets its line.
- `docs/adr/`: one decision per file; do not contradict the accepted ones: (list the key records). A decision changes by an edit in place or by a superseding record: ask the user which.
- `docs/product-specs/`: one spec per capability: intent, promises, non-promises. A change to intended behaviour edits its promise, together with the enforcing test.
- `docs/design-docs/`: one doc per system: mechanism, invariants, rejected alternatives, as built. A design change edits the text in place.
