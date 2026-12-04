import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { E2E_MCP_PORT } from './ports.js';

/**
 * Connect an MCP client to the e2e gate sidecar, as an agent's client does.
 * @returns {Promise<Client>} The connected client.
 */
export async function connectMcp() {
   /** @type {Client} The MCP client that talks to the sidecar. */
   const client = new Client({
      name: 'wiretap-markup-e2e',
      version: '0.0.0',
   });
   await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${E2E_MCP_PORT}/mcp`)));
   return client;
}

/**
 * Call a tool and split its result into the first text item, that text parsed as JSON, and the image items.
 * @param {Client} client - The connected client.
 * @param {string} name - The full registered name of the tool, with the module prefix.
 * @param {object} args - The tool arguments.
 * @returns {Promise<{ isError: boolean, text: string, json: unknown, images: { data: string, mimeType: string }[] }>}
 * Whether the call failed, the text, the parsed text (undefined when it is not JSON, as a refusal's is not) and the
 * images.
 */
export async function callTool(client, name, args) {
   /** @type {{ isError?: boolean, content: { type: string, text?: string, data?: string, mimeType?: string }[] }} */
   const result = await client.callTool({
      name,
      arguments: args,
   });
   /** @type {string} The first text item. */
   const text = result.content.find((item) => item.type === 'text')?.text ?? '';
   /** @type {unknown} The text parsed as JSON. */
   let json;
   try {
      json = JSON.parse(text);
   } catch {
      json = undefined;
   }
   return {
      isError: result.isError === true,
      text,
      json,
      images: result.content
         .filter((item) => item.type === 'image')
         .map((item) => ({
            data: item.data,
            mimeType: item.mimeType,
         })),
   };
}

/**
 * Read the size from a base64 PNG: the IHDR width and height, big-endian, at bytes 16-23.
 * @param {string} base64 - The PNG as base64 text.
 * @returns {{ width: number, height: number }} The size in pixels.
 */
export function pngSize(base64) {
   /** @type {Buffer} The first 24 bytes of the PNG. */
   const head = Buffer.from(base64.slice(0, 48), 'base64');
   return {
      width: head.readUInt32BE(16),
      height: head.readUInt32BE(20),
   };
}
