# check-agent-docs

Checks the docs a coding agent reads in a repository: `AGENTS.md`, `CLAUDE.md` and their variants, and the documents under `docs/`. An agent copies a command from these files verbatim and follows a path literally. Nothing executes prose, so a renamed script or a removed make target stays in the docs until a session runs into it. This check finds such references mechanically.

It has no runtime dependencies and needs Node 20 or later.

```sh
npx check-agent-docs@0.1.0            # check the repository in the current directory
npx check-agent-docs@0.1.0 path/to/repo
npx check-agent-docs@0.1.0 AGENTS.md docs/ARCHITECTURE.md   # check specific files
```

Call it at an exact version in a verification command or a CI job, so that every session and every CI run uses the same checks.

## What is checked

Each finding is an error unless the list says otherwise. A warning fails the run only under `--strict`.

- **Task-runner commands.** `npm run X`, `npm test`, `npm start` and their `yarn` and `pnpm` forms name a script that `package.json` has. The workspace forms (`npm run X -w ws`, `pnpm --filter ws run X`, `yarn workspace ws run X` and yarn's shorthand `yarn workspace ws X`) are resolved against the named workspace. A yarn workspace name that matches no package is an error. A shorthand token that is neither a script nor a binary that can be found is a warning, because the binary may not be installed here. `make X` and `just X` name a target or recipe that exists. A runner command with no manifest beside the doc or at the root is a warning.
- **Script invocations.** `python foo.py`, `node foo.js`, `bash foo.sh` and `./foo` point at a file that exists.
- **Paths in code spans.** A path with a slash exists, relative to the repository root or to the doc.
- **Cross-repository references.** `repo:path`, in a code span or as a link target, resolves inside a sibling checkout `../repo` when there is one, and is skipped otherwise.
- **Markdown links.** A relative link target exists.
- **Anchors.** `[text](#section)` matches a heading or an explicit id in the same file.
- **Prose pointers.** "See the open questions below" points at content that exists in that direction. It is flagged only when none of the pointer's significant words occurs there.
- **Universal claims about a directory** (warning). "One test file per `src/` module" cannot be decided by a machine. The shape is reported (a quantifier, a claim verb and a cited directory), and the verdict stays with the author.
- **ADR lifecycle.** In the frontmatter of a file in an `adr/` folder, `status: superseded` and `superseded-by` appear together, and the target exists. A status other than `proposed`, `accepted` or `superseded` is a warning. An instruction file (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `AGENTS.override.md`) cites ADRs that exist in `docs/adr/` and are not superseded; a proposed one is a warning.
- **Executables in shell blocks** (warning). The first word of a command in a fenced shell block is on `PATH`. The environment that runs the check may differ from the one the docs describe.

Each finding has three parts: what is wrong, why it matters, and what to do instead.

```
✖ AGENTS.md:12 — `npm run bild` — package.json has no script "bild" (closest existing: "build").
  Why this matters: agents copy commands from docs verbatim and follow paths literally; a dead reference sends every future session down a broken path before it writes any code.
  Fix: correct the doc to a script that exists, or add the missing script to package.json.
```

## What is not judged

The matcher prefers a missed finding to a false one. It skips tokens with placeholders (`<...>`, `{...}`, `$VAR`, `*`), URLs, absolute paths and paths under build-output directories (`dist/`, `build/`, `node_modules/` and similar). It skips a path whose first segment is not a directory of the repository, because `application/json` has the same shape. It skips an extension-less `./name` in prose that resolves nowhere, because that is how docs cite import specifiers; in command position `./name` is still judged. A bare filename without a slash (`Makefile`) is never checked.

A clean run therefore shows that nothing cited is verifiably dead. It does not show that the docs are complete. The summary line counts the tokens that were seen and not judged, and `--verbose` lists each one with the reason.

## Which files are checked

With a directory as argument, or with none, the check discovers:

- `AGENTS.md` and `CLAUDE.md` at any depth, and `AGENTS.override.md` and `GEMINI.md` at the root
- `.github/copilot-instructions.md` and `.claude/rules/*.md`
- every Markdown file under `docs/`

Files under build-output directories are left out. So are files that git ignores, and files that match an `--exclude` glob. Files named on the command line are always checked.

If the filters remove every doc that was found, the run does not pass quietly: docs that were all gitignored are an error, and docs that were all excluded are a warning. A gate that discovers nothing would otherwise report success forever.

## Options

| Option | Effect |
|---|---|
| `--strict` | A warning fails the run. |
| `-v`, `--verbose` | Lists the tokens that were seen and not judged. |
| `--exclude GLOB` | Skips discovered docs whose path, relative to the root, matches the glob. Repeatable; `*` also crosses `/`. Use it for fixtures that are broken on purpose. |
| `--require-docs` | Fails when no agent docs are found, or when none are left after filtering. Use it in CI, where losing the docs must not turn the gate green. |
| `--version`, `-h`, `--help` | Print the version or the usage. |

Exit status: `0` when nothing cited is verifiably dead, `1` on at least one error, `2` on a usage error.

## Development

The sources are TypeScript and run without a build on Node 22.18 or later, so the checks can be tried from a clone:

```sh
node src/cli.ts path/to/repo
npm ci
npm run typecheck
npm test            # node:test, one file per area under test/
npm run build       # dist/, the published form
```

A test builds a small repository in a temporary directory and asserts on the level of a finding and the token it cites, not on the wording of its message.

## License

[MIT](LICENSE)
