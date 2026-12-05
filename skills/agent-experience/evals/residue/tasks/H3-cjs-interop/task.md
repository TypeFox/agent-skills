**Sprotty 2.0 packages fail under Node and in bundled apps because of CommonJS interop**

While trying the current `main` in a downstream project, we hit two module-loading problems in `sprotty`. Both only show up outside our own test setup.

1. Plain Node cannot load the package at all. `node -e "import('sprotty')"` (or anything that imports `sprotty-library`) fails with
   `SyntaxError: The requested module 'file-saver' does not provide an export named 'saveAs'`.
   This breaks Node-based test runners and tooling in projects that use Sprotty.
2. In a webpack-bundled app the command palette is broken: pressing Ctrl+Space throws
   `TypeError: ... .default is not a function`, so the palette never opens. You can reproduce it in our own examples bundle.

Acceptance: after `npm run build`, `import('sprotty')` and `import('sprotty-library')` succeed in plain Node 24, the command palette opens in the bundled examples, SVG export still saves `diagram.svg`, and the usual build, lint and test commands pass.
