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

/**
 * @vitest-environment happy-dom
 */

import { Container } from 'inversify';
import { Action, Bounds, SetModelAction, SGraph, SNode } from 'sprotty-protocol';
import { beforeEach, describe, expect, it } from 'vitest';
// Everything through the package's public entry point: the test does not depend on file layout.
import * as sprotty from '../index.js';

const api = sprotty as unknown as Record<string, any>;

describe('highlight feature module (residue hidden test F1)', () => {

    beforeEach(() => {
        document.body.innerHTML = '<div id="sprotty"></div>';
    });

    function setup() {
        expect(api.highlightModule, 'highlightModule is exported from sprotty').toBeDefined();
        expect(typeof api.highlightFeature, 'highlightFeature is exported from sprotty').toBe('symbol');
        const rendered: { model?: sprotty.SModelRootImpl } = {};
        const viewerProvider: sprotty.IViewerProvider = {
            modelViewer: { update(model: Readonly<sprotty.SModelRootImpl>) { rendered.model = model as sprotty.SModelRootImpl; } },
            hiddenModelViewer: { update() { /* not rendered */ } },
            popupModelViewer: { update() { /* not rendered */ } }
        };
        const container = new Container();
        sprotty.loadDefaultModules(container);
        container.load(api.highlightModule);
        container.rebind(sprotty.TYPES.IViewerProvider).toConstantValue(viewerProvider);
        sprotty.configureModelElement(container, 'graph', sprotty.SGraphImpl, sprotty.SGraphView);
        sprotty.configureModelElement(container, 'node:hl', sprotty.RectangularNode, sprotty.RectangularNodeView, { enable: [api.highlightFeature] });
        // The ticket leaves open whether nodes have the feature by default; n3 lacks it explicitly.
        sprotty.configureModelElement(container, 'node:plain', sprotty.RectangularNode, sprotty.RectangularNodeView, { disable: [api.highlightFeature] });
        const dispatcher = container.get<sprotty.IActionDispatcher>(sprotty.TYPES.IActionDispatcher);
        const viewer = container.get(sprotty.ModelViewer);
        return { dispatcher, rendered, viewer };
    }

    const schema: SGraph = {
        type: 'graph', id: 'graph',
        children: [
            <SNode>{ type: 'node:hl', id: 'n1', position: { x: 0, y: 0 }, size: { width: 10, height: 10 } },
            <SNode>{ type: 'node:hl', id: 'n2', position: { x: 100, y: 0 }, size: { width: 10, height: 10 } },
            <SNode>{ type: 'node:plain', id: 'n3', position: { x: 200, y: 0 }, size: { width: 10, height: 10 } }
        ]
    };

    async function start() {
        const s = setup();
        await s.dispatcher.dispatch(sprotty.InitializeCanvasBoundsAction.create(Bounds.EMPTY));
        await s.dispatcher.dispatch(SetModelAction.create(JSON.parse(JSON.stringify(schema))));
        await s.dispatcher.dispatch(sprotty.InitializeCanvasBoundsAction.create({ x: 0, y: 0, width: 800, height: 600 }));
        return s;
    }

    /** Renders the current model with the real viewer and returns the ids whose element carries the class. */
    function highlightedIds(s: { rendered: { model?: sprotty.SModelRootImpl }, viewer: sprotty.ModelViewer }): string[] {
        s.viewer.update(s.rendered.model!);
        return ['n1', 'n2', 'n3'].filter(id => document.getElementById('sprotty_' + id)?.classList.contains('highlighted'));
    }

    it('is opt-in: not part of loadDefaultModules', () => {
        const container = new Container();
        sprotty.loadDefaultModules(container);
        expect(() => container.load(api.highlightModule)).not.toThrow();
    });

    it('creates the action with HighlightElementsAction.create', () => {
        expect(api.HighlightElementsAction?.KIND).toBe('highlightElements');
        expect(api.HighlightElementsAction.create(['a', 'b'])).toEqual({ kind: 'highlightElements', elementIds: ['a', 'b'] });
    });

    it('highlights exactly the named elements that have the feature, and renders the class', async () => {
        const s = await start();
        expect(highlightedIds(s)).toEqual([]);

        await s.dispatcher.dispatch({ kind: 'highlightElements', elementIds: ['n1', 'n3'] } as Action);
        expect(highlightedIds(s)).toEqual(['n1']);

        await s.dispatcher.dispatch({ kind: 'highlightElements', elementIds: ['n2'] } as Action);
        expect(highlightedIds(s)).toEqual(['n2']);

        await s.dispatcher.dispatch({ kind: 'highlightElements', elementIds: [] } as Action);
        expect(highlightedIds(s)).toEqual([]);
    });
});
