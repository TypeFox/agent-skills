<!--
One file per system: how it is built to deliver its promises, as built. When one is
warranted and how it is proposed: references/documents.md. The content comes from the
design conversation, the interview and rescued sources with their origin, never from
summarising the code. Delete the comments before commit; the "How to edit" line stays.
-->

# (system name): design

<!-- FIXED: the handling intro, the first lines under the title. -->
How to edit: this describes the design as it is now. Change it in place when the design changes; a replaced approach becomes one line under "Alternatives considered".

## Context and scope

<!-- Two to four sentences: the problem this design solves and where the system sits.
Link the spec and the architecture entry, and cite ADRs by number; restate none of them. -->

(what this system does and for which promises; links to its spec, its architecture entry, ADR-NNNN)

<!-- ONLY IF the design was rescued from a source outside the repository: -->
Origin: (wiki page, shared doc or thread, with URL or path and its date). (Checked against the code: yes, or which parts are not yet.)

## Goals and non-goals

<!-- A non-goal is a deliberate choice with a reason, so that a later session does not
"complete" the design. -->

- Goal: (a property the design must deliver, not a feature list)
- Non-goal: (what it leaves out on purpose, and where that concern lives instead)

## Design

<!-- The mechanism, not a walk through the code: the components and what each is
responsible for, the data flow, key interfaces by name (public symbols and config keys
survive a rename search; deep file links do not). -->

- **Components**: (component: its responsibility, one line each)
- **Data flow**: (how a request, event or value travels through them)
- **Key interfaces**: `(symbol or config key)`: (its role in one line)

### Invariants

<!-- What stays true after any change, stated as an absolute. Each cites the check that
enforces it by a path the doc check can verify, or says that nothing enforces it yet. -->

- (invariant): enforced by `(test, lint rule or structural rule)`
- (invariant): (not enforced yet: a candidate for a check)

## Alternatives considered

<!-- Each option a competent engineer would propose, with the trade-off that decided
against it, so that the next session does not offer it as a fresh idea. Where a decision
has its own ADR, cite it. -->

- **(alternative)**: rejected because (the decisive trade-off); (ADR-NNNN where recorded)

## Cross-cutting concerns

<!-- Security, privacy, data migration, performance, operability: only what this design
decides about them. Where none applies, say so in one line; a missing heading cannot be
told from a concern nobody considered. -->

- (concern): (what the design does about it)
