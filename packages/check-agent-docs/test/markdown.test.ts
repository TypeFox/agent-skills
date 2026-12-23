// The shapes that are read with a loop and not with a pattern. Each loop finds
// what its pattern found, and a line that opens a shape again and again
// without closing it no longer stalls the run.

import assert from 'node:assert/strict';
import { suite, test } from 'node:test';
import { headingText, inlineLinks } from '../src/markdown.ts';
import { rstrip, WS } from '../src/text.ts';
import { commitAll, hasGit, runMain, tmp, write } from './helpers.ts';

/** Texts over an alphabet, the same on every run. */
function texts(alphabet: string, count: number, maxLength: number): string[] {
    let seed = 42;
    const below = (n: number): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return Math.floor(seed / 65536) % n;
    };
    return Array.from({ length: count }, () =>
        Array.from({ length: below(maxLength + 1) }, () => alphabet[below(alphabet.length)]).join(''));
}

suite('inline links', () => {
    const cases = [
        '[a](b)', '[a](b) [c](d)', '[a]( b)', '[a]()', '[](b)', '[a](b', '[a] (b)', '[[a](b)', '[a]([b](c)',
        '[a](b c) [d](e)', '[a\nb](c)', '](a)[', '[a](b)[c](d)', '[a]((b)', '[a](b))', '[a](#x)', '[x][a](b)',
        ...texts('[]() a#\t', 20_000, 14)
    ];

    test('the same links as the pattern, with a target that ends at whitespace', () => {
        for (const [stop, pattern] of [
            [/[)\s]/, /\[[^\]]*\]\(([^)\s]+)\)/g],
            [new RegExp(`[)${WS}]`), new RegExp(`\\[[^\\]]*\\]\\(([^)${WS}]+)\\)`, 'g')]
        ] as const) {
            for (const text of cases) {
                assert.deepEqual(inlineLinks(text, stop).map(link => [link.start, link.end, link.target]),
                    [...text.matchAll(pattern)].map(m => [m.index, m.index + m[0].length, m[1]]), JSON.stringify(text));
            }
        }
    });

    test('the same links as the pattern, with a target that may be empty and hold spaces', () => {
        for (const text of cases) {
            assert.deepEqual(inlineLinks(text, /\)/, true).map(link => [link.start, link.end, link.text]),
                [...text.matchAll(/\[([^\]]*)\]\([^)]*\)/g)].map(m => [m.index, m.index + m[0].length, m[1]]),
                JSON.stringify(text));
        }
    });
});

suite('heading text', () => {
    const cases = [
        'Title', 'Title ##', 'Title#', 'a # b', '##', '#', ' ', 'a# #', 'a  ', 'a ## ', '# #', 'a\t#\t',
        ...texts('a# \t ﻿\u0085', 20_000, 10).filter(text => text)
    ];

    test('the same text as the pattern, for each of the two kinds of whitespace', () => {
        for (const [trimEnd, pattern] of [
            [(text: string) => text.trimEnd(), /^(.+?)\s*#*\s*$/],
            [rstrip, new RegExp(`^(.+?)[${WS}]*#*[${WS}]*$`)]
        ] as const) {
            for (const text of cases) {
                assert.equal(headingText(text, trimEnd), pattern.exec(text)![1], JSON.stringify(text));
            }
        }
    });
});

suite('trailing whitespace', () => {
    test('the same cut as the pattern', () => {
        const pattern = new RegExp(`[${WS}]+$`);
        for (const text of ['', ' ', 'a', 'a ', ' a \t', 'a ', 'a﻿', 'a \n', 'a\u0085　',
            ...texts('a \t\n ﻿\u0085\u001f', 20_000, 8)]) {
            assert.equal(rstrip(text), text.replace(pattern, ''), JSON.stringify(text));
        }
    });
});

suite('a line that opens a shape again and again', () => {
    // Each of these lines kept its pattern busy for more than ten seconds.
    const lines: Record<string, string> = {
        'a heading with a long run of spaces before more text': `# a${' '.repeat(8_000)}x`,
        'a long run of spaces before more text': `a${' '.repeat(128_000)}x`,
        'a run of opening brackets': '['.repeat(128_000),
        'a heading that is a run of opening brackets': `# ${'['.repeat(128_000)}`,
        'links whose targets never close': '[a]('.repeat(32_000),
        'one long name in a code span': `\`${'a'.repeat(128_000)}\``
    };
    for (const [name, line] of Object.entries(lines)) {
        test(name, () => {
            const root = tmp();
            write(root, 'AGENTS.md', `Notes are in \`docs/notes.md\`.\n\n${line}\n`);
            write(root, 'docs/notes.md', `${line}\n`);
            write(root, 'src/a.ts', 'export const a = 1;\n');
            if (hasGit()) {
                // With a change to measure, the docs are also read for the correction prompt.
                commitAll(root);
                write(root, 'src/a.ts', 'export const a = 2;\n');
            }
            const start = performance.now();
            runMain([root]);
            const seconds = (performance.now() - start) / 1000;
            assert.ok(seconds < 5, `the run took ${seconds.toFixed(1)} s`);
        });
    }
});
