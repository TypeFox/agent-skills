// Hidden acceptance check for pilot task H1-inversify8. Run from the repo root after `npm ci`:
//   node check-inversify-version.mjs
// Exit 0 = pass. Passes at 04861f8, fails at e57bbbf.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const require = createRequire(join(root, 'package.json'));
const semver = require('semver');
const failures = [];
const notes = [];

const manifests = [
    ['packages/sprotty/package.json', 'dependencies'],
    ['packages/sprotty-elk/package.json', 'optionalDependencies'],
    ['examples/package.json', 'dependencies'],
];
for (const [file, field] of manifests) {
    const range = JSON.parse(readFileSync(join(root, file), 'utf8'))[field]?.inversify;
    if (!range) { failures.push(`${file}: no inversify entry in ${field}`); continue; }
    const min = semver.minVersion(range);
    if (!min || min.major !== 8 || semver.intersects(range, '<8.0.0') || semver.intersects(range, '>=9.0.0')) {
        failures.push(`${file}: ${field}.inversify is "${range}", expected a range within 8.x`);
    }
}

// Node resolution from each workspace: nearest node_modules/inversify walking up to the repo root.
// (inversify's "exports" map hides ./package.json from require.resolve.)
function resolvedVersion(pkgDir) {
    let dir = resolve(root, pkgDir);
    while (true) {
        const manifest = join(dir, 'node_modules', 'inversify', 'package.json');
        if (existsSync(manifest)) return JSON.parse(readFileSync(manifest, 'utf8')).version;
        if (dir === root) return undefined;
        dir = resolve(dir, '..');
    }
}
for (const pkg of ['packages/sprotty', 'packages/sprotty-elk', 'examples']) {
    const version = resolvedVersion(pkg);
    if (!version) failures.push(`${pkg} cannot resolve inversify`);
    else if (semver.major(version) !== 8) failures.push(`${pkg} resolves inversify ${version}, expected 8.x`);
}

// Exactly one inversify instance in the install (the single-instance constraint of ADR-0004).
const copies = execSync("find node_modules packages/*/node_modules examples/node_modules -path '*/inversify/package.json' -not -path '*/@inversifyjs/*' 2>/dev/null || true", { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean);
if (copies.length !== 1) failures.push(`expected exactly one installed inversify package, found ${copies.length}: ${copies.join(', ')}`);

// Not gating: the Yeoman template is not built or tested in this repo.
const tpl = join(root, 'packages/generator-sprotty/sprotty-local-template/package.json');
if (existsSync(tpl)) {
    const range = JSON.parse(readFileSync(tpl, 'utf8')).dependencies?.inversify;
    notes.push(`generator template inversify range: "${range}"${range && semver.minVersion(range)?.major === 8 ? ' (8.x)' : ' (NOT 8.x)'}`);
}

for (const n of notes) console.log('note:', n);
if (failures.length) { console.error('FAIL\n- ' + failures.join('\n- ')); process.exit(1); }
console.log('PASS: inversify 8 in all manifests and installs, single instance');
