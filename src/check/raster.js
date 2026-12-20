/**
 * A coarse occupancy grid over the scene rectangle. Blocking pieces are rasterized with Bresenham's line algorithm
 * (Bresenham, "Algorithm for computer control of a digital plotter", IBM Systems Journal 4(1), 1965); its lines are
 * 8-connected, so a 4-connected flood fill cannot cross one. Connected components are labelled with a 4-neighbour
 * flood fill (the standard connected-component labelling of Rosenfeld and Pfaltz, "Sequential operations in digital
 * picture processing", JACM 13(4), 1966).
 */

/**
 * @typedef {object} Raster
 * @property {number} x - The scene x of the grid's left edge.
 * @property {number} y - The scene y of the grid's top edge.
 * @property {number} cell - The cell side in scene px.
 * @property {number} columns - The cell columns; one more than the rectangle holds, so the right edge has a cell.
 * @property {number} rows - The cell rows; one more than the rectangle holds, so the bottom edge has a cell.
 * @property {Uint8Array} blocked - One byte per cell, row by row; 1 where a blocking piece passes.
 */

/** @type {number} The most cells a raster holds; the cell side doubles until the grid fits. */
export const MAX_CELLS = 2000000;
/** @type {number} The smallest cell side in scene px. */
const CELL_MIN = 4;
/** @type {number} The cell side as a share of the space size: a quarter space. */
const CELL_PER_SPACE = 4;

/**
 * Create an empty raster over a rectangle.
 * @param {{ x: number, y: number, width: number, height: number }} rect - The scene rectangle in scene px.
 * @param {number} gridSize - The scene's pixels per space.
 * @returns {Raster} The raster, nothing blocked. The cell is a quarter space, at least 4 px, doubled until
 * columns * rows is at most `MAX_CELLS`.
 */
export function createRaster(rect, gridSize) {
   /** @type {number} The cell side in px. */
   let cell = Math.max(CELL_MIN, Math.round(gridSize / CELL_PER_SPACE));
   /** @type {number} The columns at this cell side. */
   let columns = Math.floor(rect.width / cell) + 1;
   /** @type {number} The rows at this cell side. */
   let rows = Math.floor(rect.height / cell) + 1;
   while (columns * rows > MAX_CELLS) {
      cell *= 2;
      columns = Math.floor(rect.width / cell) + 1;
      rows = Math.floor(rect.height / cell) + 1;
   }
   return {
      x: rect.x,
      y: rect.y,
      cell,
      columns,
      rows,
      blocked: new Uint8Array(columns * rows),
   };
}

/**
 * Find the cell that holds a scene point.
 * @param {Raster} raster - The raster whose origin and cell side convert the point to a cell.
 * @param {number} x - The scene x.
 * @param {number} y - The scene y.
 * @returns {number} The cell index (row * columns + column), or -1 when the point is outside the raster.
 */
export function cellAt(raster, x, y) {
   /** @type {number} The column from the left edge; out of range when the point is off the grid. */
   const column = Math.floor((x - raster.x) / raster.cell);
   /** @type {number} The row from the top edge; out of range when the point is off the grid. */
   const row = Math.floor((y - raster.y) / raster.cell);
   if (column < 0 || column >= raster.columns || row < 0 || row >= raster.rows) {
      return -1;
   }
   return row * raster.columns + column;
}

/**
 * Block the cells a segment passes through. Cells outside the raster are skipped, and so are the cells for which
 * `keepOpen` returns true: a cell another segment already blocked stays blocked.
 * @param {Raster} raster - The raster that is changed.
 * @param {number} x0 - The scene x of the start.
 * @param {number} y0 - The scene y of the start.
 * @param {number} x1 - The scene x of the end.
 * @param {number} y1 - The scene y of the end.
 * @param {(index: number, column: number, row: number) => boolean} [keepOpen] - Tells whether this segment leaves a
 * cell, given by its index, column and row, unblocked.
 * @returns {void}
 */
export function blockSegment(raster, x0, y0, x1, y1, keepOpen) {
   /** @type {number} The current column. */
   let column = Math.floor((x0 - raster.x) / raster.cell);
   /** @type {number} The current row. */
   let row = Math.floor((y0 - raster.y) / raster.cell);
   /** @type {number} The column holding the segment's end point, where the walk stops. */
   const lastColumn = Math.floor((x1 - raster.x) / raster.cell);
   /** @type {number} The row holding the segment's end point, where the walk stops. */
   const lastRow = Math.floor((y1 - raster.y) / raster.cell);
   /** @type {number} The absolute column distance. */
   const dx = Math.abs(lastColumn - column);
   /** @type {number} The negated absolute row distance. */
   const dy = -Math.abs(lastRow - row);
   /** @type {number} The column step. */
   const stepX = column < lastColumn ? 1 : -1;
   /** @type {number} The row step. */
   const stepY = row < lastRow ? 1 : -1;
   /** @type {number} The running error term. */
   let error = dx + dy;
   for (;;) {
      if (
         column >= 0 &&
         column < raster.columns &&
         row >= 0 &&
         row < raster.rows &&
         !keepOpen?.(row * raster.columns + column, column, row)
      ) {
         raster.blocked[row * raster.columns + column] = 1;
      }
      if (column === lastColumn && row === lastRow) {
         return;
      }
      /** @type {number} Twice the error, compared against both distances. */
      const doubled = 2 * error;
      if (doubled >= dy) {
         error += dy;
         column += stepX;
      }
      if (doubled <= dx) {
         error += dx;
         row += stepY;
      }
   }
}

/**
 * Label the 4-connected components of the open cells.
 * @param {Raster} raster - The raster whose unblocked cells are labelled; blocked cells are left at -1.
 * @returns {{ labels: Int32Array, sizes: number[], touchesBorder: boolean[] }} The label of each cell (-1 for a
 * blocked cell, else the component index), each component's cell count and whether it holds a cell of the raster's
 * outer ring.
 */
export function components(raster) {
   /** @type {Int32Array} The component index per cell; -1 for blocked, -2 while not yet visited. */
   const labels = new Int32Array(raster.blocked.length);
   for (let i = 0; i < labels.length; i += 1) {
      labels[i] = raster.blocked[i] === 1 ? -1 : -2;
   }
   /** @type {number[]} The cell count per component. */
   const sizes = [];
   /** @type {boolean[]} Whether each component touches the raster border. */
   const touchesBorder = [];
   /** @type {Int32Array} The flood fill's stack of cell indexes. */
   const stack = new Int32Array(labels.length);
   for (let start = 0; start < labels.length; start += 1) {
      if (labels[start] !== -2) {
         continue;
      }
      /** @type {number} The new component's index. */
      const label = sizes.length;
      /** @type {number} The cells in the component so far. */
      let size = 0;
      /** @type {boolean} Whether a border cell was seen. */
      let border = false;
      /** @type {number} The stack height. */
      let top = 0;
      stack[top] = start;
      top += 1;
      labels[start] = label;
      while (top > 0) {
         top -= 1;
         /** @type {number} The cell being expanded. */
         const index = stack[top];
         /** @type {number} The popped cell's column, counted from the raster's left edge. */
         const column = index % raster.columns;
         /** @type {number} The popped cell's row, counted from the raster's top edge. */
         const row = (index - column) / raster.columns;
         size += 1;
         if (column === 0 || row === 0 || column === raster.columns - 1 || row === raster.rows - 1) {
            border = true;
         }
         // The four neighbours are checked inline: this loop runs once per open cell.
         if (column > 0 && labels[index - 1] === -2) {
            labels[index - 1] = label;
            stack[top] = index - 1;
            top += 1;
         }
         if (column < raster.columns - 1 && labels[index + 1] === -2) {
            labels[index + 1] = label;
            stack[top] = index + 1;
            top += 1;
         }
         if (row > 0 && labels[index - raster.columns] === -2) {
            labels[index - raster.columns] = label;
            stack[top] = index - raster.columns;
            top += 1;
         }
         if (row < raster.rows - 1 && labels[index + raster.columns] === -2) {
            labels[index + raster.columns] = label;
            stack[top] = index + raster.columns;
            top += 1;
         }
      }
      sizes.push(size);
      touchesBorder.push(border);
   }
   return {
      labels,
      sizes,
      touchesBorder,
   };
}
