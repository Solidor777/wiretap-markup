import { MarkupError } from '~/errors.js';

/** @type {number} The longest side of the whole image, margins included, in image px. */
export const VIEW_MAX_SIDE = 1280;

/** @type {number} The label band above the map, in image px. */
export const MARGIN_TOP = 20;

/** @type {number} The label band left of the map, in image px. */
export const MARGIN_LEFT = 44;

/** @type {number[]} The lattice spacings in scene px, ascending. */
export const LATTICE_STEPS = [
   10,
   20,
   25,
   50,
   100,
   200,
   250,
   500,
   1000,
   2000,
   5000,
];

/** @type {number} The most lattice lines the step aims for along the longest side. */
const LATTICE_LINES_TARGET = 12;

/** @typedef {{ x: number, y: number, width: number, height: number }} Region */

/**
 * Pick the part of the canvas a view shows.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved map target.
 * @param {{ area?: string, region?: number[] }} args - The tool arguments; `area` defaults to `whole`.
 * @returns {Region} The region in scene coordinates.
 * @throws {MarkupError} ARGS_CONFLICT when both are given; REGION_INVALID when no area is left after clipping.
 */
export function viewRegion(target, args) {
   if (args.area !== undefined && args.region !== undefined) {
      throw new MarkupError('ARGS_CONFLICT', 'Pass area or region, not both.');
   }
   if (args.region !== undefined) {
      /** @type {number} The clipped left edge. */
      const left = Math.max(0, args.region[0]);
      /** @type {number} The clipped top edge. */
      const top = Math.max(0, args.region[1]);
      /** @type {number} The clipped right edge. */
      const right = Math.min(target.canvasSize.width, args.region[0] + args.region[2]);
      /** @type {number} The clipped bottom edge. */
      const bottom = Math.min(target.canvasSize.height, args.region[1] + args.region[3]);
      /** @type {Region} The region in whole scene px. */
      const rounded = {
         x: Math.round(left),
         y: Math.round(top),
         width: Math.round(right) - Math.round(left),
         height: Math.round(bottom) - Math.round(top),
      };
      if (rounded.width <= 0 || rounded.height <= 0) {
         throw new MarkupError('REGION_INVALID', 'The region has no area inside the canvas.');
      }
      return rounded;
   }
   /** @type {{ x: number, y: number, width: number, height: number }} The scene rectangle. */
   const rect = target.rect;
   /** @type {string} The area asked for. */
   const area = args.area ?? 'whole';
   if (area === 'whole') {
      return { ...rect };
   }
   /** @type {number} The quarter width: half the rectangle plus one space, clipped to the rectangle. */
   const width = Math.min(rect.width, rect.width / 2 + target.gridSize);
   /** @type {number} The quarter height, clipped the same way. */
   const height = Math.min(rect.height, rect.height / 2 + target.gridSize);
   return {
      x: area.endsWith('e') ? rect.x + rect.width - width : rect.x,
      y: area.startsWith('s') ? rect.y + rect.height - height : rect.y,
      width,
      height,
   };
}

/**
 * Fit a region and its label margins into the image size bound.
 * @param {Region} region - The region to show.
 * @param {number} [factor] - A further shrink factor, 1 or less.
 * @returns {{ scale: number, mapWidth: number, mapHeight: number, imageWidth: number, imageHeight: number }} The
 * image px per scene px, the map size and the whole image size in image px.
 */
export function planView(region, factor = 1) {
   /** @type {number} Image px per scene px; a view is never enlarged past 1. */
   const scale = factor * Math.min(
      1,
      (VIEW_MAX_SIDE - MARGIN_LEFT) / region.width,
      (VIEW_MAX_SIDE - MARGIN_TOP) / region.height,
   );
   /** @type {number} The map width in image px. */
   const mapWidth = Math.round(region.width * scale);
   /** @type {number} The map height in image px. */
   const mapHeight = Math.round(region.height * scale);
   return {
      scale,
      mapWidth,
      mapHeight,
      imageWidth: mapWidth + MARGIN_LEFT,
      imageHeight: mapHeight + MARGIN_TOP,
   };
}

/**
 * Pick the lattice spacing: the smallest listed step of at least a twelfth of the longest side.
 * @param {{ width: number, height: number }} region - The region to show.
 * @returns {number} The spacing in scene px.
 */
export function latticeStep(region) {
   /** @type {number} The smallest acceptable spacing. */
   const wanted = Math.max(region.width, region.height) / LATTICE_LINES_TARGET;
   return LATTICE_STEPS.find((step) => step >= wanted) ?? LATTICE_STEPS[LATTICE_STEPS.length - 1];
}

/**
 * List the lattice coordinates inside a span.
 * @param {number} start - The span start in scene px.
 * @param {number} length - The span length in scene px.
 * @param {number} step - The lattice spacing in scene px.
 * @returns {number[]} The multiples of `step` from `start` to `start + length`, ascending.
 */
export function latticeLines(start, length, step) {
   /** @type {number[]} The lattice coordinates. */
   const lines = [];
   for (let value = Math.ceil(start / step) * step; value <= start + length; value += step) {
      lines.push(value);
   }
   return lines;
}
