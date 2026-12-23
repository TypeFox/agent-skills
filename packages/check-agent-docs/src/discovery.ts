// Which files are agent docs, and which of them a run checks.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import picomatch from 'picomatch';
import { BUILD_DIRS } from './checker.ts';
import { compareText } from './text.ts';

/**
 * Run a git command under root. Null when git is missing or the call failed
 * to start. That includes a runtime that starts no processes: under Node's
 * permission model the call throws where it otherwise returns an error.
 */
export function git(root: string, args: readonly string[], stdin?: string): SpawnSyncReturns<string> | null {
    try {
        const result = spawnSync('git', ['-C', root, ...args], {
            input: stdin,
            encoding: 'utf8',
            timeout: 30_000,
            maxBuffer: 256 * 1024 * 1024
        });
        return result.error ? null : result;
    } catch {
        return null;
    }
}

function isFile(file: string): boolean {
    try {
        return fs.statSync(file).isFile();
    } catch {
        return false;
    }
}

/** Directories below dir, itself included. A link to a directory is not followed. */
function walkDirs(dir: string, visit: (dir: string) => void): void {
    visit(dir);
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
        return;
    }
    for (const entry of entries) {
        if (entry.isDirectory() && !BUILD_DIRS.has(entry.name) && entry.name !== '.git') {
            walkDirs(path.join(dir, entry.name), visit);
        }
    }
}

function markdownIn(dir: string): string[] {
    try {
        return fs.readdirSync(dir).filter(name => name.endsWith('.md')).map(name => path.join(dir, name));
    } catch {
        return [];
    }
}

/** Order paths segment by segment, as pathlib does, so that `docs/a.md` sorts before `docs-x/b.md`. */
export function comparePaths(a: string, b: string): number {
    const as = a.split(path.sep);
    const bs = b.split(path.sep);
    const n = Math.min(as.length, bs.length);
    for (let i = 0; i < n; i++) {
        const d = compareText(as[i]!, bs[i]!);
        if (d !== 0) {
            return d;
        }
    }
    return as.length - bs.length;
}

/**
 * Every agent doc under root, before --exclude and gitignore filtering; docsDir
 * is the agent-docs path, relative to root with forward slashes. It is
 * kept apart from discovery so that the caller can tell "this repository has
 * no agent docs" from "filtering removed all of them"; the second is a
 * misconfiguration that must not be reported as a clean run.
 */
export function candidateDocs(root: string, docsDir = 'docs'): string[] {
    const found = new Set<string>();
    for (const name of ['AGENTS.md', 'AGENTS.override.md', 'CLAUDE.md', 'GEMINI.md']) {
        found.add(path.join(root, name));
    }
    walkDirs(root, dir => {
        found.add(path.join(dir, 'AGENTS.md'));
        found.add(path.join(dir, 'CLAUDE.md'));
    });
    found.add(path.join(root, '.github', 'copilot-instructions.md'));
    for (const file of markdownIn(path.join(root, '.claude', 'rules'))) {
        found.add(file);
    }
    walkDirs(path.join(root, ...docsDir.split('/')), dir => {
        for (const file of markdownIn(dir)) {
            found.add(file);
        }
    });
    // Build directories are matched against the path below root only. A
    // repository checked out under /tmp, or under any directory named build,
    // out or target, would otherwise lose all of its docs and report a clean run.
    return [...found].filter(file => {
        const parts = path.relative(root, file).split(path.sep);
        return isFile(file) && !parts.some(part => BUILD_DIRS.has(part) || part === '.git');
    }).sort(comparePaths);
}

/**
 * The subset of paths that git ignores under root.
 *
 * Empty when git is missing, when root is not inside a work tree, or when root
 * is itself ignored by an enclosing work tree. Git walks upward, so a directory
 * that is not its own repository is answered from whatever repository encloses
 * it. If that one ignores the directory (a gitignored workspace, a vendored
 * copy, a scratch checkout), every path under it comes back ignored, and the
 * filter would discard the whole doc set and report "no agent docs found" for a
 * tree full of them. Ignoring only means something relative to the repository
 * the docs live in, so the filter is skipped.
 */
export function gitIgnored(root: string, paths: readonly string[]): Set<string> {
    if (!paths.length) {
        return new Set();
    }
    const self = git(root, ['check-ignore', '--quiet', '.']);
    if (self === null || (self.status !== 0 && self.status !== 1)) {
        return new Set(); // not a work tree, or git failed: no filtering
    }
    if (self.status === 0) {
        return new Set(); // root itself is ignored: the filter would eat everything
    }
    const relative = paths.map(file => path.relative(root, file).split(path.sep).join('/'));
    const result = git(root, ['check-ignore', '--stdin', '-z'], relative.join('\0'));
    if (result === null || (result.status !== 0 && result.status !== 1)) { // 0: some, 1: none
        return new Set();
    }
    return new Set(result.stdout.split('\0').filter(rel => rel).map(rel => path.join(root, rel)));
}

/**
 * Tells whether a path, relative to the root with forward slashes, matches one
 * of the --exclude globs. `*` also crosses `/`, so `fixtures/*` covers a whole
 * tree; `**`, `?`, `[a-z]` and `{a,b}` work as in a shell.
 */
export function excluder(globs: readonly string[]): (rel: string) => boolean {
    const matchers = globs.map(glob => picomatch(glob, { bash: true, dot: true }));
    return rel => matchers.some(matches => matches(rel));
}

export interface Discovery {
    docs: string[];
    /** Docs dropped by an --exclude glob, which is the user's own instruction. */
    excluded: number;
    /** Docs dropped as gitignored, which is invisible and can swallow every doc in the tree. */
    gitignored: number;
}

export function discoverDocs(root: string, excludes: readonly string[] = [], docsDir = 'docs'): Discovery {
    const candidates = candidateDocs(root, docsDir);
    const excluded = excluder(excludes);
    const kept = candidates.filter(file => !excluded(path.relative(root, file).split(path.sep).join('/')));
    const ignored = gitIgnored(root, kept);
    return {
        docs: kept.filter(file => !ignored.has(file)),
        excluded: candidates.length - kept.length,
        gitignored: ignored.size
    };
}
