/*
 * Choosing how big something gets, for the boxes where you type what to make (ui/snow-box.js, ui/ice-box.js).
 *
 * What: a row of buttons from Small to Biggest. The chosen one is lit.
 * How: words in the text box go first: typing "giant castle" lights Giant. Tapping a button takes such words out of
 *   the text again, so that the last thing you did always counts.
 *   "Select a space" picks two blocks in the world instead (player/selecting.js) and then calls `reopen` with the typed
 *   words, to come back to the same box. With a selected space there is nothing else to choose.
 * Exports: sizePicker.
 */
import { el } from '../core/utils.js';
import { forgetSelection, keepSelection, selection, startSelecting } from '../player/selecting.js';
import { closeModal } from './modal.js';
import { SIZES, sizeFrom, stripSize } from '../commands/build-size.js';

/** `input` is the text box. Returns { row, scale } where scale() is the factor for commands/build-size.js. */
export function sizePicker(input, label, start, reopen) {
  let picked = start || 1;
  const scale = () => sizeFrom(input.value) || picked;
  const buttons = SIZES.map((size) =>
    el('button', {
      type: 'button',
      textContent: size.name,
      onclick() {
        picked = size.scale;
        if (sizeFrom(input.value)) {
          input.value = stripSize(input.value);
        }
        light();
      },
    }),
  );
  const light = () => {
    const now = scale();
    // "3 times bigger" can be between two of them.
    const nearest = SIZES.reduce((a, b) => (Math.abs(b.scale - now) < Math.abs(a.scale - now) ? b : a));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', SIZES[i] === nearest));
  };
  input.addEventListener('input', light);
  light();
  const select = el('button', {
    type: 'button',
    textContent: 'Select a space',
    onclick() {
      const words = input.value;
      closeModal();
      startSelecting((box) => {
        keepSelection(box);
        reopen(words);
      });
    },
  });
  const row = el('div', { className: 'row small', id: 'sizes' });
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  const fill = () => {
    if (selection()) {
      const { from, to } = selection();
      const [wide, , deep] = from.map((n, i) => to[i] - n + 1);
      const forget = el('button', {
        type: 'button',
        textContent: 'Forget the space',
        onclick() {
          forgetSelection();
          fill();
        },
      });
      row.replaceChildren(
        el('span', { textContent: `It will be as big as the space you selected, ${wide} x ${deep}.` }),
        forget,
      );
    } else {
      row.replaceChildren(el('span', { textContent: label }), ...buttons, select);
    }
  };
  fill();
  return { row, scale };
}
