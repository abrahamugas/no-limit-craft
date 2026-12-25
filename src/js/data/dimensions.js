/*
 * Dimensions.
 *
 * What: the other places a world has besides home. Each has a shrine that gives its own power.
 * How: `terrain` picks the generation rules in world/terrain.js, `powers` are keys of POWERS in
 *   data/powers.js, `words` finds the dimension in a typed command, `sky` is [zenith, horizon].
 * Exports: DIMENSIONS, findDimension.
 * Careful: keys are saved with the world. "home" is the world itself and must stay first.
 */
export const DIMENSIONS = {
  home: { n: 'Home', words: /\b(home|normal|main|over ?world|start)\b/ },
  emberdeep: {
    n: 'Emberdeep',
    terrain: 'ember',
    powers: ['fire'],
    words: /\b(ember ?deep|ember|fire|lava)\b/,
    note: 'Dark stone and lava. Its shrine gives fire.',
    sky: ['#3a1f24', '#a8512e'],
  },
  frosthold: {
    n: 'Frosthold',
    terrain: 'frost',
    powers: ['ice'],
    words: /\b(frost ?hold|frost|ice|snow)\b/,
    note: 'Frozen peaks and icy lakes. Its shrine gives ice.',
    sky: ['#5f8fb8', '#dfeaf2'],
  },
  skyreach: {
    n: 'Skyreach',
    terrain: 'dream',
    powers: ['wind'],
    words: /\b(sky ?reach|sky|wind|air|cloud)\b/,
    note: 'Floating islands and light gravity. Its shrine gives wind.',
    sky: ['#4c86c8', '#f1e6d2'],
  },
  tidehollow: {
    n: 'Tidehollow',
    terrain: 'tide',
    powers: ['water'],
    words: /\b(tide ?hollow|tide|water|sea|ocean)\b/,
    note: 'Small sandy islets in an endless sea. Its shrine gives water.',
    sky: ['#2b6f8f', '#bfe0dc'],
  },
  stoneheart: {
    n: 'Stoneheart',
    terrain: 'peaks',
    powers: ['earth'],
    words: /\b(stone ?heart|stone|earth|rock|mountain)\b/,
    note: 'Towers of bare rock and gem veins. Its shrine gives earth.',
    sky: ['#7a7a80', '#d8cbb4'],
  },
  umbra: {
    n: 'Umbra',
    terrain: 'umbra',
    powers: ['shadow', 'gloomroot'],
    words: /\b(umbra|shadow|dark(ness)?|gloom)\b/,
    note: 'Always dusk, covered in Gloomroot. Its shrine gives shadow, and Gloomroot to a headmaster.',
    sky: ['#0d0a18', '#2c2440'],
  },
};

/** The dimension key a sentence names, or null. */
export const findDimension = (text) =>
  Object.keys(DIMENSIONS).find((key) => key !== 'home' && DIMENSIONS[key].words.test(text)) ||
  (DIMENSIONS.home.words.test(text) ? 'home' : null);
