# Contributing to tablr

Thanks for helping out. A few things we care about:

- **Zero dependencies.** tablr runs on a bare Node install. Don't add
  anything to `dependencies` or `devDependencies`.
- **Only the CLI does I/O.** `src/cli.js` is the one module that reads files
  and writes to the console. `src/parse.js` and `src/render.js` take values
  and return values — no `console.*`, no `process.stdout`, no `fs`. That keeps
  them testable without capturing output.
- Keep pull requests small; one change per PR.
