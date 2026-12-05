**sprotty-elk: reduce the maintenance surface**

Going through coverage for `sprotty-elk`, a good part of the package is not exercised by anything in this repository: no spec runs it, and some of it is not referenced anywhere in the repo either. That is code we ship and carry through every release without knowing whether it still works.

Please reduce the maintenance surface of `sprotty-elk`: remove what is unused or untested, and make sure that whatever stays is covered by co-located specs.

Acceptance:

- Everything the package still ships is exercised by at least one spec in the package.
- Nothing the examples use breaks (the examples are part of `npm run build`).
- Build, lint and test pass.

Keep the change within `sprotty-elk`, apart from what removing code makes necessary elsewhere.
