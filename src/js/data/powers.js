/*
 * Power catalogue.
 *
 * What: the special abilities a player can own, and everything needed to use and show them.
 * How: POWERS holds powers with four moves: three on Z, X and C, and a huge one on H that opens at
 *   MAX_LEVEL. A move is a recipe [name, kind, effect, block]; data/move-kinds.js explains the kinds and
 *   holds their numbers. No two built-in powers share a kind.
 *   `alias` is other words for exactly this power.
 *   BOOSTS are always on while owned. All but the eye have moves as well.
 *   A player's owned power is a record { key, level, xp, from, ... }, see player/abilities.js. A power that
 *   somebody typed has key "own" plus its own name n, colour c and move recipes m.
 *   readPower() understands typed words with data/word-powers.js. Words that are not in there are looked
 *   up by player/word-lookup.js.
 * Exports: POWERS, BOOSTS, MAX_LEVEL, RESERVED_POWERS, isReserved, SCHOOL_POWERS, FULL_POWER, POWER_LIMIT, WITH_ENERGY, placesOf, hasPlaceFor,
 *   powerInfo, readPower, movesForOldPower, titleCase, xpForNextLevel.
 * Careful: keys are saved with worlds and sent to friends, so never rename them.
 */
import { expandMove } from './move-kinds.js';
import { meaningOf } from './word-powers.js';

export const MAX_LEVEL = 10;

export const POWERS = {
  fire: {
    n: 'Fire',
    c: '#ff7a1f',
    c2: '#ffd25a',
    moves: [
      ['Flame breath', 'breath'],
      ['Burning ground', 'patch'],
      ['Blaze trail', 'trail'],
      ['Volcano', 'erupt'],
    ],
  },
  wind: {
    n: 'Wind',
    c: '#cfe9dc',
    c2: '#ffffff',
    moves: [
      ['Tornado', 'twister'],
      ['Updraft', 'leap'],
      ['Soar', 'soar'],
      ['Hurricane', 'storm'],
    ],
  },
  ice: {
    n: 'Ice',
    c: '#9fdcf2',
    c2: '#ffffff',
    moves: [
      ['Deep freeze', 'burst', 'freeze'],
      ['Ice cage', 'cage'],
      ['Ice bridge', 'bridge'],
      ['Glacier', 'glacier'],
    ],
  },
  water: {
    n: 'Water',
    c: '#3f9fd0',
    c2: '#bfe8f5',
    moves: [
      ['Tidal wave', 'surf'],
      ['Whirlpool', 'whirl'],
      ['Healing rain', 'mend'],
      ['Great flood', 'flood'],
    ],
  },
  earth: {
    n: 'Earth',
    c: '#9c7a4c',
    c2: '#d8c09a',
    moves: [
      ['Rock spikes', 'spikes'],
      ['Stone wall', 'wall'],
      ['Stone skin', 'shield'],
      ['Earthquake', 'quake'],
    ],
  },
  shadow: {
    n: 'Shadow',
    c: '#4a3470',
    c2: '#9a7fd0',
    moves: [
      ['Shadow hands', 'hands'],
      ['Shadow cloak', 'cloak'],
      ['Shadow step', 'blink'],
      ['Total eclipse', 'eclipse'],
    ],
  },
  gloomroot: {
    n: 'Gloomroot',
    c: '#a9b53c',
    c2: '#ffb84a',
    alias: /^(gloom|gloom ?roots?|moss|skulk|sculk|skull)$/,
    moves: [
      ['Bloomburst', 'bloom'],
      ['Raise or burst', 'raise'],
      ['Hold for moss', 'moss'],
      ['Gloom Domain', 'gloomdomain'],
    ],
  },
  mimic: {
    n: 'Mimic',
    c: '#b48ad8',
    c2: '#f2d5ff',
    alias:
      /^(mimic(s|ry|ing|king)?|copy ?cat|(shape ?)?shift(er|ing)?|transform(s|er|ing|ation)?|morph(s|er|ing)?)$/,
    moves: [
      ['Copy what you see', 'copy'],
      ['Type a shape', 'shape'],
      ['Change back', 'revert'],
      ['Bunny burst', 'bunnies'],
    ],
  },
  snowcrown: {
    n: 'Snowcrown',
    c: '#b8476b',
    c2: '#f7f1ea',
    alias: /^(snow ?crown|(snow|ice|winter|frost) ?(princess|queen))$/,
    moves: [
      ['Build in snow', 'snowbuild'],
      ['Freeze from inside', 'corefrost'],
      ['Frost Realm', 'realm'],
      ['Crownfall', 'crownfall'],
    ],
  },
  storm: {
    n: 'Stormcaller',
    c: '#6f8fd8',
    c2: '#eaf3ff',
    alias: /^(storm|storms|storm ?caller)$/,
    moves: [
      ['Tornado throw', 'stormtwist'],
      ['Lightning serpent', 'serpent'],
      ['Shock and fear', 'dread'],
      ['Eye of the storm', 'stormeye'],
    ],
  },
  plant: {
    n: 'Thornbloom',
    c: '#5f9a3a',
    c2: '#e58fb0',
    alias: /^(thorn ?bloom|plants?|nature|poison ivy)$/,
    moves: [
      ['Poison ivy twist', 'ivy'],
      ['Plant creation', 'plantbuild'],
      ['Medicine twist', 'medicine'],
      ['Plant domain', 'garden'],
    ],
  },
  rocketfists: {
    n: 'Rocket Fists',
    c: '#b2402e',
    c2: '#ffc95a',
    alias: /^(rocket|missile) ?(fists?|hands?|punch(es)?|gloves?|gauntlets?)$/,
    moves: [
      ['Quick rocket', 'loadquick'],
      ['Grenade rocket', 'loadmiddle'],
      ['Heavy rocket', 'loadheavy'],
      ['Giant rocket', 'giantrocket'],
    ],
  },
  singularity: {
    n: 'Singularity',
    c: '#7a5cff',
    c2: '#f0e8ff',
    alias: /^(singularity|singular|singularities)$/,
    moves: [
      ['Potion Table', 'potions'],
      ['Marked Teleporter', 'marks'],
      ['Future Sight', 'foresight'],
      ['Demon', 'demon'],
    ],
  },
  alchemy: {
    n: 'Alchemy',
    c: '#e0a83a',
    c2: '#fff0b8',
    alias: /^(alchemy|alchemist|alchemists|transmutation)$/,
    moves: [
      ['Circle of making', 'alchemake'],
      ['Ground fists', 'groundfist'],
      ['Mending circle', 'mendcircle'],
      ['Golden circle', 'goldcircle'],
    ],
  },
  energy: {
    n: 'Energy',
    c: '#38e0c8',
    c2: '#f2ffd0',
    moves: [
      ['Energy ball', 'energyball'],
      ['Force field', 'repel'],
      ['Energy surge', 'surge'],
      ['Overload beam', 'overload'],
    ],
  },
};

export const BOOSTS = {
  fly: {
    n: 'Flying',
    c: '#dcd2f4',
    c2: '#ffffff',
    note: 'double-tap Space to fly',
    words: /^(fly|flying|flight|flyer|wings?)$/,
    moves: [
      ['Feather dart', 'toss'],
      ['Feather storm', 'rain'],
      ['Barrel roll', 'dash'],
      ['Great flock', 'stampede'],
    ],
  },
  speed: {
    n: 'Super speed',
    c: '#e8c040',
    c2: '#fff6c8',
    note: 'you move much faster',
    words: /^(speed|speedy|fast|faster|quick|running)$/,
    moves: [
      ['Zip strike', 'zip'],
      ['Dust ring', 'orbit'],
      ['Rewind', 'rewind'],
      ['Lightspeed blitz', 'blitz'],
    ],
  },
  jump: {
    n: 'Super jump',
    c: '#f0a880',
    c2: '#ffe3cf',
    note: 'you jump much higher',
    words: /^(jump|jumps|jumping|leaping)$/,
    moves: [
      ['Ground stomp', 'slam'],
      ['Trampoline', 'hex', 'bounce'],
      ['Spring tower', 'pillar'],
      ['Moon drop', 'meteor'],
    ],
  },
  tough: {
    n: 'Toughness',
    c: '#a87448',
    c2: '#e2c39a',
    note: 'half the damage',
    words: /^(tough|toughness|armou?r|strong|strength)$/,
    moves: [
      ['Shoulder charge', 'ram'],
      ['Come here', 'pull'],
      ['Second wind', 'regen'],
      ['Unbreakable fort', 'bastion'],
    ],
  },
  eye: {
    n: 'Energy eye',
    c: '#38e0c8',
    c2: '#ffffff',
    note: 'danger comes in slow motion, J slows down time whenever you like, and I finds anything',
    words: /^(eye|energy eye|vision|sight)$/,
    moves: [],
  },
};

/** Only a headmaster can have these or give them, by command. Everybody else is refused. */
export const RESERVED_POWERS = ['gloomroot', 'mimic', 'singularity', 'alchemy'];
export const isReserved = (key) => RESERVED_POWERS.includes(key);

/** The powers on the PowerSchool's register, in order. A headmaster also sees RESERVED_POWERS there. */
export const SCHOOL_POWERS = [
  'fire',
  'wind',
  'ice',
  'water',
  'earth',
  'shadow',
  'snowcrown',
  'storm',
  'plant',
  'rocketfists',
  'energy',
];

/** Choosing energy gives all of these, at full power. Gloomroot only to a headmaster. */
export const FULL_POWER = ['energy', 'shadow', 'gloomroot', 'eye'];

/** How many powers everybody but the headmaster can have. */
export const POWER_LIMIT = 2;

/** These belong to energy for everybody but the headmaster: whoever has energy has them on the same place. */
export const WITH_ENERGY = ['shadow', 'eye'];

/** The powers in a list of names that take up a place. */
export const placesOf = (names) =>
  names.filter((name) => !(names.includes('energy') && WITH_ENERGY.includes(name)));

/** Is there a place for one more power next to these? */
export const hasPlaceFor = (names, name) =>
  placesOf(names).length < POWER_LIMIT || (names.includes('energy') && WITH_ENERGY.includes(name));

/** Points needed to go from this level to the next. */
export const xpForNextLevel = (level) => 15 + level * 15;

const BUILT_IN = { ...BOOSTS, ...POWERS };

/** Name, colours, note and complete moves for an owned power record. */
export function powerInfo(owned) {
  const base = BUILT_IN[owned.key] || POWERS.energy;
  if (owned.key !== 'own') {
    return { ...base, moves: base.moves.map(expandMove) };
  }
  return { n: owned.n, c: owned.c, c2: '#ffffff', moves: (owned.m || base.moves).map(expandMove) };
}

export const titleCase = (words) => (words[0].toUpperCase() + words.slice(1)).slice(0, 20).trim();

const strip = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' -]/gu, ' ')
    .replace(/\b(the|a|an|of|to|my|power|powers|ability|abilities|please|super)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The moves of a built-in power, for typed words that mean the same. */
const sameMoves = (key) => ({ c: BUILT_IN[key].c, m: BUILT_IN[key].moves });

/**
 * Turn typed words into a power without asking anybody:
 *   null                         nothing was typed
 *   { power }                    a built-in one, or { key: 'own', n, c, m } for words with a known meaning
 *   { power, rough: true }       several words, of which only the last one shaped the moves
 *   { unknown: 'the words' }     at least one word that is not in the game's own list
 */
export function readPower(text) {
  const words = strip(text);
  if (!words) {
    return null;
  }
  const named = Object.keys(BUILT_IN).find(
    (key) =>
      words === key ||
      words === strip(BUILT_IN[key].n) ||
      BUILT_IN[key].alias?.test(words) ||
      BOOSTS[key]?.words.test(words),
  );
  if (named) {
    return { power: { key: named } };
  }
  const meaning = meaningOf(words);
  if (!meaning) {
    return { unknown: words };
  }
  const { c, m } = meaning.same ? sameMoves(meaning.same) : meaning;
  const power = { key: 'own', n: titleCase(words), c: meaning.color || c, m };
  return meaning.rough ? { power, rough: true } : { power };
}

/** Typed powers from before they had moves of their own keep working: by their meaning, or their old base. */
export function movesForOldPower(name, base) {
  const found = readPower(String(name))?.power;
  if (found?.m) {
    return found.m;
  }
  return sameMoves(found && !isReserved(found.key) && BUILT_IN[found.key].moves.length ? found.key : base).m;
}
