/*
 * What belongs to each kind of private dimension: who lives there and what they drop.
 *
 * What: for each kind (world/pockets.js) the friendly creatures, the hostile ones of the caves, their three bosses, and the gear.
 * How: `friends`, `foes` and `bosses` are keys of CREATURES, where the same table marks them (native and part). `gear` is
 *   item keys of WEAPONS and SUITS that are marked `found`: nobody can pick, give or copy them. `spit` is the colour of
 *   what they throw.
 *   What the gear does is `fx` or `bites`: "freeze" and "slow" for whoever is hit, and "prick" for whoever hits you.
 *   PRIZES: what only that boss drops, on top of the gear (player/boss-prizes.js).
 *   TRICKS: what some of the hostile ones can do besides biting or throwing one thing:
 *     leap    jumps at you        charge  runs at you      fan  throws three at once      split  falls into two small ones
 * Exports: NATIVES, PRIZES, TRICKS, nativeOf.
 * Careful: the keys are saved with worlds. This file imports nothing, because data/creatures.js uses it.
 */
export const NATIVES = {
  frost: {
    friends: ['rimeling', 'frosthorn', 'waddlefrost', 'floekin', 'snowback'],
    foes: ['icefang', 'shardling', 'frostcoil', 'hailback', 'rimewalker'],
    bosses: ['frosttyrant', 'frostknight', 'frostmaw'],
    gear: ['w:icesword', 'w:icepick', 'a:icearmor'],
    spit: '#bdf1ff',
  },
  gloom: {
    friends: ['mosskin', 'rootling', 'capling', 'lanternsnail', 'stumpback'],
    foes: ['gloomcrawler', 'sporecaster', 'mudmaw', 'hollowbark', 'rotwing'],
    bosses: ['gloomape', 'gloomtyrant', 'gloommaw'],
    gear: ['w:rootsword', 'w:rootpick', 'a:rootarmor'],
    spit: '#ffb84a',
  },
  garden: {
    friends: ['petalkin', 'fernback', 'dewbug', 'hopleaf', 'stemstrider'],
    foes: ['bramblehound', 'thornspitter', 'vinecoil', 'stingbloom', 'burrball'],
    bosses: ['thornape', 'thornknight', 'thorntyrant'],
    gear: ['w:thornsword', 'w:thornpick', 'a:thornarmor'],
    spit: '#e94f7f',
  },
};

export const PRIZES = {
  frosttyrant: 'w:apemaul',
  frostknight: 'w:halberdice',
  frostmaw: 'w:breathbloom',
  gloomape: 'w:rotfist',
  gloomtyrant: 'w:knightshield',
  gloommaw: 'w:mawbulb',
  thornape: 'w:bramblefists',
  thornknight: 'w:roselance',
  thorntyrant: 'w:snapjaw',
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
  for (const [native, { friends, foes, bosses }] of Object.entries(NATIVES)) {
    const part = friends.includes(key)
      ? 'friend'
      : foes.includes(key)
        ? 'foe'
        : bosses.includes(key)
          ? 'boss'
          : '';
    if (part) {
      return { native, part };
    }
  }
  return null;
}
