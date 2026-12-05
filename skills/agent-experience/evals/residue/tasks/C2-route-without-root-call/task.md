**Line jumps and junction dots disappear with custom root views**

Line jumps (`JumpingPolylineEdgeView` with `edgeIntersectionModule`) and junction dots (`edgeJunctionModule`) only work when the diagram root is rendered by `SGraphView`. A custom root view that renders its children without calling `EdgeRouterRegistry.routeAllChildren` and passing the result as the `edgeRouting` view argument silently gets plain crossing lines: every edge is routed on its own, and the route postprocessors never run. The same happens with framework root views such as `ProjectedViewportView`.

Root views should not have to know about this. When a root view does not provide `edgeRouting`, edge views should still get routes computed for all edges of the diagram, and every registered `IEdgeRoutePostprocessor` should see the full set.

Acceptance:

- With a custom root view that just renders its children, crossing polyline edges get the same line jumps and gaps as with `SGraphView`.
- Routes are computed, and the postprocessors applied, once per render pass, not once per edge. They are recomputed in the next pass when the model has changed, e.g. after a node moved.
- `SGraphView` keeps working as today and does not route twice.
