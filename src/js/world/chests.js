/*
 * What is in the chests, and whose it is.
 *
 * What: regular chests, where everybody sees the same things, and private chests, where every player sees only
 *   their own. This is the host's side (or that of somebody who plays alone); net/chest-messages.js carries it to
 *   friends and ui/chest.js shows it.
 * How: G.chests   voxel index -> [[item key, amount], ...], what everybody shares.
 *      G.kept     voxel index -> { player number: [[item key, amount], ...] }, what only that player sees there.
 *                 The number OLD stands for the owner of the world: what they had in regular chests before those were
 *                 shared (splitChests in core/world-parts.js). The index WAITING is for things without a chest: they
 *                 show in any chest that their player opens.
 *      W.locks    voxel index -> { o, n } the number and name of whoever put a private chest there. Everybody
 *                 knows these, because only that player may break it.
 *   A regular chest that nobody ever opened is filled the first time: two to four random treasures, chosen from
 *   seeded noise for how many and what kind and from Math.random for exactly which, or things that fit the place
 *   (PLACE_LOOT). Other kinds of chests start empty.
 *   `who` is { uid, isOwner } everywhere below.
 * Exports: OLD, WAITING, viewChest, putInChest, takeFromChest, keepFor, emptyChest, mayBreakChest, lockChest, packLocks,
 *   unpackLocks.
 * Careful: all of it is saved with the world, so the shapes must stay. A private chest never loses what others have in
 *   it: when it goes, their things move to WAITING.
 */
import { pick } from '../core/utils.js';
import { G, W } from '../core/state.js';
import {
  BOING,
  CAMPFIRE,
  CANVAS_TAN,
  CHEST,
  CRYSTAL,
  GOLD,
  LAMP,
  LANTERN,
  PINKGLASS,
  PLANK,
  PRIVATECHEST,
} from '../data/blocks.js';
import { SUITS, isFreeSuit } from '../data/suits.js';
import { WEAPONS, isFree } from '../data/weapons.js';
import { hash2 } from './noise.js';
import { siteAt } from './sites.js';
import { cellOf, readCell } from './voxels.js';

export const OLD = 0;
export const WAITING = 'w';
const MOST_ROWS = 60;

const TREASURE_BLOCKS = [GOLD, CRYSTAL, LAMP, PLANK, BOING];

/** What the chests at each kind of place always hold. The first `always` entries, then three random others. */
const PLACE_LOOT = {
  camp: {
    always: ['w:multitool', 'w:pickaxe'],
    others: [
      'w:hatchet',
      'w:campknife',
      'w:paddle',
      'w:firepoker',
      'b:' + LANTERN,
      'b:' + CAMPFIRE,
      'b:' + CANVAS_TAN,
    ],
  },
  castle: {
    always: ['b:' + GOLD],
    others: ['w:rosewand', 'b:' + PINKGLASS, 'b:' + LAMP, 'm:pinkcat'],
  },
  island: { always: ['b:' + CRYSTAL], others: ['w:crystalblade', 'w:storm', 'w:moonstaff'] },
};

function rollPlaceLoot({ always, others }) {
  const items = [...always];
  while (items.length < always.length + 3) {
    items.push(pick(others.filter((key) => !items.includes(key))));
  }
  return items.map((key) => [key, key[0] === 'b' ? 8 : 1]);
}

function rollTreasure([x, y, z]) {
  const loot = PLACE_LOOT[siteAt(x, z)?.type];
  if (loot) {
    return rollPlaceLoot(loot);
  }
  const count = 2 + Math.floor(hash2(x, z, y) * 3);
  const contents = [];
  for (let i = 0; i < count; i++) {
    const roll = hash2(x + i * 7, z, i + 50);
    if (roll < 0.35) {
      contents.push([
        'w:' + pick(Object.keys(WEAPONS).filter((key) => !WEAPONS[key].custom && isFree(key))),
        1,
      ]);
    } else if (roll < 0.5) {
      contents.push(['a:' + pick(Object.keys(SUITS).filter((key) => key !== 'max' && isFreeSuit(key))), 1]);
    } else {
      contents.push(['b:' + pick(TREASURE_BLOCKS), 4 + Math.floor(roll * 12)]);
    }
  }
  return contents;
}

const isPrivate = (index) => readCell(index) === PRIVATECHEST;

/** The shared list of a regular chest. */
function sharedIn(index) {
  G.chests[index] ||= readCell(index) === CHEST ? rollTreasure(cellOf(index)) : [];
  return G.chests[index];
}

const numbersOf = ({ uid, isOwner }) => (isOwner ? [uid, OLD] : [uid]);

/** Every place where this chest finds things that only this player sees: [[index, player number], ...]. */
const placesFor = (who, index) =>
  [index, WAITING]
    .flatMap((cell) => numbersOf(who).map((number) => [cell, number]))
    .filter(([cell, number]) => Array.isArray(G.kept[cell]?.[number]));

/** Put rows aside for one player. `kept` is that of another place when the world has moved on since. */
export function keepFor(uid, index, rows, kept = G.kept) {
  if (rows.length) {
    kept[index] ||= {};
    kept[index][uid] = [...(kept[index][uid] || []), ...rows];
  }
}

/** Take a player's things out of one place and return them. */
function clearKept(index, number) {
  const rows = G.kept[index]?.[number] || [];
  delete G.kept[index]?.[number];
  if (G.kept[index] && !Object.keys(G.kept[index]).length) {
    delete G.kept[index];
  }
  return rows;
}

/** What this player sees: { isPrivate, shared rows, mine rows }. */
export const viewChest = (who, index) => ({
  isPrivate: isPrivate(index),
  shared: isPrivate(index) ? [] : [...sharedIn(index)],
  mine: placesFor(who, index).flatMap(([cell, number]) => G.kept[cell][number]),
});

/** Returns false when the chest is full. */
export function putInChest(who, index, key, amount) {
  const rows = isPrivate(index) ? G.kept[index]?.[who.uid] || [] : sharedIn(index);
  if (rows.length >= MOST_ROWS) {
    return false;
  }
  if (isPrivate(index)) {
    keepFor(who.uid, index, [[key, amount]]);
  } else {
    rows.push([key, amount]);
  }
  return true;
}

/** Take one row out. Returns false when it is not there (any more). */
export function takeFromChest(who, index, fromMine, key, amount) {
  const isIt = (row) => row[0] === key && row[1] === amount;
  if (!fromMine) {
    const shared = isPrivate(index) ? [] : sharedIn(index);
    const position = shared.findIndex(isIt);
    if (position >= 0) {
      shared.splice(position, 1);
    }
    return position >= 0;
  }
  for (const [cell, number] of placesFor(who, index)) {
    const position = G.kept[cell][number].findIndex(isIt);
    if (position >= 0) {
      const rows = clearKept(cell, number);
      rows.splice(position, 1);
      keepFor(number, cell, rows);
      return true;
    }
  }
  return false;
}

/**
 * The chest that was here is gone. `breaker` is who broke it by hand, or null when something was built over it.
 * `heir` is the player number of whoever took away a build with chests: what was shared in them waits for that player,
 * so that the next build in the same place has empty chests.
 * Returns { loot rows for the breaker, others numbers of the players whose things are waiting now }.
 */
export function emptyChest(index, breaker, heir = 0) {
  const loot = breaker ? G.chests[index] || [] : [];
  if (breaker) {
    delete G.chests[index];
  }
  const others = [];
  if (!breaker && heir && G.chests[index]) {
    if (G.chests[index].length) {
      keepFor(heir, WAITING, G.chests[index]);
      others.push(heir);
    }
    delete G.chests[index];
  }
  for (const number of Object.keys(G.kept[index] || {}).map(Number)) {
    const rows = clearKept(index, number);
    if (breaker && numbersOf(breaker).includes(number)) {
      loot.push(...rows);
    } else {
      keepFor(number, WAITING, rows);
      others.push(number);
    }
  }
  return { loot, others };
}

// ---- who may break it ----

export const mayBreakChest = (index, uid) => !isPrivate(index) || (W.locks.get(index)?.o ?? uid) === uid;

/** A block was put here by this player: remember whose private chest it is, or that there is none any more. */
export function lockChest(index, block, uid, name) {
  if (block === PRIVATECHEST) {
    W.locks.set(index, { o: uid, n: name });
  } else {
    W.locks.delete(index);
  }
}

/** For saving: { index: [player number, name] }. */
export const packLocks = () => Object.fromEntries([...W.locks].map(([index, { o, n }]) => [index, [o, n]]));

export function unpackLocks(saved) {
  W.locks = new Map(Object.entries(saved || {}).map(([index, [o, n]]) => [+index, { o, n }]));
}
