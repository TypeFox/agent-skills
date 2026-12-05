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

import { Container, injectable } from 'inversify';
import { describe, expect, it } from 'vitest';
import defaultModule from '../../base/di.config.js';
import { IModelFactory } from '../../base/model/smodel-factory.js';
import { registerModelElement } from '../../base/model/smodel-utils.js';
import { TYPES } from '../../base/types.js';
import { SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import { SRoutingHandleImpl } from '../routing/model.js';
import moveModule from './di.config.js';
import { MoveMouseListener } from './move.js';
import { CenterGridSnapper, ISnapper } from './snap.js';

@injectable()
class CoarseGridSnapper extends CenterGridSnapper {
    override get gridX() {
        return 50;
    }

    override get gridY() {
        return 25;
    }
}

describe('CenterGridSnapper grid configuration', () => {

    function createContainer(bindSnapper: (container: Container) => void): Container {
        const container = new Container();
        container.load(defaultModule, moveModule);
        registerModelElement(container, 'graph', SGraphImpl);
        registerModelElement(container, 'node', SNodeImpl);
        bindSnapper(container);
        return container;
    }

    /** A routing handle is not bounds-aware, so it snaps as a plain point; the node snaps by its centre. */
    function createModel(container: Container): { handle: SRoutingHandleImpl, node: SNodeImpl } {
        const factory = container.get<IModelFactory>(TYPES.IModelFactory);
        const root = factory.createRoot({
            id: 'graph', type: 'graph',
            children: [
                { id: 'node', type: 'node', position: { x: 40, y: 50 }, size: { width: 30, height: 20 } }
            ]
        } as any);
        return { handle: new SRoutingHandleImpl(), node: root.index.getById('node') as SNodeImpl };
    }

    it('keeps the 10x10 grid by default', () => {
        const container = createContainer(c => c.bind(TYPES.ISnapper).to(CenterGridSnapper));
        const snapper = container.get<CenterGridSnapper>(TYPES.ISnapper);
        const { handle, node } = createModel(container);
        expect(snapper.gridX).toBe(10);
        expect(snapper.gridY).toBe(10);
        // plain point
        expect(snapper.snap({ x: 14, y: 16 }, handle)).toEqual({ x: 10, y: 20 });
        // node: the centre (12 + 15, 7 + 10) = (27, 17) snaps to (30, 20)
        expect(snapper.snap({ x: 12, y: 7 }, node)).toEqual({ x: 15, y: 10 });
    });

    it('snaps node centres and plain points to a configured grid', () => {
        const container = createContainer(c => c.bind(TYPES.ISnapper).toDynamicValue(() => {
            const configured = new CenterGridSnapper();
            configured.gridX = 25;
            configured.gridY = 40;
            return configured;
        }));
        const snapper = container.get<CenterGridSnapper>(TYPES.ISnapper);
        const { handle, node } = createModel(container);
        expect(snapper.gridX).toBe(25);
        expect(snapper.gridY).toBe(40);
        // plain point: 37 -> 25, 61 -> 80
        expect(snapper.snap({ x: 37, y: 61 }, handle)).toEqual({ x: 25, y: 80 });
        // node 30x20 at (40, 50): centre (55, 60) snaps to (50, 80), position (35, 70)
        expect(snapper.snap({ x: 40, y: 50 }, node)).toEqual({ x: 35, y: 70 });
    });

    it('lets the move listener use the configured grid', () => {
        const container = createContainer(c => c.bind(TYPES.ISnapper).toDynamicValue(() => {
            const configured = new CenterGridSnapper();
            configured.gridX = 25;
            configured.gridY = 40;
            return configured;
        }));
        const listener = container.get(MoveMouseListener);
        const { node } = createModel(container);
        expect(listener.snapper).toBeDefined();
        expect(listener.snapper!.snap({ x: 40, y: 50 }, node)).toEqual({ x: 35, y: 70 });
    });

    it('configures each instance independently', () => {
        const a = new CenterGridSnapper();
        const b = new CenterGridSnapper();
        a.gridX = 20;
        expect(a.gridX).toBe(20);
        expect(a.gridY).toBe(10);
        expect(b.gridX).toBe(10);
    });

    it('still honours subclasses that override the gridX/gridY getters', () => {
        const container = createContainer(c => c.bind(TYPES.ISnapper).to(CoarseGridSnapper));
        const snapper = container.get<ISnapper>(TYPES.ISnapper);
        const { handle, node } = createModel(container);
        expect((snapper as CenterGridSnapper).gridX).toBe(50);
        expect((snapper as CenterGridSnapper).gridY).toBe(25);
        // plain point: 74 -> 50, 38 -> 50
        expect(snapper.snap({ x: 74, y: 38 }, handle)).toEqual({ x: 50, y: 50 });
        // node 30x20 at (40, 50): centre (55, 60) snaps to (50, 50), position (35, 40)
        expect(snapper.snap({ x: 40, y: 50 }, node)).toEqual({ x: 35, y: 40 });
    });
});
