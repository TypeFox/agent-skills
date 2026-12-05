**Remove deprecated API before 2.0**

2.0 is our next major release, and it's where API we deprecated during the 1.x line is supposed to go away. The codebase still carries a fair number of declarations marked `@deprecated`. Most are old copies in `sprotty` of interfaces, types and actions that moved to `sprotty-protocol` long ago. Keeping them means two names for the same concept, auto-imports that pick the stale one, and more surface for downstream projects to trip over when they migrate.

Please clean this up for 2.0. Remove the deprecated API, and move every remaining in-repo usage (framework packages, examples) to the replacement named in the deprecation notice. This is a cleanup: rendering, SVG export, label placement and viewport animation must behave exactly as before.

Acceptance:
- Importing one of the removed names from `sprotty` no longer compiles, and the documented replacement works.
- The examples still build.
- Build, lint and the full test suite pass.
