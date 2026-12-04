# treehash

treehash computes one content hash for a whole directory tree. Two trees
with the same files, under the same relative paths and with the same
contents, get the same hash — on any machine, whatever the order the files
were written in, their timestamps or their permissions.

We use it in CI to skip deploys when a build output did not change, and to
check that a release archive unpacks to exactly what was built.

- New here? Start with [Getting started](getting-started.md).
- All options: [Usage](usage.md).
- What exactly goes into the hash: [How the hash is computed](reference/algorithm.md).
