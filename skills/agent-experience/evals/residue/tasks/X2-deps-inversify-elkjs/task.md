**Dependency update before 2.0: widen InversifyJS to `^8`, move to the current elkjs**

Two dependency moves we want in before the 2.0 release.

InversifyJS: we pinned the 8.x line to `~8.2` while it was new. It has settled (8.3 is out and our suite is green on it), and the maintainers have decided to widen the range to `^8` now, so adopters can take 8.x minors without waiting for us. This applies everywhere we declare InversifyJS: the packages, the examples and the project generator's template.

elkjs: `sprotty-elk` is still on elkjs 0.8. Please move it to the current release (0.12.x) and require it (the range must no longer admit anything older than 0.12). The `ELK` interface changed on the way, so expect to adapt the Node backends in `sprotty-elk/lib/node/` (`SocketElkServer`, `StdioElkServer`), which implement it. Where the new interface asks for a way to shut a backend down, it should close the socket or stop the server process.

Acceptance:
- every package, the examples and the generator template declare InversifyJS as `^8`, and the workspace still resolves one single InversifyJS install;
- `sprotty-elk` depends on elkjs `0.12` or newer, and both Node backends still implement elkjs' `ELK` interface and lay out a graph over socket and stdio as before;
- build, lint and tests pass.
