// The repository-level pass: what holds for the agent docs as a set. The
// per-file pass asks whether a doc cites things that exist; this one asks
// whether the docs stay within their budgets, can be found, say each thing
// once and are written in the present tense.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { ANY_CODE_SPAN, type Finding, SKIP_CHARS } from './checker.ts';
import { trackedFiles } from './change.ts';
import { parseFrontmatter } from './frontmatter.ts';
import type { Inventory, Layout, Skill, Tree } from './inventory.ts';
import { headingText, inlineLinks } from './markdown.ts';
import type { Level, RuleId } from './rules.ts';
import { compareText, hasAny, rstripChars, splitLines, strip } from './text.ts';

export interface Budgets {
    /** Bytes allowed for the always-loaded set, or null when no budget is set. */
    alwaysLoaded: number | null;
    /** Bytes allowed for all agent docs, or null when no budget is set. */
    all: number | null;
}

const WHY_BUDGET = 'the budget is the size the user agreed to for what a session reads. Every byte past it '
    + 'competes with the task for the same attention, and text that enters unnoticed is not taken out again.';
const WHY_UNREACHABLE = 'an agent finds a document by following pointers from the instruction file. A document '
    + 'that nothing points to is not read, so the next session rewrites or contradicts what it says.';
const WHY_TRACKED_PLAN = 'a plan is the state of one task. Once merged it reads like a document that is still '
    + 'true, and every later session inherits steps and decisions that were closed long ago.';
const WHY_DUPLICATE = 'two copies of one text are edited apart. The next change corrects one of them, and an agent '
    + 'that loads the other follows the old rule.';
const WHY_SKILL_FRONTMATTER = 'agent tools list a skill by its frontmatter. A skill whose name or description '
    + 'breaks the specification is not loaded or never chosen, and nothing reports it.';
const WHY_SKILL_REFERENCE = 'a skill sends the agent to its own files by path. A dead path stops the procedure at '
    + 'that step, in every session that uses the skill.';
const WHY_DATED = 'an agent reads every line of a doc as true now. A dated or appended section leaves the older '
    + 'statement beside the newer one, and the session cannot tell which of them holds.';

const FENCE = /^\s*(```+|~~~+)/;
/** The group is the rest of the line, and `headingText` takes the closing `#`s off it. */
const HEADING = /^ {0,3}#{1,6}\s+(.+)$/;
const CODE_SPAN = /`([^`\n]+)`/g;
/** What ends the target of a link, for `inlineLinks`: the closing `)`, or whitespace, which makes it no link. */
const LINK_TARGET_END = /[)\s]/;
const SKILL_FOLDERS = new Set(['references', 'scripts', 'assets']);
const POINTER = /[A-Za-z0-9_@.+~-]+(?:\/[A-Za-z0-9_@.+~-]+)*\/?/g;
/** A token of dots and slashes alone, such as `./` and `../`. */
const NAMELESS = /^[./]+$/;
const URI_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|'
    + 'sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATED = new RegExp(
    '\\b(?:19|20)\\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b'
    + '|\\b\\d{1,2}[./]\\d{1,2}[./](?:19|20)\\d{2}\\b'
    + `|\\b${MONTH}\\.?,?\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?(?:19|20)\\d{2}\\b`, 'i');
const CHANGE_RECORD = /\b(?:amendments?|addend(?:um|a)|change\s?log|(?:revision|change|version) history)\b/i;
const ADR_FOLDERS = new Set(['adr', 'adrs', 'decisions']);

/** Null for anything that cannot be read as a file or folder, a path that runs through a file included. */
function statOrNull(target: string): fs.Stats | null {
    try {
        return fs.statSync(target);
    } catch {
        return null;
    }
}

function native(rel: string): string {
    return rel.split('/').join(path.sep);
}

function formatNumber(n: number): string {
    return n.toLocaleString('en-US');
}

/** The lines that carry a text's content: no blank lines, no short ones, whitespace collapsed. */
function substantialLines(lines: readonly string[]): Set<string> {
    return new Set(lines.map(line => strip(line).replace(/\s+/g, ' ')).filter(line => line.length >= 20));
}

/** True when the smaller text is, for the most part, contained in the larger one. */
function sameBody(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
    const [small, large] = a.size <= b.size ? [a, b] : [b, a];
    if (small.size < 5) {
        return false;
    }
    let shared = 0;
    for (const line of small) {
        if (large.has(line)) {
            shared++;
        }
    }
    return shared / small.size >= 0.8;
}

function body(lines: readonly string[]): string[] {
    return lines.slice(parseFrontmatter(lines)[1]);
}

export class RepoChecker {
    readonly findings: Finding[] = [];
    private readonly root: string;
    private readonly layout: Layout;
    private readonly tree: Tree;
    private readonly inventory: Inventory;
    private readonly cache = new Map<string, string[]>();

    constructor(root: string, layout: Layout, tree: Tree, inventory: Inventory) {
        this.root = root;
        this.layout = layout;
        this.tree = tree;
        this.inventory = inventory;
    }

    private add(rule: RuleId, level: Level, rel: string, line: number, cited: string, problem: string, fix: string,
        why: string): void {
        this.findings.push({ rule, level, path: native(rel), line, cited, problem, fix, why });
    }

    private lines(rel: string): string[] {
        let lines = this.cache.get(rel);
        if (lines === undefined) {
            lines = splitLines(this.tree.read(rel) ?? '');
            this.cache.set(rel, lines);
        }
        return lines;
    }

    /** Every check but the budgets, which need the base inventory. */
    checkAll(): void {
        this.checkReachability();
        this.checkTrackedPlan();
        this.checkDuplicateInstructions();
        this.checkSkills();
        this.checkDatedSections();
    }

    // --- Budgets ---

    checkBudgets(budgets: Budgets, base: Inventory | null): void {
        const sets = [
            ['--budget-always-loaded', 'the always-loaded set', budgets.alwaysLoaded,
                this.inventory.alwaysLoaded, base?.alwaysLoaded] as const,
            ['--budget-all', 'the agent docs together', budgets.all, this.inventory.all, base?.all] as const
        ];
        for (const [argument, what, budget, bytes, before] of sets) {
            if (budget === null || bytes <= budget) {
                continue;
            }
            const growth = before !== undefined && bytes > before
                ? ` This change adds ${formatNumber(bytes - before)} of them.` : '';
            this.add('budget', 'error', '.', 0, `${argument} ${budget}`,
                `${what} hold${what.endsWith('set') ? 's' : ''} ${formatNumber(bytes)} bytes, `
                + `${formatNumber(bytes - budget)} more than the budget of ${formatNumber(budget)}.${growth}`,
                'if the task does not need the text this change adds, leave it out. If it does, propose a new '
                + `value for ${argument} to the user and give the reason; with nobody to ask, change the argument `
                + 'in the pull request and state the reason in its description. Cutting or moving existing text '
                + 'to make room is not a fix: what is already there stays unless there is evidence that it is '
                + 'wrong or unused.', WHY_BUDGET);
        }
    }

    // --- Reachability ---

    /**
     * Follows pointers from every instruction file and every project skill. A
     * pointer is a link target or a token that reads as a path and resolves,
     * from the doc or from the root. One that names a folder reaches the
     * files under it.
     */
    private checkReachability(): void {
        const docs = [...this.inventory.files.values()].filter(file => file.kind === 'docs').map(file => file.path);
        if (!docs.length) {
            return;
        }
        const reached = new Set<string>();
        const queue = [...this.inventory.files.values()].filter(file => file.kind !== 'docs').map(file => file.path);
        const visited = new Set(queue);
        const visit = (rel: string): void => {
            if (!visited.has(rel) && rel.endsWith('.md')) {
                visited.add(rel);
                queue.push(rel);
            }
        };
        while (queue.length) {
            const from = queue.shift()!;
            const text = this.lines(from).join('\n');
            const pointers = new Set<string>();
            for (const { target } of inlineLinks(text, LINK_TARGET_END)) {
                pointers.add(target.split('#')[0]!);
            }
            for (const m of text.matchAll(POINTER)) {
                const token = rstripChars(m[0].replace(/^@/, ''), '.');
                if (token.includes('/') || token.endsWith('.md')) {
                    pointers.add(token);
                }
            }
            for (const pointer of pointers) {
                // A pointer names something. `./` and `../` name no file and no folder; joined with
                // the citing doc's folder they would reach every document of it, or of its parent.
                if (!pointer || NAMELESS.test(pointer) || pointer.startsWith('/') || URI_SCHEME.test(pointer)) {
                    continue;
                }
                for (const origin of [path.posix.dirname(from), '.']) {
                    const target = path.posix.normalize(path.posix.join(origin, pointer)).replace(/\/$/, '');
                    if (target === '.' || target.startsWith('..')) {
                        continue;
                    }
                    const stat = statOrNull(path.join(this.root, native(target)));
                    if (stat?.isFile()) {
                        reached.add(target);
                        visit(target);
                    } else if (stat?.isDirectory() && pointer.includes('/')) {
                        for (const doc of docs) {
                            if (doc.startsWith(`${target}/`)) {
                                reached.add(doc);
                                visit(doc);
                            }
                        }
                    }
                }
            }
        }
        // One finding per folder: a single pointer to the folder is the usual fix.
        const folders = new Map<string, string[]>();
        for (const doc of docs.filter(file => !reached.has(file)).sort(compareText)) {
            const folder = path.posix.dirname(doc);
            folders.set(folder, [...(folders.get(folder) ?? []), doc]);
        }
        for (const [folder, missed] of folders) {
            const names = missed.slice(0, 5).map(doc => path.posix.basename(doc)).join(', ');
            const more = missed.length > 5 ? ` and ${missed.length - 5} more` : '';
            this.add('unreachable-doc', 'error', `${folder}/`, 0, missed[0]!,
                missed.length === 1
                    ? 'no instruction file, and no document one of them leads to, points to this document.'
                    : `no instruction file, and no document one of them leads to, points to ${missed.length} `
                        + `documents in this folder: ${names}${more}.`,
                'add a pointer where an agent meets it: one line in the instruction file, or in a document it '
                + 'already reaches, that names the file or its folder and says when to read it. If the document is '
                + 'no longer true, delete it in this change.', WHY_UNREACHABLE);
        }
    }

    // --- Plans ---

    private checkTrackedPlan(): void {
        const dir = this.layout.plansDir;
        const tracked = trackedFiles(this.root, dir)
            .filter(rel => fs.existsSync(path.join(this.root, native(rel)))).sort(compareText);
        if (!tracked.length) {
            return;
        }
        this.add('tracked-plan', 'error', tracked[0]!, 0, `${dir}/`,
            tracked.length === 1 ? 'this plan file is tracked.'
                : `${tracked.length} plan files under ${dir}/ are tracked.`,
            'nothing while the task runs: this result has its own exit status (3) and hides no other. Before the '
            + 'pull request merges, move what is still true to the document that owns it and delete the plan with '
            + `the branch's last commit (git rm). If plans are not meant to be committed here, add ${dir}/ to `
            + '.gitignore.', WHY_TRACKED_PLAN);
    }

    // --- Duplicates ---

    private checkDuplicateInstructions(): void {
        const files = [...this.inventory.files.values()]
            .filter(file => file.kind === 'root' || file.kind === 'rule' || file.kind === 'nested')
            .map(file => file.path).sort(compareText);
        this.checkDuplicates('duplicate-instructions', files, rel => rel,
            other => `this instruction file repeats the body of ${other}.`,
            other => `keep the text in one of the two and make the other a projection of it: an import (@${other}) `
                + 'where the tool supports one, a link to the file, or a one-line pointer. Text that applies to one '
                + 'tool or one folder only stays where it is.');
    }

    private checkDuplicates(rule: RuleId, files: readonly string[], label: (rel: string) => string,
        problem: (other: string) => string, fix: (other: string) => string): void {
        const bodies = files.map(rel => substantialLines(body(this.lines(rel))));
        for (let i = 1; i < files.length; i++) {
            const first = files.slice(0, i).find((_, j) => sameBody(bodies[j]!, bodies[i]!));
            if (first !== undefined) {
                this.add(rule, 'error', files[i]!, 0, label(first), problem(label(first)), fix(label(first)),
                    WHY_DUPLICATE);
            }
        }
    }

    // --- Project skills ---

    private checkSkills(): void {
        const skills = [...this.inventory.skills].sort((a, b) => compareText(a.dir, b.dir));
        for (const skill of skills) {
            this.checkSkillFrontmatter(skill);
            for (const rel of skill.files) {
                this.checkSkillReferences(skill, rel);
            }
        }
        this.checkDuplicates('duplicate-skill', skills.map(skill => `${skill.dir}/SKILL.md`),
            rel => path.posix.dirname(rel),
            other => `this skill repeats the body of ${other}.`,
            other => `keep one folder and make the other a link to it (ln -s), so that a second tool reads the `
                + `same skill as the first. ${other} is the one the check met first.`);
    }

    private checkSkillFrontmatter(skill: Skill): void {
        const file = `${skill.dir}/SKILL.md`;
        const folder = path.posix.basename(skill.dir);
        const fixName = `set name to "${folder}", or rename the folder: the two are one identifier.`;
        if (!skill.hasFrontmatter) {
            this.add('skill-frontmatter', 'error', file, 1, 'SKILL.md', 'this skill has no frontmatter.',
                `open the file with a frontmatter block that holds name: ${folder} and a description that says `
                + 'what the skill does and when to use it.', WHY_SKILL_FRONTMATTER);
            return;
        }
        if (skill.name !== folder) {
            this.add('skill-frontmatter', 'error', file, skill.nameLine, `name: ${skill.name ?? ''}`,
                skill.name === null ? 'the frontmatter has no name.'
                    : `the name differs from the skill's folder "${folder}".`, fixName, WHY_SKILL_FRONTMATTER);
        }
        const length = Array.from(skill.description ?? '').length;
        if (skill.description === null) {
            this.add('skill-frontmatter', 'error', file, skill.descriptionLine, 'description',
                'the frontmatter has no description.',
                'add a description that says what the skill does and when to use it; it is all an agent sees '
                + 'before it decides to load the skill.', WHY_SKILL_FRONTMATTER);
        } else if (length > 1024) {
            this.add('skill-frontmatter', 'error', file, skill.descriptionLine, 'description',
                `the description has ${formatNumber(length)} characters; the specification allows 1,024.`,
                'keep what the skill does and when to use it in the description, and move the rest into the '
                + 'body, which is loaded when the skill is chosen.', WHY_SKILL_FRONTMATTER);
        }
    }

    /**
     * A reference is judged when it clearly points into the skill: a link, or
     * a path in a code span that starts with one of the folders the skill
     * specification names, where the skill has that folder. Other paths are
     * not judged: they describe whatever project the skill is used in.
     */
    private checkSkillReferences(skill: Skill, rel: string): void {
        const skillDir = path.join(this.root, native(skill.dir));
        const docDir = path.join(this.root, native(path.posix.dirname(rel)));
        const exists = (target: string): boolean =>
            [docDir, skillDir, this.root].some(dir => fs.existsSync(path.join(dir, native(target))));
        let inFence = false;
        this.lines(rel).forEach((line, index) => {
            if (FENCE.test(line)) {
                inFence = !inFence;
                return;
            }
            if (inFence) {
                return;
            }
            const cited = new Set<string>();
            for (const link of inlineLinks(line.replace(ANY_CODE_SPAN, ''), LINK_TARGET_END)) {
                const target = link.target.split('#')[0]!;
                if (target && !target.startsWith('/') && !URI_SCHEME.test(target) && !hasAny(target, SKIP_CHARS)) {
                    cited.add(target);
                }
            }
            for (const m of line.matchAll(CODE_SPAN)) {
                const span = strip(m[1]!);
                const first = span.split('/')[0]!;
                if (SKILL_FOLDERS.has(first) && !span.includes(' ') && !hasAny(span, SKIP_CHARS)
                    && !span.includes('…') && !span.includes('...')
                    && statOrNull(path.join(skillDir, first))?.isDirectory()) {
                    cited.add(span.replace(/:\d+(?:-\d+)?$/, ''));
                }
            }
            for (const target of cited) {
                if (!exists(target)) {
                    this.add('skill-reference', 'error', rel, index + 1, target,
                        'this reference does not resolve from the skill\'s folder.',
                        'correct the path, restore the file, or drop the reference.', WHY_SKILL_REFERENCE);
                }
            }
        });
    }

    // --- Present tense ---

    private checkDatedSections(): void {
        for (const file of [...this.inventory.files.values()].sort((a, b) => compareText(a.path, b.path))) {
            if (ADR_FOLDERS.has(path.posix.basename(path.posix.dirname(file.path)))) {
                continue; // an ADR is a dated record by design
            }
            let inFence = false;
            this.lines(file.path).forEach((line, index) => {
                if (FENCE.test(line)) {
                    inFence = !inFence;
                    return;
                }
                const heading = inFence ? null : HEADING.exec(line);
                if (heading === null) {
                    return;
                }
                const title = headingText(heading[1]!, text => text.trimEnd());
                const dated = DATED.test(title);
                if (dated || CHANGE_RECORD.test(title)) {
                    this.add('dated-section', 'warning', file.path, index + 1, title.replaceAll('`', ''),
                        dated ? 'this heading dates its section.' : 'this heading opens a record of changes.',
                        'edit the statement in place, so that the doc says what holds now. What changed and when '
                        + 'is in git. A decision that replaces an earlier one is an ADR.', WHY_DATED);
                }
            });
        }
    }
}

/** The volume table of `--report`: bytes per kind, the two totals, and the change against the base. */
export function renderVolume(now: Inventory, base: Inventory | null, baseLabel: string | null): string[] {
    const before = new Map(base?.rows.map(row => [row.label, row.bytes]));
    const labels = [...now.rows.map(row => row.label)];
    for (const row of base?.rows ?? []) {
        if (!labels.includes(row.label)) {
            labels.push(row.label); // a kind this change emptied
        }
    }
    const change = (bytes: number, earlier: number | undefined): string => {
        if (base === null) {
            return '';
        }
        const delta = bytes - (earlier ?? 0);
        return delta === 0 ? '±0' : `${delta > 0 ? '+' : '−'}${formatNumber(Math.abs(delta))}`;
    };
    const table: string[][] = [['kind', 'files', 'bytes', base === null ? '' : 'change']];
    for (const label of labels) {
        const row = now.rows.find(candidate => candidate.label === label);
        table.push([label, String(row?.count ?? 0), formatNumber(row?.bytes ?? 0),
            change(row?.bytes ?? 0, before.get(label))]);
    }
    table.push(['always loaded', '', formatNumber(now.alwaysLoaded), change(now.alwaysLoaded, base?.alwaysLoaded)]);
    table.push(['all agent docs', String(now.files.size), formatNumber(now.all), change(now.all, base?.all)]);
    const widths = table[0]!.map((_, column) => Math.max(...table.map(row => row[column]!.length)));
    const out = [`Agent docs, in bytes${base === null ? '' : ` (change against ${baseLabel})`}:`];
    for (const row of table) {
        out.push(`  ${row[0]!.padEnd(widths[0]!)}  ${row.slice(1).map((cell, i) => cell.padStart(widths[i + 1]!))
            .join('  ')}`.trimEnd());
    }
    return out;
}

/** The size line of an ordinary run. */
export function renderSizes(now: Inventory, base: Inventory | null, baseLabel: string | null,
    budgets: Budgets): string {
    const part = (bytes: number, before: number | undefined, budget: number | null): string => {
        let text = `${formatNumber(bytes)}${budget === null ? '' : ` of ${formatNumber(budget)}`} bytes`;
        if (before !== undefined) {
            const delta = bytes - before;
            text += ` (${delta === 0 ? '±0' : `${delta > 0 ? '+' : '−'}${formatNumber(Math.abs(delta))}`})`;
        }
        return text;
    };
    return `Agent docs: always loaded ${part(now.alwaysLoaded, base?.alwaysLoaded, budgets.alwaysLoaded)}, `
        + `all ${part(now.all, base?.all, budgets.all)}`
        + `${base === null ? '' : `; change against ${baseLabel}`}.`;
}
