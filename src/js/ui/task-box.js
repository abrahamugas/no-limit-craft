/*
 * The box for giving a guardian a task.
 *
 * What: opens when you punch your own Cairnroot or shadow hand. Type a task: all of them do it, or only this one.
 * How: a plain dialog. sendTask() in player/gloomroot.js, or sendHandTask() in player/shadow-hands.js, passes the words on; the answer appears as a
 *   message on the screen.
 * Exports: openTaskBox.
 *   Enter in the text box sends the form; the buttons don't need it.
 * Careful: keep the ideas working, each is a real task that commands/guardian-tasks.js must understand.
 */
import { el } from '../core/utils.js';
import { E } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { giveGolemOrder, sendTask } from '../player/gloomroot.js';
import { giveHandOrder, sendHandTask } from '../player/shadow-hands.js';
import { isHand } from '../entities/shadow-hands.js';
import { showModal, closeModal, backButton } from './modal.js';

const IDEAS = [
  'attack all monsters',
  'follow me',
  'stay here',
  'guard me',
  'get me 10 wood',
  'get me 10 sparkstone',
  'bring me a cow',
  'trap the nearest zombie',
  'dig a hole',
  'build a tower',
];

const HAND_IDEAS = [
  'attack everything',
  'attack all monsters',
  'follow me',
  'stay here',
  'guard me',
  'get me 10 wood',
  'bring me a cow',
  'dance',
];
const HANDS_FOR_ALL = [
  ['Call them back to me', 'call'],
  ['Send them all away', 'leave'],
];

const FOR_ALL = [
  ['Call them back to me', 'call'],
  ['Stop growing golems', 'still'],
  ['Start growing golems', 'grow'],
  ['Send them all away', 'leave'],
  ['Let my servants go', 'free'],
];

export function openTaskBox(guardian) {
  const hands = isHand(guardian);
  const count = E.mobs.filter(
    (creature) => creature.owner === playerId() && isHand(creature) === hands,
  ).length;
  const name = (hands ? 'shadow hand' : 'Cairnroot') + (count > 1 ? 's' : '');
  const input = el('input', {
    id: 'task',
    maxLength: 200,
    placeholder: count > 1 ? 'What should they do?' : 'What should it do?',
    'aria-label': 'What should it do?',
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const hint = el('p', { role: 'status', hidden: true });
  const give = (text, both) => {
    if (!text.trim()) {
      hint.textContent = `First type what ${both && count > 1 ? 'they' : 'it'} should do, or press one of the ideas.`;
      hint.hidden = false;
      input.focus();
    } else {
      closeModal();
      (hands ? sendHandTask : sendTask)(guardian.id, text.trim(), both);
    }
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: `Give your ${name} a task` }), backButton()),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          give(input.value, true);
        },
      },
      input,
      el('button', {
        type: 'button',
        className: 'go',
        textContent: count > 1 ? `All ${count} do it` : 'Do it',
        onclick: () => give(input.value, true),
      }),
      ...(count > 1
        ? [
            el('button', {
              type: 'button',
              textContent: 'Only this one',
              onclick: () => give(input.value, false),
            }),
          ]
        : []),
    ),
    hint,
    el(
      'div',
      { className: 'row small' },
      ...(hands ? HAND_IDEAS : IDEAS).map((idea) =>
        el('button', { textContent: idea, onclick: () => give(idea, true) }),
      ),
    ),
    ...(hands ? [el('p', { textContent: 'Whatever you say, they go after players first.' })] : []),
    el('p', { textContent: 'For all of them:' }),
    el(
      'div',
      { className: 'row small' },
      ...(hands ? HANDS_FOR_ALL : FOR_ALL).map(([textContent, order]) =>
        el('button', {
          textContent,
          onclick() {
            closeModal();
            (hands ? giveHandOrder : giveGolemOrder)(order);
          },
        }),
      ),
    ),
  );
  input.focus();
}
