# FAQ

**Why not just hash a tar archive?**
A tar archive records timestamps, owners and the order files were added in,
so the same files can give different archives.

**Does treehash follow symlinks?**
It hashes what a symlink points to when that is a regular file.

**Can I compare hashes made with different algorithms?**
No. A `sha256` tree hash and a `blake2b` tree hash of the same tree differ.
