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

// Hidden acceptance test for H4-imouselistener. Fixes only what the ticket fixes:
// the name IMouseListener, its export from the package, and TYPES.MouseListener
// continuing to work. Where the interface lives and how DI tokens are arranged is open.

import { Container, ContainerModule, injectable } from 'inversify';
import { VNode } from 'snabbdom';
import { Action, RequestAction, ResponseAction, SelectAction, SModelRoot } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import type { IMouseListener } from '../../index.js';
import { IActionDispatcher } from '../actions/action-dispatcher.js';
import defaultModule from '../di.config.js';
import { IModelFactory } from '../model/smodel-factory.js';
import { registerModelElement } from '../model/smodel-utils.js';
import { SModelElementImpl, SModelRootImpl } from '../model/smodel.js';
import { TYPES } from '../types.js';
import selectModule from '../../features/select/di.config.js';
import { SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import { MousePositionTracker, MouseTool, PopupMouseTool } from './mouse-tool.js';

@injectable()
class RecordingDispatcher implements IActionDispatcher {
    readonly actions: Action[] = [];
    dispatch(action: Action): Promise<void> {
        this.actions.push(action);
        return Promise.resolve();
    }
    dispatchAll(actions: Action[]): Promise<void> {
        this.actions.push(...actions);
        return Promise.resolve();
    }
    request<Res extends ResponseAction>(_action: RequestAction<Res>): Promise<Res> {
        return Promise.reject(new Error('not implemented'));
    }
}

const KIND = 'hidden.standaloneMouseDown';

// Deliberately does not extend MouseListener.
@injectable()
class StandaloneMouseListener implements IMouseListener {
    mouseOver(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    mouseOut(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    mouseEnter(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    mouseLeave(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    mouseDown(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return [{ kind: KIND }]; }
    mouseMove(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    mouseUp(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    wheel(_t: SModelElementImpl, _e: WheelEvent): (Action | Promise<Action>)[] { return []; }
    doubleClick(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    contextMenu(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    dragOver(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    drop(_t: SModelElementImpl, _e: MouseEvent): (Action | Promise<Action>)[] { return []; }
    decorate(vnode: VNode, _element: SModelElementImpl): VNode { return vnode; }
}

function createContainer(...modules: ContainerModule[]): Container {
    const container = new Container();
    container.load(defaultModule, ...modules);
    container.rebind(TYPES.IActionDispatcher).to(RecordingDispatcher).inSingletonScope();
    return container;
}

function createRoot(container: Container, schema: SModelRoot = { id: 'root', type: 'NONE' }): SModelRootImpl {
    return container.get<IModelFactory>(TYPES.IModelFactory).createRoot(schema);
}

function mouseEvent(id: string, extra: Record<string, unknown> = {}): MouseEvent {
    return {
        target: { id }, preventDefault() { /* noop */ },
        button: 0, buttons: 1, offsetX: 0, offsetY: 0, pageX: 0, pageY: 0, ...extra
    } as unknown as MouseEvent;
}

const count = (c: Container) => c.get<RecordingDispatcher>(TYPES.IActionDispatcher).actions.filter(a => a.kind === KIND).length;

describe('IMouseListener (hidden acceptance)', () => {

    it('an IMouseListener bound to TYPES.MouseListener receives canvas events', () => {
        const container = createContainer();
        container.bind(StandaloneMouseListener).toSelf().inSingletonScope();
        container.bind(TYPES.MouseListener).toService(StandaloneMouseListener);
        const root = createRoot(container);
        container.get(MouseTool).mouseDown(root, mouseEvent(root.id));
        expect(count(container)).toBe(1);
    });

    it('an IMouseListener bound to TYPES.PopupMouseListener receives popup events', () => {
        const container = createContainer();
        container.bind(StandaloneMouseListener).toSelf().inSingletonScope();
        container.bind(TYPES.PopupMouseListener).toService(StandaloneMouseListener);
        const root = createRoot(container);
        container.get(PopupMouseTool).mouseDown(root, mouseEvent(root.id));
        expect(count(container)).toBe(1);
    });

    it('register and deregister accept an IMouseListener', () => {
        const container = createContainer();
        const mouseTool = container.get(MouseTool);
        const root = createRoot(container);
        const listener: IMouseListener = new StandaloneMouseListener();
        mouseTool.register(listener);
        mouseTool.mouseDown(root, mouseEvent(root.id));
        mouseTool.deregister(listener);
        mouseTool.mouseDown(root, mouseEvent(root.id));
        expect(count(container)).toBe(1);
    });

    it('a listener is invoked once per event, however many mouse-listener tokens it is bound to', () => {
        const container = createContainer();
        container.bind(StandaloneMouseListener).toSelf().inSingletonScope();
        const tokens = new Set(Object.entries(TYPES)
            .filter(([key]) => /MouseListener/.test(key) && !/Popup/.test(key))
            .map(([, symbol]) => symbol));
        expect(tokens.has(TYPES.MouseListener)).toBe(true);
        for (const token of tokens) {
            container.bind(token).toService(StandaloneMouseListener);
        }
        const root = createRoot(container);
        container.get(MouseTool).mouseDown(root, mouseEvent(root.id));
        expect(count(container)).toBe(1);
    });

    it('a mouse event with no registered listener is a no-op', () => {
        const container = createContainer();
        const mouseTool = container.get(MouseTool);
        mouseTool.deregister(container.get(MousePositionTracker));
        const root = createRoot(container);
        expect(() => mouseTool.mouseDown(root, mouseEvent(root.id))).not.toThrow();
        // PopupMouseTool without the hover module has no listeners at all.
        expect(() => container.get(PopupMouseTool).mouseDown(root, mouseEvent(root.id))).not.toThrow();
    });

    it('existing MouseListener subclasses bound to TYPES.MouseListener keep working', () => {
        const container = createContainer(selectModule);
        registerModelElement(container, 'graph', SGraphImpl);
        registerModelElement(container, 'node:circle', SNodeImpl);
        const mouseTool = container.get(MouseTool);
        const root = createRoot(container, { id: 'graph', type: 'graph', children: [{ id: 'node0', type: 'node:circle' }] });

        mouseTool.mouseMove(root, mouseEvent('node0', { offsetX: 10, offsetY: 20 }));
        expect(container.get(MousePositionTracker).lastPositionOnDiagram).toEqual({ x: 10, y: 20, width: -1, height: -1 });

        mouseTool.mouseDown(root, mouseEvent('node0'));
        const actions = container.get<RecordingDispatcher>(TYPES.IActionDispatcher).actions;
        const select = actions.find(a => a.kind === SelectAction.KIND) as SelectAction | undefined;
        expect(select?.selectedElementsIDs).toEqual(['node0']);
    });
});
