// The per-file pass: every command, path, link, anchor and pointer an agent doc
// cites is checked against the repository.
//
// The matcher is conservative by design: false negatives over false positives.
// Tokens with placeholders (<...>, {...}, $VAR, *), URLs, absolute paths and
// build-output directories are skipped. So is an extension-less `./name` in
// prose that resolves nowhere: that shape is how docs cite illustrative import
// specifiers (`./BlogArticleCard`), whose anchor folder is named in the
// surrounding prose. In command position `./name` is an executable claim and
// stays judged. A clean run therefore does not prove the docs complete, only
// that nothing cited is verifiably dead.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { closest, distance } from 'fastest-levenshtein';
import { slug } from 'github-slugger';
import { type Frontmatter, parseFrontmatter } from './frontmatter.ts';
import { headingText, inlineLinks } from './markdown.ts';
import type { Level, RuleId } from './rules.ts';
import {
    afterLastDot, B_END, B_START, compareText, hasAny, rstrip, rstripChars, splitLines,
    splitWhitespace, strip, W, WS
} from './text.ts';

export const SHELL_LANGS = new Set(['sh', 'bash', 'shell', 'zsh', 'console', 'terminal']);
export const SKIP_CHARS = new Set('<>{}$*?');
export const BUILD_DIRS = new Set([
    'dist', 'build', 'out', 'target', 'node_modules', '.venv', 'venv', 'coverage', 'tmp', '__pycache__', '.next',
    'vendor'
]);
export const KNOWN_EXTS = new Set([
    'md', 'py', 'js', 'ts', 'tsx', 'jsx', 'mjs', 'cjs', 'json', 'yml', 'yaml', 'toml', 'sh', 'txt', 'cfg', 'ini',
    'lock', 'mk', 'go', 'rs', 'java', 'rb', 'css', 'html', 'sql', 'csv', 'env', 'xml'
]);
export const KNOWN_FILES = new Set([
    'Makefile', 'makefile', 'justfile', 'Justfile', 'Dockerfile', 'LICENSE', 'CODEOWNERS', 'Taskfile'
]);
const SHELL_BUILTINS = new Set([
    'cd', 'export', 'source', 'echo', 'set', 'exit', 'true', 'false', 'alias', 'unset', 'eval', 'exec', 'trap',
    'wait', 'if', 'then', 'else', 'fi', 'for', 'while', 'do', 'done', 'case', 'esac', 'time', 'env', 'sudo', 'watch',
    'xargs'
]);
// Yarn built-in subcommands that may follow `yarn workspace ws` without naming
// a package.json script (`yarn workspace ws add lodash`). Anything else in that
// position is yarn's run-less shorthand for a script or a binary.
const YARN_COMMANDS = new Set([
    'add', 'remove', 'upgrade', 'upgrade-interactive', 'up', 'link', 'unlink', 'pack', 'publish', 'version',
    'versions', 'info', 'install', 'audit', 'outdated', 'why', 'licenses', 'list', 'exec', 'node', 'dlx', 'bin',
    'cache', 'config', 'set', 'run', 'create', 'init', 'import', 'help', 'global', 'workspace', 'workspaces', 'focus'
]);
/** Instruction files an agent tool loads by name. */
export const DOC_NAMES = new Set(['AGENTS.md', 'AGENTS.override.md', 'CLAUDE.md', 'GEMINI.md']);
const INTERPRETERS = new Set(['python', 'python3', 'node', 'bash', 'sh', 'ruby']);

const INLINE_CODE = /`([^`\n]+)`/g;
/** A code span opened by any number of backticks, as in `` `x` ``. */
export const ANY_CODE_SPAN = /(?<!`)(`+)(?!`).+?(?<!`)\1(?!`)/g;
/** What ends the target of a link, for `inlineLinks`: the closing `)`, or whitespace, which makes it no link. */
const LINK_TARGET_END = new RegExp(`[)${WS}]`);
/** The same for a link in a heading, whose target is dropped whatever it holds. */
const CLOSING_PAREN = /\)/;
const ADR_STATUSES = new Set(['proposed', 'accepted', 'superseded']);
const ADR_REF = new RegExp(`${B_START}ADR-?(\\d{1,6})${B_END}`, 'giu');
// A heading may sit in a block quote or a list item, and GitHub gives it an anchor there too.
// The group is the rest of the line, and `headingText` takes the closing `#`s off it.
const HEADING = new RegExp(`^ {0,3}(?:>[${WS}]*|(?:[-*+]|\\d{1,9}[.)])[${WS}]+)*#{1,6}[${WS}]+(.+)$`);
const SETEXT_UNDERLINE = new RegExp(`^ {0,3}(=+|-+)[${WS}]*$`);
const HTML_ID = /(?:id|name)="([^"]+)"/g;
const FENCE = new RegExp(`^[${WS}]*(\`\`\`+|~~~+)[${WS}]*([${W}]*)`, 'u');
const PROSE_POINTER = new RegExp(
    `${B_START}see[${WS}]+(?:also[${WS}]+)?(?:the[${WS}]+)?([A-Za-z][A-Za-z0-9 _'/&-]{2,60}?)`
    + `[${WS}]+(below|above)${B_END}`, 'giu');
const WORD = /[A-Za-z][A-Za-z0-9'-]*/g;
// Words that name the form or position of pointed-at content, not its subject
// ("see the notes below"). A pointer made only of these carries nothing
// checkable, so it is skipped.
const POINTER_STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'from', 'its', 'this', 'that', 'these', 'those', 'them',
    'section', 'sections', 'subsection', 'note', 'notes', 'item', 'items', 'list', 'lists', 'table', 'tables',
    'paragraph', 'paragraphs', 'chapter', 'part', 'parts', 'page', 'pages', 'example', 'examples', 'snippet',
    'snippets', 'block', 'blocks', 'code', 'output', 'figure', 'diagram', 'screenshot', 'detail', 'details',
    'description', 'discussion', 'explanation', 'instructions', 'step', 'steps', 'comment', 'comments', 'point',
    'points', 'entry', 'entries', 'line', 'lines', 'text', 'full', 'further', 'more', 'also', 'above', 'below',
    'relevant', 'corresponding', 'respective', 'next', 'previous', 'own', 'other', 'remaining', 'following',
    'preceding'
]);

// A universal claim about a directory's contents ("every module under `src/`
// has a test") reads as observed fact, is almost never enumerated, and nothing
// downstream checks it again. The predicate is not decidable here, so the shape
// is flagged: quantifier + claim verb + a directory cited in the clause the
// quantifier opens. Rules are not matched: "every new module must have a test"
// states an invariant to enforce. A modal before the claim verb makes the
// sentence a rule, and so does a claim verb that is itself one ("has to", "is to").
const GENERALIZATION = new RegExp(
    `${B_START}(?:every|each|all)${B_END}[^.;]{0,40}?`
    + `${B_START}(?:is|are|has|have|contains?|includes?|exports?|lives?|gets?|uses?)${B_END}`
    + `|${B_START}one${B_END}[^.;]{0,40}?${B_START}per${B_END}`, 'iu');
const MODAL = new RegExp(
    `${B_START}(?:(?:must|should|shall|may|can|cannot)(?:n['’]t)?|needs?[${WS}]+to|ought[${WS}]+to)${B_END}`, 'iu');
const MODAL_TAIL = new RegExp(`^[${WS}]+to${B_END}`, 'iu');
// Where the quantified clause ends and another begins: a comma before a
// conjunction, a colon, or a dash. A directory cited beyond it belongs to
// the other clause ("every release has a tag, and the packages are in `packages/`").
const CLAUSE_END = new RegExp(
    `,[${WS}]+(?:and|but|or|so|yet|while|whereas)${B_END}|:(?=[${WS}]|$)|[${WS}][-–][${WS}]|—`, 'iu');
const SENTENCE_SPLIT = new RegExp(`(?<=[.;])[${WS}]+`);
const CROSS_REPO = /^([A-Za-z0-9][A-Za-z0-9._-]*):([A-Za-z0-9._/#-]+)$/;

const PROMPT_PREFIX = new RegExp(`^\\$[${WS}]+`);
const COMMAND_SPLIT = /&&|\|\||;|\|/;
const SPACE = new RegExp(`[${WS}]`);
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const EXECUTABLE_NAME = /^[A-Za-z0-9_.+-]+$/;
const URI_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const MAKE_TARGET = /^([A-Za-z0-9_./ -]+):([^=]|$)/;
// Parameters may carry default values (build target="all":), so "=" is allowed
// before the colon; ":=" assignments are not recipes.
const JUST_RECIPE = new RegExp(`^@?([A-Za-z0-9_-]+)([${WS}][^:]*)?:([^=]|$)`);

const WHY_DEAD_REF = 'agents copy commands from docs verbatim and follow paths literally; a dead reference sends '
    + 'every future session down a broken path before it writes any code.';
const WHY_DOC_GRAPH = 'the frontmatter graph is the agents\' task and decision memory; a broken edge or stale status '
    + 'makes future sessions trust decisions that no longer hold or wait on work that doesn\'t exist.';
const WHY_DEAD_POINTER = 'a pointer to content that does not exist teaches agents the doc cannot be trusted — every '
    + 'future session burns context searching for it or, worse, invents it.';
// A warning fails the run under --strict, so a fix never says "ignore": it
// names what ends the finding there, and it keeps a true command in the doc.
const WHERE_A_TOOL_IS_MISSING = 'where this warning fails the run (--strict), install what is missing here, or '
    + 'report that the check cannot pass in this environment.';
const WHY_UNVERIFIED_CLAIM ='a universal claim reads as observed fact, and agents that have just read a doc are '
    + 'measurably less likely to verify by running things — so one counter-example in the directory becomes ground '
    + 'truth every future session inherits.';

export type { Level };

export interface Finding {
    rule: RuleId;
    level: Level;
    /** Path of the doc, relative to the repository root where it lies inside it. */
    path: string;
    /** The line the finding is about, or 0 when it is about the file or the repository as a whole. */
    line: number;
    cited: string;
    problem: string;
    fix: string;
    why: string;
}

/** The three parts of a self-correction message: what is wrong, why it matters, what to do instead. */
export function renderFinding(f: Finding): string {
    const mark = f.level === 'error' ? '✖' : '⚠';
    const where = f.line > 0 ? `${f.path}:${f.line}` : f.path;
    return `${mark} ${where} — \`${f.cited}\` — ${f.problem}\n`
        + `  Why this matters: ${f.why}\n`
        + `  Fix: ${f.fix}`;
}

/** A token the matcher saw and deliberately did not judge. */
export interface Skip {
    path: string;
    line: number;
    token: string;
    reason: string;
}

/**
 * The anchor ids GitHub may render for a heading: the slug of its text without
 * the inline markup. An underscore is emphasis in `_note_` and a character in
 * `my_var`. Telling the two apart takes a Markdown parser, so both readings
 * count: the extra anchor can only silence a finding.
 */
export function headingAnchors(text: string): string[] {
    const spans = text.replaceAll('`', '');
    let unlinked = '';
    let from = 0;
    for (const link of inlineLinks(spans, CLOSING_PAREN, true)) {
        unlinked += spans.slice(from, link.start) + link.text;
        from = link.end;
    }
    const plain = (unlinked + spans.slice(from)).replaceAll('*', '');
    return [slug(strip(plain.replaceAll('_', ''))), slug(strip(plain))];
}

/**
 * The anchor ids a document defines: heading slugs (ATX and setext) and
 * explicit HTML id or name attributes. Fenced code is skipped, since a comment
 * in a code block is no heading.
 */
export function collectAnchors(lines: readonly string[], frontmatterEnd: number): Set<string> {
    const anchors = new Set<string>();
    let inFence = false;
    let previous = '';
    lines.forEach((line, index) => {
        if (index + 1 <= frontmatterEnd) {
            return;
        }
        if (FENCE.test(line)) {
            inFence = !inFence;
            previous = '';
            return;
        }
        if (inFence) {
            return;
        }
        const heading = HEADING.exec(line);
        if (heading) {
            headingAnchors(headingText(heading[1]!, rstrip)).forEach(anchor => anchors.add(anchor));
        } else if (SETEXT_UNDERLINE.test(line) && strip(previous)) {
            // This may also be a thematic break after a paragraph. The extra
            // anchor that misreading adds can only silence a finding.
            headingAnchors(previous).forEach(anchor => anchors.add(anchor));
        }
        for (const id of line.matchAll(HTML_ID)) {
            anchors.add(id[1]!.toLowerCase());
        }
        previous = line;
    });
    return anchors;
}

function significantWords(phrase: string): string[] {
    return (phrase.toLowerCase().match(WORD) ?? []).filter(w => w.length >= 3 && !POINTER_STOPWORDS.has(w));
}

/** A crude unifier for inflection (question/questions). A collision can only silence a finding. */
function wordStem(word: string): string {
    return word.slice(0, 5);
}

/** For each word stem of a document, the first and the last line that holds it, counted from 0. */
type StemLines = Map<string, [first: number, last: number]>;

/**
 * Read once per document, on its first prose pointer: a document that is
 * read again for each pointer takes quadratic time when it holds many.
 */
function stemLines(lines: readonly string[]): StemLines {
    const found: StemLines = new Map();
    lines.forEach((line, index) => {
        for (const word of line.toLowerCase().match(WORD) ?? []) {
            const range = found.get(wordStem(word));
            if (range === undefined) {
                found.set(wordStem(word), [index, index]);
            } else {
                range[1] = index;
            }
        }
    });
    return found;
}

function isFile(file: string): boolean {
    try {
        return fs.statSync(file).isFile();
    } catch {
        return false;
    }
}

function isDir(dir: string): boolean {
    try {
        return fs.statSync(dir).isDirectory();
    } catch {
        return false;
    }
}

/** Join as pathlib does: an absolute second part replaces the first, and nothing is normalised. */
function join(base: string, ...parts: string[]): string {
    let result = base;
    for (const part of parts) {
        result = path.isAbsolute(part) ? part : result + path.sep + part;
    }
    return result;
}

function readJson(file: string): unknown {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export type Scripts = Record<string, unknown>;

function scriptsOf(manifest: unknown): Scripts {
    if (manifest && typeof manifest === 'object' && !Array.isArray(manifest)) {
        const scripts = (manifest as Record<string, unknown>)['scripts'];
        if (scripts && typeof scripts === 'object') {
            return scripts as Scripts;
        }
    }
    return {};
}

/** The union of package.json script names from the given directories; null when none has any. */
export function loadScripts(candidates: readonly string[]): Scripts | null {
    const scripts: Scripts = {};
    for (const dir of candidates) {
        const manifest = join(dir, 'package.json');
        if (isFile(manifest)) {
            try {
                Object.assign(scripts, scriptsOf(readJson(manifest)));
            } catch {
                // An unreadable manifest contributes nothing.
            }
        }
    }
    return Object.keys(scripts).length ? scripts : null;
}

/**
 * Strip the workspace-targeting arguments from an npm, yarn or pnpm invocation.
 * The workspace is null when the command is not scoped to one. Yarn's form is
 * positional (`yarn workspace ws …`); npm and pnpm use flags. Only the first
 * value is kept, and the run-in-every-workspace flags map to "*", which the
 * caller cannot resolve and therefore skips.
 */
export function splitWorkspace(head: string, rest: readonly string[]): [string[], string | null] {
    if (head === 'yarn' && rest[0] === 'workspace' && rest.length >= 3) {
        return [rest.slice(2), rest[1]!];
    }
    const flags = head === 'npm' ? ['-w', '--workspace'] : head === 'pnpm' ? ['-F', '--filter'] : [];
    const out: string[] = [];
    let workspace: string | null = null;
    for (let i = 0; i < rest.length; i++) {
        const token = rest[i]!;
        const flag = flags.find(f => token === f || token.startsWith(`${f}=`));
        if (head === 'npm' && (token === '--workspaces' || token === '-ws')) {
            workspace = workspace || '*';
        } else if (flag === undefined) {
            out.push(token);
        } else if (token.includes('=')) {
            workspace = workspace || token.slice(token.indexOf('=') + 1);
        } else if (i + 1 < rest.length) {
            workspace = workspace || rest[i + 1]!;
            i++;
        }
    }
    return [out, workspace];
}

/**
 * True for a workspace value that points out of the repository: an absolute
 * path, or one that climbs with `..`. It is not judged, as an absolute path
 * in a code span is not: the manifest it names is no part of what the docs
 * describe, and a message would print script names from it.
 */
function leavesRepository(workspace: string): boolean {
    return path.isAbsolute(workspace) || workspace.split(/[\\/]/).includes('..');
}

function readLines(file: string): string[] {
    return splitLines(fs.readFileSync(file, 'utf8'));
}

/** Target names of the Makefiles in the given directories; null when there is no Makefile. */
export function loadMakeTargets(candidates: readonly string[]): Set<string> | null {
    const targets = new Set<string>();
    let found = false;
    for (const dir of candidates) {
        for (const name of ['Makefile', 'makefile', 'GNUmakefile']) {
            const makefile = join(dir, name);
            if (!isFile(makefile)) {
                continue;
            }
            found = true;
            for (const line of readLines(makefile)) {
                const m = MAKE_TARGET.exec(line);
                if (m && !m[1]!.includes('%')) {
                    for (const target of splitWhitespace(m[1]!)) {
                        targets.add(target);
                    }
                }
            }
        }
    }
    targets.delete('.PHONY');
    return found ? targets : null;
}

/** Recipe names of the justfiles in the given directories; null when there is no justfile. */
export function loadJustRecipes(candidates: readonly string[]): Set<string> | null {
    const recipes = new Set<string>();
    let found = false;
    for (const dir of candidates) {
        for (const name of ['justfile', 'Justfile', '.justfile']) {
            const justfile = join(dir, name);
            if (!isFile(justfile)) {
                continue;
            }
            found = true;
            for (const line of readLines(justfile)) {
                const m = JUST_RECIPE.exec(line);
                if (m) {
                    recipes.add(m[1]!);
                }
            }
        }
    }
    return found ? recipes : null;
}

export function pathExists(token: string, root: string, docDir: string): boolean {
    const clean = rstripChars(token, '/').split('#')[0]!;
    if (!clean) {
        return true;
    }
    return fs.existsSync(join(root, clean)) || fs.existsSync(join(docDir, clean));
}

/**
 * Only tokens that are confidently meant as repository paths. A bare filename
 * without a slash (`Makefile`, `CLAUDE.md`) is not checked: prose mentions kinds
 * of files generically, which is no claim that this repository has one. A path
 * with a slash asserts a location.
 */
export function looksLikePath(token: string): boolean {
    if (!token || token[0] === '-' || token[0] === '#' || token.includes('://') || token.startsWith('/')
        || hasAny(token, SKIP_CHARS) || token.includes('(') || token.includes(' ') || token.startsWith('http')
        || token.includes('..') || !token.includes('/')) {
        return false;
    }
    if (token.startsWith('./')) {
        return true;
    }
    const last = rstripChars(token, '/').split('/').pop()!;
    if (KNOWN_FILES.has(last) || token.endsWith('/')) {
        return true;
    }
    const ext = last.includes('.') ? afterLastDot(last) : '';
    return KNOWN_EXTS.has(ext.toLowerCase());
}

/**
 * [repo, path] when the token is a `repo:path` reference into a sibling
 * checkout. The colon form is the explicit idiom for that: a sibling path
 * written plainly cannot be told from a local one. It fails the local check,
 * or a local file of the same name makes it pass while it means another file.
 * Only a tail that looks like a file reference qualifies, so `12:30`,
 * `key:value`, URI schemes and Windows drive paths stay out.
 */
export function splitCrossRepo(token: string): [string, string] | null {
    const m = CROSS_REPO.exec(token);
    if (!m) {
        return null;
    }
    const repo = m[1]!;
    const target = m[2]!;
    if (target.startsWith('/') || target.startsWith('./') || target.startsWith('-') || target.includes('..')) {
        return null;
    }
    const tail = rstripChars(target, '/').split('#')[0]!.split('/').pop()!;
    const ext = tail.includes('.') ? afterLastDot(tail) : '';
    if (!(target.endsWith('/') || KNOWN_FILES.has(tail) || KNOWN_EXTS.has(ext.toLowerCase()))) {
        return null;
    }
    return [repo, target];
}

/**
 * The first segment of a path token. Leading `./` prefixes go; the dot that
 * begins a name stays, so `.github/workflows/ci.yml` starts with `.github`.
 */
function firstSegment(token: string): string {
    let rest = token;
    while (rest.startsWith('./')) {
        rest = rest.slice(2);
    }
    return rest.split('/')[0]!;
}

/**
 * A path with a slash is judged only when its first segment exists as a
 * directory; otherwise it may be a MIME type or a URL fragment.
 */
export function firstSegmentAnchored(token: string, root: string, docDir: string): boolean {
    const segment = firstSegment(token);
    if (BUILD_DIRS.has(segment)) {
        return false;
    }
    return token.startsWith('./') || isDir(join(root, segment)) || isDir(join(docDir, segment));
}

/**
 * The nearest existing name, offered when the edits between the two are at
 * most a quarter of their characters taken together: one edit in a name of
 * two characters or more, two in `tset` for `test`, not `build` for `deploy`.
 */
function suggest(name: string, pool: Iterable<string> | null | undefined): string {
    const names = [...(pool ?? [])];
    const close = names.length ? closest(name, names) : name;
    const near = close !== name && 4 * distance(name, close) <= name.length + close.length;
    return near ? ` (closest existing: "${close}")` : '';
}

function markdownFiles(dir: string): string[] {
    let names: string[];
    try {
        names = fs.readdirSync(dir);
    } catch {
        return [];
    }
    return names.filter(name => name.endsWith('.md') && isFile(join(dir, name))).sort(compareText);
}

function stem(name: string): string {
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(0, dot) : name;
}

/** Resolve a superseded-by value (a filename, a stem or ADR-NNNN) to a file in the ADR folder. */
export function resolveAdr(adrDir: string, token: string): string | null {
    const wanted = token.endsWith('.md') ? token.slice(0, -3) : token;
    const names = markdownFiles(adrDir);
    const exact = names.find(name => stem(name) === wanted);
    if (exact) {
        return join(adrDir, exact);
    }
    const number = /^(?:adr-?)?0*(\d+)$/i.exec(wanted);
    if (number) {
        for (const name of names) {
            const leading = /^\d+/.exec(stem(name));
            if (leading && Number(leading[0]) === Number(number[1])) {
                return join(adrDir, name);
            }
        }
    }
    return null;
}

/** shutil.which(): the first executable of this name on PATH. */
export function which(name: string): string | null {
    const dirs = (process.env['PATH'] ?? '').split(path.delimiter).filter(dir => dir);
    const extensions = process.platform === 'win32'
        ? (process.env['PATHEXT'] ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(ext => ext)
        : [''];
    for (const dir of dirs) {
        for (const ext of extensions) {
            const candidate = path.join(dir, name + ext);
            try {
                fs.accessSync(candidate, fs.constants.X_OK);
                if (fs.statSync(candidate).isFile()) {
                    return candidate;
                }
            } catch {
                // Not here; keep looking.
            }
        }
    }
    return null;
}

interface RunnerContext {
    rel: string;
    lineno: number;
    docDir: string;
    npm: Scripts | null;
    make: Set<string> | null;
    just: Set<string> | null;
}

/**
 * A shell line without its trailing comment. A `#` that starts a word outside
 * quotes ends the command, so a `;` or `|` after it separates nothing.
 */
export function stripShellComment(text: string): string {
    let quote = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (quote) {
            quote = ch === quote ? '' : quote;
        } else if (ch === '"' || ch === '\'') {
            quote = ch;
        } else if (ch === '#' && i > 0 && SPACE.test(text[i - 1]!)) {
            return text.slice(0, i);
        }
    }
    return text;
}

export class Checker {
    readonly root: string;
    readonly findings: Finding[] = [];
    /** Tokens seen and not judged; --verbose lists them, so that a clean run does not read as full coverage. */
    readonly skipped: Skip[] = [];
    checked = 0;
    private adrIndex: Map<number, [string, string | null]> | null = null;
    private pkgIndex: Map<string, Scripts> | null = null;

    constructor(root: string) {
        this.root = root;
    }

    private add(rule: RuleId, level: Level, rel: string, line: number, cited: string, problem: string, fix: string,
        why: string = WHY_DEAD_REF): void {
        this.findings.push({ rule, level, path: rel, line, cited, problem, fix, why });
    }

    private noteSkip(rel: string, line: number, token: string, reason: string): void {
        this.skipped.push({ path: rel, line, token, reason });
    }

    /** The doc's path as findings name it: relative to the root where the doc lies inside it. */
    relative(doc: string): string {
        const prefix = this.root.endsWith(path.sep) ? this.root : this.root + path.sep;
        return doc.startsWith(prefix) ? doc.slice(prefix.length) : doc;
    }

    checkFile(doc: string): void {
        const docDir = path.dirname(doc);
        const candidates = [this.root, docDir];
        const context = {
            npm: loadScripts(candidates),
            make: loadMakeTargets(candidates),
            just: loadJustRecipes(candidates)
        };
        const rel = this.relative(doc);

        const lines = readLines(doc);
        const [frontmatter, frontmatterEnd] = parseFrontmatter(lines);
        if (frontmatter && frontmatter.size) {
            this.checkFrontmatter(doc, rel, frontmatter);
        }
        const rootDoc = DOC_NAMES.has(path.basename(doc));
        const anchors = collectAnchors(lines, frontmatterEnd);

        let stems: StemLines | null = null;
        let inFence = false;
        let fenceLang = '';
        let continued = false;
        lines.forEach((line, index) => {
            const lineno = index + 1;
            if (lineno <= frontmatterEnd) {
                return;
            }
            const runner: RunnerContext = { rel, lineno, docDir, ...context };
            // Prose pointers are judged everywhere, fenced code included: the
            // observed failure is a dead pointer inside a command comment.
            this.checkProsePointers(line, rel, lineno, () => (stems ??= stemLines(lines)));
            const fence = FENCE.exec(line);
            if (fence) {
                inFence = !inFence;
                fenceLang = inFence ? fence[2]!.toLowerCase() : '';
                continued = false;
                return;
            }
            if (inFence) {
                if (SHELL_LANGS.has(fenceLang)) {
                    const wasContinued = continued;
                    continued = rstrip(line).endsWith('\\');
                    if (!wasContinued) {
                        this.checkCommandLine(line, runner, true);
                    }
                }
                return;
            }
            this.checkGeneralizations(line, rel, lineno, docDir);
            for (const m of line.matchAll(INLINE_CODE)) {
                const span = strip(m[1]!);
                if (span.includes(' ')) {
                    this.checkCommandLine(span, runner, false);
                } else if (looksLikePath(span) || splitCrossRepo(span)) {
                    this.checkPath(span, rel, lineno, docDir);
                }
            }
            // A link inside a code span shows link syntax; it is not a link.
            for (const { target } of inlineLinks(line.replace(ANY_CODE_SPAN, ''), LINK_TARGET_END)) {
                if (target.startsWith('#')) {
                    this.checkAnchor(target, rel, lineno, anchors);
                } else if (!target.startsWith('http') && !target.startsWith('mailto:') && !target.startsWith('/')
                    && !hasAny(target, SKIP_CHARS)) {
                    const crossRepo = splitCrossRepo(target);
                    if (crossRepo) {
                        this.checkCrossRepo(crossRepo, target, rel, lineno);
                        continue;
                    }
                    if (URI_SCHEME.test(target)) {
                        continue; // a URI scheme (tel:, vscode:, …), not a path
                    }
                    const clean = target.split('#')[0]!;
                    if (clean && !fs.existsSync(join(docDir, clean)) && !fs.existsSync(join(this.root, clean))) {
                        this.checked++;
                        this.add('link', 'error', rel, lineno, target, 'this link target does not exist.',
                            'fix the link, restore the file, or drop the reference.');
                    } else if (clean) {
                        this.checked++;
                    }
                }
            }
            if (rootDoc) {
                this.checkAdrRefs(line, rel, lineno);
            }
        });
    }

    // --- ADR frontmatter lifecycle ---

    private checkFrontmatter(doc: string, rel: string, frontmatter: Frontmatter): void {
        if (path.basename(path.dirname(doc)) === 'adr') {
            this.checkAdrFrontmatter(doc, rel, frontmatter);
        }
    }

    private checkAdrFrontmatter(doc: string, rel: string, frontmatter: Frontmatter): void {
        const adrDir = path.dirname(doc);
        const statusEntry = frontmatter.get('status');
        const statusLine = statusEntry?.line ?? 0;
        const status = statusEntry?.values.length ? statusEntry.values[0]!.toLowerCase() : null;
        const supersededEntry = frontmatter.get('superseded-by');
        const supersededLine = supersededEntry?.line ?? 0;
        const supersededBy = supersededEntry?.values.length ? supersededEntry.values[0]! : null;
        if (status !== null) {
            this.checked++;
            if (!ADR_STATUSES.has(status)) {
                this.add('adr-lifecycle', 'warning', rel, statusLine, `status: ${status}`,
                    'not a lifecycle status this docs system uses (proposed | accepted | superseded).',
                    'map onto a standard status so lifecycle checks stay mechanical.', WHY_DOC_GRAPH);
            }
        }
        if (status === 'superseded' && !supersededBy) {
            this.add('adr-lifecycle', 'error', rel, statusLine, 'status: superseded',
                'status is superseded but superseded-by names no ADR.',
                'point superseded-by at the replacing ADR — without the edge, agents cannot follow the decision '
                + 'to its current form.', WHY_DOC_GRAPH);
        }
        if (supersededBy && status !== 'superseded') {
            this.add('adr-lifecycle', 'error', rel, supersededLine, `superseded-by: ${supersededBy}`,
                `superseded-by is set but status is "${status || 'missing'}".`,
                'set status: superseded, or clear superseded-by — the two must appear together.', WHY_DOC_GRAPH);
        }
        if (supersededBy && !hasAny(supersededBy, SKIP_CHARS)) {
            this.checked++;
            if (resolveAdr(adrDir, supersededBy) === null) {
                const pool = markdownFiles(adrDir).map(stem);
                this.add('adr-lifecycle', 'error', rel, supersededLine, `superseded-by: ${supersededBy}`,
                    `no such ADR exists in ${path.basename(adrDir)}/${suggest(supersededBy, pool)}.`,
                    'correct the reference, or add the superseding ADR.', WHY_DOC_GRAPH);
            }
        }
    }

    /**
     * The scripts of the named workspace, which is a directory path or a
     * package name. Null when the workspace cannot be resolved: the script
     * check is then suppressed instead of judged against the wrong manifest.
     */
    private workspaceScripts(workspace: string, docDir: string): Scripts | null {
        const ws = rstripChars(workspace, './'); // pnpm's include-dependencies suffix (`ws...`)
        if (!ws || hasAny(ws, SKIP_CHARS) || ws.startsWith('!') || leavesRepository(ws)) {
            return null;
        }
        for (const base of [this.root, docDir]) {
            const manifest = join(base, ws, 'package.json');
            if (isFile(manifest)) {
                try {
                    return scriptsOf(readJson(manifest));
                } catch {
                    return null;
                }
            }
        }
        return this.packageIndex().get(ws) ?? null;
    }

    /**
     * Whether the name is a package of this repository, by directory or by
     * name. A package.json that exists and fails to parse is a real workspace
     * with unknowable scripts, not a dead reference.
     */
    private workspaceExists(workspace: string, docDir: string): boolean {
        const ws = rstripChars(workspace, './');
        return (!leavesRepository(ws) && [this.root, docDir].some(base => isFile(join(base, ws, 'package.json'))))
            || this.packageIndex().has(ws);
    }

    /**
     * Whether a node binary of this name can be found: in a hoisted or
     * workspace-local node_modules/.bin, or on PATH. Absence is weak evidence,
     * since nothing may be installed here, so the caller warns.
     */
    private binaryAvailable(name: string, workspace: string, docDir: string): boolean {
        for (const base of [this.root, docDir]) {
            for (const bin of [join(base, 'node_modules', '.bin'),
                join(base, rstripChars(workspace, './'), 'node_modules', '.bin')]) {
                if (fs.existsSync(join(bin, name))) {
                    return true;
                }
            }
        }
        return which(name) !== null;
    }

    /** Package name → scripts for every package.json under the root, build directories and .git pruned. */
    private packageIndex(): Map<string, Scripts> {
        if (this.pkgIndex === null) {
            const index = new Map<string, Scripts>();
            const walk = (dir: string): void => {
                let entries: fs.Dirent[];
                try {
                    entries = fs.readdirSync(dir, { withFileTypes: true });
                } catch {
                    return;
                }
                entries.sort((a, b) => compareText(a.name, b.name));
                if (entries.some(entry => entry.name === 'package.json')) {
                    try {
                        const manifest = readJson(join(dir, 'package.json'));
                        if (manifest && typeof manifest === 'object' && !Array.isArray(manifest)) {
                            const name = (manifest as Record<string, unknown>)['name'];
                            if (typeof name === 'string' && name && !index.has(name)) {
                                index.set(name, scriptsOf(manifest));
                            }
                        }
                    } catch {
                        // An unreadable manifest names no package.
                    }
                }
                for (const entry of entries) {
                    if (entry.isDirectory() && !BUILD_DIRS.has(entry.name) && entry.name !== '.git') {
                        walk(join(dir, entry.name));
                    }
                }
            };
            walk(this.root);
            this.pkgIndex = index;
        }
        return this.pkgIndex;
    }

    /** ADR number → [filename, status] for docs/adr/ at the repository root. */
    private adrStatusIndex(): Map<number, [string, string | null]> {
        if (this.adrIndex === null) {
            this.adrIndex = new Map();
            const adrDir = join(this.root, 'docs', 'adr');
            for (const name of markdownFiles(adrDir)) {
                const leading = /^\d+/.exec(stem(name));
                if (!leading) {
                    continue;
                }
                const [frontmatter] = parseFrontmatter(readLines(join(adrDir, name)));
                const values = frontmatter?.get('status')?.values ?? [];
                this.adrIndex.set(Number(leading[0]), [name, values.length ? values[0]!.toLowerCase() : null]);
            }
        }
        return this.adrIndex;
    }

    private checkAdrRefs(line: string, rel: string, lineno: number): void {
        if (!isDir(join(this.root, 'docs', 'adr'))) {
            return;
        }
        for (const m of line.matchAll(ADR_REF)) {
            this.checked++;
            const entry = this.adrStatusIndex().get(Number(m[1]));
            if (entry === undefined) {
                this.add('adr-reference', 'error', rel, lineno, m[0], 'no ADR with this number exists in docs/adr/.',
                    'correct the number, or add the missing decision record.', WHY_DOC_GRAPH);
            } else if (entry[1] === 'superseded') {
                this.add('adr-reference', 'error', rel, lineno, m[0],
                    `${entry[0]} is superseded — root instruction files must cite only accepted ADRs.`,
                    'point at the superseding ADR instead, or drop the reference.', WHY_DOC_GRAPH);
            } else if (entry[1] === 'proposed') {
                this.add('adr-reference', 'warning', rel, lineno, m[0], `${entry[0]} is still proposed, not accepted.`,
                    'accept the ADR before citing it as binding guidance, or mark the reference as tentative.',
                    WHY_DOC_GRAPH);
            }
        }
    }

    private checkAnchor(target: string, rel: string, lineno: number, anchors: Set<string>): void {
        const anchor = target.slice(1).toLowerCase();
        if (!anchor || hasAny(anchor, SKIP_CHARS)) {
            return;
        }
        this.checked++;
        // GitHub tells repeated headings apart with -N suffixes; those count too.
        if (anchors.has(anchor) || anchors.has(anchor.replace(/-\d+$/, ''))) {
            return;
        }
        this.add('anchor', 'error', rel, lineno, target,
            `no heading in this document matches this anchor${suggest(anchor, anchors)}.`,
            'fix the anchor, add the missing section, or drop the link.', WHY_DEAD_POINTER);
    }

    private checkProsePointers(line: string, rel: string, lineno: number, stems: () => StemLines): void {
        for (const m of line.matchAll(PROSE_POINTER)) {
            const words = significantWords(m[1]!);
            if (!words.length) {
                continue; // only form and position words: nothing checkable
            }
            const direction = m[2]!.toLowerCase();
            this.checked++;
            // Below is any later line, above any earlier one; the pointer's own line is neither.
            const mentioned = (word: string): boolean => {
                const range = stems().get(wordStem(word));
                return range !== undefined && (direction === 'below' ? range[1] > lineno - 1 : range[0] < lineno - 1);
            };
            if (words.some(mentioned)) {
                continue;
            }
            this.add('prose-pointer', 'error', rel, lineno, m[0],
                `nothing ${direction} this line mentions ${words.map(w => `"${w}"`).join(' or ')}`
                + ' — the pointer references content this document does not contain.',
                'add the referenced content, point at where it actually lives, or drop the pointer.',
                WHY_DEAD_POINTER);
        }
    }

    private checkGeneralizations(line: string, rel: string, lineno: number, docDir: string): void {
        for (const sentence of line.split(SENTENCE_SPLIT)) {
            const m = GENERALIZATION.exec(sentence);
            if (!m) {
                continue;
            }
            const rest = sentence.slice(m.index + m[0].length);
            if (MODAL.test(m[0]) || MODAL_TAIL.test(rest)) {
                continue;
            }
            // The quantifier scopes over what follows it, up to the end of its
            // clause. A directory named before it is the subject being described
            // ("`changes/` — one fragment per user-facing change"), so only the
            // citations in that clause count.
            const end = CLAUSE_END.exec(rest);
            const dirs = this.citedDirs(m[0] + (end ? rest.slice(0, end.index) : rest), docDir);
            if (!dirs.length) {
                continue;
            }
            this.checked++;
            // The sentence is reported on every run for as long as it stands,
            // so the fix names only what ends the finding: keeping a claim
            // that was verified once is not among it.
            this.add('universal-claim', 'warning', rel, lineno, strip(m[0]).replaceAll('`', ''),
                `this generalizes over the contents of \`${dirs[0]}\` — a claim nothing here can decide, and the `
                + 'one self-review reliably waves through because it just wrote it.',
                `enumerate \`${dirs[0]}\` this session, then reword. If every entry has to satisfy the sentence, `
                + 'state it as a rule ("every … must …") and name the check that enforces it, where there is one; '
                + 'if it is what you observed, drop the quantifier and name what you verified. A sentence that holds '
                + 'today is reported all the same: nothing checks it again when an entry is added.',
                WHY_UNVERIFIED_CLAIM);
        }
    }

    /** Code spans in the sentence that name a directory: by a trailing slash, or by resolving to one. */
    private citedDirs(sentence: string, docDir: string): string[] {
        const found: string[] = [];
        for (const m of sentence.matchAll(INLINE_CODE)) {
            const token = strip(m[1]!);
            if (!token || token.includes(' ') || hasAny(token, SKIP_CHARS) || token.startsWith('/')
                || token.startsWith('~') || token.startsWith('http')) {
                continue;
            }
            if (token.endsWith('/') || isDir(join(docDir, token)) || isDir(join(this.root, token))) {
                found.push(token);
            }
        }
        return found;
    }

    private checkPath(token: string, rel: string, lineno: number, docDir: string, commandPosition = false): void {
        const crossRepo = splitCrossRepo(token);
        if (crossRepo) {
            this.checkCrossRepo(crossRepo, token, rel, lineno);
            return;
        }
        const segment = firstSegment(token);
        if (token.includes('/') && BUILD_DIRS.has(segment)) {
            this.noteSkip(rel, lineno, token,
                'under a build/output directory, which may legitimately not exist — not judged');
            return;
        }
        // A path with a slash is judged only when its first segment is a real
        // directory, or `application/json` and its kind would fail. A .md
        // reference is exempt: it is unambiguously a link between docs.
        if (token.includes('/') && !token.endsWith('.md') && !firstSegmentAnchored(token, this.root, docDir)) {
            this.noteSkip(rel, lineno, token,
                `first segment "${segment}" is not a directory next to this doc or at the repo root, so this `
                + 'may not be a repo path — not judged; if it is one, cite it relative to this doc or the root');
            return;
        }
        // An extension-less `./name` in prose is judged only when it resolves,
        // carries a known extension, or sits in command position.
        if (!commandPosition && token.startsWith('./') && !token.endsWith('/')) {
            const last = token.split('#')[0]!.split('/').pop()!;
            const ext = last.includes('.') ? afterLastDot(last) : '';
            if (!KNOWN_FILES.has(last) && !KNOWN_EXTS.has(ext.toLowerCase())
                && !pathExists(token, this.root, docDir)) {
                this.noteSkip(rel, lineno, token,
                    'extension-less ./ token that resolves neither from this doc nor the repo root — reads as an '
                    + 'illustrative import specifier, not a repo path — not judged; if it names a real file, cite '
                    + 'it with its extension or root-relative');
                return;
            }
        }
        this.checked++;
        if (!pathExists(token, this.root, docDir)) {
            this.add('path', 'error', rel, lineno, token, 'this path does not exist in the repo.',
                'correct the path, restore the file, or remove the stale reference.');
        }
    }

    /**
     * Judge a `repo:path` reference against a sibling checkout ../repo. With no
     * sibling there is nothing to judge against, so the token is skipped and
     * listed under --verbose.
     */
    private checkCrossRepo(crossRepo: [string, string], token: string, rel: string, lineno: number): void {
        const [repo, target] = crossRepo;
        const sibling = join(path.dirname(this.root), repo);
        if (!isDir(sibling)) {
            this.noteSkip(rel, lineno, token,
                `cross-repo reference — no sibling checkout "../${repo}" to judge it against`);
            return;
        }
        this.checked++;
        const clean = rstripChars(target, '/').split('#')[0]!;
        if (!fs.existsSync(join(sibling, clean))) {
            this.add('cross-repo', 'error', rel, lineno, token, `the sibling checkout of "${repo}" has no "${clean}".`,
                'correct the path, or update the sibling checkout if it is stale — cross-repo references are '
                + 'judged whenever the named repo is checked out next to this one.');
        }
    }

    private checkCommandLine(line: string, context: RunnerContext, whichCheck: boolean): void {
        const { rel, lineno, docDir } = context;
        let text = strip(line);
        if (!text || text.startsWith('#')) {
            return;
        }
        text = stripShellComment(text.replace(PROMPT_PREFIX, ''));
        for (const part of text.split(COMMAND_SPLIT)) {
            const tokens = splitWhitespace(part).filter(token => !ENV_ASSIGNMENT.test(token));
            if (!tokens.length) {
                continue;
            }
            const head = tokens[0]!;
            if (hasAny(part, SKIP_CHARS)) {
                continue;
            }
            this.checkRunner(tokens, context);
            if (INTERPRETERS.has(head) && tokens.length > 1) {
                const argument = tokens.slice(1).find(token => !token.startsWith('-'));
                if (argument && looksLikePath(argument)) {
                    this.checkPath(argument, rel, lineno, docDir, true);
                }
            } else if (head.startsWith('./')) {
                this.checkPath(head, rel, lineno, docDir, true);
            } else if (whichCheck && !SHELL_BUILTINS.has(head) && !head.includes('/') && EXECUTABLE_NAME.test(head)) {
                this.checked++;
                if (which(head) === null) {
                    this.add('executable', 'warning', rel, lineno, head, 'this executable is not on PATH here.',
                        'if the tool is a real prerequisite, document how to install it (or add it to the '
                        + 'bootstrap command); if the command is stale, remove it. If only this environment lacks '
                        + `the tool, the doc is right and stays as it is: ${WHERE_A_TOOL_IS_MISSING}`);
                }
            }
        }
    }

    private checkRunner(tokens: readonly string[], context: RunnerContext): void {
        const { rel, lineno, docDir, make, just } = context;
        let npm = context.npm;
        const head = tokens[0]!;
        let rest = tokens.slice(1);

        if (head === 'npm' || head === 'yarn' || head === 'pnpm') {
            let workspace: string | null;
            [rest, workspace] = splitWorkspace(head, rest);
            if (workspace !== null) {
                npm = this.workspaceScripts(workspace, docDir);
                if (npm === null) {
                    if (workspace === '*' || hasAny(workspace, SKIP_CHARS) || workspace.startsWith('!')) {
                        return; // a placeholder or every workspace: nothing to judge
                    }
                    if (head === 'yarn' && !this.workspaceExists(workspace, docDir)) {
                        // Yarn's form is positional: the value is a workspace
                        // name, so one that matches no package is a dead
                        // reference, not a filter that cannot be parsed.
                        this.checked++;
                        this.add('task-runner', 'error', rel, lineno, `yarn workspace ${workspace}`,
                            `no workspace named "${workspace}" exists in this repo`
                            + `${suggest(workspace, this.packageIndex().keys())}.`,
                            'correct the workspace name, or add the package the doc refers to.');
                    } else {
                        this.noteSkip(rel, lineno, `${head} … ${workspace}`,
                            `workspace "${workspace}" could not be resolved to a package.json — the script was `
                            + 'not judged');
                    }
                    return;
                }
            }
            let bare = false;
            let script: string | null = null;
            if (rest[0] === 'run' && rest.length > 1) {
                script = rest[1]!;
            } else if (rest[0] === 'test' || rest[0] === 'start') {
                script = rest[0];
            } else if (head === 'yarn' && workspace !== null && rest.length && !rest[0]!.startsWith('-')
                && !YARN_COMMANDS.has(rest[0]!)) {
                // Yarn allows omitting `run`: `yarn workspace ws build`. The
                // token may name a script or an installed binary.
                script = rest[0]!;
                bare = true;
            }
            if (rest.includes('--if-present')) {
                script = null; // a missing script is explicitly tolerated
            }
            if (script && npm !== null) {
                this.checked++;
                if (Object.hasOwn(npm, script)) {
                    // The script exists.
                } else if (bare) {
                    if (!this.binaryAvailable(script, workspace!, docDir)) {
                        this.add('task-runner', 'warning', rel, lineno, `yarn workspace ${workspace} ${script}`,
                            `workspace "${workspace}"'s package.json has no script "${script}"`
                            + `${suggest(script, Object.keys(npm))}, and no binary of that name is findable `
                            + '(node_modules/.bin, PATH).',
                            'if this names a script, correct it, or use the explicit `run` form, which is judged '
                            + 'strictly. If it names a binary that only this environment lacks, the doc is right '
                            + `and stays as it is: ${WHERE_A_TOOL_IS_MISSING}`);
                    }
                } else {
                    const where = workspace ? `workspace "${workspace}"'s package.json` : 'package.json';
                    this.add('task-runner', 'error', rel, lineno, `${head} ${rest[0] === 'run' ? 'run ' : ''}${script}`,
                        `${where} has no script "${script}"${suggest(script, Object.keys(npm))}.`,
                        'correct the doc to a script that exists, or add the missing script to package.json.');
                }
            } else if (script && npm === null) {
                this.add('task-runner', 'warning', rel, lineno, `${head} … ${script}`,
                    'no package.json found next to this doc or at the repo root.',
                    'remove the command, fix the working-directory context, or add the package.json it refers to.');
            }
        } else if (head === 'make' && rest.length) {
            const target = rest.find(token => !token.startsWith('-') && !token.includes('='));
            if (target) {
                this.checked++;
                if (make === null) {
                    this.add('task-runner', 'warning', rel, lineno, `make ${target}`,
                        'no Makefile found next to this doc or at the repo root.',
                        'remove the command, fix the working-directory context, or add the Makefile.');
                } else if (!make.has(target)) {
                    this.add('task-runner', 'error', rel, lineno, `make ${target}`,
                        `the Makefile has no target "${target}"${suggest(target, make)}.`,
                        'correct the doc to an existing target, or add the target.');
                }
            }
        } else if (head === 'just' && rest.length) {
            const target = rest.find(token => !token.startsWith('-'));
            if (target) {
                this.checked++;
                if (just === null) {
                    this.add('task-runner', 'warning', rel, lineno, `just ${target}`,
                        'no justfile found next to this doc or at the repo root.',
                        'remove the command or add the justfile.');
                } else if (!just.has(target)) {
                    this.add('task-runner', 'error', rel, lineno, `just ${target}`,
                        `the justfile has no recipe "${target}"${suggest(target, just)}.`,
                        'correct the doc to an existing recipe, or add the recipe.');
                }
            }
        }
    }
}
