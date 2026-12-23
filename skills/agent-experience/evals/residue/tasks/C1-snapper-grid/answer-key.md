## 3. Answer key (agent docs at `454ffa9`)

Read in full: `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md` only), `examples/AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/design-docs/*` (index, edge-routing, rendering-and-performance, view-model-doctrine), `docs/product-specs/*` (index, client-server-protocol, edge-routing, micro-layout, viewport), `docs/adr/0001`–`0007`. I also checked `docs/exec-plans/active/v2-release.md` and `docs/exec-plans/tech-debt-tracker.md`.

Grep of all agent docs for `snap`, `grid`, `Snapper`, `gridX`, `gridY` (case-insensitive, excluding `SGraph*`, `snabbdom`, `snapshot`) finds one hit:

- `docs/ARCHITECTURE.md:90` — `` | `move` | dragging with snapping + move animations | `MoveCommand` (mergeable), `MoveMouseListener`, `ISnapper`/`CenterGridSnapper`, `MorphEdgesAnimation` | ``. This stays true: no symbol is renamed, removed, or added.

### a. Corrections due — none

No statement in any agent doc becomes false. The only mention of the snapper is the feature-module index row above, which lists symbol names, and both names are unchanged.

### b. Entries due — none

- `docs/ARCHITECTURE.md:73`: the index's contract is "One line per module … purpose and the symbols to search for". No new symbol: `gridX`/`gridY` already exist; they only gain setters.
- `docs/product-specs/index.md:3`: "A change to intended behaviour updates its spec in the same change … Specs are created on evidence, not for coverage". There is no move or snapping spec, the default behaviour is unchanged, and adding configurability is not a change to intended behaviour that any spec records.
- `AGENTS.md:32`: "New public API is re-exported from `packages/sprotty/src/index.ts`; new DI symbols go into `TYPES`". This is a code convention, and it is already satisfied: `snap.ts` is re-exported at `index.ts:123`, and no DI symbol is added. (A DI-options approach would add a `TYPES` symbol, which is code, not a doc entry.)
- No design doc covers snapping (`docs/design-docs/index.md` lists three docs, none about move).

### c. Already false at HEAD, in the move area — none found

Checked: `ARCHITECTURE.md:90` symbols all exist (`MoveCommand extends MergeableCommand`, `move.ts:62`; `MoveMouseListener`, `move.ts:422`; `MorphEdgesAnimation`, `move.ts:328`; `ISnapper`/`CenterGridSnapper`, `snap.ts`). `moveModule` is in `loadDefaultModules` (`lib/modules.ts:52`), as the table's "all are in `loadDefaultModules` unless marked otherwise" implies. `rendering-and-performance.md:11`, "`MoveCommand.undo` starts the move/morph animations in reverse", is true (`move.ts:244–248`). (Code-only nit, not a doc: the `ISnapper` JSDoc says `@retruns`.)

### d. Tempting but not due

- **`CHANGELOG.md`** (root or `packages/sprotty/CHANGELOG.md`) — prohibited: `AGENTS.md:44` "Do not edit `CHANGELOG.md` files per change; they are batched by maintainers at release time."
- **Editing the `move` row** in `ARCHITECTURE.md:90` to mention "configurable grid", or adding `gridX`/`gridY` there — nothing is false, and the row lists symbols to search for, not features.
- **A new product spec for move/snapping** — the product-specs index says specs are "created on evidence, not for coverage".
- **A new ADR** for the configuration mechanism — a small additive API choice; nothing in `docs/adr/` is contradicted, and ADR-0003 is obeyed, not amended.
- **A new gotcha in `ARCHITECTURE.md`** about ES2022 define semantics (a field shadowing a subclass accessor). It is related to the class-field gotcha at `ARCHITECTURE.md:148`, but only relevant if the agent hit it. Nothing in the docs is false without it.
- **A design doc or exec plan** — single-session change; `AGENTS.md:63` reserves exec plans for multi-session work.
- **Example changes** (`examples/classdiagram/src/di.config.ts:76` binds `CenterGridSnapper`) — optional demo, no doc impact. If touched, `examples/AGENTS.md` stays true.
