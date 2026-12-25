/*
 * The portal screen.
 *
 * What: choose which dimension to travel to.
 * How: one button per entry of DIMENSIONS. Everybody in the world travels together, so with friends
 *   connected only operators and headmasters may choose; a friend's choice goes to the host as a command.
 * Exports: openPortal.
 */
import { el } from '../core/utils.js';
import { RANK } from '../core/constants.js';
import { G, W, NET } from '../core/state.js';
import { DIMENSIONS } from '../data/dimensions.js';
import { netSend } from '../net/link.js';
import { travelTo } from '../session.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

function go(key) {
  closeModal();
  if (NET.client) {
    netSend({ k: 'cmd', t: 'travel to ' + DIMENSIONS[key].n });
  } else {
    say(travelTo(key));
  }
}

export function openPortal() {
  if (NET.room && RANK[G.role] < 2) {
    say('Everybody travels together, so an operator or headmaster has to use the portal.');
    return;
  }
  const others = Object.keys(DIMENSIONS).filter((key) => key !== W.dimension);
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Where to?' }), backButton()),
    el(
      'div',
      { id: 'pcs' },
      ...others.map((key) =>
        el(
          'button',
          {
            className: 'pc',
            style: `--power:${DIMENSIONS[key].sky?.[1] || '#8fb870'}`,
            onclick: () => go(key),
          },
          el('b', { textContent: DIMENSIONS[key].n }),
          el('small', { textContent: DIMENSIONS[key].note || 'Back to your own world.' }),
        ),
      ),
    ),
  );
}
