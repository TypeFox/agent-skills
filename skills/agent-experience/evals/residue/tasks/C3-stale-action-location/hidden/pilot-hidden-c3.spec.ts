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

import { Container } from 'inversify';
import { Action, Bounds, RedoAction, SEdge, SGraph, SNode, SetModelAction, UndoAction } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import { IActionDispatcher } from '../../base/actions/action-dispatcher.js';
import { InitializeCanvasBoundsAction } from '../../base/features/initialize-canvas.js';
import { SModelRootImpl } from '../../base/model/smodel.js';
import { registerModelElement } from '../../base/model/smodel-utils.js';
import { TYPES } from '../../base/types.js';
import { IViewerProvider } from '../../base/views/viewer.js';
import { SEdgeImpl, SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import { loadDefaultModules } from '../../lib/modules.js';

describe('straightenEdges action (pilot hidden test C3)', () => {

    function setup() {
        const rendered: { model?: SModelRootImpl } = {};
        const viewer = {
            update(model: Readonly<SModelRootImpl>, cause?: Action) {
                rendered.model = model as SModelRootImpl;
            }
        };
        const viewerProvider: IViewerProvider = {
            modelViewer: viewer,
            hiddenModelViewer: { update() { /* not rendered */ } },
            popupModelViewer: { update() { /* not rendered */ } }
        };
        const container = new Container();
        loadDefaultModules(container);
        container.rebind(TYPES.IViewerProvider).toConstantValue(viewerProvider);
        registerModelElement(container, 'graph', SGraphImpl);
        registerModelElement(container, 'node', SNodeImpl);
        registerModelElement(container, 'edge', SEdgeImpl);
        const dispatcher = container.get<IActionDispatcher>(TYPES.IActionDispatcher);
        return { dispatcher, rendered };
    }

    const schema: SGraph = {
        type: 'graph', id: 'graph',
        children: [
            <SNode>{ type: 'node', id: 'node0', position: { x: 0, y: 0 }, size: { width: 10, height: 10 } },
            <SNode>{ type: 'node', id: 'node1', position: { x: 200, y: 100 }, size: { width: 10, height: 10 } },
            <SEdge>{ type: 'edge', id: 'edge0', sourceId: 'node0', targetId: 'node1', routingPoints: [{ x: 50, y: 0 }, { x: 50, y: 100 }] },
            <SEdge>{ type: 'edge', id: 'edge1', sourceId: 'node1', targetId: 'node0', routingPoints: [{ x: 120, y: 150 }] },
            <SEdge>{ type: 'edge', id: 'edge2', sourceId: 'node0', targetId: 'node1', routingPoints: [{ x: 10, y: 90 }] }
        ]
    };

    function routingPoints(rendered: { model?: SModelRootImpl }, id: string) {
        const edge = rendered.model!.index.getById(id) as SEdgeImpl;
        return edge.routingPoints.map(p => ({ x: p.x, y: p.y }));
    }

    it('removes all routing points of the given edges, is undoable and redoable', async () => {
        const { dispatcher, rendered } = setup();
        // A new root blocks further actions until the canvas bounds are known, as in a live diagram.
        await dispatcher.dispatch(InitializeCanvasBoundsAction.create(Bounds.EMPTY));
        await dispatcher.dispatch(SetModelAction.create(JSON.parse(JSON.stringify(schema))));
        await dispatcher.dispatch(InitializeCanvasBoundsAction.create({ x: 0, y: 0, width: 800, height: 600 }));
        expect(routingPoints(rendered, 'edge0')).toEqual([{ x: 50, y: 0 }, { x: 50, y: 100 }]);

        await dispatcher.dispatch({ kind: 'straightenEdges', elementIds: ['edge0', 'edge1'] } as Action);
        expect(routingPoints(rendered, 'edge0')).toEqual([]);
        expect(routingPoints(rendered, 'edge1')).toEqual([]);
        expect(routingPoints(rendered, 'edge2')).toEqual([{ x: 10, y: 90 }]);

        await dispatcher.dispatch(UndoAction.create());
        expect(routingPoints(rendered, 'edge0')).toEqual([{ x: 50, y: 0 }, { x: 50, y: 100 }]);
        expect(routingPoints(rendered, 'edge1')).toEqual([{ x: 120, y: 150 }]);
        expect(routingPoints(rendered, 'edge2')).toEqual([{ x: 10, y: 90 }]);

        await dispatcher.dispatch(RedoAction.create());
        expect(routingPoints(rendered, 'edge0')).toEqual([]);
        expect(routingPoints(rendered, 'edge1')).toEqual([]);
        expect(routingPoints(rendered, 'edge2')).toEqual([{ x: 10, y: 90 }]);
    });
});
