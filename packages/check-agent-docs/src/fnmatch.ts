// Python's fnmatch, as --exclude globs are documented with its semantics:
// `*` also crosses `/`, `?` is one character, `[seq]` and `[!seq]` are sets.

const cache = new Map<string, RegExp>();

function escapeLiteral(ch: string): string {
    return /[\\^$.*+?()[\]{}|/-]/.test(ch) ? `\\${ch}` : ch;
}

export function translate(pattern: string): RegExp {
    let source = '';
    let i = 0;
    const n = pattern.length;
    while (i < n) {
        const ch = pattern[i]!;
        i++;
        if (ch === '*') {
            if (!source.endsWith('.*')) {
                source += '.*';
            }
        } else if (ch === '?') {
            source += '.';
        } else if (ch === '[') {
            let j = i;
            if (j < n && pattern[j] === '!') {
                j++;
            }
            if (j < n && pattern[j] === ']') {
                j++;
            }
            while (j < n && pattern[j] !== ']') {
                j++;
            }
            if (j >= n) {
                source += '\\[';
                continue;
            }
            let set = pattern.slice(i, j).replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
            i = j + 1;
            if (set === '') {
                source += '(?!)';
            } else if (set === '!') {
                source += '.';
            } else {
                if (set[0] === '!') {
                    set = `^${set.slice(1)}`;
                } else if (set[0] === '^' || set[0] === '[') {
                    set = `\\${set}`;
                }
                source += `[${set}]`;
            }
        } else {
            source += escapeLiteral(ch);
        }
    }
    return new RegExp(`^(?:${source})$`, 's');
}

export function fnmatch(name: string, pattern: string): boolean {
    let regex = cache.get(pattern);
    if (!regex) {
        regex = translate(pattern);
        cache.set(pattern, regex);
    }
    return regex.test(name);
}
