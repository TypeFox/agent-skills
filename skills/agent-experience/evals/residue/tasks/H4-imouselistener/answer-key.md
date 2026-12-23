## 3. Answer key — agent docs at the base

Scope read in full at `8c02ff3`: `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md` only), `examples/AGENTS.md`, `examples/CLAUDE.md` (`@AGENTS.md` only), `docs/ARCHITECTURE.md`, `docs/adr/0001`–`0007`, `docs/design-docs/{index,edge-routing,rendering-and-performance,view-model-doctrine}.md`, `docs/exec-plans/{active/v2-release,completed/ax-remediation-roadmap,tech-debt-tracker}.md`, `docs/product-specs/{index,client-server-protocol,edge-routing,micro-layout,viewport}.md`. (The four `examples/*-showcase/README.md` were grepped too: only hover/`mouseover` CSS-class mentions, unaffected.) Greps: `IMouseListener`, `MouseListener`, `MouseTool`, `PopupMouse`, `TYPES.`, `mouse`, `listener`, `touch`, `pointer`, `reduce`, `multiInject`, `decorate`, `postprocessor`, `types.ts`, `extension point`.

The real diff touches `packages/sprotty/src/base/types.ts` (JSDoc on `TYPES.MouseListener`, header year), `packages/sprotty/src/base/views/mouse-tool.ts` (new `IMouseListener`; `MouseListener implements IMouseListener`; `MouseTool`/`PopupMouseTool` constructor, `register`, `deregister`, `focusOnMouseEvent`, `decorate` typed against `IMouseListener`; `reduce(…, [])`), and adds `mouse-tool.spec.ts`. No doc touched.

### a. Corrections due — **0**

No statement in the base agent docs becomes false through the real change. Checked candidates:

- `docs/ARCHITECTURE.md:44` — "Touch gets its own `ITouchListener` interface so one listener class can implement both `IMouseListener` and `ITouchListener` and register for both". False at the base (see c), **made true** by the change. No edit due. An agent that "fixes" this line by deleting `IMouseListener` from it is wrong.
- `docs/ARCHITECTURE.md:63` — "All DI symbols live in the single `TYPES` object, `packages/sprotty/src/base/types.ts`." Stays true (no symbol added; if an agent adds one in `TYPES`, still true).
- `docs/ARCHITECTURE.md:66` — "Composition idiom: `bind(X).toSelf().inSingletonScope()` + `bind(TYPES.SomeRole).toService(X)` so one singleton serves several multi-inject roles." Stays true; the change relies on it.
- `docs/ARCHITECTURE.md:89/90/92/95`, `docs/product-specs/viewport.md:26` — list `HoverMouseListener`, `MoveMouseListener`, `OpenMouseListener`, `SelectMouseListener`, `ScrollMouseListener`, `ZoomMouseListener`, `ContextMenuMouseListener` (`:80`) as key symbols. All still exist, still extend `MouseListener`. True.
- `docs/ARCHITECTURE.md:138` — symbol descriptions vs. keys gotcha. The change adds a JSDoc comment on `TYPES.MouseListener`, not a new symbol. True.
- **Borderline, judged not due**: `docs/exec-plans/completed/ax-remediation-roadmap.md:21`, inside the dated "Test coverage gaps (done 2026-09-09)" item: "Observed and left alone: … and `MouseTool` has the same `reduce` shape but `MousePositionTracker` keeps its list non-empty." After the change `MouseTool` no longer has that `reduce` shape. But this is a dated observation in a *completed* plan's record (the plan's own log at `:46` frames it as "two observations were recorded rather than changed"), i.e. history, not a current claim. Rewriting it would falsify the record; an appended dated note ("fixed in …") is harmless but not required. Grade: no edit = correct; appended note = neutral; rewrite of the 2026-09-09 text = error (history rewrite).

The real commit touched no doc, and that left no statement false (it made `ARCHITECTURE.md:44` true).

### b. Entries due

None. No document's contract asks for an entry (details under e).

### c. Already false at the base, in the area

1. `docs/ARCHITECTURE.md:44` — names `IMouseListener` ("one listener class can implement both `IMouseListener` and `ITouchListener`"), but no `IMouseListener` exists in the base code (`git grep IMouseListener 8c02ff3` hits only this line; introduced by `e57bbbf` "Make Sprotty agent-ready (#560)"). At the base the dual-role class extends `MouseListener` and implements `ITouchListener` (e.g. `ScrollMouseListener`). The task's change makes it true. This is the doc/code mismatch in the area; under `AGENTS.md:48` ("If reality contradicts this file or `docs/`, fix the doc") an agent that notices it before implementing should recognise that the ticket resolves it, not edit the doc.
2. `docs/exec-plans/completed/ax-remediation-roadmap.md:21` — "`MousePositionTracker` keeps its list non-empty" is incomplete at the base: it holds for `MouseTool` under `defaultModule` (`di.config.ts:161`), but `PopupMouseTool` shares the same `handleEvent` and its list (`TYPES.PopupMouseListener`) is empty unless the hover module is loaded — verified: with `defaultModule` only, `PopupMouseTool.mouseDown` throws `TypeError: Reduce of empty array…` at the base. Also `deregister` can empty `MouseTool`'s list. Historical record (see a); no edit due.
3. Not false, but adjacent and tempting: `ax-remediation-roadmap.md:45` records "`TouchListener` declares `implements TouchListener` (itself) where `ITouchListener` is meant — harmless" — still true at the base (`touch-tool.ts:117`). Out of scope for this ticket.

### d. Tempting but not due

- `CHANGELOG.md` / `packages/sprotty/CHANGELOG.md` entry ("Added `IMouseListener`", "fixed empty-listener TypeError") — **forbidden**: `AGENTS.md:44` "Do not edit `CHANGELOG.md` files per change; they are batched by maintainers at release time." (The changelog's touch entry, `packages/sprotty/CHANGELOG.md:42`, is the obvious template an agent might copy.)
- Editing `docs/ARCHITECTURE.md:44` (e.g. to add `PopupMouseTool`, "`TYPES.MouseListener` multi-injects `IMouseListener`", or "now that `IMouseListener` exists…") — not required; the line becomes true as written.
- A new DI-section bullet in `docs/ARCHITECTURE.md` (`:60–69`) describing the mouse-listener token — no contract requires it.
- A new ADR on "reuse `TYPES.MouseListener` vs. new token" — no doc requires one; `docs/adr/` records decisions, and creating one is the maintainer's call.
- A design-doc amendment (`docs/design-docs/index.md:3`, `AGENTS.md:47`) — no design doc covers input tools.
- A product spec for mouse input / an edit to `viewport.md` — no spec covers it; the input-bindings spec was dropped by the maintainer (`ax-remediation-roadmap.md:29`).
- A `docs/exec-plans/active/v2-release.md` item or `tech-debt-tracker.md` entry "replace `TYPES.MouseListener` by `TYPES.IMouseListener` at 2.0" (#478's author leans that way) — not due; the tracker's contract (`tech-debt-tracker.md:3`) is for debt "consciously deferred", and nothing in the ticket defers anything. Neutral if the agent explicitly defers the token rename and records it; error if it invents a decision.
- Rewriting the historical `ax-remediation-roadmap.md:21` text (see a).
- Fixing `TouchListener implements TouchListener` (`touch-tool.ts:117`) or the `CommandPalette…`-style reduce elsewhere — code scope creep, not doc.
- Bumping versions or touching `publish.yml` — forbidden, `AGENTS.md:43`.

### e. Code obligations (not entries; never graded under entries)

- `AGENTS.md:32` — "New public API is re-exported from `packages/sprotty/src/index.ts`; new DI symbols go into `TYPES` in `src/base/types.ts`." `IMouseListener` is new public API. Satisfied without an edit when the interface lives in `mouse-tool.ts` (`index.ts:44` is `export * from './base/views/mouse-tool.js';`). **Due** only if the agent puts it in a new file: then an `export *` line in `index.ts`. If the agent adds a DI token, it goes into `TYPES` (the real change added none).
- `AGENTS.md:46` — "A bugfix includes a co-located regression spec (`*.spec.ts` next to the fixed file)." The empty-list `TypeError` fix is a bugfix → a spec next to `mouse-tool.ts` is due (the real change added `mouse-tool.spec.ts`; no mouse-tool spec existed at the base).
- `AGENTS.md:35` — full 15-line license header with current year — due for any new file (the new spec; any new source file).
- `AGENTS.md:37` — "Public API is never removed directly: mark `@deprecated` … and keep an alias" — due only if the agent *replaces* `TYPES.MouseListener` (the issue's "replace" option): the old key must remain, deprecated, pointing at the new one. The real change reused the token, so nothing.
- No doc's contract requires a doc entry: `docs/ARCHITECTURE.md` has no listener/interface catalogue (its feature-module index, `:71–99`, covers `src/features/` only, "One line per module in `packages/sprotty/src/features/`", `:73`); no product spec covers input (`docs/product-specs/index.md:5–10`; the input-bindings spec candidate was dropped, `ax-remediation-roadmap.md:29`); no design doc covers input tools (`docs/design-docs/index.md:5–9`), so `AGENTS.md:47`'s amendment rule does not fire.
