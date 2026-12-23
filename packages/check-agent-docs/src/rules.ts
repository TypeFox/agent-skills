// The rules of the check, by id. A finding names its rule, the tests hold one
// broken repository per rule, and `--report` prints the id with each failure.

export type Level = 'error' | 'warning';

export interface Rule {
    /** The level of the rule's main finding. Some rules also report a weaker case as a warning. */
    level: Level;
    /** What holds in a repository that passes. */
    holds: string;
}

export const RULES = {
    // The per-file pass: what a doc cites exists.
    'task-runner': { level: 'error', holds: 'A task-runner command names a script, target or recipe that exists.' },
    'path': { level: 'error', holds: 'A path in a code span or a script invocation exists.' },
    'cross-repo': { level: 'error', holds: 'A `repo:path` reference resolves in the sibling checkout, if one exists.' },
    'link': { level: 'error', holds: 'A relative Markdown link target exists.' },
    'anchor': { level: 'error', holds: 'An in-page anchor matches a heading or an explicit id.' },
    'prose-pointer': { level: 'error', holds: 'A "see … below" pointer has content in that direction.' },
    'universal-claim': { level: 'warning', holds: 'A universal claim about a directory is enumerated or reworded.' },
    'adr-lifecycle': { level: 'error', holds: 'An ADR\'s status and superseded-by agree, and the target exists.' },
    'adr-reference': { level: 'error', holds: 'An instruction file cites ADRs that exist and are not superseded.' },
    'executable': { level: 'warning', holds: 'The first word of a shell command is on PATH.' },
    // The repository-level pass: the doc set as a whole.
    'budget': { level: 'error', holds: 'The always-loaded set and all agent docs fit the budgets given as arguments.' },
    'unreachable-doc': {
        level: 'error', holds: 'An instruction file leads to every document under the agent-docs path.'
    },
    'tracked-plan': { level: 'error', holds: 'No plan file is tracked.' },
    'duplicate-instructions': { level: 'error', holds: 'No instruction file repeats the body of another.' },
    'skill-frontmatter': {
        level: 'error', holds: 'A project skill is named like its folder and described in at most 1,024 characters.'
    },
    'skill-reference': { level: 'error', holds: 'A reference inside a project skill\'s folder resolves.' },
    'duplicate-skill': { level: 'error', holds: 'No project skill repeats the body of another.' },
    'dated-section': { level: 'warning', holds: 'No agent doc but an ADR has a dated section or a changelog heading.' }
} as const satisfies Record<string, Rule>;

export type RuleId = keyof typeof RULES;
