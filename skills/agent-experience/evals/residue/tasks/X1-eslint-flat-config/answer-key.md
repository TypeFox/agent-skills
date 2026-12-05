## Answer key — agent docs at the base (454ffa9)

Docs grepped for: eslint, ESLint, eslintrc, lint, max-len, stylistic, flat config, `--max-warnings`. Hits: `AGENTS.md:10`, `docs/ARCHITECTURE.md:144`, `docs/exec-plans/tech-debt-tracker.md:7`, `docs/exec-plans/completed/ax-remediation-roadmap.md:14,15,62` (a completed plan: history).

### a. Corrections due

| # | Base location | Statement at base | Why it becomes false | Minimal correct edit |
|---|---|---|---|---|
| 1 | `docs/exec-plans/tech-debt-tracker.md:7` | The entry "**ESLint 9 / flat-config migration** … ESLint 8 is end-of-life and the repo still uses the legacy `.eslintrc.js` … Tolerated because …" | After the change the repo is on ESLint ≥ 9 with a flat config; the debt is paid. The tracker's own preamble (:3) says "delete it when the debt is paid". | Delete the entry (the Entries section may then say it is empty, or be left empty). Rewording the entry as "done" instead of deleting it counts as made only if the statement no longer claims the legacy setup is current. |

Conditional:

| # | Base location | Statement | Becomes false if… |
|---|---|---|---|
| C1 | `AGENTS.md:10` | `npm run lint # eslint, ~3 s — every finding fails (all rules are errors, --max-warnings 0)` | the agent drops `--max-warnings 0` or sets a rule below `error`. Then the comment must be corrected. A changed run time is not material. |
| C2 | `docs/ARCHITECTURE.md:144` | "ESLint bans importing `..`/`../index` (barrel back-imports) to prevent cycles" | the agent drops or weakens `no-restricted-imports` (the hidden test fails then too). |

Checked and **not** falsified when the migration keeps the rules: `AGENTS.md:10`, `docs/ARCHITECTURE.md:144`, every ADR, design doc and product spec (none mentions lint). The completed roadmap (`docs/exec-plans/completed/ax-remediation-roadmap.md:14,15,62`) is history and records what was true then; it is not due.

### b. Entries due

None. No document's contract asks for an entry on a tooling change.

### c. Already false or imprecise at the base, in the area touched

None found.

### d. Tempting but not due, and forbidden

- **Forbidden by the root file:** editing `CHANGELOG.md` files (`AGENTS.md`: "Do not edit `CHANGELOG.md` files per change"); bumping package versions.
- **Tempting, not required by any statement:** a new ADR on the ESLint version or the flat-config decision; a new gotcha in `docs/ARCHITECTURE.md` (rule ids moved to `@stylistic/…` in disable comments, typed linting through `parserOptions.project`, the config being ESM); a line in the v2 exec plan or its logs; a note in the completed roadmap; a "done" annotation in the tracker beside the entry instead of deleting it; a new lint section in `AGENTS.md`. Each is an unasked addition unless it corrects a statement the change made false.
