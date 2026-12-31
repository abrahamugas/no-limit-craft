/*
 * What moves can do.
 *
 * What: every kind of power move with its balanced numbers. A power is a list of moves made of these.
 * How: a move is written as a short recipe [name, kind, effect, block]; the last two are optional.
 *   expandMove() joins a recipe with the numbers of its kind into { n, kind, wait, dmg, reach, ... }:
 *     wait  seconds between uses     dmg  damage per hit      reach  blocks      time  seconds it lasts
 *     fx    effect on creatures (entities/creatures.js)       hold   works while the key is held
 *     big   the huge fourth move, on H, only at the top level; waits a minute unless it has its own `wait`
 *     fixed the wait is the same at every level
 *     own   belongs to one built-in power and is never used for typed ones
 *     says  what it does, used to explain the kinds to Claude (player/word-lookup.js)
 *   player/move-kinds.js and player/huge-moves.js do the work, one function per kind.
 * Exports: MOVE_KINDS, MOVE_EFFECTS, MOVE_BLOCKS, expandMove, cleanMoves.
 * Careful: recipes are saved with worlds and sent to friends, so never rename a kind. cleanMoves() is the
 *   check for every recipe that comes from Claude, a save or another player: only names and choices from
 *   these lists get through, never numbers.
 */
export const MOVE_KINDS = {
  breath: { wait: 2, dmg: 4, reach: 8, fx: 'fire', says: 'a short cone out of your hands' },
  patch: {
    wait: 7,
    dmg: 3,
    reach: 4,
    time: 5,
    fx: 'fire',
    says: 'covers the ground you look at for a while',
  },
  rain: { wait: 7, dmg: 4, reach: 5, time: 4, says: 'things fall from the sky where you look' },
  twister: {
    wait: 8,
    dmg: 2,
    reach: 3.5,
    time: 4,
    fx: 'launch',
    says: 'a spinning column that travels forwards',
  },
  surf: { wait: 6, dmg: 6, reach: 18, fx: 'shove', says: 'a wide wave that rolls forwards' },
  spikes: { wait: 4, dmg: 10, reach: 14, fx: 'launch', says: 'things shoot up from the ground in a line' },
  burst: { wait: 5, dmg: 6, reach: 8, fx: 'shove', says: 'a ring that spreads out from you' },
  chain: { wait: 3, dmg: 8, reach: 20, says: 'jumps from creature to creature' },
  toss: { wait: 0.6, dmg: 6, reach: 30, says: 'throws one thing' },
  grab: { wait: 5, dmg: 3, reach: 20, time: 3, fx: 'freeze', says: 'holds one creature and heals you' },
  cage: { wait: 7, dmg: 2, reach: 24, time: 6, fx: 'freeze', build: 1, says: 'locks one creature in blocks' },
  whirl: { wait: 7, dmg: 2, reach: 8, time: 3.5, says: 'sucks creatures into the spot you look at' },
  pull: { wait: 5, dmg: 1, reach: 14, says: 'yanks creatures to you' },
  hex: { wait: 6, dmg: 1, reach: 5, fx: 'spin', says: 'puts an effect on everything where you look' },
  charm: {
    wait: 14,
    dmg: 0,
    reach: 6,
    time: 14,
    fx: 'charm',
    says: 'creatures where you look fight for you',
  },
  repel: { wait: 11, dmg: 2, reach: 5, time: 6, fx: 'shove', says: 'a bubble that keeps creatures away' },
  orbit: { wait: 9, dmg: 4, reach: 3.6, time: 6, says: 'things circle around you and hit' },
  slam: { wait: 5, dmg: 9, reach: 6, fx: 'launch', says: 'jump up and crash down' },
  ram: { wait: 4, dmg: 8, reach: 3, fx: 'shove', says: 'charge forwards and knock things over' },
  zip: { wait: 3, dmg: 9, reach: 26, says: 'appear next to the creature you look at and hit it' },
  dash: { wait: 2.5, dmg: 0, reach: 0, says: 'rush forwards and nothing hurts' },
  trail: {
    wait: 6,
    dmg: 3,
    reach: 2.4,
    time: 4,
    fx: 'fire',
    says: 'rush forwards and leave something behind',
  },
  leap: { wait: 4, dmg: 0, reach: 0, says: 'shoot up high and float down' },
  blink: { wait: 2, dmg: 0, reach: 8, says: 'teleport forwards' },
  rewind: { wait: 8, dmg: 0, reach: 0, says: 'go back to where you were a few seconds ago' },
  soar: { wait: 9, dmg: 0, reach: 0, time: 6, says: 'fly for a while' },
  surge: { wait: 14, dmg: 0, reach: 0, time: 8, says: 'run and fly fast for a while' },
  cloak: { wait: 14, dmg: 0, reach: 0, time: 8, says: 'creatures cannot see you' },
  shield: { wait: 14, dmg: 0, reach: 0, time: 6, says: 'nothing hurts you' },
  mend: { wait: 10, dmg: 0, reach: 0, says: 'heal at once' },
  regen: { wait: 12, dmg: 0, reach: 0, time: 8, says: 'heal slowly while you keep fighting' },
  wall: { wait: 5, dmg: 0, reach: 5, time: 12, build: 1, block: 'stone', says: 'raise a wall for a while' },
  bridge: { wait: 5, dmg: 0, reach: 16, time: 14, build: 1, block: 'ice', says: 'a bridge ahead of you' },
  pillar: { wait: 5, dmg: 0, reach: 7, time: 12, build: 1, block: 'gold', says: 'a tower lifts you up' },

  erupt: { big: 1, dmg: 8, reach: 10, time: 7, fx: 'fire', block: 'dark', says: 'a mountain that erupts' },
  storm: { big: 1, dmg: 5, reach: 14, time: 8, fx: 'launch', says: 'a giant storm that moves with you' },
  glacier: {
    big: 1,
    dmg: 9,
    reach: 24,
    fx: 'freeze',
    block: 'ice',
    says: 'everything around you goes stiff',
  },
  flood: { big: 1, dmg: 8, reach: 24, fx: 'shove', says: 'giant waves in every direction' },
  quake: {
    big: 1,
    dmg: 6,
    reach: 22,
    time: 5,
    fx: 'launch',
    block: 'stone',
    says: 'the whole ground shakes',
  },
  eclipse: { big: 1, dmg: 5, reach: 24, time: 7, fx: 'scare', says: 'darkness that scares everything away' },
  overload: { big: 1, dmg: 7, reach: 44, time: 4, says: 'a giant beam that follows where you look' },
  meteor: { big: 1, dmg: 24, reach: 10, fx: 'launch', says: 'one enormous thing falls from the sky' },
  blitz: { big: 1, dmg: 18, reach: 26, says: 'hit up to ten creatures faster than they can see' },
  stampede: { big: 1, dmg: 8, reach: 34, fx: 'shove', says: 'a whole crowd charges forwards' },
  bastion: { big: 1, dmg: 6, reach: 9, time: 12, fx: 'shove', block: 'stone', says: 'a fort that heals you' },
  rally: { big: 1, dmg: 0, reach: 24, time: 18, fx: 'charm', says: 'every creature nearby fights for you' },

  // The ball lasts two minutes, and the next one can be made `rest` seconds after it fades or is thrown.
  energyball: { own: 1, wait: 150, rest: 30, fixed: 1, dmg: 10, reach: 4, time: 120 },
  hands: { own: 1, wait: 5, dmg: 4, reach: 4.5, fx: 'freeze' },
  bloom: { own: 1, wait: 3, dmg: 12, reach: 13 },
  raise: { own: 1, wait: 0 },
  moss: { own: 1, wait: 0, hold: true },
  gloomdomain: { own: 1, big: 1, wait: 0 },
  copy: { own: 1, wait: 1.5 },
  shape: { own: 1, wait: 1 },
  revert: { own: 1, wait: 0.5 },
  bunnies: { own: 1, big: 1, dmg: 0, reach: 20, fx: 'morph' },
  snowbuild: { own: 1, wait: 1 },
  corefrost: { own: 1, wait: 5 },
  realm: { own: 1, wait: 3 },
  stormtwist: { own: 1, wait: 7 },
  serpent: { own: 1, wait: 14 },
  dread: { own: 1, wait: 16 },
  stormeye: { own: 1, big: 1 },
  ivy: { own: 1, wait: 5 },
  plantbuild: { own: 1, wait: 1 },
  medicine: { own: 1, wait: 9 },
  garden: { own: 1, big: 1, wait: 3 },
  crownfall: { own: 1, big: 1, dmg: 9, reach: 9, fx: 'launch' },
  // load is the kind in ROCKET_TYPES. data/rockets.js has the numbers of the rockets themselves.
  loadquick: { own: 1, wait: 0.3, load: 0 },
  loadmiddle: { own: 1, wait: 0.3, load: 1 },
  loadheavy: { own: 1, wait: 0.3, load: 2 },
  giantrocket: { own: 1, big: 1 },
  potions: { own: 1, wait: 4 },
  marks: { own: 1, wait: 3 },
  foresight: { own: 1, wait: 120 },
  demon: { own: 1, big: 1 },
  alchemake: { own: 1, wait: 1 },
  groundfist: { own: 1, wait: 2.5, dmg: 11, reach: 34, fx: 'launch' },
  mendcircle: { own: 1, wait: 12, reach: 8, time: 5 },
  goldcircle: { own: 1, big: 1, reach: 24 },
};

const BIG_WAIT = 60;

/** Effects a recipe may ask for, instead of the usual one of its kind. */
export const MOVE_EFFECTS = [
  'fire',
  'freeze',
  'launch',
  'shove',
  'spin',
  'dance',
  'tickle',
  'shrink',
  'grow',
  'bounce',
  'fan',
  'pie',
  'scare',
];

/** What temporary walls, bridges and towers can be made of. world/temp-blocks.js knows the block ids. */
export const MOVE_BLOCKS = [
  'stone',
  'dark',
  'ice',
  'snow',
  'sand',
  'wood',
  'leaves',
  'brick',
  'gold',
  'crystal',
  'glass',
  'cloud',
  'rainbow',
  'candy',
  'white',
  'metal',
];

export function expandMove([n, kind, fx, block]) {
  const base = MOVE_KINDS[kind];
  return {
    ...base,
    n,
    kind,
    wait: base.wait ?? BIG_WAIT,
    ...(fx ? { fx } : {}),
    ...(block ? { block } : {}),
  };
}

const usable = (kind, big) =>
  Object.hasOwn(MOVE_KINDS, kind) && !MOVE_KINDS[kind].own && !!MOVE_KINDS[kind].big === big;

/** Check four recipes for a typed power. Returns a clean copy, or null when anything is wrong. */
export function cleanMoves(list) {
  if (!Array.isArray(list) || list.length !== 4) {
    return null;
  }
  const kinds = new Set();
  const clean = [];
  for (const [slot, recipe] of list.entries()) {
    if (!Array.isArray(recipe)) {
      return null;
    }
    const kind = String(recipe[1]);
    const name = String(recipe[0] ?? '')
      .replace(/[^\p{L}\p{N}' -]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 22);
    if (!name || kinds.has(kind) || !usable(kind, slot === 3)) {
      return null;
    }
    kinds.add(kind);
    // "charm" is the point of its two kinds, so those keep their own effect.
    const fixed = MOVE_KINDS[kind].fx === 'charm';
    const fx = MOVE_EFFECTS.includes(recipe[2]) && !fixed ? recipe[2] : 0;
    const block = MOVE_BLOCKS.includes(recipe[3]) ? recipe[3] : 0;
    clean.push(block ? [name, kind, fx, block] : fx ? [name, kind, fx] : [name, kind]);
  }
  return clean;
}
