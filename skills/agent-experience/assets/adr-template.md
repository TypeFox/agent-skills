---
# Only `status` is load-bearing; drop `date` freely. `superseded-by` is set together with
# `status: superseded` and names the replacing record's file.
status: proposed   # proposed | accepted | superseded
date: YYYY-MM-DD   # optional
superseded-by:
---

# ADR-NNNN: (decision title, stated as a choice made)

<!-- FIXED: the handling intro, the first line under the title. The folder's pointer line
in the root file says how a decision changes. Delete these comments before commit. -->
How to edit: this record states one decision as it stands. Keep it to a page; what a capability promises belongs in its spec, and how a system works in its design doc.

## Context

(What forces a decision: the constraints and the problem, written so that a reader without this session's context sees why it came up.)

## Options considered

1. **(Option A)**: (what it is and its main trade-off, one line)
2. **(Option B)**: (one line; a former choice moves here with the reason it lost)

## Decision

(The choice in one or two sentences, active voice: "We use X for Y.")

(Why this option won: the decisive argument, not every trade-off again.)

## Consequences

(What becomes easier, what becomes harder, what follow-up work this creates. A section with only upsides is unfinished.)
