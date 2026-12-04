import { describe, it, expect } from 'vitest';
import { coreWriter, foundryWriter } from '~/auto/writers.js';

describe('foundryWriter', () => {
   it('creates and deletes walls through the scene by id', async () => {
      /** @type {object[]} The scene calls recorded in order. */
      const calls = [];
      /** @type {object} A recording scene. */
      const scene = {
         async createEmbeddedDocuments(...args) {
            calls.push(['create', ...args]);
         },
         async deleteEmbeddedDocuments(...args) {
            calls.push(['delete', ...args]);
         },
      };
      /** @type {object} The writer over the fake scene. */
      const writer = foundryWriter(scene);
      await writer.create([{ c: [
         0,
         0,
         1,
         1,
      ] }]);
      await writer.remove([
         { id: 'a' },
         { id: 'b' },
      ]);
      expect(calls).toEqual([
         [
            'create',
            'Wall',
            [{ c: [
               0,
               0,
               1,
               1,
            ] }],
         ],
         [
            'delete',
            'Wall',
            [
               'a',
               'b',
            ],
         ],
      ]);
   });
});

describe('coreWriter', () => {
   it('creates with the scene uuid and deletes by uuid with the reason', async () => {
      /** @type {object[]} The core calls recorded in order. */
      const calls = [];
      /** @type {object} A recording core. */
      const core = {
         async createDocuments(input) {
            calls.push(['create', input]);
         },
         async deleteDocuments(input) {
            calls.push(['delete', input]);
         },
      };
      /** @type {object} The writer over the fake core. */
      const writer = coreWriter(core, { uuid: 'Scene.S1' }, 'Because.');
      await writer.create([{ c: [
         0,
         0,
         1,
         1,
      ] }]);
      await writer.remove([{ uuid: 'Scene.S1.Wall.a' }]);
      expect(calls).toEqual([
         [
            'create',
            {
               documentName: 'Wall',
               parentUuid: 'Scene.S1',
               data: [{ c: [
                  0,
                  0,
                  1,
                  1,
               ] }],
            },
         ],
         [
            'delete',
            {
               uuids: ['Scene.S1.Wall.a'],
               reason: 'Because.',
            },
         ],
      ]);
   });
});
