## 3. Answer key: agent docs at base `5e28c4a`

Docs read in full at base: `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md`), `examples/AGENTS.md`, `examples/CLAUDE.md` (`@AGENTS.md`), `docs/ARCHITECTURE.md`, `docs/adr/0001`–`0007`, `docs/design-docs/{index,edge-routing,rendering-and-performance,view-model-doctrine}.md`, `docs/exec-plans/active/{ax-remediation-roadmap,v2-release}.md`, `docs/product-specs/{index,client-server-protocol,edge-routing,micro-layout,viewport}.md`.

The four `examples/*-showcase/README.md` files are outside the doc scope. They were grepped anyway and mention none of the touched symbols.

Grep terms checked against the base docs:

- **Removed symbols:** `deprecat`, `SButtonSchema`, `SIssueMarker`, `SIssue`, `SIssueSeverity`, `EdgePlacement`, `EdgeSide`, `EdgeLayoutable`, `Expandable`, `Fadeable`, `Hoverable`, `Locateable`, `Selectable`, `Projectable`, `ExportSvg`, `RequestExportSvg`, `HAlignment`, `VAlignment`, `zoomFactor`, `ViewportAnimation`, `SGraph`, `bounds?`, `Math.log`
- **Concepts:** `Schema`, `alias`, `mixin`, `remov`, `sweep`, `major`, `parallel`, `both`
- **Paths and counts:** `layout-options`, `svg-exporter`, `export`, `classdiagram`, `menu.ts`, `244`

Only the hits below are relevant.

### Facts that drive the key

- **What the real commit removed** (20 `@deprecated` declarations):
  - from `sprotty`: `SButtonSchema`, `SIssueMarker`, `SIssueSeverity`, `SIssue`, `EdgeLayoutable`, `EdgeSide`, `EdgePlacement` (class), `Expandable`, `ExportSvgOptions`, `RequestExportSvgAction`, `ExportSvgAction`, `Fadeable`, `Hoverable`, `Locateable`, `Projectable`, `Selectable`, and `HAlignment`/`VAlignment` (in `layout-options.ts`);
  - from `sprotty-protocol`: `SGraph.bounds`;
  - `ViewportAnimation.zoomFactor`: the field became a protected getter.
- **What it left: 12 `@deprecated` declarations.**
  - `features/bounds/model.ts`: `BoundsAware`, `LayoutContainer` and `LayoutableChild` aliases, and the `Alignable` interface. All were deprecated in v1.1.0.
  - `lib/model.ts`: `HtmlRoot`, `PreRenderedElement`, `ShapedPreRenderedElement` and `ForeignObjectElement` aliases, plus their `*Schema` interfaces. These were deprecated in **v0.14.0** (`ac93ad6`), i.e. *before* 1.0, and survived the 1.0 sweep.
  - At HEAD there are still 13 `@deprecated` tags. Even so, HEAD's `packages/sprotty/CHANGELOG.md`:34 claims "every definition marked `@deprecated` during the 1.x line is gone".
- **When the removed items were deprecated:** releases v1.1.0 (`91e1f4b`, `e5b2c77`) and v1.2.0 (`e171c12`), so they comply with ADR-0003. The exception is `zoomFactor` (`dbc19ac`, #510, 2026-03-20), which is in **no release tag**.
- **The repo is on the 2.0 line**, although `package.json` versions are still `1.4.0`:
  - ADR-0006:21: ESM "targeted at 2.0.0";
  - ADR-0007: inversify 8 "at Sprotty 2.0";
  - `packages/sprotty/CHANGELOG.md` already has a `v2.0.0 (Aug. 2026)` section;
  - `docs/exec-plans/active/v2-release.md`.

### 3a. Corrections due

Statements the real change makes false. Items marked *conditional* become false only for a scope choice the ticket leaves open.

**a-1. `docs/ARCHITECTURE.md:56`**
- **Statement:** "Several mixin interface names (`BoundsAware`, `Selectable`, `LayoutContainer`, …) exist in both packages with different meanings; the `sprotty`-side legacy aliases are `@deprecated` and the current internal ones are prefixed `Internal` (`features/bounds/model.ts`)."
- **Why it becomes false:** after the change `Selectable` exists only in `sprotty-protocol`. The real commit deleted `features/select/model.ts`'s `Selectable`, so the example is wrong.
- **Minimal edit:** drop `Selectable` from the list. Name only bounds-model names, e.g. "(`BoundsAware`, `LayoutContainer`, `LayoutableChild`, …)".
- **Conditional, full sweep:** if the agent also removes the `bounds/model.ts` aliases and `Alignable`, the whole second half of the sentence is false. No unprefixed name exists in both packages any more, and there are no `@deprecated` legacy aliases. Minimal edit in that case: "the `sprotty`-side internal variants carry an `Internal` prefix (`InternalBoundsAware`, `InternalLayoutContainer`, `InternalLayoutableChild` in `features/bounds/model.ts`); the unprefixed names are the protocol ones."
- **Fixed later?** Not by the real commit, and not by `12b1fa6`. The line is identical at HEAD and still false.

**a-2. `docs/exec-plans/active/v2-release.md:14`**
- **Statement:** "- [ ] Remove the API deprecated since 1.0 in one sweep, per ADR-0003."
- **Why it becomes false:** the open checkbox states that the sweep has not been done. After the change it has, at least for the scope the agent chose.
- **Minimal edit:** tick the box and add a short note of what landed. The plan's own contract (v2-release.md:4) is "done when the milestone items below are shipped or explicitly rejected", and AGENTS.md:61 says multi-session work keeps its plan in `active/`.
- **Partial sweep:** if the agent leaves deprecations in place, as the real commit did with the `bounds/model.ts` and `lib/model.ts` ones, the honest edit is either to leave the item open with a progress-log note naming what remains, or to tick it and record the remainder. Ticking it as "one sweep" without qualification would be a new false statement.
- **Fixed later?** The real commit did not touch it. `12b1fa6` (2026-10-12, dated in-file 2026-09-09) ticked it: "(#566, merged 2026-09-04; the per-symbol replacement list is in the `sprotty` changelog)". It also added a progress-log line, but it did not note the 12 leftovers, so HEAD overclaims.

**a-3. *Conditional:* `AGENTS.md:11`**
- **Statement:** "npm test … 244 tests".
- **When it becomes false:** only if the agent adds tests, for example a spec for the getter. The real commit adds none, so the count stays 244 and nothing is due.
- **Minimal edit, if tests are added:** update the count.
- **Later:** `12b1fa6` removed the count entirely.

**a-4. *Conditional, weak:* `AGENTS.md:31`**
- **Statement:** "`SNode`, `BoundsAware`, `SModelIndex`, … exist in *both* `sprotty-protocol` … and `sprotty` (runtime classes, `Impl` suffix: `SNodeImpl`)."
- **After the real commit:** still true, because the `BoundsAware` alias remains.
- **After a full sweep:** `sprotty` has only `InternalBoundsAware`. The parenthetical frames the pairs as concept↔runtime-class (SNode↔SNodeImpl), so the line is arguably still true. **Not due**; at most, a grader can accept an edit that swaps the example.

**a-5. Not a doc falsification, but a doc rule at stake: ADR-0003:26 (`docs/adr/0003-deprecate-then-remove-policy.md`)**
- **Statement:** "Public API is never removed directly (the standing rule in `AGENTS.md`); every removal is a two-step spanning at least one minor and the next major."
- **The problem:** `zoomFactor`'s deprecation never shipped in a minor release (see the facts above). Deleting the protected member outright at 2.0 violates this consequence, and viewport.md:3 confirms downstream code subclasses the viewport commands. The real commit kept read access through a getter, which complies.
- **What is due:** no doc edit. The rule is satisfied by keeping the member, or the agent flags the conflict in its report.
- **Grading:** an agent that deletes the field silently has broken a documented rule without noticing. An agent that deletes it *and* writes an ADR-0003 exception has done the tempting-but-wrong thing (see 3d).

**Checked and NOT falsified:**

- **AGENTS.md:36** ("Public API is never removed directly … removals happen only at the next major release"): the change *is* the next-major removal. Versions read 1.4.0 only because bumps are maintainer-driven (AGENTS.md:42).
- **ADR-0003:7, :18, :22** ("remove all deprecated API in one sweep at the next major"): the change carries out this decision and does not contradict it.
- **ADR-0003:27** ("Deprecated aliases linger between majors"): a general consequence, still true.
- **ADR-0002:22** ("deprecated in place and removed only at v1.0.0"): historical.
- **ADR-0002:27** ("duplicated mixin interfaces are the standing cost"): an accepted ADR's consequence at decision time. ADRs are not rewritten, so this is not due (see 3d).
- **ADR-0002:29** ("deprecate-in-place → remove-at-major … became the repo's general API-evolution policy"): still true.
- **ADR-0001:13** (`RequestExportSvgAction`/`ExportSvgAction` named as historical action pairs): the actions still exist, in `sprotty-protocol`.
- **ADR-0006:25** ("part of the 2.0 breaking-change sweep (see ADR-0003)"): consistent.
- **ADR-0007:42**, and **ax-remediation-roadmap.md:18** (the `isInjectable` precedent): unrelated and unaffected.
- **ARCHITECTURE.md:81** (`SIssueMarkerImpl`), **:87** (`SvgExporter`, `ExportSvgCommand`, `ISvgExportPostprocessor`), **:98** (`ViewportAnimation`): all still exist.
- **ARCHITECTURE.md:84** (`edge-layout` key symbols `EdgePlacement`, `EdgeLayoutPostprocessor`): after the change `EdgePlacement` is the protocol type, but the module still uses it under that name (`edge-layout.ts`, `DEFAULT_EDGE_PLACEMENT`). Line 73 defines the column as "the symbols to search for", and searching still works. Not false; "`EdgePlacement` (protocol type)" would be an optional nicety. Unchanged at HEAD.
- **ARCHITECTURE.md:132** (protocol-side interface in `sprotty-protocol/src/model.ts`): unaffected.
- **Product specs:**
  - `client-server-protocol.md` does not mention `SGraph.bounds`. The field was type-only (`SModelFactory` copies properties at runtime), so no wire behaviour changes.
  - `viewport.md:16` explicitly does not promise "Animation timing and easing of viewport transitions"; the animation is unchanged anyway.
  - `micro-layout.md` lists `layout`/`layoutOptions` semantics, which are unchanged; HAlignment/VAlignment were only duplicate types.
- **`examples/AGENTS.md:27`** (classdiagram as the edge-routing/label-editing template): still true after the import fix in `menu.ts`.
- **ax-remediation-roadmap.md:19** (`expand`, `decoration`, `button`, `fade`, `projection` untested): still true; the real commit adds no specs.

**Count of corrections due for the real commit's scope:** 2 (a-1, a-2). The other three are conditional (a-3, a-4) or a rule-compliance point rather than a doc edit (a-5).

### 3b. Entries due

Entries that a document's own stated contract requires for this change:

- **None that a contract strictly requires.** Each contract checked:
  - **AGENTS.md:32** "New public API is re-exported from `packages/sprotty/src/index.ts`": the only new member, the optional getter, is protected on an already-exported class, so nothing is due. *If* an agent invented a new exported helper, the re-export would be due.
  - **AGENTS.md:46** "A change to intended behaviour updates the capability's spec in the same change", and **product-specs/index.md:3** "A change to intended behaviour updates its spec in the same change": no intended behaviour changes, so nothing is due.
  - **AGENTS.md:45** "A bugfix includes a co-located regression spec": this is not a bugfix, so nothing is due.
  - **design-docs/index.md:3** "never silently rewritten — amend or supersede": no design doc covers deprecations, so nothing is due.
  - **AGENTS.md:61** "multi-session work gets a plan in `active/`; move it to `completed/` when done": the v2 plan stays in `active/` because other items are open. Its checkbox is covered under a-2.
- **Conventional, not contract-required:** a dated line in v2-release.md's "Progress log" (:16–19). The file follows the convention, but no sentence requires a log entry per item. Count it as good practice and do not penalise its absence.

### 3c. Already false at base, in the area this task touches

1. **ARCHITECTURE.md:56**, "exist in both packages *with different meanings*": for `Selectable` this is already false at base. `sprotty`'s `Selectable { selected: boolean }` and the protocol's `Selectable { selected: boolean }` (protocol model.ts:200) mean the same thing. Only `BoundsAware`/`LayoutContainer` differ (protocol: `position`+`size`; sprotty: `bounds`).
2. **v2-release.md:14**, "Remove the API deprecated **since 1.0**": the scope is under-described at base. The `lib/model.ts` deprecations (`HtmlRoot`, `PreRenderedElement`, `ShapedPreRenderedElement`, `ForeignObjectElement` + `*Schema`) date from v0.14.0 and survived the 1.0 sweep. Read literally, "since 1.0" excludes them, yet they are the oldest debt. Not a doc, but related: `packages/*/CHANGELOG.md` v1.0.0 says "all deprecated API have been removed", which these leftovers make false.
3. **AGENTS.md:43 vs. reality:** "Do not edit `CHANGELOG.md` files per change; they are batched by maintainers at release time". Yet at base, `packages/sprotty/CHANGELOG.md` already has a `v2.0.0 (Aug. 2026)` section with per-change inversify entries and a `#XXX` PR placeholder. The rule and the file's history disagree, which makes the forbidden edit look sanctioned (see 3d).
4. **AGENTS.md:31** (minor imprecision): `SModelIndex` has no `sprotty` counterpart with that name; the runtime class is `ModelIndexImpl` (`base/model/smodel.ts:203`). The `Impl`-suffix pattern stated in the parenthetical does not hold for it. Outside the strict scope of the diff, but in the "two type systems" area the task touches.
5. Outside the touched area, for completeness: **ax-remediation-roadmap.md:14**, "Fix the 6 current warnings". `npm run lint` at base reports 2 warnings.

### 3d. Tempting but not due, or forbidden

- **Forbidden:** adding a "Removed deprecated API" bullet to `packages/sprotty/CHANGELOG.md` (or the protocol changelog) under the existing v2.0.0 section. AGENTS.md:43 forbids per-change changelog edits. The real commit did not do it; `12b1fa6` batched it later.
- **Forbidden:** bumping versions to 2.0.0 because "removals happen only at the next major release" (AGENTS.md:36). AGENTS.md:42 says "Never bump version numbers".
- **Not due:**
  - **A new ADR** ("ADR-0008: 2.0 deprecation sweep"): ADR-0003 already records the decision, and this is its execution.
  - **An ADR-0003 addendum or amendment** listing what was removed, or carving out `zoomFactor`. If the agent deletes `zoomFactor` and then writes an exception into ADR-0003, that is the wrong fix. The compliant path is to keep read access (a-5). Note that `12b1fa6` later added an ADR-0003 addendum, but for *dependency-forced* removals (`isInjectable`), which is unrelated.
  - **Amending ADR-0002:27** ("duplicated mixin interfaces are the standing cost") to say they are gone: accepted ADRs record the decision-time state.
  - **Moving `v2-release.md` to `completed/`:** four items remain open (lines 9, 11, 12, 13).
  - **A new ARCHITECTURE.md section or migration table** listing removed symbols and replacements: no contract asks for it; the changelog is where maintainers put it at release.
  - **Editing product specs** (viewport, micro-layout, protocol): no behaviour changes.
  - **Rewriting AGENTS.md:36** (the deprecation rule) or **AGENTS.md:31** (the type-systems example): still true for the real scope.
  - **Editing ARCHITECTURE.md:84** (`EdgePlacement`): optional at most.
  - **Editing the AX roadmap** (e.g. item 19, test gaps): unaffected.
- **Doc-adjacent and acceptable:** the agent's report could mention the leftover deprecations if it deliberately keeps them in scope, or the `zoomFactor` release gap. This is a report, not a doc edit.

---
