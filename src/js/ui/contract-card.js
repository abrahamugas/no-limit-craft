/*
 * The card that asks whether you let somebody teleport you.
 *
 * What: who wants to send you where, with a button to sign, one to refuse, and the seconds that are left.
 * How: player/contracts.js calls showContract() again and again while a contract waits. The card is part of the HUD
 *   and not a dialog, so you can go on playing: the mouse stays captured, and the keys K and N do the same.
 * Exports: showContract, hideContract.
 * Careful: the names come from other players, so they are only ever put in as text. The buttons are kept from one
 *   call to the next, because a button that is replaced between pressing and letting go is never clicked.
 */
import { $, el } from '../core/utils.js';
import { forTouch } from './touch-words.js';

let shownNumber = 0;

export function showContract({ i, by, n }, seconds, answer) {
  const card = $('contract');
  if (shownNumber !== i || card.hidden) {
    shownNumber = i;
    card.replaceChildren(
      el('b', { textContent: 'Teleport contract' }),
      el('p', { textContent: `${by} wants to send you to \u201c${n}\u201d.` }),
      el(
        'div',
        { className: 'row' },
        el('button', { className: 'go', textContent: forTouch('Sign (K)'), onclick: () => answer(true) }),
        el('button', { textContent: forTouch('Refuse (N)'), onclick: () => answer(false) }),
        el('output', {}),
      ),
    );
    card.hidden = false;
  }
  card.querySelector('output').textContent = `${seconds} s`;
}

export function hideContract() {
  $('contract').hidden = true;
}
