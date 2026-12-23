// The agent docs of a repository as a set: which files they are, which of them
// every session loads, and how many bytes each kind holds. The same inventory
// is taken of the working tree and of a base revision, so that a change can be
// measured against where it started.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { BUILD_DIRS, DOC_NAMES } from './checker.ts';
import { excluder, git, gitIgnored } from './discovery.ts';
import { parseFrontmatter } from './frontmatter.ts';
import { compareText, rstripChars, splitLines } from './text.ts';

/** Where a repository keeps its agent docs. Paths are relative to the root, with forward slashes. */
export interface Layout {
    /** The agent-docs path: every Markdown file under it is an agent doc. */
    docsDir: string;
    /** The plan store. A plan is task state, so it is no agent doc and must not stay tracked. */
    plansDir: string;
    /** Folders that hold project skills, one folder per skill. */
    skillsDirs: string[];
    /** Globs for files that are left out of everything, such as fixtures. */
    exclude: string[];
}

export const DEFAULT_LAYOUT: Layout = {
    docsDir: 'docs',
    plansDir: '.plan',
    skillsDirs: ['.claude/skills', '.agents/skills'],
    exclude: []
};

/**
 * root: an instruction file at the root, loaded by name in every session.
 * rule: a file under .claude/rules/, always loaded unless its frontmatter scopes it to paths.
 * nested: an instruction file in a subdirectory, loaded when work happens there.
 * docs: a Markdown file under the agent-docs path.
 * skill: SKILL.md of a project skill, a Markdown file beside it, or one under its references/.
 * import: any other file that an always-loaded file pulls in with `@path`.
 */
export type Kind = 'root' | 'rule' | 'nested' | 'docs' | 'skill' | 'import';

/** What a path is by its place in the tree, or null when it is no agent doc. */
export function classify(rel: string, layout: Layout): Kind | null {
    const parts = rel.split('/');
    if (!rel.endsWith('.md') || parts.some(part => BUILD_DIRS.has(part) || part === '.git')) {
        return null;
    }
    const name = parts[parts.length - 1]!;
    if ((parts.length === 1 && DOC_NAMES.has(name)) || rel === '.github/copilot-instructions.md') {
        return 'root';
    }
    if (parts.length === 3 && parts[0] === '.claude' && parts[1] === 'rules') {
        return 'rule';
    }
    for (const dir of layout.skillsDirs) {
        if (rel.startsWith(`${dir}/`)) {
            const inner = rel.slice(dir.length + 1).split('/');
            return inner.length === 2 || (inner.length > 2 && inner[1] === 'references') ? 'skill' : null;
        }
    }
    if (name === 'AGENTS.md' || name === 'CLAUDE.md') {
        return 'nested';
    }
    return rel.startsWith(`${layout.docsDir}/`) ? 'docs' : null;
}

/** A tree of files: the working tree, or a revision in git. */
export interface Tree {
    /** The files that may be agent docs, before they are classified. */
    candidates(): string[];
    /** Size in bytes, or null when the path is no file of this tree. */
    size(rel: string): number | null;
    read(rel: string): string | null;
    /** The file a path stands for. A link and its target share one, and count once. */
    identity(rel: string): string;
}

function toPosix(file: string): string {
    return file.split(path.sep).join('/');
}

function isDir(dir: string): boolean {
    try {
        return fs.statSync(dir).isDirectory();
    } catch {
        return false;
    }
}

/** The names in a directory, in a fixed order. None when it cannot be read. */
function namesIn(dir: string): string[] {
    try {
        return fs.readdirSync(dir).sort(compareText);
    } catch {
        return [];
    }
}

/**
 * The Markdown files of the project skills under root: `<skills dir>/<name>/…`.
 *
 * A link to a folder is followed, because a second tool's skill folder is a
 * link to the first. A link that leads back to a folder above it would be
 * walked without end, and two of them double the walk at every level. So
 * inside one skill a folder is entered once, under the first name that leads
 * to it. The skills are walked apart: a skill that is reached under two names
 * is listed under both, and the inventory counts it once.
 */
function skillFiles(root: string, layout: Layout): string[] {
    const found: string[] = [];
    const walk = (dir: string, entered: Set<string>): void => {
        let real: string;
        try {
            real = fs.realpathSync(dir);
        } catch {
            return;
        }
        if (entered.has(real)) {
            return;
        }
        entered.add(real);
        for (const name of namesIn(dir)) {
            const file = path.join(dir, name);
            if (isDir(file)) {
                if (!BUILD_DIRS.has(name) && name !== '.git') {
                    walk(file, entered);
                }
            } else if (classify(toPosix(path.relative(root, file)), layout) === 'skill') {
                found.push(file);
            }
        }
    };
    for (const skills of layout.skillsDirs) {
        const dir = path.join(root, skills);
        for (const name of namesIn(dir)) {
            if (isDir(path.join(dir, name)) && !BUILD_DIRS.has(name) && name !== '.git') {
                walk(path.join(dir, name), new Set());
            }
        }
    }
    return found;
}

/** The Markdown files of the project skills, without those that --exclude or gitignore leave out. */
export function projectSkillFiles(root: string, layout: Layout): string[] {
    const excluded = excluder(layout.exclude);
    const skills = skillFiles(root, layout).filter(file => !excluded(toPosix(path.relative(root, file))));
    const ignored = gitIgnored(root, skills);
    return skills.filter(file => !ignored.has(file));
}

/**
 * Whether the files hold a project skill: a SKILL.md directly in a skill's
 * folder. Discovery does not list skills, so a repository whose only agent docs
 * are skills would otherwise read as one without agent docs.
 */
export function holdsSkill(root: string, files: readonly string[], layout: Layout): boolean {
    return files.some(file => {
        const rel = toPosix(path.relative(root, file));
        return layout.skillsDirs.some(dir => rel.startsWith(`${dir}/`)
            && rel.slice(dir.length + 1).split('/').length === 2 && rel.endsWith('/SKILL.md'));
    });
}

/** The working tree. `docs` are the files discovery found; the project skills are added here. */
export function workingTree(root: string, docs: readonly string[], layout: Layout): Tree {
    const skills = projectSkillFiles(root, layout);
    const candidates = [...docs, ...skills].map(file => toPosix(path.relative(root, file)));
    const resolve = (rel: string): string => path.join(root, ...rel.split('/'));
    return {
        candidates: () => candidates,
        size(rel) {
            try {
                const stat = fs.statSync(resolve(rel));
                return stat.isFile() ? stat.size : null;
            } catch {
                return null;
            }
        },
        read(rel) {
            try {
                return fs.readFileSync(resolve(rel), 'utf8');
            } catch {
                return null;
            }
        },
        identity(rel) {
            try {
                return fs.realpathSync(resolve(rel));
            } catch {
                return resolve(rel);
            }
        }
    };
}

/** A revision in git, read without a checkout. Null when the revision cannot be listed. */
export function revisionTree(root: string, revision: string, layout: Layout): Tree | null {
    const listing = git(root, ['ls-tree', '-r', '-l', '-z', revision]);
    if (listing === null || listing.status !== 0) {
        return null;
    }
    const sizes = new Map<string, number>();
    for (const entry of listing.stdout.split('\0')) {
        const tab = entry.indexOf('\t');
        if (tab < 0) {
            continue;
        }
        const [mode, type, , size] = entry.slice(0, tab).split(/ +/);
        // A link holds the path of its target, not text: the target is counted where it lies.
        if (type === 'blob' && mode !== '120000') {
            sizes.set(entry.slice(tab + 1), Number(size));
        }
    }
    const excluded = excluder(layout.exclude);
    const candidates = [...sizes.keys()].filter(rel => classify(rel, layout) !== null && !excluded(rel));
    return {
        candidates: () => candidates,
        size: rel => sizes.get(rel) ?? null,
        read(rel) {
            if (!sizes.has(rel)) {
                return null;
            }
            const shown = git(root, ['show', `${revision}:./${rel}`]);
            return shown !== null && shown.status === 0 ? shown.stdout : null;
        },
        identity: rel => rel
    };
}

export interface DocFile {
    /** Relative to the root, with forward slashes. */
    path: string;
    kind: Kind;
    bytes: number;
    /** Loaded at the start of every session, whatever the task. */
    alwaysLoaded: boolean;
}

export interface Skill {
    /** The skill's folder, relative to the root. */
    dir: string;
    /** Frontmatter `name`, or null when it is missing. */
    name: string | null;
    nameLine: number;
    /** Frontmatter `description`, or null when it is missing. */
    description: string | null;
    descriptionLine: number;
    hasFrontmatter: boolean;
    /** The skill's Markdown files, SKILL.md included, relative to the root. */
    files: string[];
}

/** One line of the volume table. */
export interface VolumeRow {
    label: string;
    /** The number of files, or of skills in the line for descriptions. */
    count: number;
    bytes: number;
}

export interface Inventory {
    /** Every agent doc, by path. Files that are one file on disk appear once. */
    files: Map<string, DocFile>;
    skills: Skill[];
    rows: VolumeRow[];
    /** Bytes every session loads: the always-loaded files and the descriptions of the project skills. */
    alwaysLoaded: number;
    /** Bytes of all agent docs. */
    all: number;
}

const ALWAYS_LOADED_FILES = 'instruction files, always loaded';
const ON_DEMAND_FILES = 'instruction files, loaded on demand';
const SKILL_DESCRIPTIONS = 'project skills, descriptions (always loaded)';
const SKILL_BODIES = 'project skills, bodies and references';

const FENCE = /^\s*(```+|~~~+)/;
const CODE_SPAN = /`[^`\n]*`/g;
const IMPORT = /(?:^|[\s(])@((?:\.{1,2}\/)?[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.@-]+)*)/g;

/** The files an always-loaded file pulls in with `@path`, outside code. */
function imports(text: string, from: string, tree: Tree): string[] {
    const found: string[] = [];
    let inFence = false;
    for (const line of splitLines(text)) {
        if (FENCE.test(line)) {
            inFence = !inFence;
            continue;
        }
        if (inFence) {
            continue;
        }
        for (const m of line.replace(CODE_SPAN, '').matchAll(IMPORT)) {
            const cited = rstripChars(m[1]!, '.,');
            const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), cited));
            if (!target.startsWith('../') && tree.size(target) !== null) {
                found.push(target);
            }
        }
    }
    return found;
}

function byteLength(text: string): number {
    return new TextEncoder().encode(text).length;
}

export function takeInventory(tree: Tree, layout: Layout): Inventory {
    const files = new Map<string, DocFile>();
    const identities = new Set<string>();
    const add = (rel: string, kind: Kind, alwaysLoaded: boolean): boolean => {
        const bytes = tree.size(rel);
        const identity = tree.identity(rel);
        if (bytes === null || identities.has(identity)) {
            const known = files.get(rel);
            if (known && alwaysLoaded) {
                known.alwaysLoaded = true;
            }
            return false;
        }
        identities.add(identity);
        files.set(rel, { path: rel, kind, bytes, alwaysLoaded });
        return true;
    };

    const classified = tree.candidates()
        .map(rel => ({ rel, kind: classify(rel, layout) }))
        .filter((entry): entry is { rel: string; kind: Kind } => entry.kind !== null)
        .sort((a, b) => compareText(a.rel, b.rel));

    // The always-loaded set first, so that a file reached twice is counted where it weighs most.
    const pending: Array<{ rel: string; depth: number }> = [];
    for (const { rel, kind } of classified) {
        if (kind === 'root') {
            add(rel, kind, true);
            pending.push({ rel, depth: 0 });
        } else if (kind === 'rule') {
            const [frontmatter] = parseFrontmatter(splitLines(tree.read(rel) ?? ''));
            const scoped = Boolean(frontmatter?.get('paths')?.values.length);
            add(rel, kind, !scoped);
            if (!scoped) {
                pending.push({ rel, depth: 0 });
            }
        }
    }
    while (pending.length) {
        const { rel, depth } = pending.shift()!;
        if (depth >= 5) {
            continue; // the import depth Claude Code follows
        }
        for (const target of imports(tree.read(rel) ?? '', rel, tree)) {
            const known = files.get(target);
            if (known) {
                if (!known.alwaysLoaded) {
                    known.alwaysLoaded = true;
                    pending.push({ rel: target, depth: depth + 1 });
                }
            } else if (add(target, classify(target, layout) ?? 'import', true)) {
                pending.push({ rel: target, depth: depth + 1 });
            }
        }
    }

    const skillDirs = new Map<string, string[]>();
    for (const { rel, kind } of classified) {
        if (kind === 'skill') {
            const base = layout.skillsDirs.find(dir => rel.startsWith(`${dir}/`))!;
            const dir = `${base}/${rel.slice(base.length + 1).split('/')[0]!}`;
            skillDirs.set(dir, [...(skillDirs.get(dir) ?? []), rel]);
        } else if (kind === 'nested' || kind === 'docs') {
            add(rel, kind, false);
        }
    }
    const skills: Skill[] = [];
    for (const [dir, members] of skillDirs) {
        const main = `${dir}/SKILL.md`;
        if (!members.includes(main) || !add(main, 'skill', false)) {
            continue; // no skill without SKILL.md; a linked folder is the skill it links to
        }
        for (const rel of members) {
            add(rel, 'skill', false);
        }
        const [frontmatter] = parseFrontmatter(splitLines(tree.read(main) ?? ''));
        const name = frontmatter?.get('name');
        const description = frontmatter?.get('description');
        skills.push({
            dir,
            name: name?.values[0] ?? null,
            nameLine: name?.line ?? 1,
            description: description?.values[0] ?? null,
            descriptionLine: description?.line ?? 1,
            hasFrontmatter: frontmatter !== null,
            files: members
        });
    }

    return { files, skills, ...volume(files, skills, layout) };
}

function volume(files: Map<string, DocFile>, skills: readonly Skill[], layout: Layout):
    Pick<Inventory, 'rows' | 'alwaysLoaded' | 'all'> {
    const rows = new Map<string, VolumeRow>();
    const count = (label: string, bytes: number, n = 1): void => {
        const row = rows.get(label) ?? { label, count: 0, bytes: 0 };
        row.count += n;
        row.bytes += bytes;
        rows.set(label, row);
    };
    let alwaysLoaded = 0;
    let all = 0;
    const docsPrefix = `${layout.docsDir}/`;
    for (const file of [...files.values()].sort((a, b) => compareText(a.path, b.path))) {
        all += file.bytes;
        if (file.alwaysLoaded) {
            alwaysLoaded += file.bytes;
        }
        if (file.kind === 'skill') {
            count(SKILL_BODIES, file.bytes);
        } else if (file.alwaysLoaded) {
            count(ALWAYS_LOADED_FILES, file.bytes);
        } else if (file.kind === 'docs') {
            const inner = file.path.slice(docsPrefix.length).split('/');
            count(inner.length > 1 ? `${docsPrefix}${inner[0]!}/` : `${docsPrefix} (top level)`, file.bytes);
        } else {
            count(ON_DEMAND_FILES, file.bytes);
        }
    }
    if (skills.length) {
        const descriptions = skills.reduce((sum, skill) => sum + byteLength(skill.description ?? ''), 0);
        count(SKILL_DESCRIPTIONS, descriptions, skills.length);
        alwaysLoaded += descriptions;
    }
    const order = [ALWAYS_LOADED_FILES, ON_DEMAND_FILES];
    const rank = (label: string): number => {
        const fixed = order.indexOf(label);
        return fixed >= 0 ? fixed : label === SKILL_DESCRIPTIONS ? 101 : label === SKILL_BODIES ? 102 : 50;
    };
    return {
        rows: [...rows.values()].sort((a, b) => rank(a.label) - rank(b.label) || compareText(a.label, b.label)),
        alwaysLoaded,
        all
    };
}
