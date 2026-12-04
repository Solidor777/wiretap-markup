import { mapAutoWallsTool } from '~/tools/mapAutoWalls.js';
import { mapCheckTool } from '~/tools/mapCheck.js';
import { mapCommitTool } from '~/tools/mapCommit.js';
import { mapEditTool } from '~/tools/mapEdit.js';
import { mapViewTool } from '~/tools/mapView.js';

/** @typedef {{ definition: object, handler: (args: object, ctx: object) => Promise<unknown> }} MarkupTool */

/** @type {MarkupTool[]} The tools this module registers, in registration order. */
export const MARKUP_TOOLS = [
   mapViewTool,
   mapEditTool,
   mapCheckTool,
   mapCommitTool,
   mapAutoWallsTool,
];
