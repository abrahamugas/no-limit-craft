/*
 * The chest screen.
 *
 * What: shows what is in a chest, lets the player take items out and put the held item in.
 * How: a chest's contents live in G.chests under the chest block's voxel index, as a list of
 *   [itemKey, amount]. A chest that has never been opened is filled on first opening with two to four
 *   random treasures, chosen from seeded noise for how many and what kind, and from Math.random for
 *   exactly which weapon, suit or block. Chests at camps, castles, the school and islands get things that
 *   fit the place (PLACE_LOOT).
 *   A STORAGE chest, the kind that builds are made with, starts empty.
 * Exports: openChest.
 * Careful: G.chests is saved with the world, so the [itemKey, amount] shape must stay. Breaking a chest
 *   block deletes its contents (player/tools.js). Chest contents are not shared with friends: each
 *   player sees their own.
 */
import { el, pick } from '../core/utils.js';
import { G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import {
  GOLD,
  CRYSTAL,
  LAMP,
  PLANK,
  BOING,
  LANTERN,
  CAMPFIRE,
  CANVAS_TAN,
  PINKGLASS,
  STORAGE,
} from '../data/blocks.js';
import { siteAt } from '../world/sites.js';
import { WEAPONS, isFree } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { voxelIndex } from '../world/voxels.js';
import { hash2 } from '../world/noise.js';
import { itemName, isGoneItem, isInfinite, gainItem, spendItem } from '../player/inventory.js';
import { makeIcon } from './icons.js';
import { showModal, backButton } from './modal.js';

const TREASURE_BLOCKS = [GOLD, CRYSTAL, LAMP, PLANK, BOING];

/** What the chests at each kind of place always hold. The first `always` entries, then two random others. */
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

function rollTreasure(chest) {
  const loot = PLACE_LOOT[siteAt(chest.x, chest.z)?.type];
  if (loot) {
    return rollPlaceLoot(loot);
  }
  const count = 2 + Math.floor(hash2(chest.x, chest.z, chest.y) * 3);
  const contents = [];
  for (let i = 0; i < count; i++) {
    const roll = hash2(chest.x + i * 7, chest.z, i + 50);
    if (roll < 0.35) {
      contents.push([
        'w:' + pick(Object.keys(WEAPONS).filter((key) => !WEAPONS[key].custom && isFree(key))),
        1,
      ]);
    } else if (roll < 0.5) {
      contents.push(['a:' + pick(Object.keys(SUITS).filter((key) => key !== 'max')), 1]);
    } else {
      contents.push(['b:' + pick(TREASURE_BLOCKS), 4 + Math.floor(roll * 12)]);
    }
  }
  return contents;
}

/** chest is the ray cast result for the chest block: { x, y, z, ... }. */
export function openChest(chest) {
  const index = voxelIndex(chest.x, chest.y, chest.z);
  if (!G.chests[index]) {
    // What somebody built holds only what is put into it.
    G.chests[index] = chest.b === STORAGE ? [] : rollTreasure(chest);
  }
  G.chests[index] = G.chests[index].filter(([key]) => !isGoneItem(key));
  const contents = G.chests[index];
  const heldKey = P.bar[P.sel];
  tone(400, 0.15, 'triangle', 600);

  const takeButtons = contents.map(([itemKey, amount], position) =>
    el(
      'button',
      {
        onclick() {
          contents.splice(position, 1);
          gainItem(itemKey, amount);
          openChest(chest);
        },
      },
      makeIcon(itemKey),
      `${itemName(itemKey)}${amount > 1 ? ' x' + amount : ''}`,
    ),
  );
  const putButton =
    heldKey && heldKey !== P.worn?.key
      ? el('button', {
          textContent: `Put ${itemName(heldKey)} in the chest`,
          onclick() {
            const amount = isInfinite() ? 1 : P.inv[heldKey] || 1;
            spendItem(heldKey, amount);
            if (!isInfinite() && (heldKey[0] === 'w' || heldKey[0] === 'a')) {
              P.bar[P.sel] = null;
            }
            contents.push([heldKey, amount]);
            openChest(chest);
          },
        })
      : '';
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Chest' }), backButton()),
    el(
      'div',
      { id: 'grid' },
      ...(takeButtons.length ? takeButtons : [el('p', { textContent: 'It\u2019s empty.' })]),
    ),
    putButton,
  );
}
