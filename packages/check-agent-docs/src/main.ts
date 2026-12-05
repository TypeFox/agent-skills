// The command line: arguments, the run, and what is printed.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Checker, renderFinding } from './checker.ts';
import { discoverDocs } from './discovery.ts';

export const TOOL = 'check-agent-docs';

const USAGE = `usage: ${TOOL} [options] [REPO_ROOT | FILE.md ...]

Verify that the commands, paths, links and pointers cited in agent docs exist.

  ${TOOL} [REPO_ROOT]            discover and check agent docs (default: .)
  ${TOOL} FILE.md [FILE.md ...]  check specific files

options:
  --strict          treat warnings (PATH lookups, a missing Makefile, unverified
                    generalizations) as errors
  -v, --verbose     also list the tokens that were seen but not judged (unanchored
                    paths, build-directory paths, unresolvable workspaces, cross-repo
                    references without a sibling checkout): the coverage boundary a
                    clean run says nothing about
  --exclude GLOB    skip discovered docs whose repo-relative path matches this glob
                    (repeatable; * also crosses '/'); files named explicitly are
                    never excluded
  --require-docs    fail when no agent docs are found or none survive filtering, for
                    CI gates, where losing the docs must not turn the gate green
  --version         print the version
  -h, --help        print this help

exit status: 0 nothing cited is verifiably dead, 1 at least one error, 2 usage error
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
    help: boolean;
    version: boolean;
}

function parseArgs(argv: readonly string[]): Options | string {
    const options: Options = {
        paths: [], strict: false, verbose: false, exclude: [], requireDocs: false, help: false, version: false
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]!;
        if (arg === '--') {
            options.paths.push(...argv.slice(i + 1));
            break;
        } else if (arg === '--strict') {
            options.strict = true;
        } else if (arg === '--verbose' || arg === '-v') {
            options.verbose = true;
        } else if (arg === '--require-docs') {
            options.requireDocs = true;
        } else if (arg === '--help' || arg === '-h') {
            options.help = true;
        } else if (arg === '--version') {
            options.version = true;
        } else if (arg === '--exclude') {
            const value = argv[++i];
            if (value === undefined) {
                return 'argument --exclude: expected one argument';
            }
            options.exclude.push(value);
        } else if (arg.startsWith('--exclude=')) {
            options.exclude.push(arg.slice('--exclude='.length));
        } else if (arg.startsWith('-') && arg !== '-') {
            return `unrecognized arguments: ${arg}`;
        } else {
            options.paths.push(arg);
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

    const paths = options.paths.map(target => resolve(cwd, target));
    let root: string;
    let docs: string[];
    let excluded = 0;
    let gitignored = 0;
    if (paths.length === 1 && stat(paths[0]!)?.isDirectory()) {
        root = paths[0]!;
        ({ docs, excluded, gitignored } = discoverDocs(root, options.exclude));
    } else {
        const missing = paths.filter(target => !stat(target)?.isFile());
        if (missing.length) {
            err(`error: not a file: ${missing.join(', ')}\n`);
            return 2;
        }
        root = resolve(cwd, '.');
        docs = paths;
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

    const errors = checker.findings.filter(f => f.level === 'error');
    const warnings = checker.findings.filter(f => f.level === 'warning');
    for (const finding of [...errors, ...warnings]) {
        print(`${renderFinding(finding)}\n`);
    }
    if (options.verbose && checker.skipped.length) {
        print(`Not judged — ${checker.skipped.length} token(s) the matcher saw but deliberately did not check:`);
        for (const skip of checker.skipped) {
            print(`  ~ ${skip.path}:${skip.line} — \`${skip.token}\` — ${skip.reason}`);
        }
        print();
    }
    let summary = `${TOOL}: ${docs.length} doc(s), ${checker.checked} reference(s) checked — `
        + `${errors.length} error(s), ${warnings.length} warning(s)`;
    if (checker.skipped.length) {
        summary += `, ${checker.skipped.length} token(s) not judged`;
        if (!options.verbose) {
            summary += ' (--verbose lists them)';
        }
    }
    print(`${summary}.`);
    if (errors.length || (options.strict && warnings.length)) {
        print('Result: FAIL — the docs cite things that don\'t exist; fix the docs or the repo so agents stop '
            + 'inheriting dead instructions.');
        return 1;
    }
    print('Result: OK — nothing cited in the docs is verifiably dead. (This check is conservative: it proves '
        + 'cited things exist, not that the docs are complete or semantically current.)');
    return 0;
}
