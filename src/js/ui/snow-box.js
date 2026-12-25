/*
 * The box for typing what to build in snow (Snowcrown, Z).
 *
 * What: type anything, then right-click in the world to place it.
 * How: a plain dialog. planSnow() in player/snow-building.js finds a design for the words. A few ideas are
 *   offered as buttons.
 * Exports: openSnowBox.
 * Careful: keep the ideas working without Claude, because the copy on a player's own computer has none.
 */
import { el } from '../core/utils.js';
import { canAskForSnow } from '../commands/snow-ai.js';
import { planSnow } from '../player/snow-building.js';
import { showModal, closeModal, backButton } from './modal.js';

const IDEAS = [
  'castle',
  'igloo',
  'throne',
  'slide',
  'crown',
  'snowman',
  'fountain',
  'dragon',
  'tree',
  'ship',
];

export function openSnowBox() {
  const input = el('input', {
    id: 'snow',
    maxLength: 80,
    placeholder: 'What should the snow become?',
    'aria-label': 'What should the snow become?',
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const choose = (text) => {
    if (text.trim()) {
      closeModal();
      planSnow(text);
    }
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Build it in snow' }), backButton()),
    el('p', {
      style: 'margin:0',
      textContent: canAskForSnow()
        ? 'Type anything you can think of. Then right-click where you want it.'
        : 'Type one of these, any creature in the game, or a word to write in snow letters. Then right-click where you want it.',
    }),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          choose(input.value);
        },
      },
      input,
      el('button', { className: 'go', textContent: 'Make it' }),
    ),
    el(
      'div',
      { className: 'row small' },
      ...IDEAS.map((idea) => el('button', { textContent: idea, onclick: () => choose(idea) })),
    ),
  );
  input.focus();
}
