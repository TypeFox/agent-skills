// The command line: arguments, the run, and what is printed.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { inWorkTree, readChange, resolveBase, trackedFiles } from './change.ts';
import { Checker, type Finding, renderFinding, type Skip } from './checker.ts';
import { type Correction, findCorrections, renderCorrections } from './corrections.ts';
import { discoverDocs } from './discovery.ts';
import {
    classify, DEFAULT_LAYOUT, type Inventory, type Layout, revisionTree, takeInventory, workingTree
} from './inventory.ts';
import { type Budgets, renderSizes, renderVolume, RepoChecker } from './repo.ts';
import { splitLines } from './text.ts';

export const TOOL = 'check-agent-docs';

const USAGE = `usage: ${TOOL} [options] [REPO_ROOT | FILE.md ...]

Check the docs a coding agent reads: that what they cite exists, and that the
docs as a set stay within budget, can be found and say each thing once.

  ${TOOL} [REPO_ROOT]            discover and check agent docs (default: .)
  ${TOOL} FILE.md [FILE.md ...]  check what specific files cite

options:
  --strict          treat warnings (PATH lookups, a missing Makefile, unverified
                    generalizations, dated sections) as errors
  -v, --verbose     also list the tokens that were seen but not judged (unanchored
                    paths, build-directory paths, unresolvable workspaces, cross-repo
                    references without a sibling checkout): the coverage boundary a
                    clean run says nothing about. Lists every line of the
                    correction prompt as well
  --exclude GLOB    skip discovered docs whose repo-relative path matches this glob
                    (repeatable; * also crosses '/'); files named explicitly are
                    never excluded
  --require-docs    fail when no agent docs are found or none survive filtering, for
                    CI gates, where losing the docs must not turn the gate green
  --budget-always-loaded BYTES
                    fail when the files every session loads, with the descriptions
                    of the project skills, hold more bytes than this
  --budget-all BYTES
                    fail when all agent docs together hold more bytes than this.
                    Without a budget the sizes are printed and nothing fails
  --base REV        measure the change from where REV and HEAD part to the working
                    tree: the growth of the docs, and the correction prompt
                    (default: HEAD, which is the uncommitted work)
  --report          print the volume table and one NOT DELIVERABLE line per hard
                    failure, in place of the findings
  --docs-dir DIR    the agent-docs path, relative to the root (default: docs)
  --plans-dir DIR   the plan store, whose files must not stay tracked
                    (default: .plan)
  --skills-dir DIR  a folder of project skills (repeatable; default:
                    .claude/skills and .agents/skills)
  --version         print the version
  -h, --help        print this help

exit status: 0 the docs hold, 1 at least one error, 2 usage error,
             3 a plan file is still tracked and nothing else fails
`;

export interface Io {
    stdout: (text: string) => void;
    stderr: (text: string) => void;
    cwd: string;
}

interface Options {
    paths: string[];
    strict: boolean;
    verbose: boolean;
    exclude: string[];
    requireDocs: boolean;
    report: boolean;
    base: string | null;
    budgets: Budgets;
    docsDir: string | null;
    plansDir: string | null;
    skillsDirs: string[];
    help: boolean;
    version: boolean;
}

const FLAGS: Record<string, 'strict' | 'verbose' | 'requireDocs' | 'report' | 'help' | 'version'> = {
    '--strict': 'strict', '--verbose': 'verbose', '-v': 'verbose', '--require-docs': 'requireDocs',
    '--report': 'report', '--help': 'help', '-h': 'help', '--version': 'version'
};
const VALUE_OPTIONS = ['--exclude', '--budget-always-loaded', '--budget-all', '--base', '--docs-dir', '--plans-dir',
    '--skills-dir'];

function directory(value: string): string {
    return value.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '').replace(/\/+$/, '');
}

function parseArgs(argv: readonly string[]): Options | string {
    const options: Options = {
        paths: [], strict: false, verbose: false, exclude: [], requireDocs: false, report: false, base: null,
        budgets: { alwaysLoaded: null, all: null }, docsDir: null, plansDir: null, skillsDirs: [], help: false,
        version: false
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]!;
        if (arg === '--') {
            options.paths.push(...argv.slice(i + 1));
            break;
        }
        const flag = FLAGS[arg];
        if (flag !== undefined) {
            options[flag] = true;
            continue;
        }
        const name = VALUE_OPTIONS.find(option => arg === option || arg.startsWith(`${option}=`));
        if (name === undefined) {
            if (arg.startsWith('-') && arg !== '-') {
                return `unrecognized arguments: ${arg}`;
            }
            options.paths.push(arg);
            continue;
        }
        const value = arg === name ? argv[++i] : arg.slice(name.length + 1);
        if (value === undefined) {
            return `argument ${name}: expected one argument`;
        }
        if (name === '--exclude') {
            options.exclude.push(value);
        } else if (name === '--base') {
            options.base = value;
        } else if (name === '--docs-dir') {
            options.docsDir = directory(value);
        } else if (name === '--plans-dir') {
            options.plansDir = directory(value);
        } else if (name === '--skills-dir') {
            options.skillsDirs.push(directory(value));
        } else {
            if (!/^\d+$/.test(value)) {
                return `argument ${name}: expected a number of bytes, got "${value}"`;
            }
            options.budgets[name === '--budget-all' ? 'all' : 'alwaysLoaded'] = Number(value);
        }
    }
    if (!options.paths.length) {
        options.paths.push('.');
    }
    return options;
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

    const options = parseArgs(argv);
    if (typeof options === 'string') {
        err(`${USAGE}\n${TOOL}: error: ${options}\n`);
        return 2;
    }
    if (options.help) {
        out(USAGE);
        return 0;
    }
    if (options.version) {
        print(packageVersion());
        return 0;
    }

    const layout: Layout = {
        docsDir: options.docsDir ?? DEFAULT_LAYOUT.docsDir,
        plansDir: options.plansDir ?? DEFAULT_LAYOUT.plansDir,
        skillsDirs: options.skillsDirs.length ? options.skillsDirs : DEFAULT_LAYOUT.skillsDirs,
        exclude: options.exclude
    };
    const paths = options.paths.map(target => resolve(cwd, target));
    const wholeRepository = paths.length === 1 && Boolean(stat(paths[0]!)?.isDirectory());
    let root: string;
    let docs: string[];
    let excluded = 0;
    let gitignored = 0;
    if (wholeRepository) {
        root = paths[0]!;
        ({ docs, excluded, gitignored } = discoverDocs(root, options.exclude, layout.docsDir));
    } else {
        const missing = paths.filter(target => !stat(target)?.isFile());
        if (missing.length) {
            err(`error: not a file: ${missing.join(', ')}\n`);
            return 2;
        }
        if (options.report || options.base !== null || options.budgets.alwaysLoaded !== null
            || options.budgets.all !== null) {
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
        if (options.base !== null) {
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

    if (!docs.length) {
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
            if (options.strict || options.requireDocs) {
                const flag = options.requireDocs ? '--require-docs' : '--strict';
                print(`Result: FAIL — nothing was checked (${flag}).`);
                return 1;
            }
            print('Result: OK — nothing was checked.');
            return 0;
        }
        if (options.requireDocs) {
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
    for (const doc of docs) {
        checker.checkFile(doc);
    }
    const repo = wholeRepository
        ? checkRepository(root, docs, layout, options.budgets, base, options.base ?? 'HEAD') : null;
    const findings = [...checker.findings, ...(repo?.findings ?? [])];

    // A tracked plan is the expected state while a task runs, so it is kept
    // apart: it fails the run with a status of its own and only when nothing
    // else does, and so it cannot be mistaken for, or hide, another failure.
    const plan = findings.filter(f => f.rule === 'tracked-plan');
    const errors = findings.filter(f => f.level === 'error' && f.rule !== 'tracked-plan');
    const warnings = findings.filter(f => f.level === 'warning');

    if (options.report && repo) {
        return report(print, repo, [...errors, ...plan], warnings, options.strict);
    }

    for (const finding of [...errors, ...plan, ...warnings]) {
        print(`${renderFinding(finding)}\n`);
    }
    if (options.verbose && checker.skipped.length) {
        printSkipped(print, checker.skipped);
    }
    if (repo) {
        const prompt = renderCorrections(repo.corrections, options.verbose);
        if (prompt.length) {
            print(`${prompt.join('\n')}\n`);
        }
        print(renderSizes(repo.inventory, repo.base, repo.baseLabel, options.budgets));
    }
    let summary = `${TOOL}: ${docs.length} doc(s), ${checker.checked} reference(s) checked — `
        + `${errors.length + plan.length} error(s), ${warnings.length} warning(s)`;
    if (checker.skipped.length) {
        summary += `, ${checker.skipped.length} token(s) not judged`;
        if (!options.verbose) {
            summary += ' (--verbose lists them)';
        }
    }
    print(`${summary}.`);
    if (errors.length || (options.strict && warnings.length)) {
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
