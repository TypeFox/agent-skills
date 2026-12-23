import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { suite, test } from 'node:test';
import { gitInit, hasGit, runMain, tmp, write } from './helpers.ts';

suite('TestMain', () => {
    test('test_clean_repo_exits_zero', () => {
        const root = tmp();
        write(root, 'docs/setup.md');
        write(root, 'AGENTS.md', '[setup](docs/setup.md)');
        const run = runMain([root]);
        assert.equal(run.status, 0);
        assert.ok(run.out.includes('Result: OK'));
    });

    test('test_errors_exit_one', () => {
        const root = tmp();
        write(root, 'AGENTS.md', '[setup](docs/setup.md)');
        const run = runMain([root]);
        assert.equal(run.status, 1);
        assert.ok(run.out.includes('Result: FAIL'));
    });

    test('test_warnings_pass_unless_strict', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run `npm run build`.'); // no package.json
        assert.equal(runMain([root]).status, 0);
        assert.equal(runMain(['--strict', root]).status, 1);
    });

    test('test_explicit_file_arguments', () => {
        const root = tmp();
        const doc = write(root, 'notes.md', '[gone](missing.md)');
        assert.equal(runMain([doc]).status, 1);
    });

    test('test_exclude_flag_skips_broken_fixture', () => {
        const root = tmp();
        write(root, 'AGENTS.md');
        write(root, 'fixtures/AGENTS.md', '[gone](missing.md)');
        assert.equal(runMain(['--exclude', 'fixtures/*', root]).status, 0);
    });

    test('test_nonexistent_file_argument_exits_two', () => {
        const root = tmp();
        assert.equal(runMain([path.join(root, 'nope.md')]).status, 2);
    });

    test('test_unreadable_doc_exits_two', {
        // Windows has no such mode, and root reads the file whatever its mode is.
        skip: (process.platform === 'win32' || process.getuid?.() === 0) && 'the file cannot be made unreadable here'
    }, () => {
        // A doc that is there and cannot be read is no finding about the
        // docs. The run stops with the name of the file and not with a trace.
        const root = tmp();
        write(root, 'AGENTS.md', 'Setup is in `docs/setup.md`.');
        const doc = write(root, 'docs/setup.md', '[gone](missing.md)');
        fs.chmodSync(doc, 0o000);
        try {
            for (const argv of [[root], [doc]]) {
                const run = runMain(argv);
                assert.equal(run.status, 2);
                assert.equal(run.out, '');
                assert.match(run.err, /^error: EACCES: .*setup\.md'\n {2}Nothing was judged\. Fix: /);
            }
        } finally {
            fs.chmodSync(doc, 0o644);
        }
    });

    test('test_verbose_lists_skipped_tokens', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Bundled via `extension/esbuild.mjs`.');
        const run = runMain(['--verbose', root]);
        assert.equal(run.status, 0);
        assert.ok(run.out.includes('extension/esbuild.mjs'));
        assert.ok(run.out.includes('Not judged'));
    });

    test('test_skip_count_hints_at_verbose', () => {
        // Without --verbose the boundary is still visible as a count, so a
        // clean run does not read as "everything cited was checked".
        const root = tmp();
        write(root, 'AGENTS.md', 'Bundled via `extension/esbuild.mjs`.');
        const run = runMain([root]);
        assert.equal(run.status, 0);
        assert.ok(run.out.includes('1 token(s) not judged (--verbose lists them)'));
        assert.ok(!run.out.includes('extension/esbuild.mjs'));
    });

    test('test_repo_without_docs_exits_zero', () => {
        const run = runMain([tmp()]);
        assert.equal(run.status, 0);
        assert.ok(run.out.includes('nothing to check'));
    });

    test('test_repo_with_only_skills_is_checked', () => {
        // Project skills are agent docs. A repository with no instruction file
        // and no docs folder still has its skills checked and measured.
        const root = tmp();
        write(root, '.claude/skills/release/SKILL.md', '---\nname: other\ndescription: Cut a release.\n---\nSteps.\n');
        const run = runMain([root]);
        assert.equal(run.status, 1);
        assert.ok(!run.out.includes('nothing to check'));
        assert.ok(run.out.includes('`name: other`'));
    });

    test('test_report_measures_repo_with_only_skills', () => {
        const root = tmp();
        write(root, '.claude/skills/release/SKILL.md', '---\nname: release\ndescription: Cut a release.\n---\nSteps.\n');
        const run = runMain(['--report', root]);
        assert.equal(run.status, 0);
        assert.match(run.out, /project skills, descriptions \(always loaded\) +1 +14\n/);
        assert.ok(run.out.includes('Result: DELIVERABLE'));
        assert.equal(runMain(['--require-docs', root]).status, 0);
    });

    test('test_skill_folder_without_skill_md_is_no_agent_doc', () => {
        // Without a SKILL.md a folder is no skill, so there is still nothing to check.
        const root = tmp();
        write(root, '.claude/skills/release/notes.md', 'Draft.');
        const run = runMain([root]);
        assert.equal(run.status, 0);
        assert.ok(run.out.includes('nothing to check'));
    });

    test('test_all_docs_gitignored_is_an_error',{ skip: !hasGit() && 'git not available' }, () => {
        // Invisible filtering removed every doc. Exit 0 would report success
        // for a repository the check cannot read.
        const root = tmp();
        gitInit(root);
        write(root, '.gitignore', '*.md\n');
        write(root, 'AGENTS.md');
        write(root, 'docs/guide.md');
        const run = runMain([root]);
        assert.equal(run.status, 1);
        assert.ok(run.out.includes('discarded as gitignored'));
        assert.ok(run.out.includes('Result: FAIL'));
    });

    test('test_require_docs_fails_repo_without_docs', () => {
        // A CI gate must not turn green when the docs it guards disappear.
        const run = runMain(['--require-docs', tmp()]);
        assert.equal(run.status, 1);
        assert.ok(run.out.includes('no agent docs found'));
        assert.ok(run.out.includes('Result: FAIL'));
    });

    test('test_require_docs_fails_when_all_docs_excluded', () => {
        const root = tmp();
        write(root, 'AGENTS.md');
        assert.equal(runMain(['--require-docs', '--exclude', '*', root]).status, 1);
    });

    test('test_require_docs_passes_when_docs_exist', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'hello');
        assert.equal(runMain(['--require-docs', root]).status, 0);
    });

    test('test_all_docs_excluded_warns_but_passes_unless_strict', () => {
        // The user's own --exclude matched everything: deliberate, so a
        // warning, promoted to an error under --strict.
        const root = tmp();
        write(root, 'AGENTS.md');
        write(root, 'docs/guide.md');
        const argv = ['--exclude', '*', root];
        const run = runMain(argv);
        assert.equal(run.status, 0);
        assert.ok(run.out.includes('all matched --exclude'));
        assert.equal(runMain(['--strict', ...argv]).status, 1);
    });
});
