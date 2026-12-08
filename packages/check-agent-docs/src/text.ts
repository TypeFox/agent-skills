// String helpers with the semantics of the Python built-ins the checker was
// first written against. The matcher's verdicts depend on where a line or a
// token ends, so these are kept exact instead of approximated with trim() and
// \s, which differ on a byte-order mark and on the C1 separators.

/** Whitespace as Python's str.isspace() and its regex \s see it, for use in a character class. */
export const WS = '\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
/** A word character as Python's regex \w sees it (letters, numbers, underscore), for use in a character class. */
export const W = '\\p{L}\\p{N}_';
/** Word boundaries with Unicode awareness; JavaScript's \b knows ASCII only. */
export const B_START = `(?<![${W}])`;
export const B_END = `(?![${W}])`;

const LINE_BREAK = new RegExp('\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]');
const LEADING_WS = new RegExp(`^[${WS}]+`);
const WS_CHAR = new RegExp(`[${WS}]`);
const WS_RUN = new RegExp(`[${WS}]+`);

/** str.splitlines(): no trailing empty line, every Unicode line boundary counts. */
export function splitLines(text: string): string[] {
    const parts = text.split(LINE_BREAK);
    if (parts[parts.length - 1] === '') {
        parts.pop();
    }
    return parts;
}

export function lstrip(text: string): string {
    return text.replace(LEADING_WS, '');
}

/**
 * A loop and not the pattern `[ws]+$`: where a long run of whitespace lies
 * inside a line, the pattern starts over at each character of the run.
 */
export function rstrip(text: string): string {
    let end = text.length;
    while (end > 0 && WS_CHAR.test(text[end - 1]!)) {
        end--;
    }
    return text.slice(0, end);
}

export function strip(text: string): string {
    return lstrip(rstrip(text));
}

/** str.split() without arguments: fields between whitespace runs, none of them empty. */
export function splitWhitespace(text: string): string[] {
    const trimmed = strip(text);
    return trimmed ? trimmed.split(WS_RUN) : [];
}

/** str.strip(chars): remove any of the given characters from both ends. */
export function stripChars(text: string, chars: string): string {
    return lstripChars(rstripChars(text, chars), chars);
}

export function lstripChars(text: string, chars: string): string {
    let start = 0;
    while (start < text.length && chars.includes(text[start]!)) {
        start++;
    }
    return text.slice(start);
}

export function rstripChars(text: string, chars: string): string {
    let end = text.length;
    while (end > 0 && chars.includes(text[end - 1]!)) {
        end--;
    }
    return text.slice(0, end);
}

/** The part after the last dot, or the whole text when it has none. */
export function afterLastDot(text: string): string {
    const dot = text.lastIndexOf('.');
    return dot < 0 ? text : text.slice(dot + 1);
}

export function hasAny(text: string, chars: ReadonlySet<string>): boolean {
    for (const ch of text) {
        if (chars.has(ch)) {
            return true;
        }
    }
    return false;
}

/** Order by code point, as Python compares strings. */
export function compareText(a: string, b: string): number {
    const ax = Array.from(a);
    const bx = Array.from(b);
    const n = Math.min(ax.length, bx.length);
    for (let i = 0; i < n; i++) {
        const d = ax[i]!.codePointAt(0)! - bx[i]!.codePointAt(0)!;
        if (d !== 0) {
            return d;
        }
    }
    return ax.length - bx.length;
}
