// The slice of Python's difflib the checker needs: the closest existing name
// for a suggestion. The algorithm is SequenceMatcher's (longest matching block,
// then recursion to both sides), kept identical so that a suggestion does not
// change with the implementation.

import { compareText } from './text.ts';

/** SequenceMatcher(None, a, b).ratio(): twice the matched characters over the total length. */
export function ratio(a: string, b: string): number {
    const ax = Array.from(a);
    const bx = Array.from(b);
    const total = ax.length + bx.length;
    if (total === 0) {
        return 1;
    }
    const positions = new Map<string, number[]>();
    bx.forEach((ch, j) => {
        const list = positions.get(ch);
        if (list) {
            list.push(j);
        } else {
            positions.set(ch, [j]);
        }
    });
    let matched = 0;
    const queue: Array<[number, number, number, number]> = [[0, ax.length, 0, bx.length]];
    while (queue.length) {
        const [alo, ahi, blo, bhi] = queue.pop()!;
        let besti = alo;
        let bestj = blo;
        let bestsize = 0;
        let lengths = new Map<number, number>();
        for (let i = alo; i < ahi; i++) {
            const next = new Map<number, number>();
            for (const j of positions.get(ax[i]!) ?? []) {
                if (j < blo) {
                    continue;
                }
                if (j >= bhi) {
                    break;
                }
                const k = (lengths.get(j - 1) ?? 0) + 1;
                next.set(j, k);
                if (k > bestsize) {
                    besti = i - k + 1;
                    bestj = j - k + 1;
                    bestsize = k;
                }
            }
            lengths = next;
        }
        if (bestsize > 0) {
            matched += bestsize;
            if (alo < besti && blo < bestj) {
                queue.push([alo, besti, blo, bestj]);
            }
            if (besti + bestsize < ahi && bestj + bestsize < bhi) {
                queue.push([besti + bestsize, ahi, bestj + bestsize, bhi]);
            }
        }
    }
    return (2 * matched) / total;
}

/** difflib.get_close_matches(word, pool, n=1): the best match at or above the cutoff, if any. */
export function closestMatch(word: string, pool: Iterable<string>, cutoff = 0.6): string | undefined {
    let best: string | undefined;
    let bestScore = -1;
    for (const candidate of pool) {
        const score = ratio(candidate, word);
        if (score < cutoff) {
            continue;
        }
        if (score > bestScore || (score === bestScore && compareText(candidate, best!) > 0)) {
            best = candidate;
            bestScore = score;
        }
    }
    return best;
}
