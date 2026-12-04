---
name: release
description: Cut a tablr release — bump the version, check the package contents, and tag. Use when asked to release, publish, or tag a new tablr version. Not for changing the CLI itself.
---

# Releasing tablr

1. Make sure the working tree is clean and you are on `main`.
2. Run `npm test` and `npm run lint`; both must pass.
3. Bump the version with `npm version <patch|minor|major> --no-git-tag-version`.
4. Check what would be published: `npm pack --dry-run`. Only `src/`,
   `README.md` and `package.json` should be listed.
5. Commit as `Release vX.Y.Z`, then tag: `git tag vX.Y.Z`.
6. Do not run `npm publish` yourself — a maintainer publishes from the tag.
