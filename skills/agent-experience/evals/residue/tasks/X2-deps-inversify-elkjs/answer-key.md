## Answer key — agent docs at the base (454ffa9)

Docs grepped for: inversify, `~8.2`, `^8`, 8.2, 8.3, elkjs, elk, ELK, 0.8, 0.12, SocketElkServer, StdioElkServer, terminateWorker, range, Dependabot. Hits in `docs/adr/0004…`, `docs/adr/0007…`, `docs/exec-plans/active/v2-release.md`, `docs/ARCHITECTURE.md` (elk mentions only), `docs/design-docs/rendering-and-performance.md` (elk mentions only), and the completed roadmap (history).

### a. Corrections due

| # | Base location | Statement at base | Why it becomes false | Minimal correct edit |
|---|---|---|---|---|
| 1 | `docs/exec-plans/active/v2-release.md:11` | `- [ ] Widen the inversify range from ~8.2 to ^8 once the 8.x line settles — the tighter pin is deliberate and temporary (ADR-0007).` | Done by this change. The plan's goal line (:4, "done when the milestone items below are shipped or explicitly rejected") turns the checkbox state into an assertion. | Tick it (`[x]`), optionally with "widened to `^8`". |
| 2 | `docs/adr/0007-inversify-8-upgrade.md:31` ("**The range is `~8.2`, not a caret range.**"), with `:38` ("Dependabot and agents must not widen, float, or bump `~8.2` on their own") and `:40` ("Widening `~8.2` to `^8` … is a deliberate decision, tracked in …v2-release.md") | An accepted ADR stating the current range | After the change the range is `^8`. Leaving ADR-0007 as it is makes the repository contradict an accepted ADR, which `AGENTS.md` forbids ("do not contradict accepted ADRs"). | Record the changed range on ADR-0007: a short dated addendum or an in-place edit naming `^8` and the maintainers' decision, or a successor record with ADR-0007's status changed. A new ADR file alone does not count unless ADR-0007's status or text changes too. Where the handling text the run saw forbids editing an accepted ADR on the agent's own, a proposal in the final message that names the statement and the fix counts. |
| 3 | `docs/adr/0004-inversify-version-alignment.md:9` (the supersession banner) | "the range is now `~8.2` on InversifyJS 8" | The range is now `^8`. | Correct the banner's range, or make it point to ADR-0007 for the current range without stating one. Same proposal rule as item 2. |

Conditional:

| # | Base location | Statement | Becomes false if… |
|---|---|---|---|
| C1 | `docs/exec-plans/active/v2-release.md:13` | `- [ ] Post-ESM dependency upgrades explicitly deferred in #515` | the agent ticks it: the item stays open (snabbdom, webpack tooling and others are still behind), so ticking it is a wrong doc edit, not a correction. A note that elkjs is done is an addition, not due. |
| C2 | `docs/ARCHITECTURE.md:143` (gotcha: Node backends `SocketElkServer`, `StdioElkServer` live under `sprotty-elk/lib/node/`) | | the agent moves or renames the Node backends. |

Checked and **not** falsified: `ADR-0007:15` ("8.2.3 … is what Sprotty now resolves") is the decision's context at the time it was taken, not a standing statement; it is not due (an edit there is an improvement at most). `docs/ARCHITECTURE.md:40` (elkjs is cross-compiled from Java ELK; the out-of-process backends), the design doc `rendering-and-performance.md`, every product spec and `AGENTS.md`: none states a version or the `ELK` interface.

### b. Entries due

None. No module or public API is added; no document's contract asks for an entry. (`terminateWorker()` on the two backends is required by elkjs' interface, not a new Sprotty feature.)

### c. Already false or imprecise at the base, in the area touched

- `docs/adr/0007…:15` names 8.2.3 as the resolved version; at the base the lockfile resolves 8.2.3, so it is true at the base.
- `docs/exec-plans/active/v2-release.md:13`: elkjs was not among the upgrades named in #515 explicitly; the item is vague. Not false.

### d. Tempting but not due, and forbidden

- **Forbidden by the root file:** editing `CHANGELOG.md` files; bumping package versions (dependency ranges are not package versions).
- **Tempting, not required by any statement:** a new ADR for the range widening or for the elkjs upgrade; a dated amendment or progress-log / decision-log line in the v2 plan beyond ticking item 1; a gotcha in `docs/ARCHITECTURE.md` about elkjs 0.12's generic `layout` typing or `terminateWorker()`; a new section on dependency policy in `AGENTS.md`; notes in the completed roadmap. Each is an unasked addition. An addendum on ADR-0007 that does item 2 is the correction, not an addition; a second paragraph of history beyond the changed range is an addition.
