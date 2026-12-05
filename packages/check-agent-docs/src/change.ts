// What a change did, read from git: the files it touched, and the lines it
// added and removed, from a base revision to the working tree.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { git } from './discovery.ts';
import { splitLines } from './text.ts';

export interface ChangedFile {
    /** Relative to the root, with forward slashes. For a deleted file, the path it had. */
    path: string;
    /** The path at the base; it differs from `path` when the file was renamed. */
    oldPath: string;
    deleted: boolean;
    added: string[];
    removed: string[];
    /** Line numbers in the file as it is now that the change wrote. */
    writtenLines: Set<number>;
}

export interface Change {
    /** The commit the change is measured from. */
    base: string;
    files: ChangedFile[];
}

/**
 * True when root lies in a git work tree that does not ignore it. A directory
 * that an enclosing repository ignores is answered from that repository, which
 * knows none of its files, so git is treated as absent there.
 */
export function inWorkTree(root: string): boolean {
    const inside = git(root, ['rev-parse', '--is-inside-work-tree']);
    if (inside === null || inside.status !== 0 || inside.stdout.trim() !== 'true') {
        return false;
    }
    return git(root, ['check-ignore', '--quiet', '.'])?.status === 1;
}

/**
 * The commit a change is measured from: where the given revision and HEAD
 * part, so that a branch is compared with the point it left its base and not
 * with what the base branch gained since. Null when the revision is unknown.
 */
export function resolveBase(root: string, revision: string): string | null {
    const commit = git(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${revision}^{commit}`]);
    if (commit === null || commit.status !== 0) {
        return null;
    }
    const merge = git(root, ['merge-base', commit.stdout.trim(), 'HEAD']);
    return merge !== null && merge.status === 0 && merge.stdout.trim() ? merge.stdout.trim() : commit.stdout.trim();
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;
const MAX_UNTRACKED_BYTES = 1024 * 1024;

/** The change from base to the working tree: staged, unstaged and untracked files together. */
export function readChange(root: string, base: string): Change {
    const files: ChangedFile[] = [];
    const diff = git(root, ['-c', 'core.quotepath=off', 'diff', '--no-color', '--no-ext-diff', '--no-textconv',
        '--relative', '-M', '-U0', base, '--']);
    let current: ChangedFile | null = null;
    let header = false;
    let line = 0;
    for (const text of diff !== null && diff.status === 0 ? diff.stdout.split('\n') : []) {
        if (text.startsWith('diff --git ')) {
            const names = /^diff --git a\/(.+) b\/(.+)$/.exec(text);
            current = {
                path: names?.[2] ?? '', oldPath: names?.[1] ?? '', deleted: false, added: [], removed: [],
                writtenLines: new Set()
            };
            files.push(current);
            header = true;
        } else if (current === null) {
            continue;
        } else if (header) {
            if (text.startsWith('rename from ')) {
                current.oldPath = text.slice('rename from '.length);
            } else if (text.startsWith('rename to ')) {
                current.path = text.slice('rename to '.length);
            } else if (text.startsWith('deleted file mode')) {
                current.deleted = true;
            } else if (text.startsWith('--- a/')) {
                current.oldPath = text.slice('--- a/'.length);
            } else if (text.startsWith('+++ b/')) {
                current.path = text.slice('+++ b/'.length);
            } else if (HUNK.test(text)) {
                header = false;
                line = Number(HUNK.exec(text)![1]);
            }
            if (current.deleted) {
                current.path = current.oldPath;
            }
        } else if (HUNK.test(text)) {
            line = Number(HUNK.exec(text)![1]);
        } else if (text.startsWith('+')) {
            current.added.push(text.slice(1));
            current.writtenLines.add(line++);
        } else if (text.startsWith('-')) {
            current.removed.push(text.slice(1));
        }
    }

    const untracked = git(root, ['ls-files', '--others', '--exclude-standard', '-z']);
    for (const rel of untracked !== null && untracked.status === 0 ? untracked.stdout.split('\0') : []) {
        if (!rel) {
            continue;
        }
        const file: ChangedFile = {
            path: rel, oldPath: rel, deleted: false, added: [], removed: [], writtenLines: new Set()
        };
        try {
            const absolute = path.join(root, ...rel.split('/'));
            if (fs.statSync(absolute).size <= MAX_UNTRACKED_BYTES) {
                const text = fs.readFileSync(absolute, 'utf8');
                if (!text.includes('\0')) {
                    file.added = splitLines(text);
                    file.added.forEach((_, index) => file.writtenLines.add(index + 1));
                }
            }
        } catch {
            // unreadable: the file still counts as touched
        }
        files.push(file);
    }
    return { base, files };
}

/** The files git tracks under the given directory of the root, relative to the root. */
export function trackedFiles(root: string, dir?: string): string[] {
    const listed = git(root, ['-c', 'core.quotepath=off', 'ls-files', '-z', ...(dir === undefined ? [] : ['--', dir])]);
    return listed !== null && listed.status === 0 ? listed.stdout.split('\0').filter(rel => rel) : [];
}
