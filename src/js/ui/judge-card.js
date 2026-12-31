/*
 * The card that asks what happens to whoever you trapped with the G move of your armor.
 *
 * What: their name, a button to spare and one to kill them, and the seconds that are left.
 * How: like ui/contract-card.js: part of the HUD, so the mouse stays captured, and the keys K and 0 do the same.
 *   player/gear-moves.js calls showJudge() again and again while it waits.
 * Exports: showJudge, hideJudge.
 * Careful: the name comes from another player, so it is only ever put in as text. The buttons are kept from one call to
 *   the next, or a click on them could get lost.
 */
import { $, el } from '../core/utils.js';
import { forTouch } from './touch-words.js';

let shownNumber = 0;

export function showJudge({ i, name }, seconds, answer) {
  const card = $('judge');
  if (shownNumber !== i || card.hidden) {
    shownNumber = i;
    card.replaceChildren(
      el('b', { textContent: `You trapped ${name}` }),
      el('p', { textContent: 'They can\u2019t escape. What will you do?' }),
      el(
        'div',
        { className: 'row' },
        el('button', { className: 'go', textContent: forTouch('Spare (0)'), onclick: () => answer(false) }),
        el('button', { textContent: forTouch('Kill (K)'), onclick: () => answer(true) }),
        el('output', {}),
      ),
    );
    card.hidden = false;
  }
  card.querySelector('output').textContent = `${seconds} s`;
}

export function hideJudge() {
  $('judge').hidden = true;
}
