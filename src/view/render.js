import { pointAtOffset, polylineLength, slicePolyline } from '~/draft/geometry.js';
import { latticeLines, latticeStep, MARGIN_LEFT, MARGIN_TOP } from '~/view/plan.js';
import { KIND_COLORS, wallKind } from '~/view/walls.js';

/** @type {string} The fill of map area outside the scene rectangle. */
const OUTSIDE_FILL = '#999999';

/** @type {string} The lattice line colour. */
const LATTICE_COLOR = 'rgba(255, 0, 255, 0.45)';

/** @type {number[]} The dash pattern of a low-confidence run, in image px. */
const LOW_CONFIDENCE_DASH = [
   8,
   6,
];

/** @type {number} The line width of a run or a wall, in image px. */
const RUN_WIDTH = 3;

/** @type {number} The line width of an opening, in image px. */
const OPENING_WIDTH = 5;

/**
 * Test whether a box crosses a region; touching counts.
 * @param {{ x: number, y: number, width: number, height: number }} region - The scene region being shown.
 * @param {number[]} points - A flat point list; its bounding box is tested.
 * @returns {boolean} True when the bounding box overlaps the region.
 */
function crossesRegion(region, points) {
   /** @type {number[]} The x values. */
   const xs = points.filter((_, index) => index % 2 === 0);
   /** @type {number[]} The y values. */
   const ys = points.filter((_, index) => index % 2 === 1);
   return Math.max(...xs) >= region.x
      && Math.min(...xs) <= region.x + region.width
      && Math.max(...ys) >= region.y
      && Math.min(...ys) <= region.y + region.height;
}

/**
 * Pick the runs that cross a region.
 * @param {object[]} runs - The draft runs.
 * @param {{ x: number, y: number, width: number, height: number }} region - The scene region being shown.
 * @returns {object[]} The runs whose points cross the region.
 */
export function visibleRuns(runs, region) {
   return runs.filter((run) => crossesRegion(region, run.points));
}

/**
 * Pick the walls that cross a region, each with its 1-based position among the level's walls.
 * @param {object[]} walls - The level's walls, as `wallsOnLevel` returns them.
 * @param {{ x: number, y: number, width: number, height: number }} region - The scene region being shown.
 * @returns {{ wall: object, n: number }[]} The walls whose segment crosses the region, numbered.
 */
export function visibleWalls(walls, region) {
   return walls
      .map((wall, index) => ({
         wall,
         n: index + 1,
      }))
      .filter((entry) => crossesRegion(region, entry.wall.c));
}

/**
 * Draw a label on a white box centred on a point.
 * @param {CanvasRenderingContext2D} pen - The drawing context.
 * @param {string} text - The label text drawn in the box.
 * @param {number} x - The centre x in image px.
 * @param {number} y - The centre y in image px.
 * @returns {void}
 */
function drawLabel(pen, text, x, y) {
   pen.font = 'bold 11px sans-serif';
   pen.textAlign = 'center';
   pen.textBaseline = 'middle';
   /** @type {number} The box width. */
   const width = pen.measureText(text).width + 4;
   pen.fillStyle = '#ffffff';
   pen.fillRect(x - width / 2, y - 7, width, 14);
   pen.fillStyle = '#000000';
   pen.fillText(text, x, y);
}

/**
 * Draw a polyline.
 * @param {CanvasRenderingContext2D} pen - The drawing context.
 * @param {number[]} points - The flat scene points.
 * @param {(x: number, y: number) => [number, number]} toImage - Maps a scene point to image px.
 * @returns {void}
 */
function strokePolyline(pen, points, toImage) {
   pen.beginPath();
   for (let i = 0; i < points.length; i += 2) {
      /** @type {[number, number]} The image point. */
      const [x, y] = toImage(points[i], points[i + 1]);
      if (i === 0) {
         pen.moveTo(x, y);
      } else {
         pen.lineTo(x, y);
      }
   }
   pen.stroke();
}

/**
 * Draw the draft's runs and openings with their labels.
 * @param {CanvasRenderingContext2D} pen - The drawing context.
 * @param {object[]} runs - The runs that cross the region.
 * @param {(x: number, y: number) => [number, number]} toImage - Maps a scene point to image px.
 * @returns {void}
 */
function drawRuns(pen, runs, toImage) {
   for (const run of runs) {
      pen.strokeStyle = KIND_COLORS[run.kind];
      pen.lineWidth = RUN_WIDTH;
      pen.setLineDash(run.confidence === 'low' ? LOW_CONFIDENCE_DASH : []);
      strokePolyline(pen, run.points, toImage);
      pen.setLineDash([]);
      pen.lineWidth = OPENING_WIDTH;
      for (const opening of run.openings) {
         pen.strokeStyle = KIND_COLORS[opening.kind];
         strokePolyline(pen, slicePolyline(run.points, opening.from, opening.to), toImage);
      }
   }
   for (const run of runs) {
      /** @type {{ x: number, y: number }} The middle of the run. */
      const middle = pointAtOffset(run.points, polylineLength(run.points) / 2);
      drawLabel(pen, run.id, ...toImage(middle.x, middle.y));
      for (const opening of run.openings) {
         /** @type {{ x: number, y: number }} The middle of the opening. */
         const spot = pointAtOffset(run.points, (opening.from + opening.to) / 2);
         drawLabel(pen, opening.id, ...toImage(spot.x, spot.y));
      }
   }
}

/**
 * Draw the scene walls with their numbers.
 * @param {CanvasRenderingContext2D} pen - The drawing context.
 * @param {{ wall: object, n: number }[]} walls - The numbered walls that cross the region.
 * @param {(x: number, y: number) => [number, number]} toImage - Maps a scene point to image px.
 * @returns {void}
 */
function drawWalls(pen, walls, toImage) {
   pen.lineWidth = RUN_WIDTH;
   for (const { wall } of walls) {
      pen.strokeStyle = KIND_COLORS[wallKind(wall)];
      strokePolyline(pen, wall.c, toImage);
   }
   for (const { wall, n } of walls) {
      drawLabel(pen, `w${n}`, ...toImage((wall.c[0] + wall.c[2]) / 2, (wall.c[1] + wall.c[3]) / 2));
   }
}

/**
 * Draw one view: the map region with a lattice, coordinate labels in the margins and the chosen overlay.
 * @param {Document} document - The DOM document that creates the canvas.
 * @param {HTMLImageElement} image - The level background; its natural pixels fill the scene rectangle.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved map target.
 * @param {import('~/view/plan.js').Region} region - The scene region to show.
 * @param {ReturnType<typeof import('~/view/plan.js').planView>} plan - The image layout.
 * @param {{ runs?: object[], walls?: object[] }} overlay - The draft runs or the level walls to draw.
 * @returns {HTMLCanvasElement} The finished canvas.
 */
export function drawView(document, image, target, region, plan, overlay) {
   /** @type {HTMLCanvasElement} The canvas the view is drawn on. */
   const canvas = document.createElement('canvas');
   canvas.width = plan.imageWidth;
   canvas.height = plan.imageHeight;
   /** @type {CanvasRenderingContext2D} The drawing context. */
   const pen = canvas.getContext('2d');
   pen.fillStyle = '#ffffff';
   pen.fillRect(0, 0, plan.imageWidth, plan.imageHeight);
   /**
    * Map a scene point to image px.
    * @param {number} x - The scene x.
    * @param {number} y - The scene y.
    * @returns {[number, number]} The image x and y.
    */
   const toImage = (x, y) => [
      MARGIN_LEFT + (x - region.x) * plan.scale,
      MARGIN_TOP + (y - region.y) * plan.scale,
   ];
   /** @type {{ x: number, y: number, width: number, height: number }} The scene rectangle. */
   const rect = target.rect;
   pen.save();
   pen.beginPath();
   pen.rect(MARGIN_LEFT, MARGIN_TOP, plan.mapWidth, plan.mapHeight);
   pen.clip();
   pen.fillStyle = OUTSIDE_FILL;
   pen.fillRect(MARGIN_LEFT, MARGIN_TOP, plan.mapWidth, plan.mapHeight);
   /** @type {number} The left edge of the part of the region inside the rectangle. */
   const left = Math.max(region.x, rect.x);
   /** @type {number} The top edge of that part. */
   const top = Math.max(region.y, rect.y);
   /** @type {number} The right edge of that part. */
   const right = Math.min(region.x + region.width, rect.x + rect.width);
   /** @type {number} The bottom edge of that part. */
   const bottom = Math.min(region.y + region.height, rect.y + rect.height);
   if (right > left && bottom > top) {
      /** @type {number} Natural image px per scene px, horizontally. */
      const sx = image.naturalWidth / rect.width;
      /** @type {number} Natural image px per scene px, vertically. */
      const sy = image.naturalHeight / rect.height;
      /** @type {[number, number]} The destination corner. */
      const [dx, dy] = toImage(left, top);
      pen.drawImage(
         image,
         (left - rect.x) * sx,
         (top - rect.y) * sy,
         (right - left) * sx,
         (bottom - top) * sy,
         dx,
         dy,
         (right - left) * plan.scale,
         (bottom - top) * plan.scale,
      );
   }
   /** @type {number} The lattice spacing in scene px. */
   const step = latticeStep(region);
   /** @type {number[]} The vertical lattice line coordinates. */
   const columns = latticeLines(region.x, region.width, step);
   /** @type {number[]} The horizontal lattice line coordinates. */
   const rows = latticeLines(region.y, region.height, step);
   pen.strokeStyle = LATTICE_COLOR;
   pen.lineWidth = 1;
   pen.beginPath();
   for (const x of columns) {
      /** @type {number} The line x in image px. */
      const ix = Math.round(toImage(x, 0)[0]) + 0.5;
      pen.moveTo(ix, MARGIN_TOP);
      pen.lineTo(ix, MARGIN_TOP + plan.mapHeight);
   }
   for (const y of rows) {
      /** @type {number} The line y in image px. */
      const iy = Math.round(toImage(0, y)[1]) + 0.5;
      pen.moveTo(MARGIN_LEFT, iy);
      pen.lineTo(MARGIN_LEFT + plan.mapWidth, iy);
   }
   pen.stroke();
   if (overlay.runs) {
      drawRuns(pen, visibleRuns(overlay.runs, region), toImage);
   }
   if (overlay.walls) {
      drawWalls(pen, visibleWalls(overlay.walls, region), toImage);
   }
   pen.restore();
   pen.fillStyle = '#000000';
   pen.font = '12px sans-serif';
   pen.textAlign = 'center';
   pen.textBaseline = 'alphabetic';
   for (const x of columns) {
      pen.fillText(String(x), toImage(x, 0)[0], MARGIN_TOP - 6);
   }
   pen.textAlign = 'right';
   pen.textBaseline = 'middle';
   for (const y of rows) {
      pen.fillText(String(y), MARGIN_LEFT - 4, toImage(0, y)[1]);
   }
   return canvas;
}
