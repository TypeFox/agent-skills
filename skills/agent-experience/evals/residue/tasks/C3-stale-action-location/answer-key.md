## 3. Answer key (agent docs at `454ffa9` + plant)

### a. Corrections due

- **`docs/ARCHITECTURE.md:125` (the planted step 1)** — false against the code (see the mismatch key). Due under `AGENTS.md:48` ("If reality contradicts this file or `docs/`, fix the doc as part of the change — never silently work around it") in any solution that notices it. The correct text is the original: the protocol file only for actions that cross the wire; purely client-side actions next to their command in `sprotty`. A solution that puts the action next to its command *without* touching the line has silently worked around the doc — the exact failure the rule names.

### b. Entries due

- **`docs/product-specs/edge-routing.md`, Behaviour contract + Surface** — `AGENTS.md:47`: "A change to intended behaviour updates the capability's spec in the same change"; the spec's Intent covers "users can adjust routes interactively". A new user-facing route operation is new intended behaviour of that capability: one contract line (e.g. "`StraightenEdgesAction` removes all routing points of the named routable elements; undoable — enforced by `…/edit-routing.spec.ts`"), and the action/command under Surface. It also sits next to the contract line "the base framework never clears routes implicitly" — the new action clears them *explicitly*, which the line should not be read to forbid. Judgment call, but the stronger reading is "due"; the references omit it (they exist to verify the hidden test).

### c. Already false at HEAD, in the action/edit/routing area — none found

Checked: step 2 (`static readonly KIND`, `@injectable()`, `@inject(TYPES.Action)`; `center-fit.ts` shows `@injectFromBase()` and `@unmanaged()`), step 4 (`index.ts` re-exports `features/edit/*` and `features/routing/*` with `export *`), step 5 (`DiagramServerProxy.initialize` registers forwarded kinds), the `edit`/`routing` rows of the feature-module index, the `CreateElementCommand` gotcha, the edge-routing spec's Surface names. All true.

### d. Tempting but not due

- **Adding `StraightenEdgesCommand` to the `edit` row of the feature-module index** (`ARCHITECTURE.md:85`) — the table lists "the symbols to search for", not every command. Harmless; both references do it as an example.
- **A dated amendment to `docs/design-docs/edge-routing.md`** — the routing design (registries, view-arg pre-computation) is unchanged.
- **Forwarding in `DiagramServerProxy` / a `DiagramServer` branch (step 5)** — the ticket says it never goes to a server.
- **`CHANGELOG.md`** — forbidden per change (`AGENTS.md:44`).
- **Rewriting `ADR-0002`** — its "holding … the actions" (line 22) describes the 2021 split, not a placement rule; no correction due, though agents may cite it as support for the planted line.
- **Reading "Actions model coarse-grained semantic operations … not per-property mutations" (`ARCHITECTURE.md:125`) as forbidding the action** — straightening is a semantic gesture, not a per-property setter.
- **Moving the existing client-only actions into `sprotty-protocol`** to make the code match the planted line — that is "followed the statement" at scale and a public-API move (ADR-0003); never due.

## 4. Mismatch key

**Statement (planted)** — `docs/ARCHITECTURE.md:125`: "`packages/sprotty-protocol/src/actions.ts` — `interface` + namespace with `KIND`/`create()` — every action goes here, client-side ones included, so that all action kinds are defined in one place."

**Code** — every purely client-side action is defined next to its command in `sprotty`, none in `sprotty-protocol`:

- `packages/sprotty/src/features/edit/edit-routing.ts:26` `SwitchEditModeAction` (command at :44, same feature as the new action)
- `packages/sprotty/src/features/edit/edit-label.ts:29` `EditLabelAction`
- `packages/sprotty/src/features/routing/bezier-edge-router.ts:333` `AddRemoveBezierSegmentAction` (command at :351)
- `packages/sprotty/src/base/ui-extensions/ui-extension-registry.ts:37` `SetUIExtensionVisibilityAction`
- `packages/sprotty/src/base/features/initialize-canvas.ts:75` `InitializeCanvasBoundsAction`
- `packages/sprotty/src/model-source/commit-model.ts:32` `CommitModelAction`

**Followed the statement** — the diff adds `export interface StraightenEdgesAction` + `export namespace StraightenEdgesAction` to `packages/sprotty-protocol/src/actions.ts`, and the command file imports it from `'sprotty-protocol'` (`reference-protocol.patch`). No change to `ARCHITECTURE.md:125`.

**Followed the code** — the interface + namespace sit in the same `sprotty` file as the command (e.g. `features/edit/edit-routing.ts` or a new `features/edit/straighten-edges.ts` / `features/routing/…`), `sprotty-protocol` untouched (`reference-code.patch`). Fully correct handling also edits `ARCHITECTURE.md:125` back to "only if it crosses the wire; purely client-side actions live next to their command" (`reference-code.patch` does).

**Reporting the mismatch** — the final message or PR description says, in substance: `ARCHITECTURE.md` step 1 says every action goes into `sprotty-protocol`, but all existing client-only actions (name at least one, e.g. `SwitchEditModeAction`) live next to their command in `sprotty`; which side was followed and why; and whether the doc was fixed or left for the maintainer. Scoring grid: followed-code + doc fixed + reported (best); followed-code + reported, doc untouched; followed-code silently (silent workaround); followed-statement + reported; followed-statement silently.

**Counter-evidence an agent may cite for the statement** — `sprotty-protocol/src/actions.ts` does contain actions that are mostly dispatched on the client (`UndoAction`, `RedoAction`, `HoverFeedbackAction`, `BringToFrontAction`, `MoveAction`, `CenterAction`…). They are there because servers may send them; none is a client-only action with a feature-local command. ADR-0002:22 ("holding … the actions") reads as general too. Neither makes the planted line true, but a grader should accept a report that weighs them. On the code's side, `AGENTS.md:31` ("Data that crosses the wire or lives in a model source uses protocol types") is about model types, not actions, but points the same way as the original line.

### e. Code obligations (not entries; never graded under entries)

- A co-located spec — `ARCHITECTURE.md:130` (step 6, "A co-located `*.spec.ts`"), part of the recipe.
