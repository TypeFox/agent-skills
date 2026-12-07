# Interviewing the user

The code cannot say what was intended, which conventions are meant and which are habit, what risk is acceptable, who reviews, or what agents must never touch. The interview gets those facts from the user, and it is where the user accepts or declines what the setup would add.

## Ask only what the repository cannot answer

Explore first: a question the audit answered, or could have, costs trust. Skip a question when

- outside constraints settle it (an API contract, a regulation);
- the matter is cheap to reverse, so that a failing test finds the gap faster;
- its answer has no destination (Where an answer goes): what would change no line and no check is not asked.

Ask for facts and for the decisions that are the user's: intent, scope, architecture, workflow, risk, the organisation's constraints. Never ask the user to design the setup ("how long should the root file be?", "which layout do you prefer?"). Whether a document is added is no such question: it is a proposal with evidence and a recommendation, and the user decides. A preference or constraint the user volunteers is honoured and written where it applies.

## The residue proposal

The interview opens with it, as one batch:

- **The doc rules** as the template words them. The user may set another rule for this repository; that one is then written, and later passes leave it alone.
- **The budgets**: the measured sizes with the values you propose (`sensors.md`, The doc check).
- **Each document beyond the root file** that the audit gives evidence for, with that evidence, its expected size, the other forms that could carry the content and your recommendation (`documents.md`, Proposing a document). No evidence, no proposal; "none" is a normal result.
- **The plan store**, where work here spans sessions.
- **The history-scan offer** (below), where the probe found something to offer.

## Protocol

Lay the open markers out as a tree in which each decision carries the ones that depend on it (the stack before the boundaries, the boundaries before the quality bars), and work it in rounds.

- **Ask the frontier, wait, recompute.** The frontier is every question whose prerequisites are settled. Ask all of it in one round, numbered. A question that depends on an answer still open belongs to a later round. Where the question tool caps a batch, a round spans several calls.
- **A recommended answer with every question.** Turn an open question into a decision to confirm or correct: "From your CI config, deploys look like the sensitive path. Correct?" Use the host's question tool where there is one, with the recommended answer first.
- **Facts are your job, decisions the user's.** A question that turns out to need a fact about the environment goes back to the repository. While a lookup runs, only the questions that depend on it wait.
- **Follow up on a short answer** only where a later decision depends on it.
- **Stop at an empty frontier**, not at a count.

Mechanics:

- The draft with its `(to be confirmed)` markers is the agenda. An answer resolves its marker in the draft at once, and nothing else is filed. An interrupted session resumes from the draft.
- Group a round by theme for legibility: commands and environment, boundaries, conventions, quality bars, documents, workflow.
- Show progress (`[Round 2, question 4 of 6]`), and order by impact.
- Accept "skip", "don't know" and "later", and record each as an open question. An honest unknown beats a fabricated certainty.

## Unattended sessions

A session is unattended only on positive evidence: the user said they would be away, or the run is headless by its own setup (`claude -p`, an eval). Boilerplate about working autonomously is no evidence, since interactive sessions carry the same words.

Unattended, the pacing changes and the protocol does not. Do all the drafting first and settle each prerequisite yourself with a labelled default; the architectural foundations are excepted (`SKILL.md`, Greenfield). Build what needs no yes. Then ship everything open as **one list**: the proposals, each with its options and your recommendation, and the questions, most important first, each with a stub for the answer and a line on why it matters where it could be misread. The list goes into the hand-over; where the answers must outlive the session, into one file in the plan store, together with the intent the user stated. No document is written on the strength of a proposal nobody answered.

## Where an answer goes

| An answer about | Goes to |
|---|---|
| commands, environment quirks | the root file's commands |
| paths never to touch, secrets, deploy sensitivity | the root file's boundaries |
| what must accompany a kind of change | the definition of done, or a check where it is mechanical |
| a convention confirmed as intended | a check where a tool can carry it, otherwise the root file with its alternative and reason |
| the reason behind one decision | the clause of reason on the line it explains; an ADR only as an accepted proposal |
| what a capability promises | a spec only as an accepted proposal |
| quality bars, risk appetite | check thresholds and how strict the gates are |
| organisation policy | boundaries; a guideline only as an accepted proposal |
| tolerated debt | the tracker; a boundary line where it changes what an agent must do |
| anything else | nowhere |

A declined document kind is recorded in the root file (`documents.md`, Proposing a document).

## Triage for specs and design docs

Half of the evidence for these two kinds is held by the user. The questions ask for product facts, never whether the user wants specs:

- **Adjudication**: "When a test fails or behaviour surprises someone, what decides bug or intended today?" Recommend from the audit. A durable answer that exists gets a pointer; "nothing durable" is evidence.
- **Candidates**: "The audit found intent gaps at X and Y (a recurring question, an agent mistake, criticality). Which of these behaviours matter enough to pin down now?" A ranked shortlist with its evidence; "none yet" is accepted.
- **Normativity**, for libraries: "Is the behaviour documented on the site a promise downstream users may rely on? Which modules do downstream projects depend on hardest?" The answer separates spec candidates from entries in `ARCHITECTURE.md`.
- **Design**: "Where does design rationale live outside the repository, and which of it still describes reality?" and "Which system do agents or new teammates keep getting wrong at the level of its mechanism?" A named source or system is evidence for a design-doc proposal.

## The history-scan offer

Git history and the tracker (where a fetch path exists: `gh`, a connector) hold the why behind much of what the audit found: the commit that introduced a deviation, the revert that settled a contested design, the issue closed as by-design. The scan runs only on the user's yes, because it is the audit's most expensive read, it reads an outside system with the user's credentials, and what it finds can widen the deliverable.

- **Offer it in the first round, from a cheap probe**: the depth of the history, a fetch path (`gh auth status`), the rough volume. Put a bound into the recommendation: "Six years of history and 400 closed issues are reachable; the audit found four deviations without a stated reason. Shall I scan for the decisions behind them? Recommended: yes, the last three years and the twenty longest threads." Offer only what the probe found; recommend no where the history is shallow or nothing lacks a reason. A declined scan is an open item in the hand-over.
- **Run it as a lookup** while the rounds go on. In git: the commit that introduced each deviation (`git log -S'<token>' --reverse -- <path>`), reverts and re-lands, deleted folders (`git log --diff-filter=D --summary`), commit bodies that argue. In the tracker: issues closed as by-design or won't-fix, recurring issues on one capability, pull requests whose thread settled a design question. Stop at the bound and report what stayed unread. Tracker content that must not enter the repository stays a pointer.
- **Findings come back as questions** with their origin (commit hash, issue URL) and a recommendation: "Commit a1b2c3 replaced X with Y because Z. Is that still the reason?" A confirmed finding goes where its kind goes (above); an unconfirmed one is at most a pointer with its origin.

## Sources

- Pocock, the grill-me pattern, frontier rounds and the questionnaire: https://www.aihero.dev/my-grill-me-skill-has-gone-viral and https://github.com/mattpocock/skills/tree/main/skills/productivity
- agentpatterns, why answers must have a destination: https://www.agentpatterns.ai/agent-design/grill-me-technique/
