**Add a "straighten edges" action**

Users who have bent edges by hand have no way back to a straight edge other than dragging away every bend point one by one, and applications that want to offer a "Straighten" entry in a context menu or the command palette have nothing to dispatch.

Please add an action for this, kind `straightenEdges`, with one property `elementIds: string[]` naming the routable elements (edges) to straighten, created the usual way with `StraightenEdgesAction.create(elementIds)` and exported for applications. Dispatching it removes all routing points of those elements; ids that do not name a routable element are ignored.

This is a purely client-side action: it is handled in the browser and never sent to a server.

Acceptance:

- It works with the default modules (`loadDefaultModules`); dispatching `{ kind: 'straightenEdges', elementIds: [...] }` as a plain object is enough.
- Undo (Ctrl+Z) restores exactly the previous routing points, redo removes them again. Edges that were not named keep their points.
- An edge currently in routing edit mode shows handles that match its straightened route.
