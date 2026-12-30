/*
 * What belongs to each kind of private dimension: who lives there and what they drop.
 *
 * What: for each kind (world/pockets.js) the friendly creatures, the hostile ones of the caves, their boss, and the gear.
 * How: `friends`, `foes` and `boss` are keys of CREATURES, where the same table marks them (native and part). `gear` is
 *   item keys of WEAPONS and SUITS that are marked `found`: nobody can pick, give or copy them. `spit` is the colour of
 *   what they throw.
 *   What the gear does is `fx` or `bites`: "freeze" and "slow" for whoever is hit, and "prick" for whoever hits you.
 *   `prize` is what only that boss drops, on top of the gear (player/boss-prizes.js).
 *   TRICKS: what some of the hostile ones can do besides biting or throwing one thing:
 *     leap    jumps at you        charge  runs at you      fan  throws three at once      split  falls into two small ones
 * Exports: NATIVES, TRICKS, nativeOf.
 * Careful: the keys are saved with worlds. This file imports nothing, because data/creatures.js uses it.
 */
export const NATIVES = {
  frost: {
    friends: ['rimeling', 'frosthorn', 'waddlefrost', 'floekin', 'snowback'],
    foes: ['icefang', 'shardling', 'frostcoil', 'hailback', 'rimewalker'],
    boss: 'frosttyrant',
    gear: ['w:icesword', 'w:icepick', 'a:icearmor'],
    prize: 'w:apemaul',
    spit: '#bdf1ff',
  },
  gloom: {
    friends: ['mosskin', 'rootling', 'capling', 'lanternsnail', 'stumpback'],
    foes: ['gloomcrawler', 'sporecaster', 'mudmaw', 'hollowbark', 'rotwing'],
    boss: 'gloomtyrant',
    gear: ['w:rootsword', 'w:rootpick', 'a:rootarmor'],
    prize: 'w:knightshield',
    spit: '#ffb84a',
  },
  garden: {
    friends: ['petalkin', 'fernback', 'dewbug', 'hopleaf', 'stemstrider'],
    foes: ['bramblehound', 'thornspitter', 'vinecoil', 'stingbloom', 'burrball'],
    boss: 'thorntyrant',
    gear: ['w:thornsword', 'w:thornpick', 'a:thornarmor'],
    prize: 'w:snapjaw',
    spit: '#e94f7f',
  },
};

export const TRICKS = {
  icefang: 'leap',
  hailback: 'fan',
  rimewalker: 'charge',
  mudmaw: 'leap',
  hollowbark: 'charge',
  vinecoil: 'leap',
  stingbloom: 'fan',
  burrball: 'split',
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
