// The manifest: what is published, and the promise that the package installs nothing else.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { suite, test } from 'node:test';
import { packageVersion } from '../src/main.ts';

const manifest = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

suite('package.json', () => {
    test('has no runtime dependencies', () => {
        for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies', 'bundleDependencies']) {
            assert.deepEqual(manifest[field] ?? {}, {}, field);
        }
    });

    test('publishes the build and nothing else', () => {
        assert.deepEqual(manifest.files, ['dist']);
        assert.deepEqual(manifest.bin, { 'check-agent-docs': 'dist/cli.js' });
    });

    test('reports its own version', () => {
        assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
        assert.equal(packageVersion(), manifest.version);
    });
});
