/*
 * The boxes for telling the ice what to do (Snowcrown, J, inside your own Frost Realm) and the moss (Gloomroot, P,
 * inside your own Gloom Domain).
 *
 * What: type an order, or tap one of the ideas. For an order to make something you can choose how big.
 * How: a plain dialog. runIceOrder() in commands/ice-orders.js does the rest.
 * Exports: openIceBox, openMossBox.
 */
import { el } from '../core/utils.js';
import { ICE_IDEAS, MOSS_IDEAS, runIceOrder } from '../commands/ice-orders.js';
import { ownRealm, snowcrownLevel } from '../player/snowcrown.js';
import { hasPower } from '../player/abilities.js';
import { say } from './log.js';
import { sizePicker } from './size-picker.js';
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
  openBox(
    'ice',
    ICE_IDEAS,
    'Everything in your realm obeys you. Say what to make, or what to do to someone in here.',
  );
}

/** Quiet for players without Gloomroot. There is no button for it: the owner of the game wants only the key. */
export function openMossBox() {
  if (!hasPower('gloomroot')) {
    return;
  }
  if (!ownRealm('gloom')) {
    say('The moss only listens inside your own open Gloom Domain. Press H at level 10 to open it.');
    return;
  }
  openBox(
    'moss',
    MOSS_IDEAS,
    'Your whole domain obeys you. Say anything: what to do to someone in here, what to make, or any other command.',
  );
}

function openBox(word, ideas, hint, typed = '') {
  const input = el('input', {
    id: word,
    maxLength: 120,
    placeholder: `What should the ${word} do?`,
    'aria-label': `What should the ${word} do?`,
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  input.value = typed;
  const size = sizePicker(input, 'If it makes something, how big?', 1, (words) =>
    openBox(word, ideas, hint, words),
  );
  const give = (text) => {
    if (text.trim()) {
      closeModal();
      runIceOrder(text, size.scale());
    }
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: `Tell the ${word}` }), backButton()),
    el('p', {
      style: 'margin:0',
      textContent: hint,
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
    size.row,
    el(
      'div',
      { className: 'row small' },
      ...ideas.map((idea) => el('button', { textContent: idea, onclick: () => give(idea) })),
    ),
  );
  input.focus();
}
