**Move the lint setup to ESLint's flat config**

We are still on ESLint 8 with the legacy `.eslintrc.js`. ESLint 8 has been end-of-life for a long time, and the eslintrc format is gone from current ESLint releases, so every month we wait makes the jump bigger. typescript-eslint 8 supports flat config, and we have no other ESLint plugin that would hold us back.

Please move the repository to a current ESLint release (9 or newer) with a flat config (`eslint.config.*`), and remove the legacy config. The core formatting rules we use (`brace-style`, `max-len`, `semi`, …) are deprecated in core ESLint; move them to `@stylistic` in the same step.

Acceptance:
- `npm run lint` runs the new setup over the same files as today and still fails on any finding;
- every rule the current config enforces still fires, with the same options;
- build, lint and tests pass.
