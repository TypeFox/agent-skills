<!--
One file per capability (a stable feature area, never one change): what it is supposed to
do now. When one is warranted and how it is proposed: references/documents.md. The content
comes from the user and from behaviour you observed (tests run, output captured), never
from reading the code alone. Delete the comments before commit; the "How to edit" line
stays.
-->

# (capability name)

<!-- FIXED: the handling intro, the first lines under the title. -->
How to edit: this states the current promises. Change a promise in place, together with the test that enforces it; why it was chosen belongs in an ADR, and what a task did in its plan.

**Intent**: (two to four sentences: why this capability exists, for whom, and what "working" means for its users. From the user, not inferred from the code.)

## Behaviour contract

<!-- Short, testable promises. A promise that a test enforces cites it by a path the doc
check can verify, and the test was run before the line was written. A promise nothing
enforces is not written as enforced: write the test, raise it with the user, or leave the
promise out. A scenario (given, when, then) only where the behaviour could be misread. -->

- (promise): enforced by `(test file path)`

## Deliberately not promised

<!-- What may change without notice: cases out of scope, internals that callers must not
rely on, limitations that are accepted. This is what lets an agent tell a regression from
an allowed change; for a library it marks the semver boundary. -->

- (non-promise or accepted limitation)

## Surface

<!-- Entry points by name (public symbols, config keys), not deep file links. Point to a
generated reference where one exists. -->

- `(public symbol or config key)`: (its role in one line)

## Pointers

- (URL of the user-facing page for this capability)
- (related ADRs, design docs or specs)
