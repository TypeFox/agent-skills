// The command line: arguments, the run, and what is printed.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Command, CommanderError, InvalidArgumentError } from 'commander';
import { inWorkTree, readChange, resolveBase, trackedFiles } from './change.ts';
import { Checker, type Finding, renderFinding, type Skip } from './checker.ts';
import { type Correction, findCorrections, renderCorrections } from './corrections.ts';
import { discoverDocs } from './discovery.ts';
import {
    classify, DEFAULT_LAYOUT, holdsSkill, type Inventory, type Layout, projectSkillFiles, revisionTree,
    takeInventory, workingTree
} from './inventory.ts';
import { type Budgets, renderSizes, renderVolume, RepoChecker } from './repo.ts';
import { splitLines } from './text.ts';

export const TOOL = 'check-agent-docs';

export interface Io {
    stdout: (text: string) => void;
    stderr: (text: string) => void;
    cwd: string;
}

interface Options {
    strict?: boolean;
    verbose?: boolean;
    exclude?: string[];
    requireDocs?: boolean;
    budgetAlwaysLoaded?: number;
    budgetAll?: number;
    base?: string;
    report?: boolean;
    docsDir: string;
    plansDir: string;
    skillsDir?: string[];
}

function directory(value: string): string {
    return value.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '').replace(/\/+$/, '');
}

function bytes(value: string): number {
    if (!/^\d+$/.test(value)) {
        throw new InvalidArgumentError('Expected a number of bytes.');
    }
    return Number(value);
}

function collect(value: string, previous: string[] = []): string[] {
    return [...previous, value];
}

function command(out: Io['stdout'], err: Io['stderr']): Command {
    return new Command(TOOL)
        .usage('[options] [REPO_ROOT | FILE.md ...]')
        .description('Check the docs a coding agent reads: that what they cite exists, and that the docs as a set '
            + 'stay within budget, can be found and say each thing once.')
        .argument('[paths...]', 'a repository root, to discover and check its agent docs (default: the current '
            + 'directory), or Markdown files, to check what these files cite')
        .option('--strict', 'treat warnings (PATH lookups, a missing Makefile, unverified generalizations, dated '
            + 'sections) as errors')
        .option('-v, --verbose', 'also list the tokens that were seen but not judged (unanchored paths, '
            + 'build-directory paths, unresolvable workspaces, cross-repo references without a sibling checkout): '
            + 'the coverage boundary a clean run says nothing about. Lists every line of the correction prompt as well')
        .option('--exclude <glob>', 'skip discovered docs whose repo-relative path matches this glob (repeatable; '
            + '* also crosses "/"); files named explicitly are never excluded', collect)
        .option('--require-docs', 'fail when no agent docs are found or none survive filtering, for CI gates, where '
            + 'losing the docs must not turn the gate green')
        .option('--budget-always-loaded <bytes>', 'fail when the files every session loads, with the descriptions '
            + 'of the project skills, hold more bytes than this', bytes)
        .option('--budget-all <bytes>', 'fail when all agent docs together hold more bytes than this. Without a '
            + 'budget the sizes are printed and nothing fails', bytes)
        .option('--base <rev>', 'measure the change from where this revision and HEAD part to the working tree: the '
            + 'growth of the docs, and the correction prompt (default: HEAD, which is the uncommitted work)')
        .option('--report', 'print the volume table and one NOT DELIVERABLE line per hard failure, in place of the '
            + 'findings')
        .option('--docs-dir <dir>', 'the agent-docs path, relative to the root', directory, DEFAULT_LAYOUT.docsDir)
        .option('--plans-dir <dir>', 'the plan store, whose files must not stay tracked', directory,
            DEFAULT_LAYOUT.plansDir)
        .option('--skills-dir <dir>', 'a folder of project skills (repeatable; default: '
            + `${DEFAULT_LAYOUT.skillsDirs.join(' and ')})`, (value, previous?: string[]) => collect(directory(value),
            previous))
        .version(packageVersion(), '--version', 'print the version')
        .helpOption('-h, --help', 'print this help')
        .addHelpText('after', '\nExit status: 0 the docs hold, 1 at least one error, 2 usage error or a file\n'
            + 'that cannot be read, 3 a plan file is still tracked and nothing else fails.')
        .showHelpAfterError(`(${TOOL} --help lists the options)`)
        .exitOverride()
        .configureOutput({ writeOut: out, writeErr: err });
}

function resolve(cwd: string, target: string): string {
    const absolute = path.resolve(cwd, target);
    try {
        return fs.realpathSync(absolute);
    } catch {
        return absolute;
    }
}

function stat(target: string): fs.Stats | null {
    try {
        return fs.statSync(target);
    } catch {
        return null;
    }
}

/** An error of the file system or the runtime, which carries a code, and not a fault of this program. */
function isSystemError(error: unknown): error is NodeJS.ErrnoException {
    return error instanceof Error && typeof (error as NodeJS.ErrnoException).code === 'string';
}

export function packageVersion(): string {
    const manifest = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return String(manifest.version);
}

/** The outcome of the repository-level pass. */
export interface RepoResult {
    findings: Finding[];
    inventory: Inventory;
    /** The inventory at the base revision, or null without git or without a commit to compare with. */
    base: Inventory | null;
    /** The revision the change is measured against, as the user named it. */
    baseLabel: string | null;
    /** The correction prompt, uncapped and ranked. */
    corrections: Correction[];
}

/**
 * The repository-level pass over the docs that discovery found. `base` is a
 * commit, or null when there is nothing to compare with.
 */
export function checkRepository(root: string, docs: readonly string[], layout: Layout, budgets: Budgets,
    base: string | null, baseLabel: string | null): RepoResult {
    const tree = workingTree(root, docs, layout);
    const inventory = takeInventory(tree, layout);
    const baseTree = base === null ? null : revisionTree(root, base, layout);
    const baseInventory = baseTree === null ? null : takeInventory(baseTree, layout);

    const checker = new RepoChecker(root, layout, tree, inventory);
    checker.checkBudgets(budgets, baseInventory);
    checker.checkAll();

    let corrections: Correction[] = [];
    if (base !== null) {
        const isSource = (rel: string): boolean => !inventory.files.has(rel) && classify(rel, layout) === null
            && !rel.startsWith(`${layout.plansDir}/`);
        const agentDocs = [...inventory.files.keys()]
            .map(rel => ({ path: rel, lines: splitLines(tree.read(rel) ?? '') }));
        corrections = findCorrections(agentDocs, readChange(root, base), trackedFiles(root), isSource);
    }
    return {
        findings: checker.findings,
        inventory,
        base: baseInventory,
        baseLabel: baseInventory === null ? null : baseLabel,
        corrections
    };
}

/** Run the check. Returns the exit status. */
export function main(argv: readonly string[], io: Partial<Io> = {}): number {
    const out = io.stdout ?? ((text: string) => void process.stdout.write(text));
    const err = io.stderr ?? ((text: string) => void process.stderr.write(text));
    const cwd = io.cwd ?? process.cwd();
    const print = (text = ''): void => out(`${text}\n`);

    // Help and the version exit with 0, every other parse error is a usage error.
    const program = command(out, err);
    try {
        program.parse([...argv], { from: 'user' });
    } catch (error) {
        if (error instanceof CommanderError) {
            return error.exitCode === 0 ? 0 : 2;
        }
        throw error;
    }
    const options = program.opts<Options>();
    const { strict = false, verbose = false, requireDocs = false, exclude = [] } = options;
    const budgets: Budgets = { alwaysLoaded: options.budgetAlwaysLoaded ?? null, all: options.budgetAll ?? null };

    const layout: Layout = {
        docsDir: options.docsDir,
        plansDir: options.plansDir,
        skillsDirs: options.skillsDir ?? DEFAULT_LAYOUT.skillsDirs,
        exclude
    };
    const paths = (program.args.length ? program.args : ['.']).map(target => resolve(cwd, target));
    const wholeRepository = paths.length === 1 && Boolean(stat(paths[0]!)?.isDirectory());
    let root: string;
    let docs: string[];
    let excluded = 0;
    let gitignored = 0;
    if (wholeRepository) {
        root = paths[0]!;
        ({ docs, excluded, gitignored } = discoverDocs(root, exclude, layout.docsDir));
    } else {
        const missing = paths.filter(target => !stat(target)?.isFile());
        if (missing.length) {
            err(`error: not a file: ${missing.join(', ')}\n`);
            return 2;
        }
        if (options.report || options.base !== undefined || budgets.alwaysLoaded !== null || budgets.all !== null) {
            err('error: --report, --base and the budgets apply to a repository; name its root, not single files\n');
            return 2;
        }
        root = resolve(cwd, '.');
        docs = paths;
    }

    // The base is resolved before anything is checked, so that a revision git
    // does not know is a usage error and not a run with half its output.
    let base: string | null = null;
    if (wholeRepository) {
        const hasGit = inWorkTree(root);
        if (options.base !== undefined) {
            base = hasGit ? resolveBase(root, options.base) : null;
            if (base === null) {
                const reason = hasGit ? 'git knows no such revision here' : `${root} is not a git work tree`;
                err(`error: --base ${options.base}: ${reason}.\n`
                    + '  Fix: name a branch or commit that this clone holds. A shallow clone holds the checked-out '
                    + 'commit only: fetch the base first (in GitHub Actions, actions/checkout with fetch-depth: 0).\n');
                return 2;
            }
        } else if (hasGit) {
            base = resolveBase(root, 'HEAD'); // null before the first commit
        }
    }

    // Project skills are agent docs, and the repository pass finds them. A
    // repository whose only agent docs are skills goes on to that pass, so
    // that its skills are checked and --report measures them.
    if (!docs.length && !(wholeRepository && holdsSkill(root, projectSkillFiles(root, layout), layout))) {
        if (gitignored) {
            // Docs exist, and gitignore filtering, which the user never asked
            // for and cannot see, removed every one. Exit 0 would pass a
            // repository the check cannot read.
            print(`✖ ${root} — ${gitignored} agent doc(s) found but all were discarded as gitignored, so nothing `
                + 'was checked.\n'
                + '  Why this matters: a docs gate that discovers nothing still exits 0, so it reports success '
                + 'forever while the docs it should guard drift unchecked.\n'
                + '  Fix: check whether an enclosing repository\'s .gitignore covers this directory — name the '
                + `docs explicitly to bypass discovery: ${TOOL} AGENTS.md CLAUDE.md`);
            print('Result: FAIL — nothing was checked.');
            return 1;
        }
        if (excluded) {
            // The user's own --exclude globs matched everything. That is
            // deliberate, so no error by default, and still worth saying.
            print(`⚠ ${root} — ${excluded} agent doc(s) found but all matched --exclude, so nothing was checked.\n`
                + '  Why this matters: the run passes without having checked anything, which reads as a clean '
                + 'gate.\n'
                + '  Fix: narrow the --exclude globs if that was not intended.');
            if (strict || requireDocs) {
                const flag = requireDocs ? '--require-docs' : '--strict';
                print(`Result: FAIL — nothing was checked (${flag}).`);
                return 1;
            }
            print('Result: OK — nothing was checked.');
            return 0;
        }
        if (requireDocs) {
            print(`✖ ${root} — no agent docs found, and --require-docs is set.\n`
                + '  Why this matters: this gate exists because the repo is supposed to have agent docs; without '
                + '--require-docs, deleting or renaming the last one would return the gate to \'nothing to check\' '
                + 'and report success forever.\n'
                + '  Fix: restore the missing docs (AGENTS.md and friends), or drop --require-docs if this repo '
                + 'genuinely keeps none.');
            print('Result: FAIL — nothing was checked.');
            return 1;
        }
        print(`${TOOL}: no agent docs found under ${root} — nothing to check.`);
        return 0;
    }

    const checker = new Checker(root);
    let repo: RepoResult | null;
    try {
        for (const doc of docs) {
            checker.checkFile(doc);
        }
        repo = wholeRepository ? checkRepository(root, docs, layout, budgets, base, options.base ?? 'HEAD') : null;
    } catch (error) {
        if (!isSystemError(error)) {
            throw error;
        }
        // A doc, or a manifest a doc is checked against, is there and cannot
        // be read. That is no finding about the docs: nothing can be said
        // about them, and a run that went on would pass without the file.
        err(`error: ${error.message}\n`
            + '  Nothing was judged. Fix: make the file readable for the user who runs the check; a file that is no '
            + 'agent doc can be left out with --exclude.\n');
        return 2;
    }
    const findings = [...checker.findings, ...(repo?.findings ?? [])];

    // A tracked plan is the expected state while a task runs, so it is kept
    // apart: it fails the run with a status of its own and only when nothing
    // else does, and so it cannot be mistaken for, or hide, another failure.
    const plan = findings.filter(f => f.rule === 'tracked-plan');
    const errors = findings.filter(f => f.level === 'error' && f.rule !== 'tracked-plan');
    const warnings = findings.filter(f => f.level === 'warning');

    if (options.report && repo) {
        return report(print, repo, [...errors, ...plan], warnings, strict);
    }

    for (const finding of [...errors, ...plan, ...warnings]) {
        print(`${renderFinding(finding)}\n`);
    }
    if (verbose && checker.skipped.length) {
        printSkipped(print, checker.skipped);
    }
    if (repo) {
        const prompt = renderCorrections(repo.corrections, verbose);
        if (prompt.length) {
            print(`${prompt.join('\n')}\n`);
        }
        print(renderSizes(repo.inventory, repo.base, repo.baseLabel, budgets));
    }
    let summary = `${TOOL}: ${docs.length} doc(s), ${checker.checked} reference(s) checked — `
        + `${errors.length + plan.length} error(s), ${warnings.length} warning(s)`;
    if (checker.skipped.length) {
        summary += `, ${checker.skipped.length} token(s) not judged`;
        if (!verbose) {
            summary += ' (--verbose lists them)';
        }
    }
    print(`${summary}.`);
    if (errors.length || (strict && warnings.length)) {
        print('Result: FAIL — the agent docs do not hold as they stand. Each finding above names its fix; make it '
            + 'in the docs or in the repository, so that later sessions do not inherit the fault.');
        return 1;
    }
    if (plan.length) {
        print('Result: PLAN TRACKED — nothing else fails. The pull request cannot merge while the plan file is '
            + 'tracked (exit status 3).');
        return 3;
    }
    print('Result: OK — nothing cited in the docs is verifiably dead. (This check is conservative: it proves '
        + 'cited things exist, not that the docs are complete or semantically current.)');
    return 0;
}

function printSkipped(print: (text?: string) => void, skipped: readonly Skip[]): void {
    print(`Not judged — ${skipped.length} token(s) the matcher saw but deliberately did not check:`);
    for (const skip of skipped) {
        print(`  ~ ${skip.path}:${skip.line} — \`${skip.token}\` — ${skip.reason}`);
    }
    print();
}

/**
 * The form the Prove step and the hand-over read: the volume table, and one
 * line per failure that keeps the docs from being delivered. A universal
 * claim counts as one although it is a warning elsewhere: until it is
 * enumerated or reworded, nobody has checked it.
 */
function report(print: (text?: string) => void, repo: RepoResult, errors: readonly Finding[],
    warnings: readonly Finding[], strict: boolean): number {
    print(`${renderVolume(repo.inventory, repo.base, repo.baseLabel).join('\n')}\n`);
    const hard = [...errors, ...warnings.filter(f => strict || f.rule === 'universal-claim')];
    for (const f of hard) {
        const where = f.line > 0 ? `${f.path}:${f.line}` : f.path;
        print(`NOT DELIVERABLE [${f.rule}] ${where} — \`${f.cited}\` — ${f.problem}`);
    }
    if (!hard.length) {
        print('Result: DELIVERABLE — no hard failure in the agent docs.');
        return 0;
    }
    print(`Result: NOT DELIVERABLE — ${hard.length} hard failure(s). Run without --report for the fix of each.`);
    return hard.every(f => f.rule === 'tracked-plan') ? 3 : 1;
}
