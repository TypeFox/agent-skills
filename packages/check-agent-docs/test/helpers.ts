// Shared by the test files: throwaway repositories and views on a checker's
// findings. The tests assert on levels and cited tokens, not on message prose,
// so a wording change does not break them.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { after } from 'node:test';
import { inWorkTree, resolveBase } from '../src/change.ts';
import { Checker, type Finding } from '../src/checker.ts';
import { discoverDocs } from '../src/discovery.ts';
import { DEFAULT_LAYOUT, type Layout } from '../src/inventory.ts';
import { checkRepository, main, type RepoResult } from '../src/main.ts';
import type { Budgets } from '../src/repo.ts';

const created: string[] = [];

after(() => {
    for (const dir of created) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

/** A fresh directory outside any work tree. */
export function tmp(): string {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'check-agent-docs-')));
    created.push(dir);
    return dir;
}

/** Remove the indentation the lines share, as textwrap.dedent does. */
export function dedent(text: string): string {
    const lines = text.split('\n');
    let margin: string | null = null;
    for (const line of lines) {
        if (!line.trim()) {
            continue;
        }
        const indent = /^[ \t]*/.exec(line)![0];
        if (margin === null) {
            margin = indent;
        } else {
            let common = 0;
            while (common < margin.length && common < indent.length && margin[common] === indent[common]) {
                common++;
            }
            margin = margin.slice(0, common);
        }
    }
    return lines.map(line => (line.trim() ? line.slice(margin?.length ?? 0) : '')).join('\n');
}

export function write(root: string, relpath: string, text = ''): string {
    const file = path.join(root, relpath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, dedent(text));
    return file;
}

export function mkdir(root: string, relpath: string): string {
    const dir = path.join(root, relpath);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}

export function runChecker(root: string, doc: string): Checker {
    const checker = new Checker(root);
    checker.checkFile(doc);
    return checker;
}

export function errors(checker: { findings: readonly Finding[] }): Finding[] {
    return checker.findings.filter(f => f.level === 'error');
}

export function warnings(checker: { findings: readonly Finding[] }): Finding[] {
    return checker.findings.filter(f => f.level === 'warning');
}

export function cited(findings: readonly Finding[]): string[] {
    return findings.map(f => f.cited);
}

export function hasGit(): boolean {
    return !spawnSync('git', ['--version']).error;
}

export function gitInit(dir: string): void {
    const result = spawnSync('git', ['init', '-q', dir]);
    if (result.status !== 0) {
        throw new Error(`git init failed in ${dir}`);
    }
}

/** Run a git command in a test repository; fails the test when git does. */
export function gitIn(dir: string, ...args: string[]): string {
    const result = spawnSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.com',
        '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
    if (result.status !== 0) {
        throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
    }
    return result.stdout;
}

export interface Run {
    status: number;
    out: string;
    err: string;
}

export function runMain(argv: readonly string[], cwd?: string): Run {
    let out = '';
    let err = '';
    const status = main(argv, {
        stdout: text => { out += text; },
        stderr: text => { err += text; },
        ...(cwd === undefined ? {} : { cwd })
    });
    return { status, out, err };
}

/** Make root a repository whose first commit holds everything in it. */
export function commitAll(root: string, message = 'base'): void {
    if (!fs.existsSync(path.join(root, '.git'))) {
        gitInit(root);
    }
    gitIn(root, 'add', '-A');
    gitIn(root, 'commit', '-q', '--allow-empty', '-m', message);
}

export interface Inspection extends RepoResult {
    /** The findings of both passes. */
    all: Finding[];
}

/** Both passes over a repository, as the command runs them, with the findings as data. */
export function inspect(root: string, options: { layout?: Partial<Layout>; budgets?: Partial<Budgets> } = {}):
    Inspection {
    const layout = { ...DEFAULT_LAYOUT, ...options.layout };
    const budgets = { alwaysLoaded: null, all: null, ...options.budgets };
    const { docs } = discoverDocs(root, layout.exclude, layout.docsDir);
    const checker = new Checker(root);
    for (const doc of docs) {
        checker.checkFile(doc);
    }
    const base = inWorkTree(root) ? resolveBase(root, 'HEAD') : null;
    const repo = checkRepository(root, docs, layout, budgets, base, 'HEAD');
    return { ...repo, all: [...checker.findings, ...repo.findings] };
}

export function rules(findings: readonly Finding[]): string[] {
    return findings.map(f => f.rule);
}

/** A paragraph of distinct lines that are long enough to count as content. */
export function prose(topic: string, lines = 6): string {
    return Array.from({ length: lines }, (_, i) => `Rule ${i + 1} about ${topic}: keep this statement as it is.`)
        .join('\n');
}
