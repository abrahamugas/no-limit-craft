/*
 * The box for typing what to turn into (Mimic, X).
 *
 * What: type any creature, block, weapon, suit or friend's name and become it.
 * How: a plain dialog. becomeNamed() in player/form.js finds what the words mean. Friends in the world are
 *   offered as buttons, followed by a few ideas.
 * Exports: openShapeBox.
 * Careful: keep the ideas working, each must be something that becomeNamed() understands.
 */
import { el } from '../core/utils.js';
import { P } from '../core/state.js';
import { otherPlayers } from '../net/link.js';
import { becomeNamed } from '../player/form.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

const IDEAS = ['dragon', 'boulderback', 'spider', 'rabbit', 'bee', 'lava', 'gold', 'sword', 'comet suit'];

export function openShapeBox() {
  const input = el('input', {
    id: 'shape',
    maxLength: 60,
    placeholder: 'What do you want to be?',
    'aria-label': 'What do you want to be?',
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const choose = (text) => {
    if (text.trim()) {
      closeModal();
      say(becomeNamed(text));
    }
  };
  const friends = otherPlayers().map((friend) => friend.name);
  const ideas = [...friends, ...IDEAS, ...(P.form ? ['myself'] : [])];
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Turn into anything' }), backButton()),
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
      el('button', { className: 'go', textContent: 'Turn into it' }),
    ),
    el(
      'div',
      { className: 'row small' },
      ...ideas.map((idea) => el('button', { textContent: idea, onclick: () => choose(idea) })),
    ),
  );
  input.focus();
}
