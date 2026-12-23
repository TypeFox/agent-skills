import assert from 'node:assert/strict';
import * as path from 'node:path';
import { suite, test } from 'node:test';
import { candidateDocs, discoverDocs, gitIgnored } from '../src/discovery.ts';
import { gitInit, hasGit, tmp, write } from './helpers.ts';

function found(root: string, excludes: string[] = []): string[] {
    return discoverDocs(root, excludes).docs.map(doc => path.relative(root, doc)).sort();
}

suite('TestDiscoverDocs', () => {
    test('test_finds_agent_docs_and_skips_build_dirs', () => {
        const root = tmp();
        for (const rel of ['AGENTS.md', 'packages/core/CLAUDE.md', 'docs/guide.md',
            '.github/copilot-instructions.md', '.claude/rules/style.md', 'node_modules/dep/AGENTS.md',
            'README.md']) {
            write(root, rel);
        }
        assert.deepEqual(found(root), ['.claude/rules/style.md', '.github/copilot-instructions.md', 'AGENTS.md',
            'docs/guide.md', 'packages/core/CLAUDE.md']);
    });

    test('test_exclude_globs_filter_by_relative_path', () => {
        const root = tmp();
        write(root, 'AGENTS.md');
        write(root, 'fixtures/broken/AGENTS.md');
        write(root, 'docs/guide.md');
        assert.deepEqual(found(root, ['fixtures/*']), ['AGENTS.md', 'docs/guide.md']);
    });

    test('test_gitignored_docs_are_skipped', { skip: !hasGit() && 'git not available' }, () => {
        const root = tmp();
        gitInit(root);
        write(root, '.gitignore', 'scratch/\n');
        write(root, 'AGENTS.md');
        write(root, 'scratch/CLAUDE.md');
        assert.deepEqual(found(root), ['AGENTS.md']);
    });

    test('test_no_git_repo_keeps_all_docs', () => {
        // The directory is outside any work tree: check-ignore fails, so nothing is filtered.
        const root = tmp();
        const doc = write(root, 'AGENTS.md');
        assert.equal(gitIgnored(root, [doc]).size, 0);
    });

    test('test_build_dir_name_above_root_does_not_hide_docs', () => {
        // The repository itself sits under a directory named like a build
        // directory (a /tmp checkout, ~/build/repo). Only the path below root
        // may be filtered, or every doc vanishes and the check reports a clean run.
        const root = path.join(tmp(), 'build', 'repo');
        write(root, 'AGENTS.md');
        write(root, 'dist/AGENTS.md'); // below root: still skipped
        assert.deepEqual(found(root), ['AGENTS.md']);
    });

    test('test_root_ignored_by_enclosing_repo_keeps_docs', { skip: !hasGit() && 'git not available' }, () => {
        // The root is not its own work tree and sits inside one that ignores
        // it. Git walks up and calls every path ignored; trusting that would
        // discard the whole doc set and report "no agent docs found".
        const outer = tmp();
        gitInit(outer);
        write(outer, '.gitignore', 'workspace/\n');
        const root = path.join(outer, 'workspace', 'project');
        write(root, 'AGENTS.md');
        write(root, 'CLAUDE.md');
        assert.equal(gitIgnored(root, candidateDocs(root)).size, 0);
        assert.deepEqual(found(root), ['AGENTS.md', 'CLAUDE.md']);
    });
});
