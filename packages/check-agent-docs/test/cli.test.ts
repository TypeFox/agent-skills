// The command line: its options, the help, and what a wrong call returns.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { suite, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { packageVersion } from '../src/main.ts';
import { runMain, tmp, write } from './helpers.ts';

function broken(): string {
    const root = tmp();
    write(root, 'AGENTS.md', '# Agents\n');
    write(root, 'fixtures/AGENTS.md', 'Run `npm run nope`.\n');
    write(root, 'fixtures/package.json', '{"scripts": {}}');
    write(root, 'samples/old/CLAUDE.md', 'See `samples/old/gone.md`.\n');
    return root;
}

suite('command line', () => {
    test('--help prints the usage on stdout and exits with 0', () => {
        for (const flag of ['--help', '-h']) {
            const run = runMain([flag]);
            assert.equal(run.status, 0);
            assert.equal(run.err, '');
            assert.match(run.out, /^Usage: check-agent-docs \[options\] \[REPO_ROOT \| FILE\.md \.\.\.\]/);
            assert.match(run.out, /Exit status: 0 the docs hold/);
        }
    });

    test('the help and the README list the same options', () => {
        const options = (text: string): string[] => [...new Set(text.match(/(?<![\w-])--[a-z][a-z-]+/g))].sort();
        const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
        const table = readme.slice(readme.indexOf('## Options'), readme.indexOf('## Development'));
        const help = runMain(['--help']).out;
        assert.deepEqual(options(table.split('\n').filter(line => line.startsWith('| `-')).join('\n')
            .replace(/\|[^|]*\|$/gm, '')), options(help.slice(help.indexOf('Options:'))));
    });

    test('--version prints the version of the package', () => {
        assert.deepEqual(runMain(['--version']), { status: 0, out: `${packageVersion()}\n`, err: '' });
    });

    test('an unknown option is a usage error that names the nearest option', () => {
        const run = runMain(['--strct', broken()]);
        assert.equal(run.status, 2);
        assert.equal(run.out, '');
        assert.match(run.err, /unknown option '--strct'\n\(Did you mean --strict\?\)/);
    });

    test('an option without its value is a usage error', () => {
        const run = runMain(['--base']);
        assert.equal(run.status, 2);
        assert.match(run.err, /--base <rev>.*argument missing/);
    });

    test('a value follows a space or an equals sign, and a repeated option adds up', () => {
        const root = broken();
        assert.equal(runMain([root]).status, 1);
        assert.equal(runMain(['--exclude', 'fixtures/*', root]).status, 1);
        assert.equal(runMain(['--exclude', 'fixtures/*', '--exclude=samples/*', root]).status, 0);
    });

    test('options may follow the path, and -- ends them', () => {
        const root = broken();
        assert.equal(runMain([root, '--exclude', 'fixtures/*', '--exclude', 'samples/*']).status, 0);
        assert.equal(runMain(['--exclude', '{fixtures,samples}/*', '--', root]).status, 0);
    });

    test('without a path the current directory is checked', () => {
        const root = broken();
        assert.equal(runMain([], root).status, 1);
        assert.equal(runMain(['--exclude', '{fixtures,samples}/*'], root).status, 0);
    });

    test('where the runtime starts no process, git counts as missing', () => {
        // Under Node's permission model the call that starts git throws; the
        // run then goes on as it does on a machine without git.
        const root = tmp();
        write(root, 'AGENTS.md', '# Agents\n');
        const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
        const run = spawnSync(process.execPath, ['--permission', '--allow-fs-read=*', cli, root], { encoding: 'utf8' });
        assert.equal(run.status, 0, run.stderr);
        assert.match(run.stdout, /Result: OK/);
        assert.equal(run.stderr, '');
    });
});
