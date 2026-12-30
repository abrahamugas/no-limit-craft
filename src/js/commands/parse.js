/*
 * Reading plain-English commands.
 *
 * What: the small "understanders" that the command modules share: tidy the text, find a number, a
 *   creature type, a group of creatures, a block, an item, or a list of block effects in a sentence.
 * How: everything is regular expressions and word lists on lower-cased text; there is no grammar.
 *   selectCreatures() is the heart of sentences like "have half the zombies move towards me": it
 *   finds the creature type, sorts those creatures by distance to the speaker, then keeps a share
 *   (half, third, quarter), the nearest one, a number, or all of them.
 * Exports: normalize, splitCommands, findCreatureKey, findCount, selectCreatures, describeCount,
 *   hasWord, findBlock, parseBlockPowers, findItem, findTreasure.
 * Careful: order matters in most of these (longest block name wins, first matching creature wins), and
 *   small words are deliberately ignored as numbers ("a", "an" only count when asked for). Both the
 *   usual word "have" and the mistyped "halve" work: "halve" reads as "half of".
 */
import { pick } from '../core/utils.js';
import { E, pocketAt } from '../core/state.js';
import {
  BLOCKS,
  COLOR_BLOCKS,
  COLOR_HEX,
  POWER_WORDS,
  LOOK_WORDS,
  TURF,
  SOIL,
  STONE,
  PLANK,
  LEAF,
  GOLD,
  CRYSTAL,
  BARS,
  ICE,
  CLOUD,
} from '../data/blocks.js';
import { WEAPONS } from '../data/weapons.js';
import { SUITS, isFreeSuit } from '../data/suits.js';
import { CREATURES } from '../data/creatures.js';
import { NATIVES, PRIZES } from '../data/natives.js';

const NUMBER_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  hundred: 100,
  thousand: 1000,
};

/** Everyday words for built-in blocks whose real names are different. */
const BLOCK_NICKNAMES = [
  [/\b(grass|turf)\b/, TURF],
  [/\b(dirt|mud)\b/, SOIL],
  [/\b(stone|rock|slate)\b/, STONE],
  [/\bwood(en)?\b/, PLANK],
  [/\bleaves\b/, LEAF],
  [/\bgold(en)?\b/, GOLD],
  [/\bcrystal|diamond|gem\b/, CRYSTAL],
  [/\bcage|bars\b/, BARS],
  [/\bice\b/, ICE],
  [/\bcloud/, CLOUD],
];

const GENERIC_WEAPON_WORDS = ['axe', 'sword', 'bow', 'wand', 'staff', 'hammer'];
const GENERIC_WEAPON_KEYS = ['axe', 'sword', 'bow', 'magicwand', 'firestaff', 'hammer'];

/** Lower-case, trim, drop a leading slash and polite openers. */
export function normalize(text) {
  return text
    .trim()
    .replace(/^\//, '')
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^(please|hey|ok|just|can you|could you|i want you to)\s+/, '');
}

/** Split "do this; then that" into at most six separate commands. */
export const splitCommands = (text) =>
  text
    .split(/\s*(?:;|\bthen\b|\band then\b)\s*/i)
    .filter(Boolean)
    .slice(0, 6);

/** The creature type mentioned in the text, or undefined. */
export function findCreatureKey(text) {
  let best;
  let bestLength = 0;
  for (const key in CREATURES) {
    // The longest name wins, so "pink cat" is not mistaken for "cat".
    const length = text.match(CREATURES[key].re)?.[1].length || 0;
    if (length > bestLength) {
      best = key;
      bestLength = length;
    }
  }
  return best;
}

/** A number in the text: digits, a number word of three or more letters, "lots" (12), or the fallback. */
export function findCount(text, fallback = 1) {
  const digits = text.replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\b(\d+)( thousand| hundred)?\b/);
  if (digits) {
    return digits[1] * (digits[2] ? NUMBER_WORDS[digits[2].trim()] : 1);
  }
  for (const word of text.split(/\W+/)) {
    if (word.length > 2 && NUMBER_WORDS[word]) {
      return NUMBER_WORDS[word];
    }
  }
  return /\b(lots|many|army|bunch)\b/.test(text) ? 12 : fallback;
}

function around(speaker) {
  const pocket = pocketAt(speaker.p);
  return E.mobs.filter((creature) => pocketAt(creature.p) === pocket);
}

/**
 * The creatures a sentence is about, nearest to the speaker first, or null when it names none.
 * Guardians obey only their owner, and only when they are named.
 * `pool` is the creatures to choose from, normally all of them on the land or in the same private dimension.
 * The returned array carries `kind`, the creature type that was named (undefined for "all mobs").
 */
export function selectCreatures(text, speaker, pool = around(speaker)) {
  const kind = findCreatureKey(text);
  let list = pool.filter((creature) =>
    kind
      ? creature.k === kind && (!creature.owner || creature.owner === speaker.uid)
      : creature.k !== 'tickler' && creature.k !== 'dummy' && !creature.owner,
  );
  const namesEveryone =
    /\b(mobs?|creatures?|animals?|monsters?|everyone|everything|every ?body|them|they|all)\b/.test(text);
  if (!kind && !namesEveryone) {
    return null;
  }
  list.sort((a, b) => a.p.distanceTo(speaker.p) - b.p.distanceTo(speaker.p));
  let count = list.length;
  if (/\b(hal(f|ve|ves|fs))\b/.test(text)) {
    count = Math.ceil(count / 2);
  } else if (/\bthird\b/.test(text)) {
    count = Math.ceil(count / 3);
  } else if (/\bquarter\b/.test(text)) {
    count = Math.ceil(count / 4);
  } else if (/\b(nearest|closest|this|that)\b/.test(text)) {
    count = 1;
  } else if (/\b\d+\b/.test(text)) {
    count = findCount(text);
  } else if (!/\b(all|every|each)\b/.test(text) && kind && /\b(a|an|one)\b/.test(text)) {
    count = 1;
  }
  list = list.slice(0, count);
  list.kind = kind;
  return list;
}

/** "3 creatures dancing." or a hint when the list is empty. */
export const describeCount = (list, doing) =>
  list.length
    ? `${list.length} ${list.length === 1 ? 'creature' : 'creatures'} ${doing}`
    : 'There are none of those here yet. Try: spawn 5 zombies';

/** Whether `name` occurs in the text as whole words ("red" is not in "hundred"). A plural s is fine. */
export function hasWord(text, name) {
  const at = text.indexOf(name);
  if (at < 0) {
    return false;
  }
  const letter = /[a-z]/;
  const after = text.slice(at + name.length).replace(/^s\b/, '');
  return !letter.test(text[at - 1] || '') && !letter.test(after[0] || '');
}

/** The block a sentence names: longest matching block name, then nicknames, then colours. 0 if none. */
export function findBlock(text) {
  let best = 0;
  for (const id of Object.keys(BLOCKS)) {
    if (!BLOCKS[id] || BLOCKS[id].hide) {
      continue;
    }
    const name = BLOCKS[id].n.toLowerCase();
    if ((!best || name.length > BLOCKS[best].n.length) && hasWord(text, name)) {
      best = +id;
    }
  }
  if (best) {
    return best;
  }
  for (const [pattern, block] of BLOCK_NICKNAMES) {
    if (pattern.test(text)) {
      return block;
    }
  }
  for (const color in COLOR_BLOCKS) {
    if (new RegExp('\\b' + color + '\\b').test(text)) {
      return COLOR_BLOCKS[color];
    }
  }
  return 0;
}

/** What an invented block or weapon should do and look like: { fx, glow, glass, ghost, c }. */
export function parseBlockPowers(text) {
  const effects = [];
  for (const [effect, pattern] of POWER_WORDS) {
    const launchAlreadyLifts = effect === 'fan' && effects.includes('launch');
    const falseSlip = effect === 'slip' && /tickl|nice|dice/.test(text);
    if (pattern.test(text) && !launchAlreadyLifts && !falseSlip) {
      effects.push(effect);
    }
  }
  const result = { fx: effects };
  for (const [look, pattern] of LOOK_WORDS) {
    result[look] = pattern.test(text);
  }
  const colorName = Object.keys(COLOR_HEX).find((name) => new RegExp('\\b' + name + '\\b').test(text));
  result.c = colorName ? COLOR_HEX[colorName] : pick(['#ff86b8', '#74e3c5', '#ffc93c', '#8d9bff']);
  return result;
}

/** The item key of gear or a boss's prize that only drops in the private dimensions and that a sentence names, or null. */
export const findTreasure = (text) =>
  Object.values(NATIVES)
    .flatMap(({ gear }) => gear)
    .concat(Object.values(PRIZES))
    .find((key) => hasWord(text, (key[0] === 'w' ? WEAPONS : SUITS)[key.slice(2)].n.toLowerCase())) || null;

/** The item key a sentence asks for ("w:sword", "a:max", "b:14", "m:cow"), or null. */
export function findItem(text) {
  const weaponNames = Object.entries(WEAPONS)
    .filter(([, weapon]) => !weapon.found)
    .map(([key, weapon]) => [key, weapon.n])
    .sort((a, b) => b[1].length - a[1].length);
  const weapon = weaponNames.find(([, name]) => text.includes(name.toLowerCase())) || null;
  if (weapon) {
    return 'w:' + weapon[0];
  }
  const suit = Object.keys(SUITS).find(
    (key) => isFreeSuit(key) && new RegExp('\\b' + key + '\\b').test(text) && /suit|armou?r/.test(text),
  );
  if (suit) {
    return 'a:' + suit;
  }
  if (/armou?r|suit/.test(text)) {
    return 'a:max';
  }
  if (/\bgun|blaster\b/.test(text)) {
    return 'w:bubble';
  }
  if (/\baxe|sword|bow|wand|staff|hammer\b/.test(text)) {
    const index = GENERIC_WEAPON_WORDS.findIndex((word) => text.includes(word));
    return 'w:' + GENERIC_WEAPON_KEYS[index];
  }
  const block = findBlock(text);
  if (block) {
    return 'b:' + block;
  }
  const creature = findCreatureKey(text);
  return creature && !CREATURES[creature].owned ? 'm:' + creature : null;
}
