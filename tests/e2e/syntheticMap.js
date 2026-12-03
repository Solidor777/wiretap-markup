import fs from 'node:fs';
import path from 'node:path';
import { encodePng } from '../helpers/png.js';
import { roomsMap } from '../helpers/syntheticImage.js';
import { REPO_ROOT } from './paths.js';

/**
 * Write the synthetic test map, the standard rooms map as a PNG, to `test/state/e2e-map.png` (gitignored), the file
 * Foundry serves as `modules/wiretap-markup/test/state/e2e-map.png`. Overwrites an earlier copy.
 * @returns {string} The absolute path of the written file.
 */
export function writeSyntheticMap() {
   /** @type {string} The file to write. */
   const target = path.join(REPO_ROOT, 'test', 'state', 'e2e-map.png');
   fs.mkdirSync(path.dirname(target), { recursive: true });
   fs.writeFileSync(target, encodePng(roomsMap()));
   return target;
}
