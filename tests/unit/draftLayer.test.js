import { describe, it, expect } from 'vitest';
import { drawDraft } from '~/view/draftLayer.js';
import { KIND_COLORS } from '~/view/walls.js';

/**
 * Build a draft with one wall run holding one door, and one stairs link.
 * @returns {object} The draft: run `r1` with opening `o1`, link `k1`.
 */
function makeDraft() {
   return {
      runs: [{
         id: 'r1',
         kind: 'wall',
         points: [
            300,
            300,
            600,
            300,
         ],
         openings: [{
            id: 'o1',
            from: 100,
            to: 150,
            kind: 'door',
         }],
      }],
      links: [{
         id: 'k1',
         kind: 'stairs',
         points: [
            100,
            100,
            200,
            100,
            150,
            200,
         ],
         levels: [
            'L1',
            'L2',
         ],
      }],
      nextRun: 2,
      nextOpening: 2,
      nextLink: 2,
   };
}

/** @type {{ toImage: Function, region: number[], scale: number }} A transform at half size with label margins. */
const TRANSFORM = {
   toImage: (x, y) => [
      x / 2 + 44,
      y / 2 + 20,
   ],
   region: [
      0,
      0,
      2000,
      1600,
   ],
   scale: 0.5,
};

/**
 * Build a recording fake of the 2D context calls the draft layer makes.
 * @returns {{ context: object, strokes: object[], texts: string[] }} The fake context, each stroke it recorded (its
 * style, width, image points and whether the path was closed) and each text it filled, in order.
 */
function recordingContext() {
   /** @type {object[]} The strokes, in order. */
   const strokes = [];
   /** @type {string[]} The filled texts, in order. */
   const texts = [];
   /** @type {number[][]} The points of the current path. */
   let path = [];
   /** @type {boolean} Whether the current path was closed. */
   let closed = false;
   /** @type {object} The fake context. */
   const context = {
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: '',
      textBaseline: '',
      beginPath() {
         path = [];
         closed = false;
      },
      moveTo(x, y) {
         path.push([
            x,
            y,
         ]);
      },
      lineTo(x, y) {
         path.push([
            x,
            y,
         ]);
      },
      closePath() {
         closed = true;
      },
      stroke() {
         strokes.push({
            strokeStyle: context.strokeStyle,
            lineWidth: context.lineWidth,
            points: path.map((point) => [...point]),
            closed,
         });
      },
      fillRect() {},
      fillText(text) {
         texts.push(String(text));
      },
      measureText: () => ({ width: 10 }),
      save() {},
      restore() {},
   };
   return {
      context,
      strokes,
      texts,
   };
}

/**
 * Map flat scene coordinates to image points through the test transform.
 * @param {number[]} points - Flat scene coordinates.
 * @returns {number[][]} The image points, one pair per scene point.
 */
function toImagePoints(points) {
   /** @type {number[][]} The image points. */
   const out = [];
   for (let index = 0; index < points.length; index += 2) {
      out.push(TRANSFORM.toImage(points[index], points[index + 1]));
   }
   return out;
}

describe('drawDraft', () => {
   it('strokes each run in its kind colour and each opening in its kind colour', () => {
      /** @type {{ context: object, strokes: object[] }} The recording context. */
      const fake = recordingContext();
      drawDraft(fake.context, TRANSFORM, makeDraft());
      /** @type {number} The index of the run stroke. */
      const runIndex = fake.strokes.findIndex((stroke) => stroke.strokeStyle === KIND_COLORS.wall);
      expect(runIndex).toBeGreaterThanOrEqual(0);
      expect(fake.strokes[runIndex].points).toEqual(toImagePoints(makeDraft().runs[0].points));
      /** @type {number} The index of the opening stroke. */
      const openingIndex = fake.strokes.findIndex((stroke) => stroke.strokeStyle === KIND_COLORS.door);
      expect(openingIndex).toBeGreaterThan(runIndex);
      expect(fake.strokes[openingIndex].lineWidth).toBeGreaterThan(fake.strokes[runIndex].lineWidth);
   });

   it('strokes each link as a closed outline in the link colour', () => {
      /** @type {{ context: object, strokes: object[] }} The recording context. */
      const fake = recordingContext();
      drawDraft(fake.context, TRANSFORM, makeDraft());
      /** @type {object[]} The strokes in the link colour. */
      const linkStrokes = fake.strokes.filter((stroke) => stroke.strokeStyle === KIND_COLORS.link);
      expect(KIND_COLORS.link).toBeDefined();
      expect(linkStrokes).toHaveLength(1);
      expect(linkStrokes[0].closed).toBe(true);
      expect(linkStrokes[0].points).toEqual(toImagePoints(makeDraft().links[0].points));
   });

   it('labels every run, opening and link with its id', () => {
      /** @type {{ context: object, texts: string[] }} The recording context. */
      const fake = recordingContext();
      drawDraft(fake.context, TRANSFORM, makeDraft());
      expect(fake.texts).toEqual(expect.arrayContaining([
         'r1',
         'o1',
         'k1',
      ]));
   });

   it('draws nothing for an undefined draft', () => {
      /** @type {{ context: object, strokes: object[], texts: string[] }} The recording context. */
      const fake = recordingContext();
      drawDraft(fake.context, TRANSFORM, undefined);
      expect(fake.strokes).toEqual([]);
      expect(fake.texts).toEqual([]);
   });
});
