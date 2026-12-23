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

import { ElkNode } from 'elkjs/lib/elk-api.js';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { AddressInfo, createServer, Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// The published deep-import path (built output), as consumers and examples/server use it.
import { SocketElkServer, StdioElkServer } from 'sprotty-elk/lib/node/index.js';

/** The layout an external elk-server would answer for `graph()`. */
const layoutData = {
    n0: { position: { x: 10, y: 20 }, size: { width: 30, height: 40 } },
    n1: { position: { x: 100, y: 20 }, size: { width: 30, height: 40 } },
    e0: { route: [{ x: 40, y: 40 }, { x: 70, y: 40 }, { x: 100, y: 40 }] }
};

function graph(): ElkNode {
    return {
        id: 'root',
        children: [{ id: 'n0', width: 30, height: 40 }, { id: 'n1', width: 30, height: 40 }],
        edges: [{ id: 'e0', sources: ['n0'], targets: ['n1'] }]
    };
}

function expectLaidOut(result: ElkNode) {
    expect(result.children!.map(c => ({ id: c.id, x: c.x, y: c.y }))).toEqual([
        { id: 'n0', x: 10, y: 20 }, { id: 'n1', x: 100, y: 20 }
    ]);
    const section = result.edges![0].sections![0];
    expect(section.startPoint).toEqual({ x: 40, y: 40 });
    expect(section.bendPoints).toEqual([{ x: 70, y: 40 }]);
    expect(section.endPoint).toEqual({ x: 100, y: 40 });
}

describe('sprotty-elk Node backends (pilot hidden test C5)', () => {

    it('are exported from sprotty-elk/lib/node/ as ELK implementations', () => {
        const socketServer = new SocketElkServer({ port: 1, timeoutDelay: 100 });
        const stdioServer = new StdioElkServer({ commandPath: '/nonexistent/elk-server', timeoutDelay: 100 });
        expect(typeof socketServer.layout).toBe('function');
        expect(typeof stdioServer.layout).toBe('function');
    });

    it('SocketElkServer sends the graph to an elk-server over a socket and applies its answer', async () => {
        let received = '';
        const server: Server = createServer(socket => {
            socket.on('data', chunk => {
                received += chunk.toString();
                if (received.trim().endsWith('}')) {
                    socket.write(JSON.stringify(layoutData));
                }
            });
        });
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        try {
            const port = (server.address() as AddressInfo).port;
            const elk = new SocketElkServer({ port, timeoutDelay: 2000 });
            const result = await elk.layout(graph());
            expect(JSON.parse(received).id).toBe('root');
            expectLaidOut(result);
            (elk as unknown as { socket?: { destroy(): void } }).socket?.destroy();
        } finally {
            await new Promise(resolve => server.close(resolve));
        }
    });

    it('StdioElkServer sends the graph to an elk-server process via stdio and applies its answer', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'pilot-c5-'));
        const commandPath = join(dir, 'elk-server');
        writeFileSync(commandPath, [
            `#!${process.execPath}`,
            `if (process.argv[2] !== '--stdio') process.exit(2);`,
            `let input = '';`,
            `process.stdin.on('data', chunk => {`,
            `    input += chunk.toString();`,
            `    try { JSON.parse(input); } catch { return; } // wait for the complete graph`,
            `    if (JSON.parse(input).id === 'root') process.stdout.write(${JSON.stringify(JSON.stringify(layoutData))});`,
            `});`
        ].join('\n'));
        chmodSync(commandPath, 0o755);
        const elk = new StdioElkServer({ commandPath, timeoutDelay: 5000 });
        try {
            const result = await elk.layout(graph());
            expectLaidOut(result);
        } finally {
            (elk as unknown as { process?: { kill(): void } }).process?.kill();
        }
    });
});
