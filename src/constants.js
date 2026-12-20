/** @type {string} The module id. */
export const MODULE_ID = 'wiretap-markup';

/** @type {string} The flag scope the module marks its own documents with. */
export const FLAG_SCOPE = 'wiretap-markup';

/** @type {string} The flag source of walls that auto walls placed. */
export const AUTO_SOURCE = 'auto';

/** @type {string} The key of the Default window style world setting. */
export const SETTING_WINDOW_STYLE = 'windowStyle';

/** @type {readonly string[]} The values of the Default window style setting. */
export const WINDOW_STYLES = [
   'clear',
   'closeup',
   'mixed',
];

/** @type {string} The Default window style when none is stored. */
export const WINDOW_STYLE_DEFAULT = 'mixed';

/** @type {string} The key of the Merge tolerance world setting. */
export const SETTING_MERGE_TOLERANCE = 'mergeTolerance';

/** @type {number} The Merge tolerance in grid spaces when none, or a value out of range, is stored. */
export const MERGE_TOLERANCE_DEFAULT = 0.5;

/** @type {number} The largest Merge tolerance in grid spaces. */
export const MERGE_TOLERANCE_MAX = 5;

/** @type {number} The most hand-made walls a commit leaves unasked about. */
export const OTHER_WALLS_ASK_LIMIT = 20;

/** @type {number} The Wiretap plugin API version this module supports. */
export const SUPPORTED_API_VERSION = 1;
