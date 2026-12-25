/*
 * Inventing blocks and weapons from a sentence.
 *
 * What: "make a green block called Zapper that launches me" and "make a weapon called Zing that shoots
 *   fire" create a new block or weapon and put it in the player's hand.
 * How: the name comes from "called ..." or "named ..."; without one, a name is made from the words
 *   before "block" or from the first effect. Effects, colour and looks come from parseBlockPowers().
 *   Blocks are registered through world/custom-blocks.js and shared with friends ("cust" message).
 *   Weapons are added to WEAPONS under a time-based key starting with "x" and saved with the world.
 * Exports: inventBlock, inventWeapon.
 * Careful: both take the raw sentence (capitals kept) so the chosen name keeps its capitals. There are
 *   limits: about 125 block ids in total, and 70 weapons. Invented weapons are not sent to friends.
 */
import { BLOCKS, EFFECT_TEXT } from '../data/blocks.js';
import { WEAPONS } from '../data/weapons.js';
import { netSend } from '../net/link.js';
import { addCustomBlock } from '../world/custom-blocks.js';
import { gainItem } from '../player/inventory.js';
import { parseBlockPowers } from './parse.js';

const NAME_PATTERN = /(?:called|named)\s+["“]?([\w' -]{2,24}?)["”]?(?=\s+(?:that|which|and|with)\b|[,.]|$)/i;
const WEAPON_EFFECTS = ['boom', 'tickle', 'launch', 'freeze', 'shrink', 'spin', 'fan'];

function blockNameFrom(text, powers) {
  const described = text.match(
    /(?:add|make|create|block)\s+(?:me\s+)?(?:a|an|this|one)?\s*([\w' -]{0,26}?)\s*blocks?\b/,
  );
  if (described && described[1].trim()) {
    return described[1].trim() + ' block';
  }
  return EFFECT_TEXT[powers.fx[0]] ? powers.fx[0] + ' block' : 'My block';
}

/** Returns the message to show. */
export function inventBlock(raw) {
  const text = raw.toLowerCase();
  const powers = parseBlockPowers(text);
  const named = raw.match(NAME_PATTERN);
  let name = named ? named[1] : '';
  if (!name) {
    name = blockNameFrom(text, powers);
  }
  name = name[0].toUpperCase() + name.slice(1);
  const description = { n: name, ...powers };
  const id = addCustomBlock(description);
  if (!id) {
    return 'This world is full of invented blocks already.';
  }
  netSend({ k: 'cust', d: description });
  gainItem('b:' + id, 16);
  const does = powers.fx.length
    ? powers.fx.map((effect) => EFFECT_TEXT[effect]).join(' and ')
    : 'is a decoration';
  const glows = powers.glow ? ' and glows' : '';
  const ghostly = powers.ghost ? ', and you can walk through it' : '';
  return `Added ${BLOCKS[id].n}. It ${does}${glows}${ghostly}. It\u2019s in your hand.`;
}

function weaponShapeFrom(text, ranged) {
  if (/wand|staff/.test(text)) {
    return 'staff';
  }
  if (ranged) {
    return 'gun';
  }
  if (/hammer/.test(text)) {
    return 'hammer';
  }
  if (/axe/.test(text)) {
    return 'axe';
  }
  if (/spoon|mace|club/.test(text)) {
    return 'mace';
  }
  return 'blade';
}

/** Returns the message to show. */
export function inventWeapon(raw) {
  const text = raw.toLowerCase();
  const named = raw.match(NAME_PATTERN);
  const effect =
    (/fire|burn|flame/.test(text)
      ? 'fire'
      : WEAPON_EFFECTS.find((candidate) => parseBlockPowers(text).fx.includes(candidate))) || null;
  const ranged = /shoot|gun|blaster|bow|laser|throw|launcher|wand|staff/.test(text);
  const key = 'x' + Date.now().toString(36);
  const weapon = {
    n: named ? named[1] : 'My ' + (ranged ? 'blaster' : 'blade'),
    dmg: /strong|power|best|super|mega/.test(text) ? 20 : 8,
    r: ranged ? 32 : 4.5,
    cd: /fast|rapid/.test(text) ? 0.12 : 0.4,
    shape: weaponShapeFrom(text, ranged),
    col: parseBlockPowers(text).c,
    fx: effect,
    shot: ranged,
    custom: 1,
  };
  if (Object.values(WEAPONS).filter((made) => made.custom).length >= 40) {
    return 'You have invented plenty of weapons already.';
  }
  WEAPONS[key] = weapon;
  gainItem('w:' + key, 1);
  return `Made ${weapon.n}. It\u2019s in your hand.`;
}
