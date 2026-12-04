# How the hash is computed

1. Collect every regular file under `DIR`, recursively, minus excluded paths.
2. Sort the files by their relative path, written with forward slashes.
3. For each file, in that order, feed the outer hash with the relative path,
   a NUL byte, the hex digest of the file's contents, and a newline.
4. The tree's hash is the hex digest of the outer hash.

Timestamps, permissions, owners and the order in which the file system lists
the files play no part. Renaming a file changes the hash; so does changing a
single byte.
