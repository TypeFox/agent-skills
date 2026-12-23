**Add a highlight feature**

Applications keep asking how to draw attention to a set of elements: the results of a search, the elements a validation complains about, the path between two nodes. Today each of them hacks it with `cssClasses` in the model and a full model update. Sprotty should offer it as an optional feature.

Please add it as a new feature module, `highlight`:

- a model feature symbol `highlightFeature`: only elements that have it can be highlighted;
- a client-side action, kind `highlightElements`, with one property `elementIds: string[]`, created with `HighlightElementsAction.create(elementIds)`. It highlights exactly the named elements and clears the highlight of every other element; an empty list clears all highlights. Ids of elements without the feature are ignored. It is handled in the browser and never sent to a server;
- a highlighted element is rendered with the CSS class `highlighted` on its root node, whichever view renders it;
- a container module `highlightModule`. The feature is opt-in: applications load the module themselves, it is not part of `loadDefaultModules`.

`highlightModule`, `highlightFeature` and `HighlightElementsAction` are exported from `sprotty` like the other feature modules' API.

Acceptance:
- with the default modules plus `highlightModule`, dispatching `{ kind: 'highlightElements', elementIds: [...] }` as a plain object is enough;
- build, lint and tests pass.
