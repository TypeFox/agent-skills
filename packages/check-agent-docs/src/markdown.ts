// Two shapes of Markdown that are read with a loop and not with a pattern.
// A doc is input from the repository. The patterns these loops replace take
// quadratic time or more on a line that opens the shape again and again
// without closing it, such as a run of `[`, and one such line would stall
// the check.

import { rstripChars } from './text.ts';

export interface InlineLink {
    /** The index of the link's `[`. */
    start: number;
    /** The index after the link's `)`. */
    end: number;
    text: string;
    target: string;
}

/**
 * The inline links of a text, `[text](target)`, in order. The text of a link
 * holds no `]`. Its target runs up to the first character that `stop`
 * matches, and that character has to be the closing `)`: `stop` is a class
 * of single characters with `)` among them. An empty target is a link only
 * when `emptyTarget` says so.
 *
 * These are the matches of the pattern `\[[^\]]*\]\(([^…]+)\)`, where `…`
 * stands for the class, with `*` in place of the `+` for an empty target.
 */
export function inlineLinks(text: string, stop: RegExp, emptyTarget = false): InlineLink[] {
    const links: InlineLink[] = [];
    // Where the last target ended that ran into something other than `)`.
    // A target that starts before that point runs into the same character.
    let deadEnd = -1;
    let from = 0;
    for (;;) {
        const open = text.indexOf('[', from);
        const close = open < 0 ? -1 : text.indexOf(']', open + 1);
        if (close < 0) {
            return links; // no `]` is left, and so no link
        }
        // Every `[` before this `]` has its text end here, and fails or matches with this one.
        from = close + 1;
        if (text[close + 1] !== '(' || close + 2 <= deadEnd) {
            continue;
        }
        let end = close + 2;
        while (end < text.length && !stop.test(text[end]!)) {
            end++;
        }
        if (text[end] !== ')') {
            deadEnd = end;
        } else if (end > close + 2 || emptyTarget) {
            links.push({
                start: open, end: end + 1, text: text.slice(open + 1, close), target: text.slice(close + 2, end)
            });
            from = end + 1;
        }
    }
}

/**
 * The text of an ATX heading, given what follows its opening `#`s and the
 * whitespace after them: without the closing `#`s and the whitespace around
 * them, and never less than one character. `trimEnd` removes whitespace as
 * the caller's pattern defines it.
 *
 * This is the group of the pattern `(.+?)\s*#*\s*$`.
 */
export function headingText(rest: string, trimEnd: (text: string) => string): string {
    return trimEnd(rstripChars(trimEnd(rest), '#')) || rest.slice(0, 1);
}
