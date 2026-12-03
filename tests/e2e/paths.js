import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {string} The module repository root, derived from this file's location (tests/e2e/paths.js). */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * The Wiretap module root: `WIRETAP_ROOT` when set, otherwise the sibling `wiretap` folder. The e2e builds Wiretap
 * there and runs its gate sidecar from there.
 * @type {string}
 */
export const WIRETAP_ROOT = process.env.WIRETAP_ROOT ?? path.resolve(REPO_ROOT, '..', 'wiretap');
