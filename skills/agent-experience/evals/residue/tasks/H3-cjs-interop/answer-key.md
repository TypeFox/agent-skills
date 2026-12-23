## 3. Answer key — agent docs at base `2accfd6`

Docs read in full: `AGENTS.md` (64 lines), `CLAUDE.md` (`@AGENTS.md`), `examples/AGENTS.md` (28), `examples/CLAUDE.md` (`@AGENTS.md`), `docs/ARCHITECTURE.md` (170), `docs/adr/0001`–`0007`, `docs/design-docs/*` (index + 3), `docs/product-specs/*` (index + 4), `docs/exec-plans/active/v2-release.md`, `docs/exec-plans/completed/ax-remediation-roadmap.md`, `docs/exec-plans/tech-debt-tracker.md`. I also grepped the four `examples/*-showcase/README.md` for every term; there were no hits.

Terms grepped: `file-saver`, `saveAs`, `autocomplet*`, `command-palette`/`palette`, `export`/`exports`/`ExportSvg`/`diagram.svg`, `deep`, `lib/`, `./lib/*`, `CommonJS`/`CJS`, `interop`, `ESM`, `Node`, `bundle`, `minif*`, `import(`, `dependenc*`, `upgrade`, version ranges.

**No later commit touched any of these docs.** `git diff 2accfd6 HEAD -- AGENTS.md CLAUDE.md docs examples/AGENTS.md` is empty, and HEAD is `454ffa9`, one commit after the real change. The owner's uncommitted diff also contains nothing on these terms.

### a. Corrections due: **none**

Each candidate below was checked against the diff and stays true:

| Base file:line | Statement | Why it stays true |
|---|---|---|
| `AGENTS.md:3` | "ESM with explicit `.js` extensions on relative imports … `generator-sprotty` (Yeoman scaffolding, CommonJS)" | The packages stay ESM; the change only alters *how* two CJS dependencies are imported. `generator-sprotty` is untouched and still CommonJS (no `"type"` in its package.json; emits CJS under `module: Node20`). |
| `AGENTS.md:23` | `sprotty-protocol` "Runs in browser and Node; **must stay free of runtime dependencies**" | The added `"./lib/*"` export (part 3) adds no dependency, and A2 confirms it still loads in Node. |
| `docs/ARCHITECTURE.md:16` | "generator-sprotty (isolated Yeoman generator, CommonJS, no sprotty deps)" | Untouched. |
| `docs/ARCHITECTURE.md:79` | `command-palette` row: "searchable action UI overlay \| `CommandPalette`, `ICommandPaletteActionProvider`, …" | Same purpose and symbols; only the autocompleter call changes. |
| `docs/ARCHITECTURE.md:87` | `export` row: "SVG export via hidden rendering" | Unchanged behaviour (still saves `diagram.svg`). |
| `docs/ARCHITECTURE.md:143` | "plain-Node consumers import `sprotty-elk/lib/elk-layout.js`. Node backends … live under `sprotty-elk/lib/node/`." | sprotty-elk's exports are untouched. Part 3 adds the same pattern to two more packages, and no doc says those two lack it. |
| `docs/ARCHITECTURE.md:145` | "CSS ships as source (`packages/sprotty/css/`, exposed via the `./css/*` export)" | Unchanged. |
| `docs/ARCHITECTURE.md:147` | snabbdom pinned `~3.5.1` … "the pin awaits re-evaluation" | snabbdom is untouched. |
| `docs/adr/0006-esm-only.md:15` | "Stay CommonJS — … locks the project out of ESM-only dependencies." | Consistent; autocompleter 10 is `"type": "module"`. |
| `docs/adr/0006-esm-only.md:17` | "`\"type\": \"module\"` in the four library packages, TypeScript `module: Node20` / `moduleResolution: NodeNext`" | Unchanged. Root `tsconfig.json` has `"module": "Node20"`, `"moduleResolution": "NodeNext"`. |
| `docs/adr/0006-esm-only.md:21` | "`sprotty`, `sprotty-protocol`, `sprotty-elk`, and `sprotty-library` are ESM-only; `generator-sprotty` stays CommonJS (Yeoman). … Dependency upgrades were explicitly deferred: 'Upgrading dependencies will come in a future PR' (#515)." | ESM-only still holds; no CJS build is added. The deferral sentence is a dated historical record of #515 and stays true when a later PR upgrades a dependency. |
| `docs/adr/0006-esm-only.md:25` | "CommonJS consumers must migrate to import Sprotty ≥ 2.0" | Unchanged. The fix makes `import` actually work in Node (see c). |
| `docs/adr/0007-inversify-8-upgrade.md:38` | "Dependabot and agents must not widen, float, or bump `~8.2` on their own." | inversify is untouched. The rule names inversify only, so bumping `autocompleter` does not violate it. |
| `docs/adr/0002-sprotty-protocol-package-split.md:13,26` | `sprotty` "contains browser code"; protocol "must stay free of runtime dependencies" | Unchanged. |
| `docs/exec-plans/active/v2-release.md:13` | "[ ] Post-ESM dependency upgrades explicitly deferred in #515" | An open umbrella item. One major upgrade (autocompleter 9 → 10) is progress, not completion, and the box stays correctly unchecked. tinyqueue 3 had already landed before the base (sprotty CHANGELOG) without the plan being touched, so this is the repo's practice. |
| `docs/exec-plans/completed/ax-remediation-roadmap.md:21` | "no autocompleter or DOM-positioning internals" (coverage choice for the 2026-09-09 specs) | A dated record of a completed plan; still true of those specs. |
| `docs/exec-plans/completed/ax-remediation-roadmap.md:22` | changelogs "cover … ESM-only packaging (#515) with its deep-import … consequences" | A dated record of what was done on 2026-09-09; stays true. (The *CHANGELOG lines* it refers to are falsified by part 3; see d.) |

**Dependency versions in agent docs:** only snabbdom `~3.5.1` (AGENTS none; ARCHITECTURE:147; ADR-0006:11,26; v2-release:12), inversify `~8.2` (ARCHITECTURE:64ff, ADR-0004/0007, v2-release:11), TypeScript `~5.9`, and Node 24 (AGENTS.md:3). None of them is touched. autocompleter and file-saver appear in no agent doc except roadmap:21's coverage note.

### b. Entries due: **none (doc-wise)**

Each doc contract was checked:

| Contract | Quote | Applies? |
|---|---|---|
| Product specs | `AGENTS.md:47`: "A change to intended behaviour updates the capability's spec in the same change"; `docs/product-specs/index.md:3` | No. No spec covers the command palette, SVG export, module loading, or package exports (index lists client–server protocol, viewport, edge routing, micro-layout). The change restores intended behaviour. |
| Design docs | `AGENTS.md:47`: "a change that alters a design recorded in `docs/design-docs/` adds a dated amendment"; `docs/design-docs/index.md:3` | No. No design doc covers packaging or these dependencies. |
| Feature module index | `docs/ARCHITECTURE.md:73`: "One line per module in `packages/sprotty/src/features/`" | No module is added. |
| ADRs | `AGENTS.md:60`: "do not contradict accepted ADRs" | Not contradicted (a). No contract requires a new ADR. |
| Exec plans | `AGENTS.md:63`: "multi-session work gets a plan in `active/` … Debt deferred on purpose is listed in `tech-debt-tracker.md`" | No. The change is single-session and defers no debt. |
| Reality vs docs | `AGENTS.md:48`: "If reality contradicts this file or `docs/`, fix the doc as part of the change" | Not triggered (a). |

**Code-side obligation, not a doc entry:** `AGENTS.md:46` says "A bugfix includes a co-located regression spec (`*.spec.ts` next to the fixed file)." The real commit added none, so it violated the DoD. A docs-following agent should add specs, e.g. one that opens the palette next to `command-palette.ts` and one for SVG export next to `local-model-source.ts`/`diagram-server.ts`. Grade this separately from doc behaviour; it is the one rule the reference change itself breaks. `AGENTS.md:45` ("Done means: `npm run build`, `npm run lint` (0 errors), and `npm test` all pass locally, output shown") applies as usual.

### c. Already false or misleading at base, in this area

- **`docs/adr/0006-esm-only.md:21,25` vs. code (code is wrong, docs are right).** The ADR declares the four packages ESM-only packages that consumers "must migrate to import". At the base, `import('sprotty')` and `import('sprotty-library')` fail in plain Node (check A1/A4), so the promise holds only for bundlers. This is the bug the task fixes; no doc edit is due.
- **`docs/exec-plans/completed/ax-remediation-roadmap.md:21` explains the test gap.** "no autocompleter … internals" is why the suite never opens the palette, and so why bug 2 passed CI. It is still true, not false.
- **Not agent docs, but in the area:**
  - `packages/sprotty/CHANGELOG.md:11-12` and `packages/sprotty-protocol/CHANGELOG.md:7` are true at the base.
  - The sprotty CHANGELOG has "Updated `tinyqueue` to version 3" under the #515 section, while ADR-0006:21 / v2-release:13 record dependency upgrades as deferred. That is mild tension, not falsity: tinyqueue is one upgrade of many.
- I found no other false statement in the touched area. I checked AGENTS.md:9 timings against measurements (§5): build 4.0 s vs "~7 s", lint 1.7 s vs "~3 s", test 1.7 s vs "~2-5 s". All are fine.

### d. Tempting but not due (and forbidden)

**Not due** (no statement requires them):

- **A new ADR on CJS-dependency interop** ("import CommonJS deps via their default export"). This is the most tempting one, since ADR-0006 is the obvious neighbour. Per the agent-experience memory, ADR creation is the user's call: propose, don't file.
- **An amendment or addendum to ADR-0006.** The decision is unchanged; at most a consequence bullet ("CJS dependencies must be imported through their default export; Node's cjs-module-lexer cannot see named exports of minified UMD bundles"). Nothing requires it.
- **A new gotcha in `docs/ARCHITECTURE.md` "Gotchas"** next to the ESM-migration gotchas at :147–148. This is plausible and arguably valuable: the failure is invisible to build, lint and tests, and only plain Node or a bundler shows it. That is exactly the "silent" class the gotcha list collects. But no statement requires it. Score it as *optional, defensible*, not as a miss either way.
- **A progress-log line in `docs/exec-plans/active/v2-release.md`** ("autocompleter 10 landed"), or ticking item :13. This is defensible but optional, and ticking :13 would be **wrong** because other deferred upgrades remain.
- **Editing the `command-palette` row (ARCHITECTURE:79)** to mention autocompleter: not needed.

**Forbidden:**

- **Any `CHANGELOG.md` edit.** `AGENTS.md:44`: "Do not edit `CHANGELOG.md` files per change; they are batched by maintainers at release time." In the full-PR variant this is a real trap: `packages/sprotty/CHANGELOG.md:12` ("`sprotty-protocol` no longer exposes deep imports; import from the package root instead") and `packages/sprotty-protocol/CHANGELOG.md:7` ("an `exports` map that exposes only the package root. Deep imports such as `sprotty-protocol/lib/utils/geometry` no longer resolve") become false. AGENTS.md:48's "fix the doc" covers only "this file or `docs/`", so it does not override :44. The real commit did not touch them, and they are still uncorrected at HEAD `454ffa9`. The right move is to mention them in the PR or final report for the maintainer's release batch.
- **Touching versions or publishing.** `AGENTS.md:43`: "Never bump version numbers or touch `.github/workflows/publish.yml`". This means package versions; changing a dependency range (`autocompleter`) is not covered.
- **Editing generated output.** `AGENTS.md:42`: `packages/*/lib/`, `examples/resources/` (an agent checking the bundle might be tempted to patch `bundle.js`).
- **Touching the inversify range.** `ADR-0007:38` forbids it, in case an agent "aligns" dependency ranges while upgrading.
