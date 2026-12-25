/*
 * The box for giving a guardian a task.
 *
 * What: opens when you punch your own Cairnroot. Type a task and choose whether one or both do it.
 * How: a plain dialog. sendTask() in player/gloomroot.js passes the words on; the answer appears as a
 *   message on the screen.
 * Exports: openTaskBox.
 * Careful: keep the ideas working, each is a real task that commands/guardian-tasks.js must understand.
 */
import { el } from '../core/utils.js';
import { sendTask } from '../player/gloomroot.js';
import { showModal, closeModal, backButton } from './modal.js';

const IDEAS = [
  'attack all monsters',
  'follow me',
  'stay here',
  'guard me',
  'get me 10 wood',
  'bring me a cow',
  'trap the nearest zombie',
  'dig a hole',
  'build a tower',
  'go away',
];

export function openTaskBox(guardian) {
  const input = el('input', {
    id: 'task',
    maxLength: 200,
    placeholder: 'What should it do?',
    'aria-label': 'What should it do?',
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const give = (text, both) => {
    if (text.trim()) {
      closeModal();
      sendTask(guardian.id, text.trim(), both);
    }
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Give your Cairnroot a task' }), backButton()),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          give(input.value, false);
        },
      },
      input,
      el('button', { className: 'go', textContent: 'This one does it' }),
      el('button', { type: 'button', textContent: 'Both do it', onclick: () => give(input.value, true) }),
    ),
    el(
      'div',
      { className: 'row small' },
      ...IDEAS.map((idea) => el('button', { textContent: idea, onclick: () => give(idea, false) })),
    ),
  );
  input.focus();
}
