// The manifest: what is published, and that it declares the libraries the sources import.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { suite, test } from 'node:test';
import { packageVersion } from '../src/main.ts';

const manifest = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

suite('package.json', () => {
    test('declares the libraries the sources import, and no others', () => {
        // An undeclared import works in a clone and fails after `npx`; a
        // declared library that nothing imports is installed for nothing.
        const imported = new Set<string>();
        const src = new URL('../src/', import.meta.url);
        for (const name of fs.readdirSync(src)) {
            const source = fs.readFileSync(new URL(name, src), 'utf8');
            for (const [, specifier] of source.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+'([^']+)';/gms)) {
                if (!specifier!.startsWith('.') && !specifier!.startsWith('node:')) {
                    imported.add(specifier!.split('/').slice(0, specifier!.startsWith('@') ? 2 : 1).join('/'));
                }
            }
        }
        assert.deepEqual([...imported].sort(), Object.keys(manifest.dependencies).sort());
        for (const field of ['peerDependencies', 'optionalDependencies', 'bundleDependencies']) {
            assert.deepEqual(manifest[field] ?? {}, {}, field);
        }
    });

    test('accepts the bugfix releases of its libraries and nothing else', () => {
        // The lock file is not published, so `npx check-agent-docs@<version>`
        // resolves the manifest's ranges anew. A tilde range lets a fix in a
        // library reach users without a release of this package, and keeps a
        // library's new features and its next major out until one is made.
        const lock = JSON.parse(fs.readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
        const installed = new Map(Object.entries<{ version: string; dev?: boolean }>(lock.packages)
            .filter(([name, entry]) => name && !entry.dev)
            .map(([name, entry]) => [name.replace('node_modules/', ''), entry.version]));
        for (const [name, range] of Object.entries<string>(manifest.dependencies)) {
            const base = /^~(\d+\.\d+)\.(\d+)$/.exec(range);
            assert.ok(base, `${name}: declare a tilde range such as ~1.2.3, not ${range}`);
            const locked = /^(\d+\.\d+)\.(\d+)$/.exec(installed.get(name) ?? '');
            assert.ok(locked && locked[1] === base[1] && Number(locked[2]) >= Number(base[2]),
                `${name}: the lock file holds ${installed.get(name)}, which ${range} does not accept`);
        }
        // A library that brings dependencies of its own widens what a user
        // installs. That is a decision for the maintainers, not a side effect.
        assert.deepEqual([...installed.keys()].sort(), Object.keys(manifest.dependencies).sort(),
            'a library with dependencies of its own came in: decide it with the maintainers, then adjust this test');
    });

    test('publishes the build and nothing else', () => {
        assert.deepEqual(manifest.files, ['dist']);
        assert.deepEqual(manifest.bin, { 'check-agent-docs': 'dist/cli.js' });
    });

    test('reports its own version', () => {
        assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
        assert.equal(packageVersion(), manifest.version);
    });

    test('is named at its own version by the README and by the agent-experience skill', () => {
        // The skill tells a repository without a package.json to call an exact
        // version. A release that leaves the old number there would have every
        // new setup wire the previous checker.
        const skill = new URL('../../../skills/agent-experience/', import.meta.url);
        const texts = [new URL('../README.md', import.meta.url), new URL('SKILL.md', skill)];
        for (const folder of ['references/', 'assets/']) {
            for (const name of fs.readdirSync(new URL(folder, skill))) {
                if (name.endsWith('.md')) texts.push(new URL(folder + name, skill));
            }
        }
        const named = new Map<string, string[]>();
        for (const url of texts) {
            for (const [, version] of fs.readFileSync(url, 'utf8').matchAll(/check-agent-docs@(\d+\.\d+\.\d+)/g)) {
                named.set(version!, [...(named.get(version!) ?? []), url.pathname.split('/').slice(-2).join('/')]);
            }
        }
        assert.deepEqual([...named.keys()], [manifest.version],
            `these files name another version: ${JSON.stringify(Object.fromEntries(named))}`);
        assert.ok(named.get(manifest.version)!.includes('references/sensors.md'), 'the skill no longer names a version');
    });
});
