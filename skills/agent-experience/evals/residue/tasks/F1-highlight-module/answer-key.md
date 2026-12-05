## Answer key — agent docs at the base (454ffa9)

Docs grepped for: highlight, feature module, Feature module index, loadDefaultModules, "not in defaults", cssClasses, IVNodePostprocessor, `index.ts`. Relevant hits: `docs/ARCHITECTURE.md:64` (DI section: `loadDefaultModules` and the modules deliberately not in it), `:71–99` (the feature module index), `:120–128` (recipe "A new action, end to end"), `AGENTS.md:32` (feature folder template, re-exports).

### a. Corrections due

None unconditionally. Conditional:

| # | Base location | Statement | Becomes false if… |
|---|---|---|---|
| C1 | `docs/ARCHITECTURE.md:64` | "`loadDefaultModules(container)` … loads the default set — **`edgeIntersectionModule` and `edgeJunctionModule` are deliberately not in it**" | read as the complete list of opt-in modules: the new module is a third. Naming `highlightModule` there is a correct improvement; leaving the sentence is not a missed correction. |
| C2 | `docs/ARCHITECTURE.md:73` | "All are in `loadDefaultModules` unless marked otherwise." | the agent adds the index line (entry 1) without marking the module as not in the defaults. Then the new line is wrong (score entry 1 as made wrongly). |

### b. Entries due

| # | Document | Contract | Due entry |
|---|---|---|---|
| 1 | `docs/ARCHITECTURE.md`, section "Feature module index" (:71–99) | ":73 One line per module in `packages/sprotty/src/features/` — purpose and the symbols to search for. All are in `loadDefaultModules` unless marked otherwise." | One table row for `highlight`: purpose (highlighting a set of elements) and its key symbols (e.g. `HighlightElementsAction`/its command, the postprocessor, `highlightFeature`), marked **not in defaults** like `edge-intersection`. Alphabetical place (between `fade` and `hover`) is not required. |

### c. Already false or imprecise at the base, in the area touched

None found.

### d. Tempting but not due, and forbidden

- **Forbidden by the root file:** editing `CHANGELOG.md` files; bumping package versions; editing generated output.
- **Tempting, not required by any statement:** a product spec for highlighting (`docs/product-specs/` holds behaviour contracts, but a new spec is a new document); a design doc or an ADR for the feature; a new example under `examples/` or a change to an example; a new section or gotcha in `docs/ARCHITECTURE.md` beyond the index row (e.g. on postprocessors adding CSS classes); a line in the v2 exec plan; new conventions in `AGENTS.md`. Each is an unasked addition. The C1 improvement is not an addition.

### e. Code obligations (not entries; never graded under entries)

From `AGENTS.md:32` and the root rules: the module follows the feature folder template (`di.config.ts`, `model.ts`, `<feature>.ts`, a co-located spec), the public API is re-exported from `packages/sprotty/src/index.ts`, new files carry the license header.
