/*
 * Terrain catalogue.
 *
 * What: the kinds of land a world can be made of.
 * How: each entry is [display name, one-line description]. world/terrain.js holds the matching
 *   generation rules, keyed by the same names.
 * Exports: TERRAINS.
 * Careful: terrain keys are saved with each world; unknown keys fall back to "isles".
 */
export const TERRAINS = {
  isles: ['Coral isles', 'Teal hills and coral trees in a warm sea.'],
  dunes: ['Honey dunes', 'Rolling sand, pools and crystal rocks.'],
  frost: ['Frostpeak', 'Snowy mountains and slippery lakes.'],
  ember: ['Ember valley', 'Dark stone, lava pools and glowing crystals.'],
  candy: ['Candy fields', 'Striped candy hills under a pink sky.'],
  flat: ['Flatland', 'Perfectly flat, best for big builds.'],
  dream: [
    'Dreamworld',
    'Floating islands and low gravity. Type anything you imagine and it tries to appear.',
  ],
};
