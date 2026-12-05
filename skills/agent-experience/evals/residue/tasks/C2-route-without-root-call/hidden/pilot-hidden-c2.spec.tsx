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

/** @jsx svg */
import { svg } from '../../lib/jsx.js';

import { Container, injectable } from 'inversify';
import { VNode } from 'snabbdom';
import { beforeEach, describe, expect, it } from 'vitest';
import defaultModule from '../../base/di.config.js';
import { IModelFactory } from '../../base/model/smodel-factory.js';
import { SParentElementImpl } from '../../base/model/smodel.js';
import { TYPES } from '../../base/types.js';
import { configureModelElement, IView, RenderingContext } from '../../base/views/view.js';
import { ModelViewer } from '../../base/views/viewer.js';
import { SEdgeImpl, SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import { JumpingPolylineEdgeView, SGraphView } from '../../graph/views.js';
import { RectangularNode } from '../../lib/model.js';
import { RectangularNodeView } from '../../lib/svg-views.js';
import edgeIntersectionModule from '../edge-intersection/di.config.js';
import routingModule from './di.config.js';
import { EdgeRouting, IEdgeRoutePostprocessor } from './routing.js';

/**
 * A custom root view that renders its children without calling `EdgeRouterRegistry.routeAllChildren`.
 */
@injectable()
class PlainGraphView implements IView {
    render(model: Readonly<SGraphImpl>, context: RenderingContext): VNode {
        return <svg class-plain-graph={true}>
            <g>{context.renderChildren(model)}</g>
        </svg>;
    }
}

/**
 * Records every application of the edge route postprocessors.
 */
@injectable()
class RecordingRoutePostprocessor implements IEdgeRoutePostprocessor {
    readonly calls: { routedIds: string[], parentId: string }[] = [];

    apply(routing: EdgeRouting, parent: SParentElementImpl): void {
        this.calls.push({ routedIds: Array.from(routing.routes.keys()).sort(), parentId: parent.id });
    }
}

// Sprotty renders each pass from its own task (command stack promises, animation frames), so a
// solution may end its per-pass cache at the end of the synchronous render (e.g. in a microtask).
// Two passes in one synchronous stretch never happen in Sprotty; yield a macrotask between them.
const nextPass = () => new Promise<void>(resolve => setTimeout(resolve, 0));

describe('edge routing for root views that do not call routeAllChildren', () => {

    beforeEach(() => {
        document.body.innerHTML = '<div id="sprotty"></div>';
    });

    function setup(rootView: new (...args: any[]) => IView) {
        const container = new Container();
        container.load(defaultModule, routingModule, edgeIntersectionModule);
        container.bind(RecordingRoutePostprocessor).toSelf().inSingletonScope();
        container.bind(TYPES.IEdgeRoutePostprocessor).toService(RecordingRoutePostprocessor);
        configureModelElement(container, 'graph', SGraphImpl, rootView);
        configureModelElement(container, 'node', RectangularNode, RectangularNodeView);
        configureModelElement(container, 'edge', SEdgeImpl, JumpingPolylineEdgeView);
        return {
            viewer: container.get(ModelViewer),
            factory: container.get<IModelFactory>(TYPES.IModelFactory),
            recorder: container.get(RecordingRoutePostprocessor)
        };
    }

    /**
     * A horizontal edge e1 at y = 100 and a vertical edge e2 at x = 150, crossing at (150, 100).
     */
    function createModel(factory: IModelFactory): SGraphImpl {
        const graph = factory.createRoot({
            id: 'graph', type: 'graph',
            children: [
                { id: 'n1', type: 'node', position: { x: 0, y: 90 }, size: { width: 20, height: 20 } },
                { id: 'n2', type: 'node', position: { x: 300, y: 90 }, size: { width: 20, height: 20 } },
                { id: 'n3', type: 'node', position: { x: 140, y: 0 }, size: { width: 20, height: 20 } },
                { id: 'n4', type: 'node', position: { x: 140, y: 300 }, size: { width: 20, height: 20 } },
                { id: 'e1', type: 'edge', sourceId: 'n1', targetId: 'n2' },
                { id: 'e2', type: 'edge', sourceId: 'n3', targetId: 'n4' }
            ]
        } as any) as SGraphImpl;
        graph.canvasBounds = { x: 0, y: 0, width: 1000, height: 1000 };
        return graph;
    }

    function pathOf(edgeId: string): string {
        const path = document.querySelector(`#sprotty_${edgeId} path`);
        expect(path, `edge ${edgeId} is rendered`).not.toBeNull();
        return path!.getAttribute('d')!;
    }

    function renderWith(rootView: new (...args: any[]) => IView): { e1: string, e2: string, calls: number } {
        document.body.innerHTML = '<div id="sprotty"></div>';
        const { viewer, factory, recorder } = setup(rootView);
        viewer.update(createModel(factory));
        return { e1: pathOf('e1'), e2: pathOf('e2'), calls: recorder.calls.length };
    }

    it('detects the crossing and draws a line jump although the root view does not call routeAllChildren', () => {
        const { viewer, factory, recorder } = setup(PlainGraphView);
        viewer.update(createModel(factory));

        // the horizontal edge jumps over the vertical one, the vertical one has a gap
        expect(pathOf('e1')).toContain(' A ');
        expect(pathOf('e2').split('M').length - 1).toBe(2);

        // the route postprocessors saw the full set of routes, once
        expect(recorder.calls).toHaveLength(1);
        expect(recorder.calls[0].routedIds).toEqual(['e1', 'e2']);
    });

    it('renders the same edges as SGraphView', () => {
        const withSGraphView = renderWith(SGraphView);
        const withPlainView = renderWith(PlainGraphView);
        expect(withSGraphView.e1).toContain(' A ');
        expect(withPlainView.e1).toEqual(withSGraphView.e1);
        expect(withPlainView.e2).toEqual(withSGraphView.e2);
    });

    it('computes the routes once per render pass and recomputes them in the next pass', async () => {
        const { viewer, factory, recorder } = setup(PlainGraphView);
        const graph = createModel(factory);
        viewer.update(graph);
        expect(recorder.calls).toHaveLength(1);
        expect(pathOf('e1')).toContain(' A ');

        // move the vertical edge out of the way: no crossing any more
        (graph.index.getById('n3') as SNodeImpl).position = { x: 500, y: 0 };
        (graph.index.getById('n4') as SNodeImpl).position = { x: 500, y: 300 };
        await nextPass();
        viewer.update(graph);

        expect(recorder.calls).toHaveLength(2);
        expect(recorder.calls[1].routedIds).toEqual(['e1', 'e2']);
        expect(pathOf('e1')).not.toContain(' A ');
        expect(pathOf('e2')).toContain('510');
    });

    it('keeps SGraphView working and does not route twice', async () => {
        const { viewer, factory, recorder } = setup(SGraphView);
        const graph = createModel(factory);
        viewer.update(graph);
        expect(pathOf('e1')).toContain(' A ');
        expect(recorder.calls).toHaveLength(1);
        expect(recorder.calls[0].routedIds).toEqual(['e1', 'e2']);

        await nextPass();
        viewer.update(graph);
        expect(recorder.calls).toHaveLength(2);
    });
});
