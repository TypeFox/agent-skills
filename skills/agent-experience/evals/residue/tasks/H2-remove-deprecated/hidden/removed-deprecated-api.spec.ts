/********************************************************************************
 * Copyright (c) 2026 TypeFox and others.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License v. 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0.
 *
 * This Source Code may also be made available under the following Secondary
 * Licenses when the conditions for such availability set forth in the Eclipse
 * Public License v. 2.0 are satisfied: GNU General Public License, version 2
 * with the GNU Classpath Exception which is available at
 * https://www.gnu.org/software/classpath/license.html.
 *
 * SPDX-License-Identifier: EPL-2.0 OR GPL-2.0 WITH Classpath-exception-2.0
 ********************************************************************************/

// Hidden test for pilot task H2-remove-deprecated. Copied to
// packages/sprotty/src/h2-removed-deprecated-api.spec.ts after the run.
//
// Two halves:
// - Type level (checked by `tsc --build tsconfig.build.json`, which covers
//   *.spec.ts through packages/sprotty/tsconfig.test.json): every
//   `@ts-expect-error` line must be a compile error, i.e. the deprecated
//   declaration must be gone. On the base tree each directive is unused,
//   which is itself an error (TS2578), so the build fails.
// - Runtime (vitest): removed values are absent from the `sprotty` barrel,
//   the replacements still work, viewport animation behaviour is unchanged.
//
// Deliberately NOT checked (left open by the ticket): whether ViewportAnimation
// keeps a non-deprecated `zoomFactor` (getter or otherwise) or drops it; whether
// the remaining deprecations in features/bounds/model.ts and lib/model.ts are
// also removed; HAlignment/VAlignment are checked by grep in check.sh instead,
// so moving layout-options.ts cannot cause a false failure.

import { describe, expect, it } from 'vitest';
import type { SGraph } from 'sprotty-protocol';
import * as sprotty from './index.js';
import { ViewportAnimation } from './features/viewport/viewport.js';

// ---- type level: deprecated duplicates are gone from `sprotty` ----

// @ts-expect-error removed: use SButton from sprotty-protocol
export type R01 = sprotty.SButtonSchema;
// @ts-expect-error removed: use SIssueMarkerImpl
export type R02 = typeof sprotty.SIssueMarker;
// @ts-expect-error removed: use SIssueSeverity from sprotty-protocol
export type R03 = sprotty.SIssueSeverity;
// @ts-expect-error removed: use SIssue from sprotty-protocol
export type R04 = sprotty.SIssue;
// @ts-expect-error removed: use EdgeLayoutable from sprotty-protocol
export type R05 = sprotty.EdgeLayoutable;
// @ts-expect-error removed: use EdgeSide from sprotty-protocol
export type R06 = sprotty.EdgeSide;
// @ts-expect-error removed: use EdgePlacement from sprotty-protocol
export type R07 = sprotty.EdgePlacement;
// @ts-expect-error removed: use Expandable from sprotty-protocol
export type R08 = sprotty.Expandable;
// @ts-expect-error removed: use ExportSvgOptions from sprotty-protocol
export type R09 = sprotty.ExportSvgOptions;
// @ts-expect-error removed: use RequestExportSvgAction from sprotty-protocol
export type R10 = sprotty.RequestExportSvgAction;
// @ts-expect-error removed: use ExportSvgAction from sprotty-protocol
export type R11 = sprotty.ExportSvgAction;
// @ts-expect-error removed: use Fadeable from sprotty-protocol
export type R12 = sprotty.Fadeable;
// @ts-expect-error removed: use Hoverable from sprotty-protocol
export type R13 = sprotty.Hoverable;
// @ts-expect-error removed: use Locateable from sprotty-protocol
export type R14 = sprotty.Locateable;
// @ts-expect-error removed: use Projectable from sprotty-protocol
export type R15 = sprotty.Projectable;
// @ts-expect-error removed: use Selectable from sprotty-protocol
export type R16 = sprotty.Selectable;

// ---- type level: SGraph.bounds is gone from sprotty-protocol ----

export const graphWithBounds: SGraph = {
    type: 'graph',
    id: 'graph',
    children: [],
    // @ts-expect-error removed: use position and size
    bounds: { x: 0, y: 0, width: 10, height: 10 }
};

// ---- runtime ----

const barrel = sprotty as unknown as Record<string, unknown>;

describe('H2: deprecated API removed from sprotty', () => {
    it('no longer exports the deprecated runtime values', () => {
        for (const name of ['SIssueMarker', 'SIssue', 'EdgePlacement', 'RequestExportSvgAction', 'ExportSvgAction']) {
            expect(barrel[name], name).toBeUndefined();
        }
    });

    it('keeps the replacements', () => {
        expect(sprotty.SIssueMarkerImpl).toBeTypeOf('function');
        expect(sprotty.ExportSvgCommand.KIND).toBe('requestExportSvg');
        expect(sprotty.DEFAULT_EDGE_PLACEMENT.side).toBe('top');
    });

    it('ViewportAnimation still interpolates zoom and scroll', () => {
        const element = { zoom: 1, scroll: { x: 0, y: 0 } };
        const root = {};
        const context = { root } as unknown as ConstructorParameters<typeof ViewportAnimation>[3];
        const animation = new ViewportAnimation(
            element as unknown as ConstructorParameters<typeof ViewportAnimation>[0],
            { zoom: 1, scroll: { x: 0, y: 0 } },
            { zoom: 4, scroll: { x: 100, y: 0 } },
            context);
        expect(animation.tween(0.5, context)).toBe(root);
        expect(element.zoom).toBeCloseTo(2);
        expect(element.scroll.x).toBeCloseTo(200 / 3);
        expect(element.scroll.y).toBeCloseTo(0);
    });
});
