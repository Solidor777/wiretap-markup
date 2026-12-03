/** @type {object} The schema of the optional `scene` argument: a scene id. */
export const SCENE_ARG = {
   type: 'string',
   minLength: 1,
   maxLength: 64,
};

/** @type {object} The schema of the optional `level` argument: a level id. */
export const LEVEL_ARG = {
   type: 'string',
   minLength: 1,
   maxLength: 64,
};
