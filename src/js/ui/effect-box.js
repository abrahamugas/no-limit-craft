/*
 * The box for giving effects to whoever wears or carries you (Mimic, O).
 *
 * What: one button for every effect, the good ones first.
 * How: a plain dialog like ui/shape-box.js. sendEffect() in player/living-suit.js does the rest.
 * Exports: openEffectBox.
 */
import { el } from '../core/utils.js';
import { P } from '../core/state.js';
import { EFFECTS } from '../data/effects.js';
import { sendEffect } from '../player/living-suit.js';
import { showModal, closeModal, backButton } from './modal.js';

const buttons = (good) =>
  el(
    'div',
    { className: 'row small' },
    ...Object.entries(EFFECTS)
      .filter(([, effect]) => !!effect.good === good)
      .map(([key, effect]) =>
        el('button', {
          textContent: effect.n,
          title: effect.says,
          style: `border-color:${effect.c}`,
          onclick() {
            closeModal();
            sendEffect(key);
          },
        }),
      ),
  );

export function openEffectBox() {
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: `Give ${P.wearer.n} an effect` }), backButton()),
    el('h3', { textContent: 'Good' }),
    buttons(true),
    el('h3', { textContent: 'Bad' }),
    buttons(false),
  );
}
