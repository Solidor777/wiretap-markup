import { describe, it, expect } from 'vitest';
import { MARKUP_TOOLS } from '~/tools/index.js';

/**
 * Wiretap's listed-definition guideline in UTF-8 bytes (its `DEFINITION_MAX_BYTES`). Wiretap lists a definition over
 * it and logs a warning, so a markup definition over it warns here and passes.
 * @type {number}
 */
const DEFINITION_MAX_BYTES = 800;

/** @type {RegExp} The form of a listed-size warning line, as Wiretap's context budget report words it. */
const WARNING_LINE = /^tool "[a-z_]+": definition is \d+ bytes, at most 800 bytes \(DEFINITION_MAX_BYTES\)$/;

/**
 * Wiretap's description target in characters (its `DESCRIPTION_TARGET_CHARS`). Wiretap lists a longer description
 * and logs a warning, so a markup description over it warns here and passes.
 * @type {number}
 */
const DESCRIPTION_TARGET_CHARS = 160;

/** @type {RegExp} The form of a description warning line, as Wiretap's context budget report words it. */
const DESCRIPTION_WARNING_LINE =
   /^tool "[a-z_]+": description is \d+ chars, at most 160 chars \(DESCRIPTION_TARGET_CHARS\)$/;

/** @type {number} The largest safe integer, the bound Wiretap lists for an integer that declares none. */
const SAFE_INTEGER_MAX = Number.MAX_SAFE_INTEGER;

/** @type {TextEncoder} Measures UTF-8 byte lengths. */
const ENCODER = new TextEncoder();

/**
 * Build the listed form of one schema node as Wiretap lists it. Mirrors `listedNode` of Wiretap's
 * `shared/schemaValidate.js` (line 735): the type, the bounds and items of each type, and the description of a
 * property only, since the sidecar's listing drops the description of any other node.
 * @param {Record<string, unknown>} node - A schema node.
 * @returns {Record<string, unknown>} The listed form.
 */
function listedNode(node) {
   /** @type {Record<string, unknown>} The listed form under construction. */
   const listed = { type: node.type };
   /**
    * Copy a keyword the node declares.
    * @param {string} keyword - The schema keyword whose value is copied when the node has it.
    * @returns {void}
    */
   const copy = (keyword) => {
      if (node[keyword] !== undefined) {
         listed[keyword] = node[keyword];
      }
   };
   switch (node.type) {
      case 'string':
         if (node.enum !== undefined) {
            copy('enum');
         } else {
            copy('minLength');
            copy('maxLength');
         }
         break;
      case 'number':
         copy('minimum');
         copy('maximum');
         break;
      case 'integer':
         listed.minimum = node.minimum ?? -SAFE_INTEGER_MAX;
         listed.maximum = node.maximum ?? SAFE_INTEGER_MAX;
         break;
      case 'array':
         listed.items = listedNode(node.items);
         copy('minItems');
         copy('maxItems');
         break;
      case 'object': {
         /** @type {Record<string, Record<string, unknown>>} The listed properties. */
         const properties = {};
         /** @type {Record<string, Record<string, unknown>>} The declared properties. */
         const declared = node.properties ?? {};
         for (const name of Object.keys(declared)) {
            properties[name] = listedNode(declared[name]);
            if (declared[name].description !== undefined) {
               properties[name].description = declared[name].description;
            }
         }
         listed.properties = properties;
         /** @type {string[]} The required names. */
         const required = node.required ?? [];
         if (required.length > 0) {
            listed.required = required;
         }
         if (node.additionalProperties === false) {
            listed.additionalProperties = false;
         }
         break;
      }
      default:
         break;
   }
   return listed;
}

/**
 * Measure a tool's listed definition as Wiretap measures it for its 800-byte guideline. Mirrors Wiretap's client
 * registry (`src/bridge/scripts/registry.js` line 208): `definitionBytes` (`shared/scripts.js` line 343) of the
 * full plugin name `<moduleId>__<name>`, the description and the listed schema that `compileSchema`
 * (`shared/schemaValidate.js` line 918) builds: the draft-07 `$schema` line followed by the listed root node.
 * @param {{ name: string, description: string, inputSchema: Record<string, unknown> }} definition - A tool definition.
 * @returns {number} The UTF-8 bytes Wiretap measures.
 */
function listedBytes(definition) {
   return ENCODER.encode(
      JSON.stringify({
         name: `wiretap-markup__${definition.name}`,
         description: definition.description,
         inputSchema: {
            $schema: 'http://json-schema.org/draft-07/schema#',
            ...listedNode(definition.inputSchema),
         },
      }),
   ).length;
}

/**
 * List the paths of the array schemas that declare no `maxItems`. Mirrors `compileArray` of Wiretap's
 * `shared/schemaValidate.js` (line 533), which logs the registry warning "an array schema declares no maxItems" for
 * any such array of a tool outside its `UNCAPPED_LIST_TOOLS`; no markup tool is in that list.
 * @param {Record<string, unknown>} node - A schema node.
 * @param {string} path - The node's dotted path, `[]` marking an array's items.
 * @returns {string[]} The paths of the uncapped arrays at or below the node.
 */
function uncappedArrays(node, path) {
   if (node.type === 'array') {
      return [
         ...(node.maxItems === undefined ? [path] : []),
         ...uncappedArrays(node.items, `${path}[]`),
      ];
   }
   if (node.type === 'object') {
      return Object.entries(node.properties ?? {}).flatMap(([name, child]) => {
         return uncappedArrays(child, path === '' ? name : `${path}.${name}`);
      });
   }
   return [];
}

/**
 * List the listed-size warning lines of a tool definition, worded as Wiretap's context budget report words them.
 * @param {{ name: string, description: string, inputSchema: Record<string, unknown> }} definition - A tool definition.
 * @returns {string[]} One line when the listed definition is over the guideline, else none.
 */
function sizeWarnings(definition) {
   /** @type {number} The listed size in UTF-8 bytes. */
   const bytes = listedBytes(definition);
   if (bytes <= DEFINITION_MAX_BYTES) {
      return [];
   }
   return [
      `tool "${definition.name}": definition is ${bytes} bytes, at most ${DEFINITION_MAX_BYTES} bytes `
         + '(DEFINITION_MAX_BYTES)',
   ];
}

/**
 * List the description warning lines of a tool definition, worded as Wiretap's context budget report words them.
 * @param {{ name: string, description: string }} definition - A tool definition.
 * @returns {string[]} One line when the description is over the target, else none.
 */
function descriptionWarnings(definition) {
   /** @type {number} The description length in characters, counted as Wiretap counts it. */
   const chars = definition.description.length;
   if (chars <= DESCRIPTION_TARGET_CHARS) {
      return [];
   }
   return [
      `tool "${definition.name}": description is ${chars} chars, at most ${DESCRIPTION_TARGET_CHARS} chars `
         + '(DESCRIPTION_TARGET_CHARS)',
   ];
}

describe('tool definitions', () => {
   it.each(MARKUP_TOOLS.map((tool) => tool.definition))(
      '$name reports a listed size over the guideline as a warning and passes',
      (definition) => {
         /** @type {string[]} The tool's size warning lines. */
         const warnings = sizeWarnings(definition);
         for (const warning of warnings) {
            console.warn(`definition size warning | ${warning}`);
         }
         for (const warning of warnings) {
            expect(warning).toMatch(WARNING_LINE);
         }
      },
   );

   it('words one warning for a definition over 800 bytes and none for one within it', () => {
      /** @type {{ name: string, description: string, inputSchema: Record<string, unknown> }} A small definition. */
      const small = {
         name: 'test_small',
         description: 'Short.',
         inputSchema: {
            type: 'object',
            properties: {},
         },
      };
      /** @type {{ name: string, description: string, inputSchema: Record<string, unknown> }} An oversized one. */
      const big = {
         ...small,
         name: 'test_big',
         description: 'd'.repeat(900),
      };
      expect(sizeWarnings(small)).toEqual([]);
      expect(sizeWarnings(big)).toEqual([
         `tool "test_big": definition is ${listedBytes(big)} bytes, at most 800 bytes (DEFINITION_MAX_BYTES)`,
      ]);
   });

   it.each(MARKUP_TOOLS.map((tool) => tool.definition))(
      '$name declares a maxItems on every array',
      (definition) => {
         expect(uncappedArrays(definition.inputSchema, '')).toEqual([]);
      },
   );

   it.each(MARKUP_TOOLS.map((tool) => tool.definition))(
      '$name reports a description over the target length as a warning and passes',
      (definition) => {
         /** @type {string[]} The tool's description warning lines. */
         const warnings = descriptionWarnings(definition);
         for (const warning of warnings) {
            console.warn(`definition size warning | ${warning}`);
         }
         for (const warning of warnings) {
            expect(warning).toMatch(DESCRIPTION_WARNING_LINE);
         }
      },
   );

   it('words one warning for a description over 160 characters and none for one within it', () => {
      /** @type {{ name: string, description: string, inputSchema: Record<string, unknown> }} A 160-character one. */
      const within = {
         name: 'test_within',
         description: 'd'.repeat(160),
         inputSchema: {
            type: 'object',
            properties: {},
         },
      };
      /** @type {{ name: string, description: string, inputSchema: Record<string, unknown> }} A 161-character one. */
      const long = {
         ...within,
         name: 'test_long_description',
         description: 'd'.repeat(161),
      };
      expect(descriptionWarnings(within)).toEqual([]);
      expect(descriptionWarnings(long)).toEqual([
         'tool "test_long_description": description is 161 chars, at most 160 chars (DESCRIPTION_TARGET_CHARS)',
      ]);
   });
});
