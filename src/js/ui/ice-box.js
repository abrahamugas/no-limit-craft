/*
 * The box for telling the ice what to do (Snowcrown, J, inside your own Frost Realm).
 *
 * What: type an order, or tap one of the ideas.
 * How: a plain dialog. runIceOrder() in commands/ice-orders.js does the rest.
 * Exports: openIceBox.
 */
import { el } from '../core/utils.js';
import { ICE_IDEAS, runIceOrder } from '../commands/ice-orders.js';
import { ownRealm, snowcrownLevel } from '../player/snowcrown.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

/** Does nothing for players without Snowcrown, so that J stays quiet for them. */
export function openIceBox() {
  if (!snowcrownLevel()) {
    return;
  }
  if (!ownRealm()) {
    say('The ice only listens inside your own Frost Realm. Press C to open it.');
    return;
  }
  const input = el('input', {
    id: 'ice',
    maxLength: 120,
    placeholder: 'What should the ice do?',
    'aria-label': 'What should the ice do?',
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const give = (text) => {
    if (text.trim()) {
      closeModal();
      runIceOrder(text);
    }
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Tell the ice' }), backButton()),
    el('p', {
      style: 'margin:0',
      textContent: 'Everything in your realm obeys you. Say what to make, or what to do to someone in here.',
    }),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          give(input.value);
        },
      },
      input,
      el('button', { className: 'go', textContent: 'Do it' }),
    ),
    el(
      'div',
      { className: 'row small' },
      ...ICE_IDEAS.map((idea) => el('button', { textContent: idea, onclick: () => give(idea) })),
    ),
  );
  input.focus();
}
