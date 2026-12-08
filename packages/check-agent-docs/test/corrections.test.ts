// The correction prompt, and what else is measured against a base revision.
// The rule and the cap were chosen on recorded changes outside this
// repository; these cases pin each part of the rule on a small one.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { suite, test } from 'node:test';
import { readChange } from '../src/change.ts';
import { CORRECTION_CAP } from '../src/corrections.ts';
import { commitAll, gitIn, hasGit, inspect, runMain, tmp, write } from './helpers.ts';

const needsGit = { skip: !hasGit() && 'git not available' };

const DOC = `# Architecture

Routing starts in \`src/router.ts\` and ends in \`EdgeRouterRegistry\`.
Sessions are kept by \`SessionStore.open()\`; the pool holds \`MAX_SESSIONS\` of them.
The dependency range is \`^6.1.3\`.
Each request calls \`render\` once.
Legacy clients go through \`src/legacy/bridge.ts\`.
`;

/** A repository with one commit: code, and a doc that cites it. */
function repo(): string {
    const root = tmp();
    write(root, 'AGENTS.md', 'Architecture: `docs/ARCHITECTURE.md`.\n');
    write(root, 'docs/ARCHITECTURE.md', DOC);
    write(root, 'src/router.ts', 'export class EdgeRouterRegistry {}\nexport function render() {}\n');
    write(root, 'src/sessions.ts', 'export const MAX_SESSIONS = 8;\nexport class SessionStore { open() {} }\n');
    write(root, 'src/legacy/bridge.ts', 'export const bridge = 1;\n');
    write(root, 'package.json', '{"dependencies": {"inversify": "^6.1.3"}}\n');
    commitAll(root);
    return root;
}

function edit(root: string, rel: string, from: string, to: string): void {
    const file = path.join(root, rel);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(from, to));
}

/** The lines of the prompt as [doc:line, cited, match]. */
function prompt(root: string): Array<[string, string, string]> {
    return inspect(root).corrections.map(c => [`${c.path}:${c.line}`, c.cited, c.match]);
}

suite('correction prompt', needsGit, () => {
    test('no change, no prompt', () => {
        const root = repo();
        assert.deepEqual(prompt(root), []);
        assert.ok(!runMain([root]).out.includes('Correction prompt'));
    });

    test('a doc line that cites an edited file', () => {
        const root = repo();
        edit(root, 'src/legacy/bridge.ts', 'bridge = 1', 'bridge = 2');
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:7', 'src/legacy/bridge.ts', 'path']]);
    });

    test('a doc line that cites a deleted or renamed file', () => {
        const root = repo();
        gitIn(root, 'mv', 'src/legacy/bridge.ts', 'src/bridge.ts');
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:7', 'src/legacy/bridge.ts', 'path-gone']]);
    });

    test('a file cited by the tail of its path, when the tail names one file', () => {
        const root = repo();
        write(root, 'docs/ARCHITECTURE.md', 'The registry lives in `router.ts`, the pool in `legacy/bridge.ts`.\n');
        write(root, 'lib/router.ts', 'export {};\n');
        commitAll(root, 'second router');
        edit(root, 'src/router.ts', 'render()', 'render(scene)');
        edit(root, 'src/legacy/bridge.ts', 'bridge = 1', 'bridge = 2');
        // `router.ts` names two files, so it names none; `legacy/bridge.ts` names one.
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:1', 'legacy/bridge.ts', 'path']]);
    });

    test('a symbol in a code span that the change removes, adds or edits', () => {
        const root = repo();
        edit(root, 'src/sessions.ts', 'MAX_SESSIONS = 8', 'MAX_SESSIONS = 16');
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:4', 'MAX_SESSIONS', 'changed']]);
        edit(root, 'src/sessions.ts', 'export const MAX_SESSIONS = 16;\n', '');
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:4', 'MAX_SESSIONS', 'removed']]);
    });

    test('a literal with a digit, such as a version range', () => {
        const root = repo();
        edit(root, 'package.json', '^6.1.3', '~8.2.0');
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:5', '^6.1.3', 'removed']]);
    });

    test('a plain word in a code span names nothing', () => {
        const root = repo();
        write(root, 'src/view.ts', 'export function render() { return render; }\n');
        assert.deepEqual(prompt(root), []);
    });

    test('a new, untracked file counts as part of the change', () => {
        const root = repo();
        write(root, 'src/pool.ts', 'import { SessionStore } from "./sessions";\n');
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:4', 'SessionStore', 'changed']]);
    });

    test('a doc line the change itself wrote is not put back in front of its author', () => {
        const root = repo();
        edit(root, 'src/sessions.ts', 'MAX_SESSIONS = 8', 'MAX_SESSIONS = 16');
        edit(root, 'docs/ARCHITECTURE.md', 'the pool holds', 'the pool now holds');
        assert.deepEqual(prompt(root), []);
    });

    test('changes to docs, prose and lock files prompt nothing', () => {
        const root = repo();
        write(root, 'README.md', 'Uses `EdgeRouterRegistry` and MAX_SESSIONS.\n');
        write(root, 'package-lock.json', '{"EdgeRouterRegistry": "MAX_SESSIONS ^6.1.3"}\n');
        write(root, 'docs/notes.md', 'See [architecture](ARCHITECTURE.md): `SessionStore`.\n');
        assert.deepEqual(prompt(root), []);
    });

    test('the most specific line first: gone file, removed symbol, edited file, symbol in changed lines', () => {
        const root = repo();
        gitIn(root, 'rm', '-q', 'src/legacy/bridge.ts');
        edit(root, 'package.json', '^6.1.3', '~8.2.0');
        edit(root, 'src/router.ts', 'render()', 'render(scene)');
        edit(root, 'src/sessions.ts', 'MAX_SESSIONS = 8', 'MAX_SESSIONS = 16');
        assert.deepEqual(prompt(root).map(line => line[2]), ['path-gone', 'removed', 'path', 'changed']);
    });

    test('among symbols, the one fewer doc lines cite comes first', () => {
        const root = repo();
        write(root, 'docs/ARCHITECTURE.md', 'The store is `SessionStore`.\nThe cap is `MAX_SESSIONS`.\n'
            + 'Never raise `MAX_SESSIONS` alone.\n');
        commitAll(root, 'docs');
        edit(root, 'src/sessions.ts', 'MAX_SESSIONS = 8', 'MAX_SESSIONS = 16');
        edit(root, 'src/sessions.ts', 'open() {}', 'open(id) {}');
        assert.deepEqual(prompt(root).map(line => line[1]), ['SessionStore', 'MAX_SESSIONS', 'MAX_SESSIONS']);
    });

    test('the printed prompt is capped, says so, and --verbose lists every line', () => {
        const root = repo();
        const cited = Array.from({ length: CORRECTION_CAP + 4 }, (_, i) => `Handler${i}Impl`);
        write(root, 'docs/ARCHITECTURE.md', cited.map(name => `Requests reach \`${name}\`.`).join('\n'));
        commitAll(root, 'docs');
        write(root, 'src/handlers.ts', cited.map(name => `export class ${name} {}`).join('\n'));
        const lines = (out: string): string[] =>
            out.split('\n').filter(line => /^ {2}docs\/ARCHITECTURE\.md:\d+ — /.test(line));
        const run = runMain([root]);
        assert.equal(lines(run.out).length, CORRECTION_CAP);
        assert.ok(run.out.includes(`(${CORRECTION_CAP} of ${cited.length} lines, the most specific first; `
            + '--verbose lists all)'));
        assert.equal(lines(runMain(['--verbose', root]).out).length, cited.length);
    });

    test('the prompt is a note: it names the line and what the change did, and fails nothing', () => {
        const root = repo();
        edit(root, 'package.json', '^6.1.3', '~8.2.0');
        const run = runMain(['--strict', root]);
        assert.equal(run.status, 0);
        assert.match(run.out, /^Correction prompt — .*"still true" is a valid result\.$/m);
        assert.ok(run.out.includes(
            '  docs/ARCHITECTURE.md:5 — `^6.1.3` — the change removes this from the lines it edits'));
        assert.ok(!runMain(['--report', root]).out.includes('Correction prompt'));
    });
});

suite('reading a change', needsGit, () => {
    test('renames, deletions, new files, odd names, and lines that look like diff headers', () => {
        const root = repo();
        const kept = Array.from({ length: 12 }, (_, index) => `kept line ${index}\n`).join('');
        write(root, 'sql/all queries.sql', `-- limit\nselect 1;\n++ odd\n${kept}`);
        write(root, 'old.ts', 'gone\n');
        commitAll(root, 'more files');
        write(root, 'sql/all queries.sql', `-- no limit\nselect 2;\n+++ odder\n${kept}`);
        gitIn(root, 'mv', 'sql/all queries.sql', 'sql/queries.sql');
        gitIn(root, 'rm', '-q', 'old.ts');
        write(root, 'untracked.ts', 'fresh\n');
        write(root, 'a "quoted" näme.ts', 'one\ntwo\n');
        gitIn(root, 'add', '-N', 'a "quoted" näme.ts');
        const files = readChange(root, 'HEAD').files
            .map(file => ({ ...file, writtenLines: [...file.writtenLines] }));
        assert.deepEqual(files, [
            {
                path: 'a "quoted" näme.ts', oldPath: 'a "quoted" näme.ts', deleted: false, added: ['one', 'two'],
                removed: [], writtenLines: [1, 2]
            },
            { path: 'old.ts', oldPath: 'old.ts', deleted: true, added: [], removed: ['gone'], writtenLines: [] },
            {
                path: 'sql/queries.sql', oldPath: 'sql/all queries.sql', deleted: false,
                added: ['-- no limit', 'select 2;', '+++ odder'], removed: ['-- limit', 'select 1;', '++ odd'],
                writtenLines: [1, 2, 3]
            },
            {
                path: 'untracked.ts', oldPath: 'untracked.ts', deleted: false, added: ['fresh'], removed: [],
                writtenLines: [1]
            }
        ]);
    });

    test('a file that was touched and not changed is no change, and git\'s index stays as it is', () => {
        // By default `git diff` stores the new file times in `.git/index` when it meets such a file.
        const root = repo();
        const past = new Date('2001-02-03T04:05:06Z');
        for (const rel of ['src/router.ts', 'src/sessions.ts', 'package.json']) {
            fs.utimesSync(path.join(root, rel), past, past);
        }
        edit(root, 'src/legacy/bridge.ts', 'bridge = 1', 'bridge = 2');
        const index = fs.readFileSync(path.join(root, '.git', 'index'));
        assert.deepEqual(readChange(root, 'HEAD').files.map(file => file.path), ['src/legacy/bridge.ts']);
        assert.deepEqual(prompt(root), [['docs/ARCHITECTURE.md:7', 'src/legacy/bridge.ts', 'path']]);
        assert.ok(fs.readFileSync(path.join(root, '.git', 'index')).equals(index), 'the run rewrote .git/index');
    });

    test('a file whose type changed has two patches, and the file after it keeps its own lines', () => {
        const root = repo();
        fs.rmSync(path.join(root, 'package.json'));
        fs.symlinkSync('src/router.ts', path.join(root, 'package.json'));
        edit(root, 'src/sessions.ts', 'MAX_SESSIONS = 8', 'MAX_SESSIONS = 16');
        assert.deepEqual(readChange(root, 'HEAD').files.map(file => [file.path, file.added, file.removed]), [
            ['package.json', ['src/router.ts'], ['{"dependencies": {"inversify": "^6.1.3"}}']],
            ['src/sessions.ts', ['export const MAX_SESSIONS = 16;'], ['export const MAX_SESSIONS = 8;']]
        ]);
    });

    test('a name that git writes in quotes, and a setting that changes how a patch names its file',
        { skip: process.platform === 'win32' && 'these names are not valid on Windows' }, () => {
            const root = repo();
            const names = ['back\\slash.ts', 'bell\x07.ts', 'plain name.ts', 'tab\there.ts'];
            for (const name of names) {
                fs.writeFileSync(path.join(root, name), 'before\n');
            }
            commitAll(root, 'odd names');
            gitIn(root, 'config', 'diff.mnemonicPrefix', 'true');
            names.forEach((name, index) => fs.writeFileSync(path.join(root, name), `after ${index}\n`));
            assert.deepEqual(readChange(root, 'HEAD').files.map(file => [file.path, file.added]),
                names.map((name, index) => [name, [`after ${index}`]]));
        });
});

suite('base revision', needsGit, () => {
    test('the default base is HEAD: the uncommitted work', () => {
        const root = repo();
        fs.appendFileSync(path.join(root, 'AGENTS.md'), 'One more rule.\n');
        const run = runMain([root]);
        assert.match(run.out,
            /^Agent docs: always loaded [\d,]+ bytes \(\+15\), all [\d,]+ bytes \(\+15\); change against HEAD\.$/m);
    });

    test('--base measures from where the branch left it, committed work included', () => {
        const root = repo();
        gitIn(root, 'branch', 'trunk');
        edit(root, 'package.json', '^6.1.3', '~8.2.0');
        fs.appendFileSync(path.join(root, 'docs/ARCHITECTURE.md'), 'One more line of text.\n');
        commitAll(root, 'upgrade');
        assert.deepEqual(prompt(root), []); // nothing uncommitted
        const run = runMain(['--base', 'trunk', root]);
        assert.ok(run.out.includes('docs/ARCHITECTURE.md:5 — `^6.1.3`'));
        assert.match(run.out, /all [\d,]+ bytes \(\+23\); change against trunk\.$/m);
    });

    test('what the base branch gained since the branch left it is not this change', () => {
        const root = repo();
        const trunk = gitIn(root, 'branch', '--show-current').trim();
        gitIn(root, 'checkout', '-q', '-b', 'feature');
        fs.appendFileSync(path.join(root, 'AGENTS.md'), 'One more rule.\n');
        commitAll(root, 'feature work');
        gitIn(root, 'checkout', '-q', trunk);
        fs.appendFileSync(path.join(root, 'docs/ARCHITECTURE.md'), 'A line the base branch gained meanwhile.\n');
        commitAll(root, 'trunk work');
        gitIn(root, 'checkout', '-q', 'feature');
        assert.match(runMain(['--base', trunk, root]).out, /all [\d,]+ bytes \(\+15\); change against/);
    });

    test('a shrinking doc set shows the decrease', () => {
        const root = repo();
        write(root, 'docs/ARCHITECTURE.md', '# Architecture\n');
        assert.match(runMain([root]).out, /always loaded [\d,]+ bytes \(±0\), all [\d,]+ bytes \(−\d+\)/);
    });

    test('a revision git does not know is a usage error that says how to get it', () => {
        const run = runMain(['--base', 'origin/main', repo()]);
        assert.equal(run.status, 2);
        assert.ok(run.err.includes('--base origin/main: git knows no such revision here'));
        assert.ok(run.err.includes('fetch-depth: 0'));
        assert.equal(run.out, '');
    });

    test('--base outside a work tree is a usage error; without it the run needs no git', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        assert.equal(runMain(['--base', 'main', root]).status, 2);
        const run = runMain([root]);
        assert.equal(run.status, 0);
        assert.match(run.out, /^Agent docs: always loaded 15 bytes, all 15 bytes\.$/m);
    });

    test('before the first commit there is nothing to compare with', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        gitIn(root, 'init', '-q');
        const run = runMain([root]);
        assert.equal(run.status, 0);
        assert.ok(!run.out.includes('change against'));
    });
});

suite('report', () => {
    function repoWithFailures(): string {
        const root = tmp();
        fs.mkdirSync(path.join(root, 'src'));
        write(root, 'AGENTS.md', '[setup](setup.md)\n\nEvery module under `src/` has a test.\n\n## Changelog\n');
        return root;
    }

    test('the volume table, then one line per hard failure, in place of the findings', () => {
        const run = runMain(['--report', repoWithFailures()]);
        assert.equal(run.status, 1);
        const lines = run.out.trimEnd().split('\n');
        assert.equal(lines[0], 'Agent docs, in bytes:');
        const failed = lines.filter(line => line.startsWith('NOT DELIVERABLE')).map(line => /\[(.+?)\]/.exec(line)![1]);
        assert.deepEqual(failed, ['link', 'universal-claim']);
        assert.match(lines.at(-1)!, /^Result: NOT DELIVERABLE — 2 hard failure\(s\)\./);
        assert.ok(!run.out.includes('Why this matters'));
    });

    test('a universal claim keeps the docs from being delivered, other warnings do not', () => {
        const root = tmp();
        fs.mkdirSync(path.join(root, 'src'));
        write(root, 'AGENTS.md', 'Every module under `src/` has a test.\n\n## Changelog\n');
        assert.equal(runMain([root]).status, 0);
        const run = runMain(['--report', root]);
        assert.equal(run.status, 1);
        assert.ok(run.out.includes('NOT DELIVERABLE [universal-claim] AGENTS.md:1 — `Every module under src/ has`'));
        assert.ok(!run.out.includes('[dated-section]'));
        assert.ok(runMain(['--report', '--strict', root]).out.includes('[dated-section]'));
    });

    test('clean docs are deliverable', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        const run = runMain(['--report', root]);
        assert.equal(run.status, 0);
        assert.match(run.out, /Result: DELIVERABLE/);
    });

    test('the table shows the change against the base', needsGit, () => {
        const root = repo();
        fs.appendFileSync(path.join(root, 'AGENTS.md'), 'One more rule.\n');
        write(root, 'docs/adr/0001-queue.md', '# Queue\n');
        fs.appendFileSync(path.join(root, 'AGENTS.md'), 'Decisions: `docs/adr/`.\n');
        const out = runMain(['--report', root]).out;
        assert.match(out, /^Agent docs, in bytes \(change against HEAD\):$/m);
        assert.match(out, /^ {2}instruction files, always loaded +1 +\d+ +\+39$/m);
        assert.match(out, /^ {2}docs\/ \(top level\) +1 +\d+ +±0$/m);
        assert.match(out, /^ {2}docs\/adr\/ +1 +8 +\+8$/m);
        assert.match(out, /^ {2}all agent docs +3 +\d+ +\+47$/m);
    });

    test('the report and the budgets apply to a repository, not to single files', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Run the tests.\n');
        assert.equal(runMain(['--report', doc]).status, 2);
        assert.equal(runMain(['--budget-all', '10', doc]).status, 2);
        const run = runMain([doc]);
        assert.equal(run.status, 0);
        assert.ok(!run.out.includes('Agent docs:'));
    });
});
