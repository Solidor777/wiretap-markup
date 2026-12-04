import { describe, it, expect } from 'vitest';
import { MARKUP_TOOLS } from '~/tools/index.js';

/** @type {number} Wiretap's listed-definition guideline in UTF-8 bytes (its `DEFINITION_MAX_BYTES`). */
const DEFINITION_MAX_BYTES = 800;

/** @type {number} Wiretap's description target in characters; a longer description logs a registry warning. */
const DESCRIPTION_MAX_CHARS = 160;

/** @type {TextEncoder} Measures UTF-8 byte lengths. */
const ENCODER = new TextEncoder();

describe('tool definitions', () => {
   it.each(MARKUP_TOOLS.map((tool) => tool.definition))(
      '$name stays within the listed-definition guideline',
      (definition) => {
         /** @type {number} The serialized bytes of name, description and schema; Wiretap's listed form is no larger. */
         const bytes = ENCODER.encode(
            JSON.stringify({
               name: `wiretap-markup__${definition.name}`,
               description: definition.description,
               inputSchema: definition.inputSchema,
            }),
         ).length;
         expect(bytes).toBeLessThanOrEqual(DEFINITION_MAX_BYTES);
      },
   );

   it.each(MARKUP_TOOLS.map((tool) => tool.definition))(
      '$name has a description within the target length',
      (definition) => {
         expect(definition.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX_CHARS);
      },
   );
});
