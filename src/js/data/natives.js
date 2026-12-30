/*
 * What belongs to each kind of private dimension: who lives there and what they drop.
 *
 * What: for each kind (world/pockets.js) the friendly creatures, the hostile ones of the caves, their boss, and the gear.
 * How: `friends`, `foes` and `boss` are keys of CREATURES, where the same table marks them (native and part). `gear` is
 *   item keys of WEAPONS and SUITS that are marked `found`: nobody can pick, give or copy them. `spit` is the colour of
 *   what they throw.
 *   What the gear does is `fx` or `bites`: "freeze" and "slow" for whoever is hit, and "prick" for whoever hits you.
 * Exports: NATIVES, nativeOf.
 * Careful: the keys are saved with worlds. This file imports nothing, because data/creatures.js uses it.
 */
export const NATIVES = {
  frost: {
    friends: ['rimeling', 'frosthorn'],
    foes: ['icefang', 'shardling'],
    boss: 'frosttyrant',
    gear: ['w:icesword', 'w:icepick', 'a:icearmor'],
    spit: '#bdf1ff',
  },
  gloom: {
    friends: ['mosskin', 'rootling'],
    foes: ['gloomcrawler', 'sporecaster'],
    boss: 'gloomtyrant',
    gear: ['w:rootsword', 'w:rootpick', 'a:rootarmor'],
    spit: '#ffb84a',
  },
  garden: {
    friends: ['petalkin', 'fernback'],
    foes: ['bramblehound', 'thornspitter'],
    boss: 'thorntyrant',
    gear: ['w:thornsword', 'w:thornpick', 'a:thornarmor'],
    spit: '#e94f7f',
  },
};

/** { native kind of dimension, part 'friend', 'foe' or 'boss' } of a creature key, or null. */
export function nativeOf(key) {
  for (const [native, { friends, foes, boss }] of Object.entries(NATIVES)) {
    const part = friends.includes(key) ? 'friend' : foes.includes(key) ? 'foe' : key === boss ? 'boss' : '';
    if (part) {
      return { native, part };
    }
  }
  return null;
}
