/*
 * Choosing where to start.
 *
 * What: the first time you enter a big world you pick a pink castle, a giant camp or the PowerSchool as
 *   your starting place. You also come back there after being bonked.
 * How: P.start holds the kind of place. goToSpawn() in player/status.js uses the nearest one to spawn.
 * Exports: offerStart.
 * Careful: every player chooses for themselves, friends too. The castle is only offered while castles are on.
 */
import { el } from '../core/utils.js';
import { P } from '../core/state.js';
import { nearestSite, WORLD_MIDDLE } from '../world/sites.js';
import { goToSpawn } from '../player/status.js';
import { say } from './log.js';
import { showModal, closeModal } from './modal.js';

const CHOICES = [
  ['castle', 'Pink castle', 'A giant pink castle with peaked towers and pink cats.', '#e58ab0'],
  ['camp', 'Giant camp', 'Tents, a campfire, cabins, and chests full of camping gear.', '#c98a3c'],
  ['school', 'PowerSchool', 'Go straight to the school and choose your powers.', '#5a7fc0'],
];

export function offerStart() {
  const available = CHOICES.filter(([type]) => nearestSite(type, WORLD_MIDDLE, WORLD_MIDDLE));
  if (!available.length) {
    return;
  }
  showModal(
    el('h2', { textContent: 'Where do you want to start?' }),
    el(
      'div',
      { id: 'pcs' },
      ...available.map(([type, name, note, color]) =>
        el(
          'button',
          {
            className: 'pc',
            style: `--power:${color}`,
            onclick() {
              P.start = type;
              goToSpawn();
              closeModal();
              say('Welcome! Press / or Enter to type a command, E for your things, M for the menu.');
            },
          },
          el('b', { textContent: name }),
          el('small', { textContent: note }),
        ),
      ),
    ),
  );
}
