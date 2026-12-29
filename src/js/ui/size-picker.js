/*
 * Choosing how big something gets, for the boxes where you type what to make (ui/snow-box.js, ui/ice-box.js).
 *
 * What: a row of buttons from Small to Biggest. The chosen one is lit.
 * How: words in the text box go first: typing "giant castle" lights Giant. Tapping a button takes such words out of
 *   the text again, so that the last thing you did always counts.
 * Exports: sizePicker.
 */
import { el } from '../core/utils.js';
import { SIZES, sizeFrom, stripSize } from '../commands/build-size.js';

/** `input` is the text box. Returns { row, scale } where scale() is the factor for commands/build-size.js. */
export function sizePicker(input, label, start = 1) {
  let picked = start;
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
  const row = el(
    'div',
    { className: 'row small', id: 'sizes' },
    el('span', { textContent: label }),
    ...buttons,
  );
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  return { row, scale };
}
