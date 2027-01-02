/*
 * Items the player carries.
 *
 * What: names for items, adding and using up items, and wearing a suit.
 * How: an item key is a kind letter, a colon and an id:
 *     "b:12" block id 12,  "w:sword" weapon,  "a:max" suit,  "m:zombie" creature egg.
 *   P.inv maps item key to amount; P.bar is the nine-slot hotbar of item keys; P.sel is the slot in hand.
 *   In creative and spectator mode items are never used up and amounts are not shown.
 * Exports: itemName, isGoneItem, isInfinite, gainItem, stowItem, moveToSlot, swapSlots, moveToBag, spendItem, wearSuit,
 *   refreshBody.
 *   The hotbar only names things; the amounts are always in P.inv. So moving a thing between the hotbar and the bag
 *   never touches the amounts, and what is in P.inv but not in P.bar is what the bag shows.
 * Careful: item keys are saved with the world (inv, bar, chests), so the format must not change.
 *   gainItem() also selects the slot the item landed in; callers that do not want that restore P.sel.
 */
import { G, P, S } from '../core/state.js';
import { BLOCKS, isGoneBlock } from '../data/blocks.js';
import { WEAPONS } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { CREATURES } from '../data/creatures.js';
import { removeModel } from '../entities/models.js';
import { drawHud } from '../ui/hud.js';

/** Display name for an item key; an empty string when the key is empty or unknown. */
export function itemName(key) {
  if (!key) {
    return '';
  }
  const id = key.slice(2);
  if (key[0] === 'b') {
    return BLOCKS[+id]?.n || '';
  }
  if (key[0] === 'w') {
    return WEAPONS[id]?.n || '';
  }
  if (key[0] === 'a') {
    return SUITS[id]?.n || '';
  }
  return CREATURES[id]?.n + ' egg';
}

/** Is it an item that the game no longer has, from an older saved world? */
export const isGoneItem = (key) => key?.[0] === 'b' && isGoneBlock(+key.slice(2));

export const isInfinite = () => G.mode === 'creative' || G.mode === 'spectator';

/** Add items, put them on the hotbar if they are not there yet, and hold them. */
export function gainItem(key, amount) {
  P.inv[key] = (P.inv[key] || 0) + amount;
  let slot = P.bar.indexOf(key);
  if (slot < 0) {
    const firstEmpty = [...Array(9).keys()].find((i) => !P.bar[i]);
    slot = firstEmpty ?? P.sel;
    P.bar[slot] = key;
  }
  P.sel = slot;
  drawHud();
}

/** Add items without changing what is in the hand: in an empty slot of the hotbar, or only in the bag. */
export function stowItem(key, amount = 1) {
  P.inv[key] = (P.inv[key] || 0) + amount;
  const empty = [...Array(9).keys()].find((slot) => !P.bar[slot]);
  if (!P.bar.includes(key) && empty !== undefined) {
    P.bar[empty] = key;
  }
  drawHud();
}

/**
 * This thing is about to leave the hotbar. A weapon or suit there may be missing from P.inv, from before the mode was
 * changed (see inHand() in net/chest-messages.js). It would be gone, so it is counted from now on.
 */
function keepOwned(key) {
  if (key && 'wa'.includes(key[0]) && !P.inv[key] && !isInfinite()) {
    P.inv[key] = 1;
  }
}

/** The things in two hotbar slots change places. */
export function swapSlots(one, other) {
  [P.bar[one], P.bar[other]] = [P.bar[other] ?? null, P.bar[one] ?? null];
  drawHud();
}

/** Put a thing in this hotbar slot. What was there goes to the bag, or to the slot that the thing came from. */
export function moveToSlot(key, slot) {
  const from = P.bar.indexOf(key);
  if (from >= 0) {
    swapSlots(from, slot);
    return;
  }
  keepOwned(P.bar[slot]);
  P.bar[slot] = key;
  drawHud();
}

/** Take what is in this hotbar slot off the hotbar. It stays in the bag. */
export function moveToBag(slot) {
  keepOwned(P.bar[slot]);
  P.bar[slot] = null;
  drawHud();
}

/** Use up items. Returns false (and takes nothing) when the player does not have enough. */
export function spendItem(key, amount = 1) {
  if (isInfinite()) {
    return true;
  }
  if ((P.inv[key] || 0) < amount) {
    return false;
  }
  P.inv[key] -= amount;
  if (P.inv[key] <= 0) {
    delete P.inv[key];
    if (P.bar.includes(key)) {
      P.bar[P.bar.indexOf(key)] = null;
    }
  }
  drawHud();
  return true;
}

/** Put on a suit by key, or take it off with null. The body model is rebuilt on next use. */
export function wearSuit(suitKey) {
  P.armor = suitKey;
  refreshBody();
}

/** What the player wears has changed. */
export function refreshBody() {
  if (S.me) {
    removeModel(S.me);
  }
  S.me = null;
  drawHud();
}
