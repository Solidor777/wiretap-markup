import { MODULE_ID, SUPPORTED_API_VERSION } from '~/constants.js';
import { warn } from '~/log.js';
import { MARKUP_TOOLS } from '~/tools/index.js';

/** @type {string} The short name of the guide skill; Wiretap lists it as `<module id>__<name>`. */
const SKILL_NAME = 'markup';

/** @type {string[]} The guide skill's files relative to the module folder, `SKILL.md` first. */
const SKILL_FILES = [
   'skills/wiretap-markup/SKILL.md',
   'skills/wiretap-markup/reference.md',
];

/**
 * Register the module's tools and then its guide skill on Wiretap's plugin API, warning about an unsupported API
 * version or a refusal.
 * @param {{ apiVersion: number, registerTool: Function, registerSkill: Function }} api - The hook's Wiretap API.
 * @param {import('~/tools/index.js').MarkupTool[]} [tools] - The tools to register.
 * @returns {Promise<{ tools: object[], skill: object | null }>} The tool outcomes and the skill outcome; `skill` is
 * null when the API version is not supported.
 */
export async function registerMarkup(api, tools = MARKUP_TOOLS) {
   /** @type {object[]} The outcome of each registered tool. */
   const outcomes = [];
   if (api.apiVersion !== SUPPORTED_API_VERSION) {
      warn(
         `Wiretap plugin API version ${api.apiVersion} is not supported; this module supports version `
            + `${SUPPORTED_API_VERSION}`,
      );
      return {
         tools: outcomes,
         skill: null,
      };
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
   /** @type {{ ok: boolean, name?: string, reason?: string }} The skill registration outcome. */
   const skill = await api.registerSkill({
      moduleId: MODULE_ID,
      name: SKILL_NAME,
      files: SKILL_FILES,
   });
   if (!skill.ok) {
      warn(`Wiretap refused the markup skill: ${skill.reason}`);
   }
   return {
      tools: outcomes,
      skill,
   };
}
