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

// Hidden acceptance spec for pilot task H1-inversify8. Copied to packages/sprotty/src/ after the run.
// Name-independent: it uses only symbols that exist at the base and in the real commit, and only the
// inversify API that is the same in 6 and 8 (new Container(), load, bind, get, getAll, isBound).
// It passes at the base (inversify 6 inherits injection metadata) and at the real commit; it fails on
// a v8 migration that leaves framework subclasses without inherited injections.

import { Container, injectable } from 'inversify';
import { CenterAction, FitToScreenAction, GetSelectionAction, GetViewportAction } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import { TYPES } from './base/types.js';
import { loadDefaultModules } from './lib/modules.js';
import { LocalModelSource } from './model-source/local-model-source.js';
import { WebSocketDiagramServerProxy } from './model-source/websocket.js';
import { PopupMouseTool } from './base/views/mouse-tool.js';
import { ModelViewer, PopupModelViewer } from './base/views/viewer.js';
import { CommandPalette } from './features/command-palette/command-palette.js';
import { EditLabelUI } from './features/edit/edit-label-ui.js';
import { HoverMouseListener, PopupHoverMouseListener } from './features/hover/hover.js';
import { EdgeRouterRegistry } from './features/routing/routing.js';
import { PolylineEdgeRouter } from './features/routing/polyline-edge-router.js';
import { ManhattanEdgeRouter } from './features/routing/manhattan-edge-router.js';
import { BezierEdgeRouter } from './features/routing/bezier-edge-router.js';
import {
    JumpingPolylineEdgeView, PolylineEdgeViewWithGapsOnIntersections, SBezierControlHandleView, SBezierCreateHandleView
} from './graph/views.js';
import { configureView } from './base/views/view.js';

function createContainer(): Container {
    const container = new Container();
    loadDefaultModules(container);
    container.bind(TYPES.ModelSource).to(LocalModelSource).inSingletonScope();
    return container;
}

function resolve<T>(container: Container, constr: new (...args: any[]) => T): T {
    if (!container.isBound(constr)) {
        container.bind(constr).toSelf();
    }
    return container.get<T>(constr);
}

function createCommand(container: Container, action: { kind: string }): any {
    const registration = container.getAll<{ kind: string, factory: (a: any) => any }>(TYPES.CommandRegistration)
        .find(r => r.kind === action.kind);
    expect(registration, `no command registered for ${action.kind}`).toBeDefined();
    return registration!.factory(action);
}

describe('DI after the inversify upgrade (hidden acceptance)', () => {

    it('resolves a complete default container', () => {
        const container = createContainer();
        expect(container.get(TYPES.IActionDispatcher)).toBeDefined();
        expect(container.get(TYPES.ICommandStack)).toBeDefined();
        expect(container.get(TYPES.ModelViewer)).toBeDefined();
        expect(container.get(TYPES.PopupModelViewer)).toBeDefined();
        expect(container.get(TYPES.HiddenModelViewer)).toBeDefined();
    });

    it('gives the main and popup viewer caches their own delegates', () => {
        const container = createContainer();
        const main = container.get<any>(TYPES.ModelViewer);
        const popup = container.get<any>(TYPES.PopupModelViewer);
        expect(main).not.toBe(popup);
        expect(main.delegate).toBeInstanceOf(ModelViewer);
        expect(popup.delegate).toBeInstanceOf(PopupModelViewer);
    });

    it('injects inherited members into framework subclasses', () => {
        const container = createContainer();
        const cases: [string, any, string[]][] = [
            ['LocalModelSource', container.get(TYPES.ModelSource), ['actionDispatcher', 'viewerOptions']],
            ['WebSocketDiagramServerProxy', resolve(container, WebSocketDiagramServerProxy), ['actionDispatcher', 'viewerOptions', 'logger']],
            ['PopupMouseTool', resolve(container, PopupMouseTool), ['actionDispatcher', 'domHelper']],
            ['CommandPalette', resolve(container, CommandPalette), ['options', 'logger']],
            ['EditLabelUI', resolve(container, EditLabelUI), ['options', 'logger']],
            ['HoverMouseListener', resolve(container, HoverMouseListener), ['options', 'state']],
            ['PopupHoverMouseListener', resolve(container, PopupHoverMouseListener), ['options', 'state']],
            ['JumpingPolylineEdgeView', resolve(container, JumpingPolylineEdgeView), ['edgeRouterRegistry']],
            ['PolylineEdgeViewWithGapsOnIntersections', resolve(container, PolylineEdgeViewWithGapsOnIntersections), ['edgeRouterRegistry']],
            ['SBezierCreateHandleView', resolve(container, SBezierCreateHandleView), ['edgeRouterRegistry']],
            ['SBezierControlHandleView', resolve(container, SBezierControlHandleView), ['edgeRouterRegistry']],
        ];
        const registry = container.get(EdgeRouterRegistry);
        for (const kind of [PolylineEdgeRouter.KIND, ManhattanEdgeRouter.KIND, BezierEdgeRouter.KIND]) {
            cases.push([`edge router '${kind}'`, registry.get(kind), ['anchorRegistry']]);
        }
        const missing: string[] = [];
        for (const [name, instance, members] of cases) {
            for (const member of members) {
                if (instance?.[member] === undefined) {
                    missing.push(`${name}.${member}`);
                }
            }
        }
        expect(missing, 'inherited injected members resolved to undefined').toEqual([]);
    });

    it('creates commands with their action and inherited members', () => {
        const container = createContainer();
        const center = CenterAction.create(['a']);
        const fit = FitToScreenAction.create(['b']);
        const centerCommand = createCommand(container, center);
        const fitCommand = createCommand(container, fit);
        expect(centerCommand.action).toBe(center);
        expect(fitCommand.action).toBe(fit);
        expect(centerCommand.viewerOptions).toBeDefined();
        expect(fitCommand.viewerOptions).toBeDefined();
        expect(createCommand(container, GetSelectionAction.create()).actionDispatcher).toBeDefined();
        expect(createCommand(container, GetViewportAction.create()).actionDispatcher).toBeDefined();
    });

    it('still accepts decorated views and rejects undecorated ones with constructor parameters', () => {
        @injectable()
        class DecoratedView { render() { return undefined; } }
        class UndecoratedView {
            constructor(readonly dependency: string) { }
            render() { return undefined; }
        }
        const ok = new Container();
        expect(() => configureView(ok, 'decorated', DecoratedView as any)).not.toThrow();
        const bad = new Container();
        expect(() => {
            configureView(bad, 'undecorated', UndecoratedView as any);
            bad.get(UndecoratedView);
        }).toThrow(/injectable/i);
    });
});
