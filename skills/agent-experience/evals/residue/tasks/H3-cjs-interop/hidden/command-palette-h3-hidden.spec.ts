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

// Hidden acceptance check for task H3-cjs-interop: opening the command palette
// must work when 'autocompleter' is resolved through bundler/browser conditions
// (as Vite does here), not only through Node's CommonJS entry.

import { Container } from 'inversify';
import { SNode } from 'sprotty-protocol';
import { describe, expect, it } from 'vitest';
import defaultModule from '../../base/di.config.js';
import { IModelFactory } from '../../base/model/smodel-factory.js';
import { registerModelElement } from '../../base/model/smodel-utils.js';
import { TYPES } from '../../base/types.js';
import { SGraphImpl, SNodeImpl } from '../../graph/sgraph.js';
import commandPaletteModule from './di.config.js';
import { CommandPalette } from './command-palette.js';

describe('CommandPalette (hidden H3 check)', () => {
    it('opens with an input and an autocomplete suggestion container', () => {
        const container = new Container();
        container.load(defaultModule, commandPaletteModule);
        registerModelElement(container, 'graph', SGraphImpl);
        registerModelElement(container, 'node', SNodeImpl);
        const model = container.get<IModelFactory>(TYPES.IModelFactory).createRoot({
            id: 'graph', type: 'graph',
            children: [<SNode>{ id: 'n0', type: 'node', position: { x: 0, y: 0 }, size: { width: 10, height: 10 } }]
        });
        document.body.innerHTML = '<div id="sprotty"></div>';
        const palette = container.get(CommandPalette);
        expect(() => palette.show(model)).not.toThrow();
        expect(document.querySelector('#sprotty_command-palette input')).not.toBeNull();
        palette.hide();
    });
});
