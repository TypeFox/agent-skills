# check-agent-docs

Checks the docs a coding agent reads in a repository: `AGENTS.md`, `CLAUDE.md` and their variants, the documents under `docs/`, and project skills. An agent copies a command from these files verbatim and follows a path literally. Nothing executes prose, so a renamed script or a removed make target stays in the docs until a session runs into it. The docs also only grow: each session adds a paragraph, and no session notices the copy, the orphaned file or the dated addendum it leaves behind. This check finds both kinds of fault mechanically.

It needs Node 20 or later. The checks on a change also need git.

In a repository with a `package.json`, install it as a dev dependency. The repository's lock file then fixes the checker and the libraries it uses, and an update arrives as a change to that file:

```sh
npm install --save-dev check-agent-docs
npx --no-install check-agent-docs             # check the repository in the current directory
npx --no-install check-agent-docs path/to/repo
npx --no-install check-agent-docs AGENTS.md docs/ARCHITECTURE.md   # check what specific files cite
```

`--no-install` keeps `npx` from downloading anything: where the dependencies are not installed, the call fails instead of fetching a copy the lock file does not know. Write the flag as shown. After its newer spelling `--no`, `npx` takes the command's name for the flag's value and reads the options that follow as npm's own: npm 10 then drops `--strict` without a word, and npm 12 refuses the call. `npx --no -- check-agent-docs` and `npm exec --no -- check-agent-docs` are safe too. With yarn, `yarn run check-agent-docs` runs the installed copy.

In a repository without a `package.json`, call an exact version in the verification command and the CI job, so that every session and every CI run uses the same checks:

```sh
npx check-agent-docs@0.1.3
```

## What a doc cites

Each finding is an error unless the list says otherwise. A warning fails the run only under `--strict`. The name in brackets is the rule's id.

- **Task-runner commands** [`task-runner`]. `npm run X`, `npm test`, `npm start` and their `yarn` and `pnpm` forms name a script that `package.json` has. The workspace forms (`npm run X -w ws`, `pnpm --filter ws run X`, `yarn workspace ws run X` and yarn's shorthand `yarn workspace ws X`) are resolved against the named workspace. A yarn workspace name that matches no package is an error. A shorthand token that is neither a script nor a binary that can be found is a warning, because the binary may not be installed here. `make X` and `just X` name a target or recipe that exists. A runner command with no manifest beside the doc or at the root is a warning.
- **Paths** [`path`]. A path with a slash in a code span exists, relative to the repository root or to the doc. So does the file that `python foo.py`, `node foo.js`, `bash foo.sh` or `./foo` runs.
- **Cross-repository references** [`cross-repo`]. `repo:path`, in a code span or as a link target, resolves inside a sibling checkout `../repo` when there is one, and is skipped otherwise.
- **Markdown links** [`link`]. A relative link target exists.
- **Anchors** [`anchor`]. `[text](#section)` matches a heading or an explicit id in the same file.
- **Prose pointers** [`prose-pointer`]. "See the open questions below" points at content that exists in that direction. It is flagged only when none of the pointer's significant words occurs there.
- **Universal claims about a directory** [`universal-claim`] (warning). "One test file per `src/` module" cannot be decided by a machine. The shape is reported: a quantifier, a claim verb, and a directory cited in the clause that the quantifier opens. A sentence with a modal before the claim verb ("every package under `packages/` must have a README") is a rule and is not reported. A claim that holds today is reported all the same, because nothing checks it again when an entry is added: it is restated as a rule, or without the quantifier as what was verified.
- **ADR lifecycle** [`adr-lifecycle`, `adr-reference`]. In the frontmatter of a file in an `adr/` folder, `status: superseded` and `superseded-by` appear together, and the target exists. A status other than `proposed`, `accepted` or `superseded` is a warning. An instruction file (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `AGENTS.override.md`) cites ADRs that exist in `docs/adr/` and are not superseded; a proposed one is a warning.
- **Executables in shell blocks** [`executable`] (warning). The first word of a command in a fenced shell block is on `PATH`. The environment that runs the check may differ from the one the docs describe, so `--strict` belongs where the documented tools are installed.

Each finding has three parts: what is wrong, why it matters, and what to do instead.

```
✖ AGENTS.md:12 — `npm run bild` — package.json has no script "bild" (closest existing: "build").
  Why this matters: agents copy commands from docs verbatim and follow paths literally; a dead reference sends every future session down a broken path before it writes any code.
  Fix: correct the doc to a script that exists, or add the missing script to package.json.
```

The matcher prefers a missed finding to a false one. It skips link syntax that a doc quotes in a code span. It skips tokens with placeholders (`<...>`, `{...}`, `$VAR`, `*`), URLs, absolute paths and paths under build-output directories (`dist/`, `build/`, `node_modules/` and similar). It does not judge a script against a workspace that is given as an absolute path or that climbs out with `..`. It skips a path whose first segment is not a directory of the repository, because `application/json` has the same shape. It skips an extension-less `./name` in prose that resolves nowhere, because that is how docs cite import specifiers; in command position `./name` is still judged. A bare filename without a slash (`Makefile`) is never checked.

A clean run therefore shows that nothing cited is verifiably dead. It does not show that the docs are complete. The summary line counts the tokens that were seen and not judged, and `--verbose` lists each one with the reason.

## The docs as a set

These checks run when the argument is a repository, not when single files are named.

- **Budgets** [`budget`]. Two sizes are counted in bytes. The *always-loaded set* is what every session reads before its task: the instruction files at the root, the files they import with `@path`, the rules under `.claude/rules/` that are not scoped to paths, and the descriptions of the project skills. *All agent docs* adds the instruction files in subdirectories, the scoped rules, every Markdown file under the agent-docs path, and the files of the skills. Each size fails against its own argument, `--budget-always-loaded` and `--budget-all`. Without the arguments the sizes are printed and nothing fails. Bytes are counted because line counts depend on wrapping, and sets because a limit per file moves text into the next file.
- **Reachability** [`unreachable-doc`]. Every Markdown file under the agent-docs path is reached by pointers that start at an instruction file or a project skill. A pointer is a link, or a path anywhere in the text that resolves; a reached document passes its own pointers on. A pointer to a folder reaches the files under it; `./` and `../` on their own name nothing and reach nothing. Findings are grouped by folder.
- **Plan files** [`tracked-plan`]. No file under the plan store (`.plan/`) is tracked by git. A plan is the state of one task: it is committed on a feature branch at most, and deleted by the branch's last commit. This finding has an exit status of its own, `3`, which the run returns only when nothing else fails. While the task runs, a session therefore still sees every other result.
- **Duplicate instruction files** [`duplicate-instructions`]. No instruction file holds the body of another. A second tool's file is a projection of the first: an import, a link or a one-line pointer. The test is conservative: at least five lines of content, and four fifths of the smaller file's lines found in the larger one.
- **Project skills** [`skill-frontmatter`, `skill-reference`, `duplicate-skill`]. A skill is a folder with a `SKILL.md` under `.claude/skills/` or `.agents/skills/`. Its frontmatter has a `name` equal to the folder's name and a `description` of at most 1,024 characters. A link in its Markdown files resolves, and so does a path in a code span that starts with `references/`, `scripts/` or `assets/`, the folders the skill specification names, where the skill has that folder. No skill holds the body of another; a second tool's folder is a link to the first.
- **Dated sections** [`dated-section`] (warning). No heading carries a date or opens a record of changes (`Amendments`, `Changelog`, `Revision history`). An agent doc says what holds now, and what changed and when is in git. Files in an `adr/`, `adrs/` or `decisions/` folder are exempt, since an ADR is a dated record by design.

A budget is the user's decision. When a set exceeds it, the message names the argument and gives two ways out: leave the new text out if the task does not need it, or propose a new value with the reason. It does not ask for existing text to be cut or moved to make room.

## What a change did

With git, the run compares the working tree with a base revision. The default base is `HEAD`, which measures the uncommitted work. `--base main` measures from the commit where the branch left `main`, so what `main` gained since does not count. In CI the base has to be fetched: a shallow clone holds the checked-out commit only.

Two things are printed, and neither fails the run:

```
Correction prompt — this change touches what these doc lines cite. Re-read each line against the change and correct it where it no longer holds; "still true" is a valid result.
  docs/adr/0004-inversify-version-alignment.md:23 — `^6.1.3` — the change removes this from the lines it edits
  docs/ARCHITECTURE.md:68 — `base/views/view.tsx` — the change edits this file
  docs/ARCHITECTURE.md:125 — `TYPES.Action` — the changed lines contain this

Agent docs: always loaded 7,818 bytes (±0), all 78,122 bytes (+639); change against main.
```

The correction prompt lists the doc lines that the change may have made untrue. A line qualifies when it cites a file the change edited, deleted or renamed, or when it names in a code span a symbol that the added or removed lines contain. The match is textual. A symbol is an identifier that cannot be an ordinary word (`EdgeRouterRegistry`, `MAX_SESSIONS`, `TYPES.Action`) or a literal with a digit (`^6.1.3`); a plain word in a code span (`render`) names nothing. Changes to docs, to other Markdown files and to lock files prompt nothing, and a doc line the change itself wrote is left out. The lines are ranked: a cited file that is gone, a symbol the change removed, a cited file the change edits, a symbol in the changed lines; within a group, the symbol that fewer doc lines cite comes first. Eight lines are printed, and `--verbose` lists all.

A doc line that states something in prose only, without a path or a symbol, is not found this way.

## The report

`--report` prints the sizes as a table and one line per hard failure, in place of the findings:

```
Agent docs, in bytes (change against main):
  kind                                 files    bytes  change
  instruction files, always loaded         2    7,818      ±0
  instruction files, loaded on demand      2    1,906      ±0
  docs/ (top level)                        1   23,662     +21
  docs/adr/                                8   21,378    +618
  docs/design-docs/                        4   23,358      ±0
  always loaded                                 7,818      ±0
  all agent docs                          17   78,122    +639

NOT DELIVERABLE [path] AGENTS.md:42 — `examples/lib/` — this path does not exist in the repo.
NOT DELIVERABLE [universal-claim] docs/ARCHITECTURE.md:73 — `One line per` — this generalizes over the contents of `packages/sprotty/src/features/` — a claim nothing here can decide, and the one self-review reliably waves through because it just wrote it.
Result: NOT DELIVERABLE — 2 hard failure(s). Run without --report for the fix of each.
```

The table has a line for each folder of the agent-docs path, and two for the project skills when there are any: their number with the bytes of their descriptions, and their files. A hard failure is every error, and every universal claim: it is a warning elsewhere, but until it is reworded, it says more than anybody has checked.

## Which files are checked

With a directory as argument, or with none, the check discovers:

- `AGENTS.md` and `CLAUDE.md` at any depth, and `AGENTS.override.md` and `GEMINI.md` at the root
- `.github/copilot-instructions.md` and `.claude/rules/*.md`
- every Markdown file under the agent-docs path, `docs/` unless `--docs-dir` names another
- for the checks on the docs as a set: `SKILL.md` of each project skill, the Markdown files beside it and those under its `references/`

Files under build-output directories are left out. So are files that git ignores, and files that match an `--exclude` glob. Files named on the command line are always checked. A repository whose only agent docs are project skills is checked and measured like any other.

If the filters remove every doc that was found, and no project skill is left, the run does not pass quietly: docs that were all gitignored are an error, and docs that were all excluded are a warning. A gate that discovers nothing would otherwise report success forever.

## What the check touches

The check only reads. It writes no file, makes no network request and runs nothing that a doc cites: a command is looked up in a manifest or on `PATH` and never started. The one program it starts is `git`, which it asks for the ignored and the tracked files and for the change against the base. These calls leave the repository as it is, `.git/index` included.

What it reads lies in the repository, or beside a file named on the command line. Where a doc cites a path that leads out of the repository, the check tests at most whether the path exists: a link that climbs out with `..`, or a `repo:path` reference into a sibling checkout. A doc or a skill folder that is a link is read where the link leads.

## Options

| Option | Effect |
|---|---|
| `--strict` | A warning fails the run. |
| `-v`, `--verbose` | Lists the tokens that were seen and not judged, and every line of the correction prompt. |
| `--exclude GLOB` | Skips discovered docs whose path, relative to the root, matches the glob. Repeatable. The syntax is that of [picomatch](https://github.com/micromatch/picomatch#globbing-features), and `*` also crosses `/`. Use it for fixtures that are broken on purpose. |
| `--require-docs` | Fails when no agent docs are found, or when none are left after filtering. Use it in CI, where losing the docs must not turn the gate green. |
| `--budget-always-loaded BYTES` | Fails when the always-loaded set holds more bytes. |
| `--budget-all BYTES` | Fails when all agent docs together hold more bytes. |
| `--base REV` | The revision a change is measured from. Default: `HEAD`. |
| `--report` | Prints the volume table and one `NOT DELIVERABLE` line per hard failure. |
| `--docs-dir DIR` | The agent-docs path, relative to the root. Default: `docs`. |
| `--plans-dir DIR` | The plan store. Default: `.plan`. |
| `--skills-dir DIR` | A folder of project skills. Repeatable. Default: `.claude/skills` and `.agents/skills`. |
| `--version`, `-h`, `--help` | Print the version or the usage. |

Exit status: `0` when the docs hold, `1` on at least one error, `2` on a usage error or when a doc or a manifest cannot be read, `3` when a plan file is still tracked and nothing else fails. A CI job that fails on any status other than `0` therefore fails the pull request while the plan is tracked.

## Development

The sources are TypeScript. Once the dependencies are installed they run without a build on Node 22.18 or later, so the checks can be tried from a clone:

```sh
npm ci
node src/cli.ts path/to/repo
npm run typecheck
npm test            # node:test, one file per area under test/
npm run build       # dist/, the published form
```

The checks are this package's own code. Where an established library does a part of the job, the package uses it:

| Library | Used for |
|---|---|
| [commander](https://github.com/tj/commander.js) | the options, the usage text and the usage errors |
| [yaml](https://eemeli.org/yaml/) | the frontmatter of ADRs, rules and skills |
| [picomatch](https://github.com/micromatch/picomatch) | the `--exclude` globs |
| [fastest-levenshtein](https://github.com/ka-weihe/fastest-levenshtein) | the existing name a message offers for a mistyped one |
| [github-slugger](https://github.com/Flet/github-slugger) | the anchor GitHub renders for a heading |

Each library is declared with a tilde range, which accepts its bugfix releases and nothing else. The lock file is not part of the published package, so `npx check-agent-docs@<version>` resolves these ranges anew: a fix in a library reaches such a run without a release of this package, and a library's new features or its next major do not. In a repository that installs the package, its own lock file fixes every version. None of the libraries has dependencies of its own, and a test fails when one comes in that does, so that a wider install is a decision. A library also has to support the Node version in `engines`: the CI job installs the packed tarball on that version and fails when one does not. `test/package.test.ts` fails when the sources import a library that `package.json` does not declare, or the reverse, and when a library is declared with another kind of range.

Markdown is scanned line by line with the package's own patterns, not parsed. That reads fenced blocks, code spans, links and headings as they occur in agent docs; it misses a code span that wraps across two lines, a reference-style link and a link with a title, and after a fence line that has no partner inside a longer fence it reads the rest of the document as code. Links and the text of a heading are read with a loop in `src/markdown.ts`: a pattern for them takes quadratic time on a line that opens the shape again and again, and a doc is input that anyone with a commit can write.

A test builds a small repository in a temporary directory and asserts on the rule and level of a finding and the token it cites, not on the wording of its message. `test/rules.test.ts` holds one broken repository per rule, and pins the three parts of a message. The rules are listed in `src/rules.ts`.

## License

[MIT](LICENSE)
