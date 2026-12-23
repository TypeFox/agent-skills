// Frontmatter: the YAML block between `---` lines at the top of a file.

import { isMap, isScalar, isSeq, LineCounter, type Node, parseDocument } from 'yaml';
import { strip } from './text.ts';

export interface FrontmatterEntry {
    /** A scalar is one value, a list one per item, an empty key none. */
    values: string[];
    /** The line of the key, counted from the top of the file. */
    line: number;
}
export type Frontmatter = Map<string, FrontmatterEntry>;

/**
 * The top-level keys of a file's frontmatter and the line that closes the
 * block, or [null, 0] when the file has no terminated block.
 *
 * Every scalar stays the text it was written as (YAML's failsafe schema), so
 * `0007` and a date are not turned into a number and a timestamp. A value that
 * is no scalar and no list, such as the mapping that an unquoted `Use when: …`
 * parses to, is taken as the text it was written as: a reader that is stricter
 * than the tools which load these files would report what they accept.
 */
export function parseFrontmatter(lines: readonly string[]): [Frontmatter | null, number] {
    if (!lines.length || strip(lines[0]!) !== '---') {
        return [null, 0];
    }
    const close = lines.findIndex((line, index) => index > 0 && strip(line) === '---');
    if (close < 0) {
        return [null, 0]; // unterminated: the file is treated as having no frontmatter
    }
    const source = lines.slice(1, close).join('\n');
    const lineCounter = new LineCounter();
    const document = parseDocument(source, { schema: 'failsafe', lineCounter });
    const text = (node: unknown): string => {
        if (isScalar(node)) {
            return strip(String(node.value ?? ''));
        }
        const range = (node as Node | null)?.range;
        return range ? strip(source.slice(range[0], range[1])) : '';
    };
    const data: Frontmatter = new Map();
    if (isMap(document.contents)) {
        for (const { key, value } of document.contents.items) {
            if (isScalar(key) && key.range) {
                const values = isSeq(value) ? value.items.map(text) : [text(value)];
                data.set(String(key.value), {
                    values: values.filter(item => item),
                    line: lineCounter.linePos(key.range[0]).line + 1
                });
            }
        }
    }
    return [data, close + 1];
}
