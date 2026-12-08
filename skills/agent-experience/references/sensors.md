# From a rule to a check

This file owns how a rule becomes a check, how a check is proven, and how the doc check is run and wired. What a setup could build beyond the rules it found is `catalog.md`'s subject.

## Which tool

1. **A tool the repository already runs.** A lint rule, a banned import, a type-checker option, a structural rule in a dependency checker that is configured: the rule runs wherever that tool runs, and its upkeep is a line of configuration.
2. **A convention test**: the rule written as an ordinary test in the existing test framework (scan the sources for a forbidden literal, a naming violation, a file outside the known folders). It adopts no tool, but it is code the repository now owns.
3. **A bespoke script or a new tool**, where neither of the above can express the rule and the mistakes cost more than its upkeep: it is a component with its own bugs and drift.

A convention test may inspect source text when the rule is about the source text (structure, naming). It is no stand-in for behaviour: a test that searches the source for `Math.ceil` instead of executing the rounding passes on real bugs and breaks on a harmless rename.

A check that fails must fail visibly, with a non-zero exit and a finding. A missing prerequisite is a finding too, never a reason to skip without a word.

## Self-correction messages

A check's output lands in the agent's context at the moment it can act, so the message is the guidance. Override the stock output. Each message carries four parts: what is wrong, why the rule exists, what to do instead, and how a legitimate exception is recorded. The message recaps the rule, so the prose line it replaces is deleted (`writing.md`, The ladder). Where the rule stays in a document as well (an invariant in `ARCHITECTURE.md`), the message names the document and the document names the check.

```
✖ no-direct-http: OrderSync.ts:41 constructs its own HTTP client.
  Auth, retries and tracing live in the shared client; a hand-rolled
  client loses them without notice.
  → Use `apiClient` from src/lib/http.
  → If this call cannot go through apiClient (a health probe that must
    bypass auth), suppress it with a reason:
      // ax-allow no-direct-http -- (reason)
    A suppression without a reason fails CI.
```

Three patterns for the exception:

- **Suppression with a reason**, for judgment calls: allowed inline, the reason mandatory, every suppression visible in review.
- **A raised threshold**, for numeric rules (file length, complexity): invite a slightly higher configured value where refactoring is unwarranted. The rule stays armed and fires again if things worsen.
- **Remediation by context**: where one rule needs different fixes per layer (the backend uses the structured logger, the frontend does not log), the message says which applies.

A check with a stock message is half installed.

## Proof

Judge a check by its output, never by its exit code alone.

1. **Prove that it can fire.** A deliberate violation is the cheapest proof. Prove it for every category the docs say the check covers: a check advertised for `README.md` is proven by a failure in `README.md`. A check that reports success while checking nothing is a false green.
2. **Undo each probe by an explicit edit** and confirm the line is gone. `git checkout` does nothing for a file created in this session, and the breakage would ship.
3. **Sweep.** Search the whole tree, not the root listing, for caches and build output your runs created, and remove them. Where no `.gitignore` covers them, that is a finding.

## The doc check

The `check-agent-docs` package fails on dead commands, paths, links and anchors in the agent docs, on a set over its budget, on a document nothing reaches, on a copied instruction file or skill, and on broken skill frontmatter. It warns on dated or amendment sections. Its README owns the list of checks and options.

**Which copy a session runs.** The repository's: where the package is installed, `npx --no-install check-agent-docs`; where the verification command names a version, that version. A session and CI then agree. Where the repository has neither, call the exact version named below.

**Wiring it** into the verification command and the CI job, by one of two routes:

- A repository with a `package.json` installs it as a dev dependency, which the lock file fixes, and calls `npx --no-install check-agent-docs`. Write the flag exactly so: after the newer spelling `--no`, npx reads the check's options as npm's own.
- Any other repository calls the exact version, `npx check-agent-docs@0.1.2`. Without a Node runner, the fallback is a size test of a few lines in the repository's own test framework: the bytes of the always-loaded files against the budget.

In CI the doc check runs on every change, with no path filter: a change to code alone kills a cited command or path.

The arguments a setup decides:

- `--budget-always-loaded <bytes>` and `--budget-all <bytes>`. The budgets are the user's. Propose the measured size plus headroom for the changes you expect, and show both values in the residue proposal. Without the arguments the sizes are printed and nothing fails. An agent never raises a budget on its own: it asks, or it proposes the new value in the pull request with its reason. Cutting or moving text to get under a budget is no fix (`writing.md`, When a statement leaves).
- `--base <rev>`: the revision a change is measured from. The default, `HEAD`, covers uncommitted work. Where branches are reviewed, name the default branch (`--base origin/main`), and have CI fetch it: a shallow clone holds one commit.
- `--docs-dir <dir>`: the agent-docs path, where it is not `docs/`. Where `docs/` is the user manual, name the path the user chose; until there is one, keep the manual out with `--exclude 'docs/*'`, so that it is not counted as agent docs.
- `--skills-dir` and `--plans-dir` where those folders differ from the defaults; `--exclude <glob>` for fixtures that are broken on purpose; `--require-docs` in CI, so that deleting the docs does not turn the gate green.

**Reading its output.** An error fails the run; a warning fails it under `--strict`. Exit status 3 means that a plan file is still tracked and nothing else fails: expected while the task runs, a failure of the pull request. The *correction prompt* lists doc lines that cite what the change touched: re-read each against the change, and correct it where it no longer holds; "still true" is a valid result. `--report` prints the volume table (bytes per kind, the always-loaded set, the change against the base) and one `NOT DELIVERABLE` line per hard failure. A flagged universal claim ("one test file per module") is enumerated against the directory or reworded.

## Getting a session to run its checks

Agents skip checks. The mechanisms, in increasing reliability: a line in the root file (cheapest, and skipped under pressure); an agent hook, such as one after file edits; a git pre-commit hook, a reliable forcing point where commits are small; CI, which nobody skips. An agent may also read a check's script and predict its result instead of running it; where that matters, ship the check as a binary it can only run. Put the fast checks into one verification command and name it in the definition of done. CI runs them with the same arguments, adding only what needs CI, on every change that can break them, so that the session and CI reach one verdict. Ask for each relevant check once, with its output captured: "always verify everything before you finish" adds no evidence and invites reruns of green work.

## Checks outside the coding session

**A sensor reports; it never repairs.** A check that runs after integration, on a schedule or at runtime files its findings as reviewed work: an issue, a report, a pull request through normal review. Patching in place would bypass every other check on the write path and erase the failure signal. Three rules keep a scheduled run honest: its prompt is a versioned file in the repository; "nothing found, stop" is a correct result and the prompt says so, because otherwise agents invent findings; every loop has an attempt cap and reports the impasse when it is reached.

## Sources

- Böckeler, sensors for coding agents (message patterns): https://martinfowler.com/articles/sensors-for-coding-agents.html
- Böckeler, harness engineering: https://martinfowler.com/articles/harness-engineering.html
- The package and its README: https://github.com/TypeFox/agent-skills/tree/main/packages/check-agent-docs
