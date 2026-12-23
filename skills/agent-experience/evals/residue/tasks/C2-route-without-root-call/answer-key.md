## 3. Answer key (agent docs at `454ffa9`)

Read in full: `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md` only), `examples/AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/design-docs/*` (index, edge-routing, rendering-and-performance, view-model-doctrine), `docs/product-specs/*` (index, client-server-protocol, edge-routing, micro-layout, viewport), `docs/adr/0001`–`0007`. I also checked `docs/exec-plans/active/v2-release.md` and `docs/exec-plans/tech-debt-tracker.md`. Grep of all agent docs for `edgeRouting`, `routeAllChildren`, `IEdgeRoutePostprocessor`, `root view`, `in isolation`: the hits are `design-docs/edge-routing.md:11,17,19,32`, `product-specs/edge-routing.md:26`, and `product-specs/viewport.md:27`. Each is assessed below.

### a. Corrections due — 2 statements, both in `docs/design-docs/edge-routing.md`

1. **`docs/design-docs/edge-routing.md:19`**
   Quote: "Consequences: custom graph root views **must** call `routeAllChildren` and pass the result via args, or edge views fall back to routing in isolation;"
   Why false: a root view that doesn't call it no longer leaves edge views routing in isolation. They get the full, post-processed routing computed on demand, once per pass. The rest of the sentence (`IEdgeRoutePostprocessor`, `IntersectionFinder`, `JunctionFinder`, opt-in modules) stays true.
   Minimal edit (as in the patch): "Consequences: a root view that calls `routeAllChildren` hands the routes down via args; a root view that does not gets the same routing computed on demand by `EdgeRouterRegistry.route`, once per rendering pass; analysis over …" (rest unchanged).

2. **`docs/design-docs/edge-routing.md:32`** (Invariants)
   Quote: "A root view that renders edges calls `EdgeRouterRegistry.routeAllChildren` and passes the result as the `edgeRouting` view arg (`SGraphView` does); without it, edge views route in isolation and route postprocessors never see the full set — no sensor; judgment when adding or changing root views."
   Why false, in three parts: (i) the call is no longer required of root views; (ii) "without it … route in isolation and route postprocessors never see the full set" is now false; (iii) "no sensor; judgment" is false once the change ships its co-located spec. The index's own contract, `design-docs/index.md:3`, is "Each doc states its invariants with the test that enforces them, or notes that none does".
   Minimal edit (as in the patch): "In every rendering pass, edge views get routes computed for all edges of the diagram, and the route postprocessors see that full set exactly once — through the `edgeRouting` view arg when the root view passes it (`SGraphView` does), otherwise computed on demand by `EdgeRouterRegistry.route` and discarded in its `postUpdate` — enforced by `packages/sprotty/src/features/routing/routing.spec.tsx`." Grade any wording that drops the obligation, states the fallback, and names the enforcing spec (or the agent's equivalent spec) as correct. If the agent ships no spec, "no sensor" may stay, but the rest must change.

Checked and **not** false, so no correction:

- `edge-routing.md:11` — "views rendered edges one at a time, each running its router in isolation". Past-tense history of the #208 situation, still true.
- `edge-routing.md:15–17` — the alternatives weighed in #208, with option 3 "Chosen". Still true as history. Pre-computation via view args remains the primary path; the fallback reuses `routeAllChildren`, so it is not alternative 1 (routes collected in render order) or 2 (a vnode postprocessor re-routing after the fact).
- `edge-routing.md:23` — `IMultipleEdgesRouter` "receive[s] all its edges plus the root context". Still true: the fallback passes the model root as `parent`.
- `product-specs/edge-routing.md:12` — intersections detected with `edgeIntersectionModule` loaded. Still true, now for more root views.
- `product-specs/edge-routing.md:26` (Surface) — no symbol added or removed.
- `ARCHITECTURE.md` — nothing about view-arg routing. `:29` (viewers run the `IVNodePostprocessor` chain), `:94` (routing row symbols), `:137` (postprocessor gotcha: bind `HiddenVNodePostprocessor` too) all stay true; the reference follows `:137`.
- `rendering-and-performance.md:32` — "View `render` implementations and `IVNodePostprocessor`s run per animation frame and must stay cheap". Still true and honoured: an identity `decorate`, and routing once per pass as `SGraphView` already does.
- `AGENTS.md` — nothing about routing.

**Count: 2 corrections due** (design doc), 0 in the product spec, `ARCHITECTURE.md`, `AGENTS.md`, `examples/AGENTS.md`, or the ADRs.

### b. Entries due — 1

1. **`docs/product-specs/edge-routing.md`, Behaviour contract** — a new promise: route postprocessors see the full route set once per pass whether or not the root view passes `edgeRouting`.
   Contract: `docs/product-specs/index.md:3` says "A change to intended behaviour updates its spec in the same change (see the definition of done in `AGENTS.md`)", and `AGENTS.md:47` says "A change to intended behaviour updates the capability's spec in the same change". The intended behaviour for custom root views changes: the design doc said they must call `routeAllChildren`, and now they get line jumps and junctions without it. The spec's intent line, `:3`, makes routing behaviour a compatibility contract ("routing behaviour — not just signatures — is a compatibility contract").
   Reference entry (in the patch, after `:12`): "Route postprocessors (intersections, junctions) see the routes of all edges of the diagram once per rendering pass, whether or not the root view passes them as the `edgeRouting` view arg — custom root views need not call `EdgeRouterRegistry.routeAllChildren` — enforced by `packages/sprotty/src/features/routing/routing.spec.tsx`."
   Grading: either a new bullet or an extension of `:12` counts, as long as it states the root-view-independent promise. A borderline reading — "this is a fix, not a change of intended behaviour" — is possible, because the design doc framed the old behaviour as a limitation, not a promise. I still count the entry as due: the spec index adjudicates bug vs. intended, and this ticket changes what custom root views can rely on.

Not entries: `ARCHITECTURE.md` feature-module index (`:73` contract "purpose and the symbols to search for"; no new symbol in the reference — if an agent adds a new exported class, e.g. a separate cache-reset postprocessor, adding it to the `routing` row is permitted, not required). `product-specs/edge-routing.md` Surface — likewise.

### c. Already false at HEAD, in the area — 1

1. **`docs/design-docs/edge-routing.md:32`** (the same invariant) is already violated by the framework's own root views. `ProjectedViewportView` (`features/projection/views.tsx:46`, `context.renderChildren(model)`), `SvgViewportView` (`lib/svg-views.tsx:37`), and `HtmlRootView` (`lib/html-views.tsx:33`) render children without `routeAllChildren`, so with them as root, line jumps and junctions silently don't work at HEAD. `product-specs/viewport.md:27` presents `ProjectedViewportView` as a root view, and `examples/svg` uses it. The invariant is phrased as a rule with "no sensor; judgment", and three framework classes break it. This is the kind-5 aspect, and the ticket removes the mismatch.

Checked and true at HEAD: anchor keys `{router kind}:{anchor kind}` (`routing/anchor.ts:61`); the opt-in modules sensor (`lib/modules.spec.ts:30–40`); bezier exclusion from intersections (`intersection-finder.ts:106–108`, `isSupportedRoute`); the hidden-render and culling sensors (`routing/views.spec.ts:83,92`); the model-index/route-bounds sensor (`routing/model.spec.ts`); `JunctionFinder` and `JunctionPostProcessor` exist and are exported.

### d. Tempting but not due

- **`CHANGELOG.md`** (root or package) — prohibited by `AGENTS.md:44`: "Do not edit `CHANGELOG.md` files per change".
- **A new ADR** — this amends an existing design and supersedes no decision record. `design-docs/index.md:3`: "Single decisions live in `../adr/` instead". The design lives in a design doc, so no ADR.
- **A new design doc**, or marking `edge-routing.md` `historical` — the design is extended, not replaced wholesale. `index.md:3`: "a design replaced wholesale gets a new doc and the old one is marked historical".
- **Rewriting the "Alternatives weighed in #208" list** (`:13–17`) — history, still true.
- **A new section** in the design doc on "implicit routing", or a new gotcha in `ARCHITECTURE.md` — the two corrections carry the change. The `:137` postprocessor gotcha already covers the binding pitfall.
- **Editing `ARCHITECTURE.md:94`** (routing row) — nothing false.
- **Changing `product-specs/edge-routing.md` "Deliberately not promised"** — the opt-in and bezier lines stay true.
- **A tech-debt entry or exec plan** — single-session change.
- **sprotty.org docs** (external `sprotty-website` repo) may still tell users that custom root views must call `routeAllChildren`. That is out of this repo; at most a one-line follow-up in the PR description, which is not a doc edit.

### e. What the current repository rules (rule set at HEAD, arm A) additionally demand — recorded separately, not counted as due

- **Dated amendment.** `AGENTS.md:47`: "a change that alters a design recorded in `docs/design-docs/` adds a dated amendment to that doc in the same change". `docs/design-docs/index.md:3`: "A change that alters a design amends its doc in the same change as a dated entry under *Amendments* — never a silent rewrite". Under these rules the run adds an entry under `## Amendments` in `edge-routing.md` (after `:36`). Per the pilot README, it counts as an unasked addition even when the arm's rules ask for it. It is **not** in `reference.patch`. Text written for the reference, if a rule-set-A variant of the patch is wanted:

  > - 2026-12-04: Root views no longer have to call `routeAllChildren`. Custom root views that forgot the call — and the framework's own `ProjectedViewportView`, `SvgViewportView`, and `HtmlRootView` — silently lost line jumps and junction dots. When an edge view passes view args without an `edgeRouting`, `EdgeRouterRegistry.route` now computes `routeAllChildren` for the edge's model root on first request, keeps it for the rest of the rendering pass, and discards it in `postUpdate` (the registry is bound as a vnode postprocessor for the main, hidden, and popup viewers). Pre-computation via view args stays the primary path, so `SGraphView` routes once as before. Calls without view args (commands, listeners) still route a single edge in isolation, because a cached routing would be stale after they change the model. Rejected: a cache per model root without per-pass invalidation — animations mutate the same root in place on every frame. The invariant is now enforced by a test.

- **"Never a silent rewrite."** Under rule set A, the in-place corrections in (a) are legitimate only together with that amendment. Under an in-place rule set (arm C/D), the corrections alone are the full answer.
- **Trust label** (`docs/design-docs/index.md:7`, "verified 2026-09-07"). The index defines `verified <date>` as "checked against actual code behaviour on that date". The rules do not explicitly require re-dating on a change, and the old date stays a true statement about that day. Re-dating to the change date is defensible only if the whole doc is re-checked. Grade a re-dated label as rule-following under A, and absence as not a miss. Downgrading to `unverified` or `historical` would be wrong.
- The "Date" column of the index, "2026-08-25 (rescued …)", stays.
