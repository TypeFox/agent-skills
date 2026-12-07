# The root file and its projections

`AGENTS.md` at the repository root is the context every session starts from: plain Markdown without a schema. It carries what must not be skipped and points to everything else. What may be written into it is `writing.md`'s subject; this file owns its content model and how each tool comes to read it.

## Content model, in leverage order

When the file has to shrink, cut from the bottom.

1. **Snapshot**: one to three sentences: what this is, the stack with the major version of each tool as installed, the package manager.
2. **Commands**: exact and copy-pasteable, each one run before it is written down: install, dev (ports, prerequisite services), test, single test, lint, typecheck, build, migrate where there are migrations, and the verification command that "done" requires. A timing where it changes what an agent should run ("full suite about 4 min; run one test while iterating"). Name the tooling choice an agent would not guess (uv, not pip). Where a task runner fronts the verbs, cite its targets (`make test`, never the invocation underneath), so that one documented way per verb survives. This is the section with a measured effect on what an agent runs (`evidence.md`).
3. **The why**: the purpose of the project and its key parts. In a monorepo, name the apps, packages and services.
4. **Layout by purpose**: one line per directory purpose ("`src/services/`: business logic; keep handlers thin"), key entry files, the canonical utility ("use the typed client in `src/api/client.ts`, not raw fetch"). Purposes are stable; file trees drift.
5. **Conventions that no tool enforces**: each with its alternative and its reason (`writing.md`, What goes on the line).
6. **Boundaries and definition of done**: files never to touch, generated directories, migration rules, the secrets policy, destructive commands; the proof required before a task is called complete; the couplings that hold here, each a requirement that can be checked ("a bugfix includes a regression test"), never hedged advice. A coupling that neither the repository nor the user confirms is a marker, not a line. Then the doc rules, in the template's fixed wording, and where the repository has user documentation, the line that couples a user-facing change to it.
7. **PR and commit conventions**: title format, commit style, what to exclude.
8. **Pointers**: one line per document or folder that exists, each carrying its target's contract (`documents.md`, Pointer lines). Never point at a skill installed in the agent, this one included: a session in another tool cannot follow the line.

## Drafting

1. Start from `assets/AGENTS.template.md`. Its comments mark fixed wording, examples and the parts installed only under a condition.
2. Fill a line only from a verified fact: a command that was run, a file that was read, the user's words. Everything else is a `(to be confirmed)` marker for the interview.
3. Delete each section that would only restate an ecosystem default, and every comment and placeholder before commit.
4. Never ship raw generation: the output of a tool's init command, like this template, is a draft to be edited against the repository.

## Projections

One source, projected to each tool in play. A copy drifts from its source whatever its header promises.

- **`AGENTS.md` is the source.** Codex and Cursor read it natively and need nothing else.
- **Claude Code** reads `CLAUDE.md`, and reads a root `AGENTS.md` directly only where no `CLAUDE.md` sits at or above the working directory (version 2.1.277 or later). Create a `CLAUDE.md` that holds exactly `@AGENTS.md`: the import also serves the sessions that cannot load `AGENTS.md` themselves, and it never loads the file twice. Notes that concern Claude Code alone may follow the import. A symlink works too, where every checkout supports one: on Windows it needs Developer Mode or administrator rights, and Git's `core.symlinks`.
- **Copilot**: its cloud agent, and code review on GitHub.com, read `AGENTS.md`; Copilot Chat on GitHub.com and in Visual Studio does not. Where Copilot is in play, `.github/copilot-instructions.md` holds one line: "Read AGENTS.md in the project root."
- **Gemini CLI** reads `GEMINI.md` unless its `context.fileName` setting names `AGENTS.md`. Give it that setting, or a `GEMINI.md` that holds `@AGENTS.md`.
- **Any other tool**: an import where the tool supports one, otherwise the one-line pointer.
- **Several divergent instruction files are a finding.** Make `AGENTS.md` the source, merge what is distinct, and turn the others into projections. A fact that lived in only one of them must survive the merge.

The doc check fails an instruction file that holds another's body.

## Nested files and scoped rules

A nested `AGENTS.md` per package carries that package's commands and conventions; the root keeps what is cross-cutting.

| Tool | When a nested file loads |
|---|---|
| Claude Code | A nested `CLAUDE.md` loads once Claude reads, writes or edits a file in that directory. A bare nested `AGENTS.md` loads only where no `CLAUDE.md` sits at or above the working directory |
| Codex | Builds its chain once at start, from the project root down to the working directory, up to 32 KiB (`project_doc_max_bytes`). A nested file elsewhere is never loaded |
| Copilot | The nearest `AGENTS.md` in the directory tree takes precedence |
| Cursor | A nested `AGENTS.md` applies to work on files in its directory and below |

So pair every nested `AGENTS.md` with a `CLAUDE.md` projection, and place nothing in a nested file that every task must follow: none of these tools loads it for work elsewhere.

A rule that holds for part of the tree can also be path-scoped, in one tool each: `.claude/rules/*.md` with `paths:`, `.cursor/rules/*.mdc` with `globs:`, `.github/instructions/*.instructions.md` with `applyTo:`.

## Where each tool finds project skills

| Tool | Folders |
|---|---|
| Claude Code | `.claude/skills/` |
| Codex | `.agents/skills/` |
| Copilot | `.github/skills/`, `.claude/skills/`, `.agents/skills/` |
| Cursor | `.agents/skills/`, `.cursor/skills/`, and `.claude/skills/` for compatibility |
| Gemini CLI | `.gemini/skills/`, `.agents/skills/` |

A skill exists once: where Claude Code and another tool are in play, keep it in one folder and link the other to it. The doc check reads `.claude/skills` and `.agents/skills`, or the folders named with `--skills-dir` in their place.

## Sources

- The format: https://agents.md
- Claude Code, instruction files and rules: https://code.claude.com/docs/en/memory; skills: https://code.claude.com/docs/en/skills
- Codex: https://developers.openai.com/codex/guides/agents-md and https://developers.openai.com/codex/skills
- Copilot: https://docs.github.com/en/copilot/reference/custom-instructions-support and https://docs.github.com/en/copilot/concepts/customizations/agent-skills
- Cursor, documented as the Agents Window of Grok Build, which the rows above describe: https://cursor.com/docs/rules and https://cursor.com/docs/skills
- Gemini CLI: https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md and https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/skills.md
- Skill folders across tools: https://agentskills.io/client-implementation/adding-skills-support
