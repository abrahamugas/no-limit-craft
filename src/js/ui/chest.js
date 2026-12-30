/*
 * The chest screen.
 *
 * What: shows what is in a chest, lets the player take things out and put what they hold in.
 * How: openChest() shows an empty screen and asks for the contents; drawChest() fills it when they come, and again
 *   whenever somebody changes them. A regular chest shows what everybody shares, and under it what only this player
 *   sees, if there is anything. A private chest has only the second part.
 *   What is in a chest and who may have it is in world/chests.js, how it gets here in net/chest-messages.js.
 * Exports: openChest, drawChest, shownChest.
 * Careful: the contents can change while the screen is open, so a click only asks for a thing. Somebody else may be faster.
 */
import { $, el } from '../core/utils.js';
import { tone } from '../core/audio.js';
import { voxelIndex } from '../world/voxels.js';
import { itemName } from '../player/inventory.js';
import { askChest, inHand, putHand, takeOut } from '../net/chest-messages.js';
import { makeIcon } from './icons.js';
import { backButton, showModal } from './modal.js';

const heading = (index, title) =>
  el(
    'div',
    { className: 'row', id: 'chest-top', 'data-index': index },
    el('h2', { textContent: title }),
    backButton(),
  );

/** The index of the chest on the screen, or -1. */
export const shownChest = () => ($('modal').hidden ? -1 : +($('chest-top')?.dataset.index ?? -1));

/** chest is the ray cast result for the chest block: { x, y, z, ... }. */
export function openChest(chest) {
  const index = voxelIndex(chest.x, chest.y, chest.z);
  tone(400, 0.15, 'triangle', 600);
  showModal(heading(index, 'Chest'), el('p', { textContent: 'Opening\u2026' }));
  askChest(index);
}

const grid = (index, rows, areMine) =>
  el(
    'div',
    { className: 'things' },
    ...rows.map(([key, amount]) =>
      el(
        'button',
        {
          onclick() {
            this.disabled = true;
            takeOut(index, areMine, key, amount);
          },
        },
        makeIcon(key),
        `${itemName(key)}${amount > 1 ? ' x' + amount : ''}`,
      ),
    ),
  );

const line = (textContent) => el('p', { textContent });

/** Index -1: the chest is gone. */
export function drawChest(index, isPrivate, shared, mine) {
  if (index < 0) {
    showModal(heading(-1, 'Chest'), line('You can\u2019t reach this chest any more.'));
    return;
  }
  const hand = inHand();
  const putButton = hand
    ? el('button', {
        textContent: `Put ${itemName(hand.key)} in the chest`,
        onclick() {
          this.disabled = true;
          putHand(index);
        },
      })
    : '';
  const empty = () => line('It\u2019s empty.');
  if (isPrivate) {
    showModal(
      heading(index, 'Private chest'),
      line('Everybody can open this chest, but you only see your own things.'),
      mine.length ? grid(index, mine, true) : empty(),
      putButton,
    );
    return;
  }
  showModal(
    heading(index, 'Chest'),
    line('Everybody sees the same things in here.'),
    shared.length ? grid(index, shared, false) : empty(),
    ...(mine.length ? [line('Only you can see these. They are yours:'), grid(index, mine, true)] : []),
    putButton,
  );
}
