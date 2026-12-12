// The repository-level pass: the inventory and its sizes, budgets,
// reachability, plans, duplicates, project skills and dated sections.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { suite, test } from 'node:test';
import { parseFrontmatter } from '../src/frontmatter.ts';
import { classify, DEFAULT_LAYOUT } from '../src/inventory.ts';
import { commitAll, gitIn, hasGit, inspect, mkdir, prose, rules, runMain, tmp, write } from './helpers.ts';

const needsGit = { skip: !hasGit() && 'git not available' };

function skill(name: string, description = 'Deploys the service. Use when the user asks for a release.'): string {
    return `---\nname: ${name}\ndescription: ${description}\n---\n`;
}

function size(root: string, rel: string): number {
    return fs.statSync(path.join(root, rel)).size;
}

suite('classify', () => {
    const kinds: Array<[string, string | null]> = [
        ['AGENTS.md', 'root'],
        ['GEMINI.md', 'root'],
        ['.github/copilot-instructions.md', 'root'],
        ['.claude/rules/style.md', 'rule'],
        ['packages/core/CLAUDE.md', 'nested'],
        ['packages/core/GEMINI.md', null],
        ['docs/adr/0001-queue.md', 'docs'],
        ['docs/diagram.png', null],
        ['docs/build/out.md', null],
        ['.claude/skills/deploy/SKILL.md', 'skill'],
        ['.claude/skills/deploy/checklist.md', 'skill'],
        ['.claude/skills/deploy/references/targets/eu.md', 'skill'],
        ['.claude/skills/deploy/assets/template.md', null],
        ['README.md', null]
    ];
    for (const [rel, kind] of kinds) {
        test(rel, () => {
            assert.equal(classify(rel, DEFAULT_LAYOUT), kind);
        });
    }

    test('the agent-docs path and the skill folders are the layout\'s', () => {
        const layout = { ...DEFAULT_LAYOUT, docsDir: 'agent-docs', skillsDirs: ['tools/skills'] };
        assert.equal(classify('agent-docs/guide.md', layout), 'docs');
        assert.equal(classify('docs/guide.md', layout), null);
        assert.equal(classify('tools/skills/deploy/SKILL.md', layout), 'skill');
    });
});

suite('frontmatter values', () => {
    const read = (text: string, key: string): string[] | undefined =>
        parseFrontmatter(text.split('\n'))[0]?.get(key)?.values;

    test('a folded block is one line of text, a literal block keeps its line breaks', () => {
        assert.deepEqual(read('---\ndescription: >-\n  Deploys it.\n  Use for releases.\nname: x\n---', 'description'),
            ['Deploys it. Use for releases.']);
        assert.deepEqual(read('---\ndescription: |\n  Deploys it.\n  Use for releases.\n---', 'description'),
            ['Deploys it.\nUse for releases.']);
    });

    test('a value continued on indented lines is one value', () => {
        assert.deepEqual(read('---\ndescription: Deploys it.\n  Use for releases.\nname: x\n---', 'description'),
            ['Deploys it. Use for releases.']);
    });

    test('a scalar stays the text it was written as', () => {
        assert.deepEqual(read('---\nsuperseded-by: 0007\ndate: 2026-11-03\n---', 'superseded-by'), ['0007']);
        assert.deepEqual(read('---\nsuperseded-by: 0007\ndate: 2026-11-03\n---', 'date'), ['2026-11-03']);
    });

    test('an unquoted colon in a value does not lose the value', () => {
        // Strict YAML reads a nested mapping here; the tools that load skills take the text.
        assert.deepEqual(read('---\nname: deploy\ndescription: Use when: the user asks\n---', 'description'),
            ['Use when: the user asks']);
    });

    test('the line of a key counts from the top of the file', () => {
        const [data, end] = parseFrontmatter(
            ['---', '# comment', 'name: deploy', 'description: Deploys it.', '---', 'x']);
        assert.equal(data?.get('description')?.line, 4);
        assert.equal(end, 5);
    });
});

suite('inventory', () => {
    test('root files, their imports and unscoped rules are always loaded', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests. Details: `docs/guide.md`, `packages/core/`.');
        write(root, 'CLAUDE.md', '@AGENTS.md\n@shared/conventions.md\n');
        write(root, 'shared/conventions.md', 'Use tabs.\n');
        write(root, '.claude/rules/style.md', 'Short lines.\n');
        write(root, '.claude/rules/api.md', '---\npaths:\n  - "src/api/**"\n---\nValidate input.\n');
        write(root, 'packages/core/AGENTS.md', 'Core rules.\n');
        write(root, 'docs/guide.md', '# Guide\n');
        const { inventory } = inspect(root);
        const always = [...inventory.files.values()].filter(file => file.alwaysLoaded).map(file => file.path).sort();
        assert.deepEqual(always, ['.claude/rules/style.md', 'AGENTS.md', 'CLAUDE.md', 'shared/conventions.md']);
        assert.equal(inventory.alwaysLoaded, always.reduce((sum, rel) => sum + size(root, rel), 0));
        assert.equal(inventory.all, inventory.alwaysLoaded + size(root, '.claude/rules/api.md')
            + size(root, 'packages/core/AGENTS.md') + size(root, 'docs/guide.md'));
    });

    test('an import in a code span or a fence is text, not an import', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Write `@notes.md` to import a file.\n\n```\n@notes.md\n```\n');
        write(root, 'notes.md', 'Notes.\n');
        assert.deepEqual([...inspect(root).inventory.files.keys()], ['AGENTS.md']);
    });

    test('a linked instruction file counts once', () => {
        const root = tmp();
        write(root, 'AGENTS.md', prose('builds'));
        fs.symlinkSync('AGENTS.md', path.join(root, 'CLAUDE.md'));
        const { inventory, all } = inspect(root);
        assert.equal(inventory.alwaysLoaded, size(root, 'AGENTS.md'));
        assert.deepEqual(rules(all), []);
    });

    test('a skill\'s description is always loaded, its files count in all agent docs', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        const description = 'Deploys the service. Use when the user asks for a release.';
        write(root, '.claude/skills/deploy/SKILL.md',
            `${skill('deploy', description)}\nSee [targets](references/targets.md).\n`);
        write(root, '.claude/skills/deploy/references/targets.md', '# Targets\n');
        write(root, '.claude/skills/deploy/assets/template.md', '# Template\n');
        write(root, '.claude/skills/notes/readme.md', 'A folder without SKILL.md is no skill.\n');
        const { inventory } = inspect(root);
        assert.equal(inventory.skills.length, 1);
        assert.equal(inventory.alwaysLoaded, size(root, 'AGENTS.md') + description.length);
        assert.equal(inventory.all, size(root, 'AGENTS.md') + size(root, '.claude/skills/deploy/SKILL.md')
            + size(root, '.claude/skills/deploy/references/targets.md'));
    });

    test('the volume table has a line per folder of the agent-docs path and one for the skills', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'See `docs/`.\n');
        write(root, 'docs/ARCHITECTURE.md', '# Architecture\n');
        write(root, 'docs/adr/0001-queue.md', '# Queue\n');
        write(root, 'docs/adr/0002-cache.md', '# Cache\n');
        write(root, '.claude/skills/deploy/SKILL.md', skill('deploy'));
        const { inventory } = inspect(root);
        assert.deepEqual(inventory.rows.map(row => [row.label, row.count]), [
            ['instruction files, always loaded', 1],
            ['docs/ (top level)', 1],
            ['docs/adr/', 2],
            ['project skills, descriptions (always loaded)', 1],
            ['project skills, bodies and references', 1]
        ]);
        const out = runMain(['--report', root]).out;
        assert.match(out, /^ {2}docs\/adr\/ +2 +\d+$/m);
        assert.match(out, /^ {2}always loaded +\d+$/m);
        assert.match(out, /^ {2}all agent docs +5 +\d+$/m);
    });
});

suite('budgets', () => {
    function repo(): string {
        const root = tmp();
        write(root, 'AGENTS.md', `${prose('builds')}\nBackground: \`docs/\`.\n`);
        write(root, 'docs/guide.md', prose('guides', 20));
        return root;
    }

    test('without a budget the sizes are printed and nothing fails', () => {
        const run = runMain([repo()]);
        assert.equal(run.status, 0);
        assert.match(run.out, /^Agent docs: always loaded [\d,]+ bytes, all [\d,]+ bytes\.$/m);
    });

    test('a set within its budget passes, and the line shows the budget', () => {
        const run = runMain(['--budget-always-loaded', '5000', '--budget-all=50000', repo()]);
        assert.equal(run.status, 0);
        assert.match(run.out, /always loaded [\d,]+ of 5,000 bytes, all [\d,]+ of 50,000 bytes/);
    });

    test('each set fails against its own argument', () => {
        const root = repo();
        const always = runMain(['--budget-always-loaded', '100', root]);
        assert.equal(always.status, 1);
        assert.ok(always.out.includes('`--budget-always-loaded 100`'));
        assert.ok(!always.out.includes('`--budget-all'));
        const all = runMain(['--budget-all', '500', root]);
        assert.equal(all.status, 1);
        assert.ok(all.out.includes('`--budget-all 500`'));
    });

    test('the message gives the two exits and never tells to remove text', () => {
        const [finding] = inspect(repo(), { budgets: { alwaysLoaded: 100 } }).all;
        assert.ok(finding);
        assert.match(finding.fix, /leave it out/);
        assert.match(finding.fix, /propose a new value for --budget-always-loaded to the user/);
        assert.match(finding.fix, /Cutting or moving existing text to make room is not a fix/);
        assert.doesNotMatch(`${finding.problem} ${finding.fix}`, /\b(?:remove|delete|trim|shorten)\b/i);
    });

    test('the message says how much of the excess this change adds', needsGit, () => {
        const root = repo();
        commitAll(root);
        fs.appendFileSync(path.join(root, 'AGENTS.md'), 'One more rule that this change adds to the file.\n');
        const [finding] = inspect(root, { budgets: { alwaysLoaded: 100 } }).all;
        assert.match(finding!.problem, /This change adds 49 of them\.$/);
    });

    test('a budget that is no number of bytes is a usage error', () => {
        const run = runMain(['--budget-all', '10k', repo()]);
        assert.equal(run.status, 2);
        assert.match(run.err, /--budget-all <bytes>.*'10k' is invalid\. Expected a number of bytes\./);
        assert.equal(run.out, '');
    });
});

suite('reachability', () => {
    function unreached(root: string): string[] {
        return inspect(root).all.filter(f => f.rule === 'unreachable-doc').map(f => f.cited);
    }

    test('a link, a path in a code span and a path in plain text all reach', () => {
        const root = tmp();
        write(root, 'AGENTS.md', '[one](docs/one.md), `docs/two.md`, and docs/three.md.\n');
        for (const name of ['one', 'two', 'three', 'four']) {
            write(root, `docs/${name}.md`, `# ${name}\n`);
        }
        assert.deepEqual(unreached(root), ['docs/four.md']);
    });

    test('a reached document passes its own pointers on', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Start at `docs/index.md`.\n');
        write(root, 'docs/index.md', '- [queue](design/queue.md)\n');
        write(root, 'docs/design/queue.md', 'Decided in `docs/adr/0001-queue.md`.\n');
        write(root, 'docs/adr/0001-queue.md', '# Queue\n');
        assert.deepEqual(unreached(root), []);
    });

    test('a pointer to a folder reaches the files under it', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Decisions: `docs/adr/`.\n');
        write(root, 'docs/adr/0001-queue.md', '# Queue\n');
        write(root, 'docs/adr/archive/0000-old.md', '# Old\n');
        write(root, 'docs/guide.md', '# Guide\n');
        assert.deepEqual(unreached(root), ['docs/guide.md']);
    });

    test('the bare word "docs" is no pointer', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Keep the docs current.\n');
        write(root, 'docs/guide.md', '# Guide\n');
        assert.deepEqual(unreached(root), ['docs/guide.md']);
    });

    test('`./` in a code span or as a link target names nothing and does not reach the siblings', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Read `docs/guide.md` before UI work.\n');
        write(root, 'docs/guide.md', 'Same-folder imports are relative with `./`; see [this folder](./).\n');
        write(root, 'docs/orphan.md', '# Orphan\n');
        assert.deepEqual(unreached(root), ['docs/orphan.md']);
    });

    test('`../` in a document one level down does not reach the parent folder', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Read `docs/sub/guide.md` before UI work.\n');
        write(root, 'docs/sub/guide.md', 'Imports from the parent start with `../`, or with ../../ from below.\n');
        write(root, 'docs/orphan.md', '# Orphan\n');
        assert.deepEqual(unreached(root), ['docs/orphan.md']);
    });

    test('a path that starts with `./` or `../` still reaches what it names', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Read `docs/sub/guide.md` before UI work.\n');
        write(root, 'docs/sub/guide.md', 'See `./sibling.md`, `../up.md` and the records in `../adr/`.\n');
        write(root, 'docs/sub/sibling.md', '# Sibling\n');
        write(root, 'docs/up.md', '# Up\n');
        write(root, 'docs/adr/0001-queue.md', '# Queue\n');
        write(root, 'docs/orphan.md', '# Orphan\n');
        assert.deepEqual(unreached(root), ['docs/orphan.md']);
    });

    test('a nested instruction file and a project skill reach as the root file does', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, 'packages/core/AGENTS.md', 'Design: `docs/core.md` from the root.\n');
        write(root, '.claude/skills/deploy/SKILL.md', `${skill('deploy')}\nRead docs/deploy.md first.\n`);
        write(root, 'docs/core.md', '# Core\n');
        write(root, 'docs/deploy.md', '# Deploy\n');
        assert.deepEqual(unreached(root), []);
    });

    test('documents that only point at each other stay unreached, one finding per folder', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, 'docs/a.md', '[b](b.md)\n');
        write(root, 'docs/b.md', '[a](a.md)\n');
        write(root, 'docs/specs/c.md', '# C\n');
        const found = inspect(root).all.filter(f => f.rule === 'unreachable-doc');
        assert.deepEqual(found.map(f => [f.path, f.line, f.cited]),
            [['docs/', 0, 'docs/a.md'], ['docs/specs/', 0, 'docs/specs/c.md']]);
        assert.match(found[0]!.problem, /2 documents in this folder: a\.md, b\.md\./);
    });

    test('a token that runs through a file is no pointer and stops nothing', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Instruction files (AGENTS.md/CLAUDE.md) point to `docs/guide.md/nowhere`.\n');
        write(root, 'CLAUDE.md', '@AGENTS.md\n');
        write(root, 'docs/guide.md', '# Guide\n');
        assert.deepEqual(unreached(root), ['docs/guide.md']);
    });

    test('an excluded document need not be reached', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, 'docs/fixtures/broken.md', '# Broken on purpose\n');
        assert.equal(runMain(['--exclude', 'docs/fixtures/*', root]).status, 0);
    });

    test('another agent-docs path is checked in place of docs/', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, 'docs/user-guide.md', '# For users, not agents\n');
        write(root, 'agent-docs/guide.md', '# Guide\n');
        const run = runMain(['--docs-dir', 'agent-docs', root]);
        assert.equal(run.status, 1);
        assert.ok(run.out.includes('`agent-docs/guide.md`'));
        assert.ok(!run.out.includes('user-guide.md'));
    });
});

suite('tracked plan', needsGit, () => {
    function repo(): string {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, '.plan/migration.md', '# Migration\n');
        return root;
    }

    test('a tracked plan alone exits with status 3', () => {
        const root = repo();
        commitAll(root);
        const run = runMain([root]);
        assert.equal(run.status, 3);
        assert.match(run.out, /^✖ \.plan\/migration\.md — `\.plan\/` — this plan file is tracked\.$/m);
        assert.ok(run.out.includes('Result: PLAN TRACKED'));
    });

    test('with another error the run fails as usual, and both are printed', () => {
        const root = repo();
        write(root, 'AGENTS.md', '[setup](setup.md)\n');
        commitAll(root);
        const run = runMain([root]);
        assert.equal(run.status, 1);
        assert.ok(run.out.includes('this link target does not exist'));
        assert.ok(run.out.includes('this plan file is tracked'));
        assert.ok(run.out.includes('Result: FAIL'));
    });

    test('a warning beside the plan keeps status 3, unless --strict', () => {
        const root = repo();
        write(root, 'AGENTS.md', '## Update 2026-11-03\n');
        commitAll(root);
        assert.equal(runMain([root]).status, 3);
        assert.equal(runMain(['--strict', root]).status, 1);
    });

    test('a gitignored plan store passes', () => {
        const root = repo();
        write(root, '.gitignore', '.plan/\n');
        commitAll(root);
        assert.equal(runMain([root]).status, 0);
    });

    test('a plan removed from the index passes before the commit', () => {
        const root = repo();
        commitAll(root);
        gitIn(root, 'rm', '-q', '.plan/migration.md');
        assert.equal(runMain([root]).status, 0);
    });

    test('the plan store is where --plans-dir says', () => {
        const root = repo();
        write(root, 'tasks/open/migration.md', '# Migration\n');
        write(root, '.gitignore', '.plan/\n');
        commitAll(root);
        assert.equal(runMain([root]).status, 0);
        assert.equal(runMain(['--plans-dir', 'tasks/open', root]).status, 3);
    });

    test('the report counts the plan as a hard failure with the same status', () => {
        const root = repo();
        commitAll(root);
        const run = runMain(['--report', root]);
        assert.equal(run.status, 3);
        assert.ok(run.out.includes('NOT DELIVERABLE [tracked-plan] .plan/migration.md'));
    });
});

suite('duplicate instruction files', () => {
    function duplicates(root: string): Array<[string, string]> {
        return inspect(root).all.filter(f => f.rule === 'duplicate-instructions').map(f => [f.path, f.cited]);
    }

    test('a copy is reported on the second file and names the first', () => {
        const root = tmp();
        write(root, 'AGENTS.md', prose('builds'));
        write(root, '.github/copilot-instructions.md', `# Copilot\n\n${prose('builds')}\n`);
        assert.deepEqual(duplicates(root), [['AGENTS.md', '.github/copilot-instructions.md']]);
    });

    test('a file that holds most of another is a copy, whatever else it adds', () => {
        const root = tmp();
        write(root, 'AGENTS.md', `${prose('builds', 10)}\n${prose('reviews', 10)}`);
        write(root, 'CLAUDE.md', prose('builds', 10));
        assert.deepEqual(duplicates(root), [['CLAUDE.md', 'AGENTS.md']]);
    });

    test('an import and a pointer are projections, not copies', () => {
        const root = tmp();
        write(root, 'AGENTS.md', prose('builds'));
        write(root, 'CLAUDE.md', '@AGENTS.md\n');
        write(root, 'GEMINI.md', 'The rules for this repository are in AGENTS.md.\n');
        assert.deepEqual(duplicates(root), []);
    });

    test('instruction files with their own text are not copies', () => {
        const root = tmp();
        write(root, 'AGENTS.md', prose('builds'));
        write(root, 'packages/core/AGENTS.md', prose('the core package'));
        assert.deepEqual(duplicates(root), []);
    });

    test('a few shared lines are not a copy', () => {
        const root = tmp();
        write(root, 'AGENTS.md', prose('builds', 4));
        write(root, 'CLAUDE.md', prose('builds', 4));
        assert.deepEqual(duplicates(root), []);
    });
});

suite('project skills', () => {
    function found(root: string, rule: string): Array<[string, number, string]> {
        return inspect(root).all.filter(f => f.rule === rule).map(f => [f.path, f.line, f.cited]);
    }

    function repo(skillText: string): string {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, '.claude/skills/deploy/SKILL.md', skillText);
        return root;
    }

    test('a name unlike the folder', () => {
        assert.deepEqual(found(repo(skill('release')), 'skill-frontmatter'),
            [['.claude/skills/deploy/SKILL.md', 2, 'name: release']]);
    });

    test('no name, no description', () => {
        const root = repo('---\nlicense: MIT\n---\nDeploys.\n');
        assert.deepEqual(found(root, 'skill-frontmatter').map(f => f[2]), ['name: ', 'description']);
    });

    test('no frontmatter', () => {
        assert.deepEqual(found(repo('# Deploy\n'), 'skill-frontmatter'),
            [['.claude/skills/deploy/SKILL.md', 1, 'SKILL.md']]);
    });

    test('a description of 1,024 characters passes, one more fails', () => {
        assert.deepEqual(found(repo(skill('deploy', 'x'.repeat(1024))), 'skill-frontmatter'), []);
        assert.deepEqual(found(repo(skill('deploy', 'x'.repeat(1025))), 'skill-frontmatter'),
            [['.claude/skills/deploy/SKILL.md', 3, 'description']]);
    });

    test('a folded description is measured as the text it folds to', () => {
        const folded = `---\nname: deploy\ndescription: >\n${`  ${'word '.repeat(20)}\n`.repeat(10)}---\n`;
        assert.deepEqual(found(repo(folded), 'skill-frontmatter'), []); // 999 characters
        const long = `---\nname: deploy\ndescription: >\n${`  ${'word '.repeat(20)}\n`.repeat(11)}---\n`;
        assert.equal(found(repo(long), 'skill-frontmatter').length, 1);
    });

    test('a dead reference into the skill\'s own folders, from SKILL.md and from a reference', () => {
        const root = repo(`${skill('deploy')}\nRun \`scripts/deploy.sh\`, then read [targets](references/targets.md) `
            + 'and `references/rollback.md`.\n');
        mkdir(root, '.claude/skills/deploy/scripts');
        write(root, '.claude/skills/deploy/references/targets.md', 'Checked by `scripts/check.sh`. See [eu](eu.md).\n');
        assert.deepEqual(found(root, 'skill-reference'), [
            ['.claude/skills/deploy/SKILL.md', 6, 'scripts/deploy.sh'],
            ['.claude/skills/deploy/SKILL.md', 6, 'references/rollback.md'],
            ['.claude/skills/deploy/references/targets.md', 1, 'eu.md'],
            ['.claude/skills/deploy/references/targets.md', 1, 'scripts/check.sh']
        ]);
    });

    test('paths into the project, placeholders and fenced examples are not judged', () => {
        const root = repo(`${skill('deploy')}\nEdit \`src/main.ts\`, \`references/<name>.md\` and \`scripts/…\`.\n\n`
            + '```\nreferences/example.md\n```\n');
        mkdir(root, '.claude/skills/deploy/references');
        mkdir(root, '.claude/skills/deploy/scripts');
        mkdir(root, '.claude/skills/deploy/src');
        assert.deepEqual(found(root, 'skill-reference'), []);
    });

    test('a path that only looks like the skill\'s own is not judged', () => {
        // `evals/…` names a folder this skill happens to have, in a sentence about another skill;
        // `/init` and link syntax in a code span are text.
        const root = repo(`${skill('deploy')}\nSave them to \`evals/files/sample.txt\`. Run \`/init\`. `
            + 'Write no \`[text](url)\` links and no `` `[text](url)` `` either.\n');
        mkdir(root, '.claude/skills/deploy/evals/files');
        assert.deepEqual(found(root, 'skill-reference'), []);
    });

    test('a second folder with the same body is a copy', () => {
        const root = repo(`${skill('deploy')}\n${prose('releases')}\n`);
        write(root, '.agents/skills/deploy/SKILL.md', `${skill('deploy')}\n${prose('releases')}\n`);
        assert.deepEqual(found(root, 'duplicate-skill'),
            [['.claude/skills/deploy/SKILL.md', 0, '.agents/skills/deploy']]);
    });

    test('a linked folder is the same skill, counted once', () => {
        const root = repo(`${skill('deploy')}\n${prose('releases')}\n`);
        mkdir(root, '.agents/skills');
        fs.symlinkSync(path.join('..', '..', '.claude', 'skills', 'deploy'), path.join(root, '.agents/skills/deploy'));
        const { all, inventory } = inspect(root);
        assert.deepEqual(rules(all), []);
        assert.equal(inventory.skills.length, 1);
    });

    test('a link that leads back into the skill is entered once, and the walk ends', () => {
        // Two such links double the walk at every level, so four of them never let it end.
        const root = repo(`${skill('deploy')}\nRead [targets](references/targets.md).\n`);
        write(root, '.claude/skills/deploy/references/targets.md', 'The targets.\n');
        for (const dir of ['.claude/skills/deploy', '.claude/skills/deploy/references']) {
            fs.symlinkSync('.', path.join(root, dir, 'here'));
            fs.symlinkSync('..', path.join(root, dir, 'up'));
        }
        const { all, inventory } = inspect(root);
        assert.deepEqual(rules(all), []);
        assert.deepEqual(inventory.skills.map(each => each.files),
            [['.claude/skills/deploy/SKILL.md', '.claude/skills/deploy/references/targets.md']]);
    });

    test('skills are found where --skills-dir says', () => {
        const root = tmp();
        write(root, 'AGENTS.md', 'Run the tests.\n');
        write(root, 'tools/skills/deploy/SKILL.md', skill('release'));
        assert.equal(runMain([root]).status, 0);
        assert.equal(runMain(['--skills-dir', 'tools/skills', root]).status, 1);
    });
});

suite('dated sections', () => {
    function dated(text: string, rel = 'AGENTS.md'): string[] {
        const root = tmp();
        write(root, 'AGENTS.md', 'Docs: `docs/`.\n');
        write(root, rel, `Docs: \`docs/\`.\n\n${text}\n`);
        return inspect(root).all.filter(f => f.rule === 'dated-section').map(f => f.cited);
    }

    for (const heading of ['## Update 2026-11-03', '### 3 November 2026', '## Changes (Nov 3, 2026)',
        '# Status, 03.11.2026', '## Amendments', '## Changelog', '### Revision history', '## Addendum: retries']) {
        test(`flagged: ${heading}`, () => {
            assert.equal(dated(heading).length, 1);
        });
    }

    for (const heading of ['## Commands', '## Node 22 and later', '## Schema draft 2020-12',
        '## Changing the log format', '## History of the format']) {
        test(`not flagged: ${heading}`, () => {
            assert.deepEqual(dated(heading), []);
        });
    }

    test('a date in the text or in a fence is no dated section', () => {
        assert.deepEqual(dated('Verified on 2026-11-03.\n\n```\n## Update 2026-11-03\n```'), []);
    });

    test('an ADR is a dated record by design', () => {
        assert.deepEqual(dated('## Amendment 2026-11-03', 'docs/adr/0001-queue.md'), []);
        assert.equal(dated('## Amendment 2026-11-03', 'docs/design/queue.md').length, 1);
    });

    test('it is a warning: the run passes unless --strict', () => {
        const root = tmp();
        write(root, 'AGENTS.md', '## Changelog\n');
        assert.equal(runMain([root]).status, 0);
        assert.equal(runMain(['--strict', root]).status, 1);
    });
});
