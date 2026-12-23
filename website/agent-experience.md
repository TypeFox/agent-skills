# Agent Experience

Make a code repository workable for coding agents and keep its agent docs small and true: verified commands, checks whose messages tell the agent what to do instead, a short AGENTS.md, and only the documents the project can justify.

Source: [skills/agent-experience](https://github.com/TypeFox/agent-skills/tree/main/skills/agent-experience)

## Install

```sh
npx skills add TypeFox/agent-skills -s agent-experience
```

The skill checks the docs that agents read with the npm package [check-agent-docs](https://www.npmjs.com/package/check-agent-docs), which it starts through `npx`. This needs Node 20 or later.

## Background

Agent Experience (AX) is how well a coding agent can find its way in a repository, check its own work, and change it safely. The article [How to architect software projects for AI agents](https://www.typefox.io/blog/software-projects-for-ai-agents/) introduces the topic. In short:

- An agent starts every task from scratch. What it needs and cannot work out from the code has to be written down, and whatever it always loads is paid for on every task.
- A well-prepared repository works like a control system. Guides (AGENTS.md, a task runner, scaffolding) steer the agent before it acts. Sensors (type checks, linters, tests, structural rules, review passes) check the result afterwards. Without guides the agent repeats its mistakes, and without sensors nothing shows whether the rules were followed.
- A mistake an agent makes says something about the repository: context is missing, context is wrong, or the code misleads. The fix takes the strongest form that fits: clearer code first, then a check, and a line of prose last.

*Agent docs* are the prose an agent reads to work in the repository: AGENTS.md, its counterpart for each agent tool, the documents it points to, and the repository's own skills. User documentation is not meant here.

The goal: an agent gets a real ticket, works without human help, passes all checks, and produces a change your reviewers accept, while the agent docs stay true and within their size budget.

## Usage

The skill activates when you ask to make a repository agent-ready, to set up a new project for agent-first development, or to create, review, shrink or clean up AGENTS.md, CLAUDE.md or other agent docs. It also activates when an agent keeps making the same mistake or ignores its rules and checks, and on questions about what to tell agents and where. It picks one of five modes from your request. For anything beyond a question or a small edit, it says which mode it chose and what it will deliver before it starts. Mention which coding agents your team uses (Claude Code, Codex, Copilot, Cursor, ...) so that the instructions reach each of them.

### Retrofit: an existing codebase without agent setup

> Make this repo agent-ready. We use Claude Code, and a few teammates use Copilot.

The skill works through these steps:

1. **Scope.** States what it will deliver and for which agent tools, and establishes where agent docs live and who reviews changes.
2. **Inventory.** Finds the instruction files, docs, commands and checks the repository already has. Rules that nothing enforces, and checks that cannot fire or that everybody ignores, show what needs work.
3. **Run the commands.** Runs every documented command in the order a fresh checkout needs and records which ones work, with their timings.
4. **Draft.** Writes a first AGENTS.md from what the repository shows. Everything the repository cannot answer is marked as an open question instead of guessed.
5. **Interview.** Proposes what the setup would leave in the repository, for you to accept or change, and asks the open questions, each with a suggested answer.
6. **Build.** Writes AGENTS.md and a pointer file for each agent tool, wires the checks, each with a message that tells the agent what to do instead, and writes the documents you accepted and no others.
7. **Prove and hand over.** Shows that every new check fires, runs the whole verification on the final state, and lists what was left, what was removed, and what is still open.

If you will not be there to answer, say so in your request, or run the skill headless. It then builds what needs no decision from you and delivers its proposals and open questions as one list.

### Greenfield: a new project, no code yet

> I'm starting a new project where coding agents will write most of the code and we mostly review. Set up the foundations for agent-first development.

With no code to look at, the skill starts with the interview. What the product is for, the stack, the shape of the system and its module boundaries are your decisions: the skill recommends, and it scaffolds nothing until you have answered. If you are not there to answer, it writes down the open questions and stops. From the answers it sets up the scaffold of your stack, one bootstrap command and a task runner, fast checks that run while the agent works (type check, lint, a smoke test, a secrets scan), the module boundaries as import rules, and AGENTS.md. It prepares the repository around the scaffold and does not build the application: at most a placeholder that the checks can run against.

### Steer: one mistake, or one document

> Agents keep constructing their own HTTP client instead of using our wrapper in `lib/http`. That was the third time this month.

> We decided this week to take our exchange rates from the treasury API. Write that down as an ADR.

For a mistake, the skill establishes what happened and how often. One harmless occurrence gets its instance fixed and no rule, because every later session would pay for the rule. A mistake that recurred or would be costly gets the strongest fix that fits, preferably a check in a tool the repository already runs, and the prose that the check replaces is deleted.

For a document, the skill says what it would prevent and offers the forms that could carry the content, with a recommendation: no document, a check or a code comment, a statement in an existing document, or the new document. It writes only on your yes. A document you asked for outright is written in the shape of its kind and gets one pointer line in AGENTS.md.

### Improve: a setup has grown, drifted or stopped working

> A teammate generated our AGENTS.md with an AI tool months ago. It is huge, agents ignore half of it, and parts are wrong. Review it and fix it.

The skill runs every documented command and the doc check, and repairs checks that are ignored or pass without checking anything. Every statement in the docs then gets one outcome: keep, update, consolidate, replace, delete, or move into a stronger form such as a check. You get the findings before the first edit. The edits go item by item and no file is rewritten whole, so statements that are true stay as they are. Several instruction files that have drifted apart are a finding in themselves: AGENTS.md becomes the source, and the others point to it.

### Consult: a question or one small edit

> What belongs in AGENTS.md, and what does not?

> Add the release commands to AGENTS.md.

No steps and no interview. Questions about your own project are answered after a look at the repository. A small edit follows the same rules as a full setup: a command is run before it is written down, and CLAUDE.md stays a one-line import of AGENTS.md. A bigger problem met on the way, such as documented commands that do not run, is named and offered as further work instead of started.

## What the skill leaves in your repository

Most later sessions run without this skill, so everything that should hold later is left in the repository, as a line or as a check:

- **AGENTS.md** with the commands (all verified by running them), the purpose of the main directories, the conventions no tool enforces, the boundaries, and what counts as done. Every line must prevent a mistake an agent would otherwise make; everything else is left out.
- **A pointer file for each agent tool.** AGENTS.md is the one source. Claude Code gets a `CLAUDE.md` that holds only `@AGENTS.md`, and other tools get a similar one-line pointer where they need one.
- **One verification command** that runs the fast checks. A check the skill wired says in its message what is wrong, why the rule exists, and what to do instead.
- **Three doc rules** in AGENTS.md that tell every later session how to treat the agent docs:
  1. When a change makes a statement false, correct it in the same change.
  2. Improve what the docs already say without asking. Anything substantially new (a document, a section, a rule) needs your yes or a reviewer's.
  3. Where a statement disagrees with the code and the task concerns neither, change neither and report the mismatch.
- **The doc check** in the verification command and in CI. It fails on dead commands, paths and links in the agent docs, on docs over their size budget, on a document that nothing points to, and on a copied instruction file. It warns on a dated or amendment section, and you decide whether a warning fails the run. Where your repository does not use Node yet, the skill says so and offers a small size test instead. The package's [README](https://github.com/TypeFox/agent-skills/tree/main/packages/check-agent-docs) lists every check.

**Documents.** No document beyond AGENTS.md is created by default. The skill proposes one when it finds evidence that the project needs it, and writes it when you agree: `ARCHITECTURE.md` for boundaries the code cannot show, an architecture decision record (ADR) for a decision that is hard to reverse, a product spec for what a capability promises, a design doc for how a system works. They go to `docs/` when that folder is free; where it holds your user manual, you decide the place. Each document says what is true now, and AGENTS.md points to it with a line that says what it holds and what stays out.

**Size budgets.** The doc check counts the agent docs in bytes, once for what every session loads and once for all of them. The skill proposes a budget for each from the measured size, and you decide the values. An agent does not raise a budget on its own: it leaves the new text out or proposes a new value.

**Plans.** Where work spans several sessions, the plan of a task lives by default in a `.plan/` folder that git ignores. It ends with its task: what is still true moves to where it belongs, and the plan is deleted or closed.

The complete rules are in the skill's references: [root-file.md](https://github.com/TypeFox/agent-skills/blob/main/skills/agent-experience/references/root-file.md) for AGENTS.md and its pointer files, [documents.md](https://github.com/TypeFox/agent-skills/blob/main/skills/agent-experience/references/documents.md) for the documents beyond it, and [sensors.md](https://github.com/TypeFox/agent-skills/blob/main/skills/agent-experience/references/sensors.md) for checks and their messages.
