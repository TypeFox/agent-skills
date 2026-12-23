**Upgrade to InversifyJS 8 for Sprotty 2.0**

Sprotty 2.0 is our window for breaking changes, and the DI container upgrade belongs in it. We had planned on InversifyJS 7, but 8 replaced it this spring (8.0 shipped in March). Moving to 7 now would push adopters through a second migration soon after, so we decided to go straight to 8.

Please move all Sprotty packages, the examples and the project generator's template to InversifyJS 8, pinned to the 8.2 line (`~8.2`). InversifyJS 8 is a rewrite with breaking API changes, so expect a migration, not a version bump.

Acceptance:
- every package and example depends on and resolves one single InversifyJS 8.x install;
- applications that configure a Sprotty container with the documented helpers keep working, apart from changes InversifyJS 8 itself forces on application code;
- the examples behave as before: hover popups, edge routing (polyline, Manhattan, Bézier), center and fit, label editing, the command palette, and the client–server example;
- build, lint and tests pass.
