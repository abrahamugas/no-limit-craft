/*
 * The rockets of Rocket Fists.
 *
 * What: every kind of rocket with its balanced numbers. All of them fly straight and explode like a grenade.
 * How: ROCKET_TYPES are the three that Z, X and C load, in that order. ROCKETS[type] is
 *     { n name, c colour of the tip, speed blocks per second, life seconds until it blows up by itself,
 *       size and wide of the model, reach of the explosion in blocks, crater radius of the hole, dmg to creatures, hurt to players }
 *     reload   seconds between two shots
 *     pause    a friend's rockets of this kind count at most once in so many seconds
 *   Damage grows with the level of the power, like that of every move.
 * Exports: ROCKETS, ROCKET_TYPES, ROCKETS_HURT_PLAYERS.
 * Careful: the names of the kinds are sent to friends, so never rename them.
 */

/** Players in survival and adventure mode can be hurt by rockets. */
export const ROCKETS_HURT_PLAYERS = true;

export const ROCKET_TYPES = ['quick', 'middle', 'heavy'];

export const ROCKETS = {
  quick: {
    n: 'Quick rocket',
    c: '#c8962f',
    speed: 46,
    life: 2.5,
    size: 0.6,
    wide: 0.17,
    reach: 2.5,
    crater: 1.6,
    dmg: 4,
    hurt: 2.5,
    reload: 0.6,
    pause: 0.2,
  },
  middle: {
    n: 'Grenade rocket',
    c: '#b2402e',
    speed: 32,
    life: 3.5,
    size: 0.85,
    wide: 0.24,
    reach: 4,
    crater: 2.1,
    dmg: 7,
    hurt: 4.5,
    reload: 1.2,
    pause: 0.4,
  },
  heavy: {
    n: 'Heavy rocket',
    c: '#3f86a6',
    speed: 18,
    life: 5,
    size: 1.25,
    wide: 0.32,
    reach: 6,
    crater: 3.1,
    dmg: 11,
    hurt: 7,
    reload: 2.4,
    pause: 0.8,
  },
  giant: {
    n: 'Giant rocket',
    c: '#b2402e',
    speed: 30,
    life: 5,
    size: 4.2,
    wide: 0.24,
    reach: 11,
    crater: 6,
    dmg: 12,
    hurt: 10,
    pause: 25,
  },
};
