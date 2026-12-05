// Where the package deliberately differs from the Python script it was ported
// from. Every other verdict of the per-file pass is the script's, case by case.

import assert from 'node:assert/strict';
import { suite, test } from 'node:test';
import { stripShellComment } from '../src/checker.ts';
import { cited, errors, runChecker, tmp, warnings, write } from './helpers.ts';

suite('deviations from the Python script', () => {
    test('a trailing shell comment is not split into commands', () => {
        // The script split a line at `;` and `|` before it dropped the comment,
        // and judged the comment's words as a command of their own.
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"test": "node --test"}}');
        const doc = write(root, 'AGENTS.md', `
            \`\`\`sh
            npm test   # fast; no-such-command-abcxyz runs nothing | really
            npm run bild  # a typo before the comment is still judged; honest
            \`\`\`
        `);
        const checker = runChecker(root, doc);
        assert.deepEqual(cited(warnings(checker)), []);
        assert.deepEqual(cited(errors(checker)), ['npm run bild']);
    });

    test('a # inside a word or inside quotes starts no comment', () => {
        assert.equal(stripShellComment('npm test # all'), 'npm test ');
        assert.equal(stripShellComment('curl host/page#top'), 'curl host/page#top');
        assert.equal(stripShellComment('echo "a # b" # c'), 'echo "a # b" ');
        assert.equal(stripShellComment('grep \'# Title\' AGENTS.md'), 'grep \'# Title\' AGENTS.md');
    });

    test('the plan graph is not checked', () => {
        // The script judged depends-on and status in exec-plan frontmatter. A
        // plan is task state and no agent doc, so nothing reads that graph.
        const root = tmp();
        const doc = write(root, 'docs/exec-plans/active/migration.md', `
            ---
            status: in-progress
            depends-on: [no-such-plan]
            ---
            # Migration
        `);
        assert.deepEqual(runChecker(root, doc).findings, []);
    });
});
