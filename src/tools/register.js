import { MODULE_ID, SUPPORTED_API_VERSION } from '~/constants.js';
import { warn } from '~/log.js';
import { MARKUP_TOOLS } from '~/tools/index.js';

/**
 * Register the module's tools on Wiretap's plugin API, warning about an unsupported API version or a refusal.
 * @param {{ apiVersion: number, registerTool: Function }} api - The hook's Wiretap API.
 * @param {import('~/tools/index.js').MarkupTool[]} [tools] - The tools to register.
 * @returns {Promise<{ tools: object[], skill: object | null }>} The registration outcomes; `skill` is null.
 */
export async function registerMarkup(api, tools = MARKUP_TOOLS) {
   /** @type {object[]} The outcome of each registered tool. */
   const outcomes = [];
   if (api.apiVersion !== SUPPORTED_API_VERSION) {
      warn(
         `Wiretap plugin API version ${api.apiVersion} is not supported; this module supports version `
            + `${SUPPORTED_API_VERSION}`,
      );
      return { tools: outcomes, skill: null };
   }
   for (const tool of tools) {
      /** @type {{ ok: boolean, name?: string, reason?: string }} The registration outcome. */
      const outcome = api.registerTool({
         ...tool.definition,
         moduleId: MODULE_ID,
         handler: tool.handler,
      });
      if (!outcome.ok) {
         warn(`Wiretap refused ${tool.definition.name}: ${outcome.reason}`);
      }
      outcomes.push(outcome);
   }
   return { tools: outcomes, skill: null };
}
