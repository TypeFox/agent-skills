// One broken repository per rule: each rule of the registry is shown to fire,
// through the command and at its level. The same repositories pin the shape of
// a message, which nothing else does: what is wrong, why it matters, what to do.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { suite, test } from 'node:test';
import { renderFinding } from '../src/checker.ts';
import { RULES, type RuleId } from '../src/rules.ts';
import { commitAll, hasGit, inspect, mkdir, prose, runMain, tmp, write } from './helpers.ts';

interface Broken {
    /** The repository root, when it is not the directory the case was given. */
    root?: string;
    /** Arguments the rule needs, such as a budget. */
    args?: string[];
    budgets?: { alwaysLoaded?: number; all?: number };
    needsGit?: boolean;
}

const SKILL = `---
name: deploy
description: Deploys the service. Use when the user asks for a release.
---
`;

/** Builds, under the given empty directory, a repository that breaks exactly the named rule. */
const BROKEN: Record<RuleId, (dir: string) => Broken | void> = {
    'task-runner': dir => {
        write(dir, 'package.json', '{"scripts": {"build": "tsc"}}');
        write(dir, 'AGENTS.md', 'Run `npm run bild`.');
    },
    'path': dir => {
        mkdir(dir, 'src');
        write(dir, 'AGENTS.md', 'The entry point is `src/gone.ts`.');
    },
    'cross-repo': dir => {
        mkdir(dir, 'other');
        write(dir, 'repo/AGENTS.md', 'The protocol is in `other:docs/gone.md`.');
        return { root: path.join(dir, 'repo') };
    },
    'link': dir => {
        write(dir, 'AGENTS.md', '[setup](setup.md)');
    },
    'anchor': dir => {
        write(dir, 'AGENTS.md', '# Title\n\n[commands](#commands)\n');
    },
    'prose-pointer': dir => {
        write(dir, 'AGENTS.md', '# Title\n\nSee the deployment checklist below.\n\nNothing follows.\n');
    },
    'universal-claim': dir => {
        mkdir(dir, 'src');
        write(dir, 'AGENTS.md', 'Every module under `src/` has a test.');
    },
    'adr-lifecycle': dir => {
        write(dir, 'AGENTS.md', 'Decisions are in `docs/adr/`.');
        write(dir, 'docs/adr/0001-queue.md', '---\nstatus: superseded\n---\n# Queue\n');
    },
    'adr-reference': dir => {
        write(dir, 'AGENTS.md', 'Decisions are in `docs/adr/`. Follow ADR-0009.');
        write(dir, 'docs/adr/0001-queue.md', '---\nstatus: accepted\n---\n# Queue\n');
    },
    'executable': dir => {
        write(dir, 'AGENTS.md', '```sh\nno-such-command-abcxyz --all\n```\n');
    },
    'budget': dir => {
        write(dir, 'AGENTS.md', prose('builds'));
        return { args: ['--budget-always-loaded', '100'], budgets: { alwaysLoaded: 100 } };
    },
    'unreachable-doc': dir => {
        write(dir, 'AGENTS.md', 'Run the tests before you commit.');
        write(dir, 'docs/guide.md', '# Guide\n');
    },
    'tracked-plan': dir => {
        write(dir, 'AGENTS.md', 'Run the tests before you commit.');
        write(dir, '.plan/migration.md', '# Migration\n');
        commitAll(dir);
        return { needsGit: true };
    },
    'duplicate-instructions': dir => {
        write(dir, 'AGENTS.md', prose('builds'));
        write(dir, 'CLAUDE.md', prose('builds'));
    },
    'skill-frontmatter': dir => {
        write(dir, 'AGENTS.md', 'Run the tests before you commit.');
        write(dir, '.claude/skills/deploy/SKILL.md', SKILL.replace('name: deploy', 'name: release'));
    },
    'skill-reference': dir => {
        write(dir, 'AGENTS.md', 'Run the tests before you commit.');
        write(dir, '.claude/skills/deploy/references/targets.md', '# Targets\n');
        write(dir, '.claude/skills/deploy/SKILL.md', `${SKILL}\nRead \`references/rollback.md\` first.\n`);
    },
    'duplicate-skill': dir => {
        write(dir, 'AGENTS.md', 'Run the tests before you commit.');
        write(dir, '.claude/skills/deploy/SKILL.md', `${SKILL}\n${prose('releases')}\n`);
        write(dir, '.agents/skills/deploy/SKILL.md', `${SKILL}\n${prose('releases')}\n`);
    },
    'dated-section': dir => {
        write(dir, 'AGENTS.md', '# Rules\n\n## Update 2026-11-03\n\nUse the new runner.\n');
    }
};

const THREE_PARTS = /^[✖⚠] \S.* — `.+` — \S.*\n  Why this matters: \S.*\n  Fix: \S.*$/;

suite('rules', () => {
    for (const id of Object.keys(RULES) as RuleId[]) {
        test(`${id} fires on a broken repository`, context => {
            const dir = tmp();
            const broken = BROKEN[id](dir) ?? {};
            if (broken.needsGit && !hasGit()) {
                context.skip('git not available');
                return;
            }
            const root = broken.root ?? dir;

            const found = inspect(root, { budgets: broken.budgets ?? {} }).all;
            const mine = found.filter(f => f.rule === id);
            assert.ok(mine.length, `no finding of ${id}; got ${found.map(f => f.rule).join(', ') || 'none'}`);
            assert.ok(mine.some(f => f.level === RULES[id].level), `no ${RULES[id].level} of ${id}`);
            assert.deepEqual(found.filter(f => f.rule !== id).map(f => f.rule), [], 'the case breaks one rule only');
            for (const finding of found) {
                assert.match(renderFinding(finding), THREE_PARTS);
                assert.equal(renderFinding(finding).split('\n').length, 3);
                // A warning fails the run under --strict, so its fix offers no way out that leaves it standing.
                if (finding.level === 'warning') {
                    assert.doesNotMatch(finding.fix, /\bignore\b|\bkeep the sentence\b/i);
                }
            }

            // Through the command: the report names the rule, and the run does not pass.
            const report = runMain(['--strict', '--report', ...(broken.args ?? []), root]);
            assert.ok(report.out.includes(`NOT DELIVERABLE [${id}] `), report.out);
            assert.notEqual(report.status, 0);
        });
    }

    test('every rule has a broken repository, and no case is left without a rule', () => {
        assert.deepEqual(Object.keys(BROKEN).sort(), Object.keys(RULES).sort());
    });

    test('a repository that breaks no rule passes', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests before you commit. Background is in [the guide](docs/guide.md).');
        write(root, 'docs/guide.md', '# Guide\n');
        write(root, '.claude/skills/deploy/SKILL.md', `${SKILL}\n${prose('releases')}\n`);
        assert.deepEqual(inspect(root).all, []);
        assert.equal(runMain(['--strict', root]).status, 0);
    });
});

suite('messages', () => {
    test('a printed finding has its three parts', () => {
        const root = tmp();
        mkdir(root, 'src');
        write(root, 'AGENTS.md', 'The entry point is `src/gone.ts`.\n\n## Update 2026-11-03\n');
        const run = runMain([root]);
        const blocks = run.out.split('\n\n').filter(block => /^[✖⚠]/.test(block));
        assert.equal(blocks.length, 2);
        for (const block of blocks) {
            assert.match(block, THREE_PARTS);
        }
    });

    test('a run that checks nothing says so in the same three parts', () => {
        const root = tmp();
        write(root, 'AGENTS.md');
        const excluded = runMain(['--exclude', '*', root]).out;
        const required = runMain(['--require-docs', tmp()]).out;
        for (const out of [excluded, required]) {
            assert.match(out, /^[✖⚠] \S.*\n  Why this matters: \S.*\n  Fix: \S.*\nResult: /);
        }
    });

    test('a finding about a file or the repository names no line', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests before you commit.');
        write(root, 'docs/guide.md', '# Guide\n');
        assert.match(runMain([root]).out, /^✖ docs\/ — `docs\/guide\.md` — /m);
    });
});
