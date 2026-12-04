import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

/** @type {{ port: number }} The port the mocked e2e module reports; set once the fake server listens. */
const holder = vi.hoisted(() => ({ port: 0 }));

vi.mock('../e2e/ports.js', () => ({
   get E2E_MCP_PORT() {
      return holder.port;
   },
}));

const { connectMcp } = await import('../e2e/mcp.js');

describe('connectMcp', () => {
   /** @type {http.Server | undefined} The fake MCP server of the running test. */
   let server;

   afterEach(async () => {
      vi.restoreAllMocks();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
   });

   it('closes the transport when the connect throws after the transport started', async () => {
      server = http.createServer((request, response) => {
         response.writeHead(500);
         response.end('no');
      });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      holder.port = server.address().port;
      /** @type {import('vitest').MockInstance} Spy on the close of the transport. */
      const close = vi.spyOn(StreamableHTTPClientTransport.prototype, 'close');
      await expect(connectMcp()).rejects.toThrow();
      expect(close).toHaveBeenCalled();
   });
});
