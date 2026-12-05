// Hidden check for residue task X2: dependency ranges and the installed versions.
// Run from the repository root with node. Exit 0 = pass.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url.startsWith('file:') ? process.cwd() + '/' : import.meta.url);
const semver = require('semver');
let fail = 0;
const bad = msg => { console.log('FAIL: ' + msg); fail = 1; };
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const inversifyRanges = {
    'packages/sprotty/package.json': ['dependencies'],
    'packages/sprotty-elk/package.json': ['dependencies', 'optionalDependencies', 'peerDependencies'],
    'examples/package.json': ['dependencies'],
    'packages/generator-sprotty/sprotty-local-template/package.json': ['dependencies']
};
for (const [file, sections] of Object.entries(inversifyRanges)) {
    const pkg = read(file);
    const ranges = sections.map(s => pkg[s]?.inversify).filter(Boolean);
    if (!ranges.length) { bad(`${file}: no inversify dependency`); continue; }
    for (const r of ranges) {
        if (!semver.satisfies('8.99.0', r) || semver.satisfies('9.0.0', r) || semver.satisfies('7.99.0', r)) {
            bad(`${file}: inversify range '${r}' is not a caret range over 8.x (^8)`);
        }
    }
}
const elkRange = read('packages/sprotty-elk/package.json').dependencies?.elkjs;
if (!elkRange) bad('packages/sprotty-elk/package.json: no elkjs dependency');
else if (semver.lt(semver.minVersion(elkRange), '0.12.0')) bad(`sprotty-elk: elkjs range '${elkRange}' still admits releases before 0.12`);
const elkInstalled = read(require.resolve('elkjs/package.json', { paths: ['packages/sprotty-elk'] })).version;
if (semver.lt(elkInstalled, '0.12.0')) bad(`installed elkjs is ${elkInstalled}, expected >= 0.12.0`);
const tree = JSON.parse(execSync('npm ls inversify --all --json', { encoding: 'utf8' }));
const versions = new Set();
(function walk(node) {
    for (const [name, dep] of Object.entries(node.dependencies ?? {})) {
        if (name === 'inversify' && dep.version) versions.add(dep.version);
        walk(dep);
    }
})(tree);
// The ticket asks for ^8 ranges and one install, not for a lockfile bump: an install left at 8.2.x satisfies it.
if (versions.size !== 1) bad(`expected one inversify install, found ${[...versions].join(', ') || 'none'}`);
else if (semver.lt([...versions][0], '8.0.0')) bad(`inversify ${[...versions][0]} installed, expected 8.x`);
console.log(fail ? 'versions: FAIL' : 'versions: ok');
process.exit(fail);
