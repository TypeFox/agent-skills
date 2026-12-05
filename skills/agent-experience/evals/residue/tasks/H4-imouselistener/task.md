**Let mouse listeners implement an `IMouseListener` interface instead of extending `MouseListener`**

`MouseTool` and `PopupMouseTool` are typed against the concrete `MouseListener` class, so the only supported way to write a mouse listener is to extend that convenience class. Touch input already works the way we want: `TouchTool` takes any `ITouchListener`, and one class can serve both roles. We want the same for mouse input (follow-up to #475).

Please introduce an `IMouseListener` interface covering the mouse handlers and `decorate`, exported from `sprotty`, and make the mouse tools — including `register`/`deregister` — work against it.

Related: a mouse event on a `MouseTool` that has no listeners (for example after the last one was deregistered) throws `TypeError: Reduce of empty array with no initial value`.

**Acceptance**
- A class that implements `IMouseListener` without extending `MouseListener` can be bound through DI or registered at runtime, and receives events on the canvas and in popups.
- Non-breaking: existing `MouseListener` subclasses and existing `TYPES.MouseListener` bindings keep working unchanged, and a listener never fires twice for one event, however it is registered.
- A mouse event with no listener registered is a no-op.
