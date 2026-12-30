/*
 * What the ice may steal: choosing it, taking it out of somebody's things and handing it over.
 *
 * What: the ice of a Frost Realm takes one thing at a time: one weapon, suit or egg, or up to MOST_BLOCKS of a
 *   block. This part runs in the game of whoever has the things. Who may steal from whom, and in which order
 *   the messages go, is in net/steal-messages.js.
 * How: a piece of loot is { key, n amount, name, [d] an invented weapon's description }.
 *     findLoot(words) picks what fits best: "sword", "a block", "what he's holding", or anything at all.
 *     takeLoot() moves it out of the player's things and into P.taken, where it waits until the host says that
 *       the thief has it (forgetTaken) or that it comes back (returnTaken).
 *   While it waits, saving counts it as still here (inventoryToSave), so closing the page loses nothing.
 * Exports: findLoot, takeLoot, returnTaken, forgetTaken, inventoryToSave, stowLoot, unstowLoot, readLoot.
 * Careful: a thing is in P.inv or in P.taken, never in both, or it would be copied. In creative mode the hotbar
 *   also holds things that are not in P.inv; those are free for everybody there. Things that can only be found
 *   (Sparkstone, its ore and its tools) count only when they are really in P.inv.
 */
import { P } from '../core/state.js';
import { clamp } from '../core/utils.js';
import { SPARKSTONE, SPARKORE } from '../data/blocks.js';
import { isFree, WEAPONS } from '../data/weapons.js';
import { findItem } from '../commands/parse.js';
import { drawHud } from '../ui/hud.js';
import { itemName, wearSuit } from './inventory.js';

const MOST_BLOCKS = 16;
const FILLER =
  /\b(a|an|the|one|some|of|all|his|her|hers|their|theirs|its|my|best|any|every|everyone|please|to|for|me|and)\b/g;
const ANYTHING = /\b(stuff|something|anything|everything|items?|things?|inventory|loot|belongings|bag)\b/g;
const IN_HAND = /\b(hand|hands|held|hold|holds|holding|carrying|using)\b/;
/** A word for a whole kind of item, and the first letter of its keys. */
const KINDS = [
  [/\bweapons?\b/, 'w'],
  [/\b(suits?|armou?rs?)\b/, 'a'],
  [/\bblocks?\b/, 'b'],
  [/\beggs?\b/, 'm'],
];
const LOOKS = { shape: /^[a-z]{2,12}$/, col: /^#[0-9a-f]{6}$/i, fx: /^[a-z]{2,10}$/ };

const singular = (word) => (/[^s]s$/.test(word) && word.length > 3 ? word.slice(0, -1) : word);
const wordsOf = (text) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(singular);

const FOUND_BLOCKS = ['b:' + SPARKSTONE, 'b:' + SPARKORE];

/** Everything the player has that can be taken, the one in hand first. */
function belongings() {
  const own = Object.keys(P.inv).filter((key) => P.inv[key] > 0);
  const inBar = P.bar.filter(
    (key) => key && !FOUND_BLOCKS.includes(key) && (key[0] !== 'w' || isFree(key.slice(2))),
  );
  const worn = P.armor ? ['a:' + P.armor] : [];
  const held = P.bar[P.sel];
  const keys = [...new Set([...own, ...inBar, ...worn])].filter(
    (key) => itemName(key) && key !== P.worn?.key,
  );
  return keys.sort((a, b) => (b === held) - (a === held));
}

/** The item key that fits the words best, or null. */
export function findLoot(text) {
  const keys = belongings();
  if (IN_HAND.test(text)) {
    return keys.find((key) => key === P.bar[P.sel]) || null;
  }
  const kind = KINDS.find(([pattern]) => pattern.test(text));
  const bare = text.replace(FILLER, ' ').replace(ANYTHING, ' ');
  const words = wordsOf(kind ? bare.replace(kind[0], ' ') : bare);
  const ofKind = kind ? keys.filter((key) => key[0] === kind[1]) : keys;
  if (!words.length) {
    // Anything: what they hold, or else a weapon or suit before a block.
    const order = kind || keys[0] === P.bar[P.sel] ? '' : 'wamb';
    return [...ofKind].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))[0] || null;
  }
  const extra = (key) => wordsOf(itemName(key)).length - words.length;
  const fitting = ofKind.filter((key) => {
    const name = wordsOf(itemName(key));
    return words.every((word) => name.includes(word));
  });
  if (fitting.length) {
    return fitting.sort((a, b) => extra(a) - extra(b))[0];
  }
  const meant = findItem(text);
  return keys.includes(meant) ? meant : null;
}

function addToInventory(key, amount) {
  P.inv[key] = (P.inv[key] || 0) + amount;
  const empty = [...Array(9).keys()].find((slot) => !P.bar[slot]);
  if (!P.bar.includes(key) && empty !== undefined) {
    P.bar[empty] = key;
  }
  drawHud();
}

function removeFromInventory(key, amount) {
  P.inv[key] = (P.inv[key] || 0) - amount;
  if (P.inv[key] <= 0) {
    delete P.inv[key];
    P.bar = P.bar.map((held) => (held === key ? null : held));
    if (key === 'a:' + P.armor) {
      wearSuit(null);
    }
  }
  drawHud();
}

/** Take it out of the player's things, until the host says what became of it. */
export function takeLoot(id, key) {
  const most = key[0] === 'b' ? MOST_BLOCKS : 1;
  const loot = { key, n: Math.min(P.inv[key] || most, most), name: itemName(key) };
  if (key[0] === 'w' && WEAPONS[key.slice(2)].custom) {
    loot.d = { ...WEAPONS[key.slice(2)] };
  }
  removeFromInventory(key, loot.n);
  P.taken[id] = loot;
  return loot;
}

/** The thief never got it. Returns the loot, or nothing if it wasn't waiting any more. */
export function returnTaken(id) {
  const loot = P.taken[id];
  if (loot) {
    delete P.taken[id];
    addToInventory(loot.key, loot.n);
  }
  return loot;
}

/** The thief has it. */
export function forgetTaken(id) {
  delete P.taken[id];
}

/** P.inv, with everything that is still on its way. */
export function inventoryToSave() {
  const all = { ...P.inv };
  // A living weapon is a player and doesn't stay (player/living-suit.js).
  if (P.worn && !P.worn.suit && all[P.worn.key] && --all[P.worn.key] < 1) {
    delete all[P.worn.key];
  }
  for (const { key, n } of Object.values(P.taken)) {
    all[key] = (all[key] || 0) + n;
  }
  return all;
}

/** Put loot into the thief's things. What is in the hand stays there. */
export function stowLoot({ key, n, d }) {
  if (d && !WEAPONS[key.slice(2)]) {
    WEAPONS[key.slice(2)] = d;
  }
  addToInventory(key, n);
}

export function unstowLoot({ key, n }) {
  removeFromInventory(key, n);
}

/** An invented weapon from another browser, or null. */
function readWeapon(d) {
  const numbers = d && [d.dmg, d.r, d.cd].every(Number.isFinite);
  if (!numbers || !LOOKS.shape.test(d.shape) || !LOOKS.col.test(d.col)) {
    return null;
  }
  return {
    n: String(d.n).slice(0, 24),
    dmg: clamp(d.dmg, 0, 20),
    r: clamp(d.r, 1, 60),
    cd: clamp(d.cd, 0.07, 3),
    shape: d.shape,
    col: d.col,
    fx: LOOKS.fx.test(d.fx) ? d.fx : null,
    shot: !!d.shot,
    custom: 1,
  };
}

/** Loot in a message comes from another browser: check it, or return null. */
export function readLoot({ key, n, d } = {}, most = key?.[0] === 'b' ? MOST_BLOCKS : 1) {
  if (typeof key !== 'string' || !Number.isInteger(n) || n < 1 || n > most) {
    return null;
  }
  const invented = /^w:x[0-9a-z]{1,12}$/.test(key) ? readWeapon(d) : null;
  if (invented) {
    return { key, n, name: invented.n, d: invented };
  }
  const id = key.slice(2);
  const known = /^[bwam]:[0-9a-z]{1,20}$/i.test(key) && (key[0] !== 'w' || Object.hasOwn(WEAPONS, id));
  const name = known ? itemName(key) : '';
  return name && !name.startsWith('undefined') ? { key, n, name } : null;
}
