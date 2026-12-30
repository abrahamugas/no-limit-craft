/*
 * The box for telling a friendly creature of a private dimension what to do.
 *
 * What: opens when you use anything on one, also a block, which is then not placed. Type what it should do.
 * How: a plain dialog, like the one for golems (ui/task-box.js). The words go to tellHelpers() in entities/natives.js, on
 *   the host. The answer appears as a message on the screen. Invited friends only read whose dimension it is.
 * Exports: openNativeBox.
 * Careful: keep the ideas working, each is a real task that commands/guardian-tasks.js must understand.
 */
import { el } from '../core/utils.js';
import { NET, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { netSend } from '../net/link.js';
import { localWho } from '../player/gloomroot.js';
import { tellHelpers } from '../entities/natives.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

const IDEAS = [
  'follow me',
  'guard me',
  'attack all monsters',
  'get me 10 wood',
  'bring me a cow',
  'build a tower',
  'dig a hole',
  'dance',
];

function send(creature, text, both) {
  if (NET.client) {
    netSend({ k: 'nativejob', i: creature.id, t: text.slice(0, 200), b: both ? 1 : 0 });
    return;
  }
  const answer = tellHelpers(localWho(), creature.id, text, both);
  if (answer) {
    say(answer);
  }
}

export function openNativeBox(creature) {
  const pocket = pocketAt(creature.p);
  if (pocket && pocket.uid !== playerId()) {
    say(`Only ${pocket.n || 'the player whose dimension this is'} can tell them what to do.`);
    return;
  }
  const input = el('input', {
    id: 'native-task',
    maxLength: 200,
    placeholder: 'What should it do?',
    'aria-label': 'What should it do?',
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const hint = el('p', { role: 'status', hidden: true });
  const give = (text, both) => {
    if (!text.trim()) {
      hint.textContent = 'First type what it should do, or press one of the ideas.';
      hint.hidden = false;
      input.focus();
      return;
    }
    closeModal();
    send(creature, text.trim(), both);
  };
  showModal(
    el(
      'div',
      { className: 'row' },
      el('h2', { textContent: `Tell the ${creature.t.n} what to do` }),
      backButton(),
    ),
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
      el('button', {
        type: 'button',
        className: 'go',
        textContent: 'Do it',
        onclick: () => give(input.value, false),
      }),
      el('button', {
        type: 'button',
        textContent: 'All friendly ones close by',
        onclick: () => give(input.value, true),
      }),
    ),
    hint,
    el(
      'div',
      { className: 'row small' },
      ...IDEAS.map((idea) => el('button', { textContent: idea, onclick: () => give(idea, false) })),
    ),
    el('p', { textContent: 'When it is done, it goes back to wandering around.' }),
  );
  input.focus();
}
