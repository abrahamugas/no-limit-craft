/*
 * The box for choosing how much the Sparkstone pickaxe mines at once.
 *
 * What: buttons for the usual sizes, and a text box for any other one, such as 3 x 5.
 * How: a plain dialog. use() in player/tools.js opens it when you right click with the pickaxe in your hand.
 *   player/mining-size.js reads and keeps the size.
 * Exports: openMineBox.
 */
import { el } from '../core/utils.js';
import { MOST_WIDE, mineSize, readSize, setMineSize, sizeName } from '../player/mining-size.js';
import { drawHud } from './hud.js';
import { showModal, closeModal, backButton } from './modal.js';

const SQUARES = [1, 2, 3, 4, 5, 6, 8, 10];

export function openMineBox() {
  const now = sizeName(mineSize());
  const input = el('input', {
    id: 'minesize',
    maxLength: 12,
    placeholder: 'Any size, like 3 x 5',
    'aria-label': 'Any size, wide x high',
    autocomplete: 'off',
    style: 'flex:1 1 200px',
  });
  const hint = el('p', { role: 'status', hidden: true });
  const choose = (size) => {
    if (size && setMineSize(size)) {
      closeModal();
      drawHud();
      return;
    }
    hint.textContent = size
      ? `It can be from 1 x 1 up to ${MOST_WIDE} x ${MOST_WIDE}.`
      : 'Type two numbers, like 3 x 5.';
    hint.hidden = false;
    input.focus();
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'How much do you mine?' }), backButton()),
    el(
      'div',
      { className: 'row', id: 'minesizes' },
      ...SQUARES.map((n) => {
        const name = sizeName([n, n]);
        const button = el('button', { textContent: name, onclick: () => choose([n, n]) });
        button.setAttribute('aria-pressed', name === now);
        return button;
      }),
    ),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          choose(readSize(input.value));
        },
      },
      input,
      el('button', { className: 'go', textContent: 'Mine this much' }),
    ),
    hint,
    el('p', {
      textContent: `Now it is ${now}. Sizes are wide x high, up to ${MOST_WIDE} x ${MOST_WIDE}, and one block deep. The frame in the world shows what the next hit breaks.`,
    }),
  );
}
