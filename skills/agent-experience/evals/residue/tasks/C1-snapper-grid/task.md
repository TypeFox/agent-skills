**Make the `CenterGridSnapper` grid size configurable**

`CenterGridSnapper` always snaps to a 10×10 grid. Applications that want a coarser or finer grid, or different horizontal and vertical spacing, currently have to subclass it only to override the `gridX`/`gridY` getters.

Please make the grid size configurable without subclassing: `gridX` and `gridY` on `CenterGridSnapper` should become writable, so that an application can configure it in its DI module, for example:

```ts
bind(TYPES.ISnapper).toDynamicValue(() => {
    const snapper = new CenterGridSnapper();
    snapper.gridX = 25;
    snapper.gridY = 40;
    return snapper;
});
```

Acceptance:

- Without configuration, snapping behaves exactly as today (10×10).
- With a configured grid, dragged nodes snap their centre to it and routing points snap to it as plain points. Each snapper instance keeps its own values.
- Subclasses in downstream projects that override the `gridX`/`gridY` getters keep compiling and keep their own grid. This is public API, so it must not break.
