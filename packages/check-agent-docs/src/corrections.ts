// The correction prompt: the lines of the agent docs that a change may have
// made untrue. A doc line qualifies when it cites a file the change touched, or
// names in a code span a symbol that the changed lines contain. Nothing is
// judged here. The lines are put in front of whoever made the change, and
// "still true" is a valid result of reading them.
//
// The matching is textual and has no parser. Its rule and the cap were chosen
// on recorded changes whose due corrections are known: symbols are compound
// identifiers and literals with a digit, because a plain word in a code span
// (`render`, `kind`) occurs in nearly every change and names nothing.

import * as path from 'node:path';
import type { Change } from './change.ts';
import { KNOWN_EXTS } from './checker.ts';
import { inlineLinks } from './markdown.ts';
import { afterLastDot, compareText, rstripChars, stripChars } from './text.ts';

/** The number of lines printed. More are found on a large change; a session does not read them. */
export const CORRECTION_CAP = 8;

export type Match = 'path-gone' | 'removed' | 'path' | 'changed';

export interface Correction {
    /** The doc, relative to the root, with forward slashes. */
    path: string;
    line: number;
    /** The path or symbol the line cites. */
    cited: string;
    match: Match;
    score: number;
}

export interface CorrectionDoc {
    path: string;
    lines: readonly string[];
}

const FENCE = /^\s*(```+|~~~+)/;
const CODE_SPAN = /`([^`\n]+)`/g;
/** What ends the target of a link, for `inlineLinks`: the closing `)`, or whitespace, which makes it no link. */
const LINK_TARGET_END = /[)\s]/;
const IDENTIFIER = /[A-Za-z_$][A-Za-z0-9_$]*/g;
// An identifier with the names that follow it after dots, if any. A dotted name is a match with a dot
// in it: a pattern that asks for the dot fails on a long plain identifier once for each of its characters.
const CHAIN = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;
const FILE_NAME = /^\.?[\w@-][\w.@-]*\.[A-Za-z0-9]{1,5}$/;
const LOCK_FILES = new Set([
    'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb', 'Cargo.lock',
    'poetry.lock', 'uv.lock', 'Pipfile.lock', 'Gemfile.lock', 'composer.lock', 'go.sum'
]);
const WORD_CHAR = /[A-Za-z0-9_$]/;

/** An identifier that cannot be an ordinary word: an inner capital, a digit, an underscore, `$` or a dot. */
function compound(token: string): boolean {
    return token.length >= 4
        && (/[a-z0-9][A-Z]|[A-Z]{2}[a-z]|[0-9]|[.$]/.test(token) || stripChars(token, '_').includes('_'));
}

interface Cited {
    paths: Set<string>;
    symbols: Set<string>;
}

function cleanPath(token: string): string | null {
    let clean = rstripChars(token.split('#')[0]!.replace(/:\d+(?:-\d+)?$/, ''), '/');
    if (clean.startsWith('./')) {
        clean = clean.slice(2);
    }
    if (!clean || clean.startsWith('/') || clean.includes('://') || /[<>*{}$]/.test(clean)) {
        return null;
    }
    return clean;
}

/** The paths and symbols one doc line cites. */
function citedBy(line: string): Cited {
    const cited: Cited = { paths: new Set(), symbols: new Set() };
    for (const link of inlineLinks(line, LINK_TARGET_END)) {
        const target = cleanPath(link.target);
        if (target !== null && !/^[a-z][a-z0-9+.-]*:/i.test(target)) {
            cited.paths.add(target);
        }
    }
    for (const m of line.matchAll(CODE_SPAN)) {
        const span = m[1]!.trim();
        const words = span.split(/\s+/);
        let prose = span;
        for (const word of words) {
            const asPath = cleanPath(word);
            if (asPath !== null && (asPath.includes('/') || (words.length === 1 && FILE_NAME.test(asPath)))) {
                cited.paths.add(asPath);
                if (asPath.includes('/')) {
                    prose = prose.replace(word, ' '); // a path: its segments are not symbols
                }
            } else if (words.length === 1 && /[0-9]/.test(span) && span.length >= 3
                && !/^[A-Za-z_$][\w$]*$/.test(span)) {
                cited.symbols.add(span.replace(/\(\)$/, '')); // a literal: a version range, a port, a flag value
            }
        }
        for (const dotted of prose.match(CHAIN) ?? []) {
            if (dotted.includes('.') && compound(dotted) && !KNOWN_EXTS.has(afterLastDot(dotted))) {
                cited.symbols.add(dotted);
            }
        }
        for (const token of prose.match(IDENTIFIER) ?? []) {
            if (compound(token)) {
                cited.symbols.add(token);
            }
        }
    }
    return cited;
}

/** How often each identifier occurs in a text, and the text itself for tokens that are no identifier. */
class Occurrences {
    private readonly counts = new Map<string, number>();
    private readonly text: string;

    constructor(lines: readonly string[]) {
        this.text = lines.join('\n');
        for (const token of this.text.match(IDENTIFIER) ?? []) {
            this.counts.set(token, (this.counts.get(token) ?? 0) + 1);
        }
    }

    of(token: string): number {
        if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(token)) {
            return this.counts.get(token) ?? 0;
        }
        let count = 0;
        for (let at = this.text.indexOf(token); at >= 0; at = this.text.indexOf(token, at + 1)) {
            const before = at > 0 ? this.text[at - 1]! : ' ';
            const after = this.text[at + token.length] ?? ' ';
            if (!WORD_CHAR.test(before) && !WORD_CHAR.test(after)) {
                count++;
            }
        }
        return count;
    }
}

/**
 * Every doc line the change may have made untrue, the most specific first:
 * a cited file that is gone, a cited symbol the change removed, a cited file
 * the change edits, a cited symbol in the changed lines. Inside a group the
 * symbol that the fewest doc lines cite comes first.
 *
 * `isSource` tells which changed files count: code and configuration, not
 * agent docs, prose or lock files. `repoFiles` are the tracked files, which
 * decide whether a path cited by its tail names one file.
 */
export function findCorrections(docs: readonly CorrectionDoc[], change: Change, repoFiles: readonly string[],
    isSource: (rel: string) => boolean): Correction[] {
    const sources = change.files.filter(file =>
        isSource(file.path) && !file.path.endsWith('.md') && !LOCK_FILES.has(path.posix.basename(file.path)));
    if (!sources.length) {
        return [];
    }
    const changedPaths = new Set(sources.flatMap(file => [file.path, file.oldPath]));
    const gonePaths = new Set(sources.filter(file => file.deleted || file.oldPath !== file.path)
        .map(file => file.oldPath));
    const known = [...new Set([...repoFiles, ...gonePaths])];
    const removed = new Occurrences(sources.flatMap(file => file.removed));
    const added = new Occurrences(sources.flatMap(file => file.added));
    const written = new Map(change.files.map(file => [file.path, file.writtenLines]));

    // Each line's citations, and how many doc lines cite a symbol: a symbol
    // named all over the docs says little about any one line.
    const lines: Array<{ doc: string; line: number; cited: Cited }> = [];
    const citing = new Map<string, number>();
    for (const doc of docs) {
        let inFence = false;
        doc.lines.forEach((text, index) => {
            if (FENCE.test(text)) {
                inFence = !inFence;
                return;
            }
            // A line this change wrote was just read by its author.
            if (inFence || written.get(doc.path)?.has(index + 1)) {
                return;
            }
            const cited = citedBy(text);
            if (cited.paths.size || cited.symbols.size) {
                lines.push({ doc: doc.path, line: index + 1, cited });
                for (const symbol of cited.symbols) {
                    citing.set(symbol, (citing.get(symbol) ?? 0) + 1);
                }
            }
        });
    }

    const corrections: Correction[] = [];
    for (const { doc, line, cited } of lines) {
        const matches: Array<{ match: Match; cited: string; score: number }> = [];
        for (const cite of cited.paths) {
            const tail = `/${cite}`;
            const fromDoc = path.posix.normalize(path.posix.join(path.posix.dirname(doc), cite));
            if ([...gonePaths].some(gone => gone === cite || gone === fromDoc || gone.endsWith(tail))) {
                matches.push({ match: 'path-gone', cited: cite, score: 4000 });
            } else if (changedPaths.has(cite) || changedPaths.has(fromDoc)) {
                matches.push({ match: 'path', cited: cite, score: 2000 });
            } else {
                const named = known.filter(file => file.endsWith(tail));
                if (named.length === 1 && changedPaths.has(named[0]!)) {
                    matches.push({ match: 'path', cited: cite, score: 2000 });
                }
            }
        }
        for (const symbol of cited.symbols) {
            const before = removed.of(symbol);
            const after = added.of(symbol);
            if (before || after) {
                const rarity = Math.min(citing.get(symbol) ?? 1, 20) * 10;
                matches.push(after === 0
                    ? { match: 'removed', cited: symbol, score: 3000 - rarity }
                    : { match: 'changed', cited: symbol, score: 1000 - rarity });
            }
        }
        if (matches.length) {
            const best = matches.reduce((a, b) => (b.score > a.score ? b : a));
            const distinct = new Set(matches.map(match => match.cited)).size;
            corrections.push({
                path: doc, line, cited: best.cited, match: best.match, score: best.score + Math.min(distinct - 1, 5)
            });
        }
    }
    return corrections.sort((a, b) => b.score - a.score || compareText(a.path, b.path) || a.line - b.line);
}

const REASON: Record<Match, string> = {
    'path-gone': 'the change deletes or renames this file',
    'removed': 'the change removes this from the lines it edits',
    'path': 'the change edits this file',
    'changed': 'the changed lines contain this'
};

/** The prompt as printed. Empty when no doc line qualifies. */
export function renderCorrections(corrections: readonly Correction[], all: boolean): string[] {
    if (!corrections.length) {
        return [];
    }
    const shown = all ? corrections : corrections.slice(0, CORRECTION_CAP);
    const out = ['Correction prompt — this change touches what these doc lines cite. Re-read each line against the '
        + 'change and correct it where it no longer holds; "still true" is a valid result.'];
    for (const c of shown) {
        out.push(`  ${c.path}:${c.line} — \`${c.cited}\` — ${REASON[c.match]}`);
    }
    if (shown.length < corrections.length) {
        out.push(`  (${shown.length} of ${corrections.length} lines, the most specific first; --verbose lists all)`);
    }
    return out;
}
