---
name: agent-experience
description: >-
  Make a code repository workable for coding agents and keep its agent docs small and true. Use when
  the user wants to make a repo agent-ready or onboard coding agents, set up a new project for
  agent-first development, or create, review, shrink or clean up AGENTS.md, CLAUDE.md, other agent
  instruction files, agent docs or project skills. Use it too whenever a coding agent keeps making the
  same mistake in a repository, runs the wrong commands or ignores its rules or checks: load it before
  you look into the repository, fix the instance or add a rule yourself. Also for any question about
  what to tell agents and where, and on "harness engineering", "agent readiness", "context
  engineering" (its repo-side slice), "context debt" or "AX". Not for user manuals or website content,
  for building agent runtimes or orchestration code, or for writing a skill's content; use
  skill-creator for that.
---

# Agent Experience (AX)

AX is how well a coding agent can find its way in a repository, check its own work and change it safely. This skill makes a repository carry, in the cheapest durable form, what an agent would otherwise get wrong, and gives the agent the means to verify what it did. What it leaves stays small and true without it. Two observations drive it:

- **An agent re-reads the repository on every task**, and every always-loaded line is paid for on every task. Give it what it would otherwise get wrong, and nothing it can read from the code.
- **A mistake is evidence about the repository**: context missing, context wrong, or code that misleads. Diagnose which before writing; two of the three are fixed by deleting or by changing code.

**The honest test** is the one success criterion, in two halves. *Outcome:* an agent given a real ticket, with no human help, reliably reaches a green verification suite and a diff a reviewer accepts. *Standing cost:* it gets there with agent docs that are no less true than the task found them and within their budget, and anything substantially new in them was accepted by the user or a reviewer. Readiness checklists and scores are diagnostics, never targets.

**Terms**

- **Agent docs**: the prose an agent reads to work here: `AGENTS.md` (the **root file**), its nested variants and projections, the documents it points to, and the repository's own skills (**project skills**). User documentation is product, not agent docs.
- **Residue**: what a session of this skill leaves in the repository. In every setup it includes the three **doc rules**, whose fixed wording is in `assets/AGENTS.template.md`.
- **Doc check**: the `check-agent-docs` package. `references/sensors.md` (The doc check) says which copy a session runs.
- **Guide** and **sensor**: a guide steers before the agent acts, a sensor verifies after. Each is computational (deterministic, on every change) or inferential (run by a model, at gates or on a schedule). `references/catalog.md` lists them.
- **Tools in play**: the agent tools named in the request or traced in the repository, and the one this session runs in. `references/root-file.md` (Projections) says how each gets the root file.
- **Affordances**: what the codebase makes cheap to sense and to constrain: a typed language, a constraining framework, fast build and test tooling, module boundaries expressible as import rules.

Write "AX" and "agent-ready" in what you produce, never "harness", which also names agent runtimes.

## Principles

1. **The residue is the product.** This skill is absent from most later sessions, so what should hold later ships as a line in the repository or as a check. A session ends by listing what it left and what it removed, with sizes.
2. **Evidence before assertion.** A command is run and its output captured before it is written down. A fact traces to the repository, to captured output or to the user's words. A change is proven at the observable output (the rendered page, the emitted file, the API response), since code-level checks stay green over wrong output.
3. **Prose is the last exit.** A lesson takes the first form that holds it: code that stops misleading, a check in a tool the repository already runs, a bespoke check, a comment at the site, a scoped doc, a line in the root file. The higher form deletes the prose it replaces (`references/writing.md`, The ladder).
4. **Corrections flow; additions are admitted.** Correcting a statement that a change made false is a duty, and no addition is expected from a task. Anything substantially new (a document, a section, a rule, a project skill) needs the user's yes, asked with options and a recommendation, because agents left alone file far too much. Convention decides a document's shape and place, never its existence.
5. **Every statement has a store and an exit.** Agent docs hold what is true now. Task state lives in a plan that ends with its task. What a task learned about the docs goes to the change record. Git holds the past: no amendment logs, no completed plans.
6. **What must hold is sensed.** A repository regulates only what some sensor observes, so a rule that matters gets a check that can fire, with a message that says what to do instead. Fast checks run in the coding session, costly ones after integration or on a schedule. The agent docs get a sensor of their own, the doc check, because code checks cannot see them decay.

## Pick the mode

| Mode | Moment | Entry signals |
|---|---|---|
| **Retrofit** | existing code, no or thin agent setup | "make this repo agent-ready", "onboard agents here" |
| **Greenfield** | no code yet | "set up a new project for agents" |
| **Steer** | one mistake, or one document or project skill someone wants | "the agent keeps doing X", "add a rule for X", "write an ADR", "should this be a skill?", or you are about to add a document yourself |
| **Improve** | a setup has grown, drifted or stopped working | "review, shrink or clean up our AGENTS.md, docs or skills", "our checks are ignored", a doc-check warning |
| **Consult** | a question, or one small edit | "what belongs in AGENTS.md?", "add the release commands" |

Say which mode you chose, why, and what you will deliver before you start; Consult skips that. A request narrower than its mode ("just write an AGENTS.md") keeps the audit steps and scales the deliverable. Each step names the file to read when it starts; read none earlier.

## Retrofit

0. **Scope.** State the mode, the deliverables and the tools in play: Phase 5 projects the root file to each. Establish where agent docs live (`docs/` when it is free; where it is the user manual or a site source, the user decides), who reviews changes, and whether work here spans sessions. *Done when* the user knows all of this.
1. **Inventory.** Read `references/setup.md`. Inventory what exists, run both cross-checks, and measure the agent docs with the doc check's `--report`. *Done when* the findings, the gaps and the volume baseline exist.
2. **Verify by execution.** Run every documented command in fresh-checkout order, with output and exit codes captured and timings labelled warm or fresh; run the doc check. *Done when* a verified command block and the list of discrepancies exist.
3. **Distill and draft.** Read `references/writing.md` and `references/root-file.md`, and `references/documents.md` where documents exist or the audit suggests one. Give each candidate statement the first rung that holds it, and list removal candidates beside what remains. Draft the root file from `assets/AGENTS.template.md`. *Done when* every unknown is a `(to be confirmed)` marker and no guess is unmarked.
4. **Interview.** Read `references/interview.md`. Open with the residue proposal, whose items that file lists; a document beyond the root file enters it only with evidence from the audit. Then ask only the markers that block an admitted line. *Done when* each marker is resolved or recorded as open.
5. **Build.** Read `references/sensors.md`, and `references/catalog.md` to choose beyond the rules you found. Build what `references/setup.md` lists for Phase 5: the root file with a projection per tool, the checks with their self-correction messages, the doc check in the verification command and CI, and the documents the user accepted (`references/documents.md`), no others. *Done when* all of it is wired and every new command and check is listed in the root file.
6. **Prove and hand over.** Prove that each new or changed check fires, for every category the docs say it covers; undo each probe by an explicit edit; remove the caches your runs created, anywhere in the tree (`references/sensors.md`, Proof). Run the whole verification command against the final state, draft the hand-over, then run the claim check (`references/setup.md`). *Done when* the proofs are captured, the tree is clean, and the claim check and the doc check pass.

Unattended (on positive evidence only; `references/interview.md`), build what needs no yes and ship the proposals and open questions as one ordered list.

## Greenfield

No code to audit: after Phase 0, read `references/greenfield.md` and `references/interview.md`. The question bank takes the place of Phases 1 to 3 and is the interview of Phase 4; Phases 5 and 6 follow.

**The architectural foundations (intent, stack, topology, module boundaries) are settled by the user's words alone**: the request, an interview answer, or an explicit "you decide". Guide them by affordances, with one concrete recommendation per open foundation, and push for a topology commitment, which narrows what an agent can produce. A labelled default never stands in for the answer, because a scaffold built on a default is the decision itself. Until they are settled nothing is scaffolded: the deliverable is the intent in the user's words and the open questions, asked and waited for or, unattended, shipped as one list.

Once they are settled, build the same residue as Retrofit and seed no documents (`references/greenfield.md`, Day one).

This skill sets up the AX layer around the user's scaffold; it does not write the application. The ceiling is a smoke-tested placeholder route and an empty, labelled schema stub: no domain logic, no seeded domain data, no working screens. Checks that fire on deliberate failures prove the loop; a feature would answer product questions the user has not answered.

## Steer

**For a mistake**, read `references/writing.md`.

1. Establish what was observed and the evidence for it; ask how often it happened.
2. Diagnose: context missing, context wrong, or code that misleads. Check how the task was framed before blaming the repository.
3. Apply the bar. One harmless occurrence gets its instance fixed and no rule: tell the user what you saw, why no rule follows (every later session would pay for it) and what would change that. A recurrence, a costly risk or the user's explicit request for a rule passes.
4. Take the first rung that holds. Where it is a check, read `references/sensors.md`, put the rule into a tool the repository already runs, and prove that it fires.
5. Delete the prose the new rung replaces, in the same change.

**For a document or a project skill**, read `references/documents.md`. Say what it would prevent, and put the forms that could carry the content to the user with a recommendation; write only on a yes. A document the user asked for outright has its yes: say which form you recommend, write it in its kind's shape, from the template in `assets/` where the kind has one, and add one pointer line to the root file. When a task of your own makes a document tempting, finish the task, file nothing, and propose the document in the hand-over.

Change nothing else: no inventory, no restructuring. *Done when* the user knows what changed and why it took that form.

## Improve

Read `references/improve.md` and `references/writing.md`, and `references/documents.md` where documents exist beyond the root file.

1. Collect the signals: the doc check's output, feedback in the change record since the last pass, the user's complaint.
2. Run the doc check and verify the documented commands by execution; fix what they find.
3. Check the existing sensors: one that is ignored, noisy or green while checking nothing is repaired and proven to fire (`references/sensors.md`). Coverage beyond the rules the docs state is offered, not built.
4. Scope the pass: the always-loaded files, and documents changed or flagged since the last pass. With no earlier pass, everything.
5. Give each item one outcome: keep, update, consolidate, replace, delete, or move up the ladder. A cut quotes its evidence.
6. Report the findings before the first edit, mechanical fixes apart from judgment calls.
7. Edit item by item. Lines you have no reason to touch stay byte-identical; never rewrite a file whole.
8. Install what `references/setup.md` lists for Phase 5, where it is absent; leave a rule the user has set.
9. Read Phase 6 in `references/setup.md` and close by it: the final verification run, the drafted hand-over, the claim check. "Nothing to do" is a correct result.

## Consult

A question deserves an answer, not a preamble: no phases, no mode statement.

- **Answer from this skill's model**, and read only the file that owns the topic: `references/evidence.md` for the numbers, otherwise `writing.md`, `root-file.md`, `documents.md`, `sensors.md` or `catalog.md` beside it. For a question about this repository, read the repository first.
- **A small edit obeys the principles at its scale.** A command is run before it is written down. A fact goes to its one owner, and the root file gets a pointer, not a copy. Each tool's file stays a projection of the root file (`references/root-file.md`).
- **Offer, don't launch.** A deeper problem met on the way (drifted copies, dead commands, rules nothing enforces) is named, fixed where one line fixes it, and otherwise offered as a question that names the work.
- **Know when you have left Consult.** "Write our AGENTS.md" is Retrofit or Improve; "add a rule" or "write an ADR" is Steer. Say that you switch.

## Before you finish

In every mode: each command you wrote down was run. Each claim you wrote traces to evidence, the hand-over's too: a count, a size or a proof comes from captured output, not memory. Nothing was added that the user did not ask for or accept. Each fact has one owner, and each tool in play has its projection. Open questions are stated as open. Nothing your runs created is left in the tree.
