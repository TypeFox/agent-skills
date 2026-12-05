// Where the package deliberately differs from the Python script it was ported
// from. Every other verdict of the per-file pass is the script's, case by case.

import assert from 'node:assert/strict';
import { suite, test } from 'node:test';
import { stripShellComment } from '../src/checker.ts';
import { excluder } from '../src/discovery.ts';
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

    test('an anchor is the slug GitHub renders, combining marks included', () => {
        // The script dropped what its \w does not match, and with it the vowel
        // signs and combining accents that are part of a heading's anchor.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `
            See [the Hindi notes](#हिन्दी-दस्तावेज़) and [nothing](#no-such-heading).

            ## हिन्दी दस्तावेज़
        `);
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['#no-such-heading']);
    });

    test('an underscore in a heading is a character or emphasis, and both anchors count', () => {
        // The script removed every underscore as emphasis, so a correct link
        // to a heading such as `my_var` was reported.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `
            See [the variable](#my_var), [the note](#note-here) and [nothing](#my-var).

            ## my_var

            ## _Note_ here
        `);
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['#my-var']);
    });

    test('a heading in a block quote or a list item has an anchor', () => {
        // The script saw a heading only at the start of a line.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `
            See [the note](#note), [the step](#first-step) and [nothing](#no-such-heading).

            > ## Note
            > Text.

            1. ### First step
        `);
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['#no-such-heading']);
    });

    test('link syntax inside a code span is text, not a link', () => {
        // The script judged the target of a link that a doc only quotes.
        const root = tmp();
        write(root, 'docs/real.md', '# Real\n');
        const doc = write(root, 'AGENTS.md', `
            Write a link as \`[text](docs/quoted.md)\` or \`\`[text](#quoted)\`\`, as in
            [the \`real\` doc](docs/real.md), [a dead one](docs/gone.md) and [a dead anchor](#gone).
        `);
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['docs/gone.md', '#gone']);
    });

    test('the name a message offers is the nearest by edit distance', () => {
        // The script ranked the existing names with difflib. A name is now
        // offered when the edits are at most a quarter of both names' length.
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "tsc", "test": "node --test"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run bild`, then `npm run tset`, then `npm run deploy`.\n');
        const [missing, swapped, far] = errors(runChecker(root, doc));
        assert.match(missing!.problem, /closest existing: "build"/);
        assert.match(swapped!.problem, /closest existing: "test"/);
        assert.doesNotMatch(far!.problem, /closest existing/);
    });

    test('an exclude glob is a picomatch glob in which * also crosses a slash', () => {
        // The script matched with fnmatch. What it accepted still holds, but
        // for [!x] (now [^x]); braces and ** are new.
        const excluded = (glob: string, rel: string): boolean => excluder([glob])(rel);
        assert.ok(excluded('skills/*/evals/*', 'skills/a/evals/files/broken/AGENTS.md'));
        assert.ok(excluded('*', '.github/copilot-instructions.md'));
        assert.ok(excluded('docs/?.md', 'docs/a.md'));
        assert.ok(excluded('docs/[a-c]*.md', 'docs/b-notes.md'));
        assert.ok(!excluded('docs/*.md', 'packages/a/docs/b.md'));
        assert.ok(excluded('**/CLAUDE.md', 'CLAUDE.md'));
        assert.ok(excluded('docs/{drafts,old}/*', 'docs/old/plan.md'));
        assert.ok(excluded('docs/[^a]*.md', 'docs/b.md'));
        assert.ok(!excluded('docs/[^a]*.md', 'docs/a.md'));
    });
});
