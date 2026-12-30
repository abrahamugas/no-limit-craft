/*
 * The energy eye's finder (I).
 *
 * What: a box to type what you are looking for. The eye then shows where it is and how far away.
 * How: findTarget() in player/eye.js does the looking and ui/markers.js draws the pointer. Players without
 *   the eye get the Items screen from the same key.
 * Exports: openFinder.
 */
import { el } from '../core/utils.js';
import { P, S } from '../core/state.js';
import { hasPower } from '../player/abilities.js';
import { findTarget } from '../player/eye.js';
import { whyNoPortal } from '../player/portal-finder.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';
import { openInventory } from './inventory-screen.js';

const IDEAS = [
  'gloomroot portal',
  'ice portal',
  'plant portal',
  'nearest chest',
  'PowerSchool',
  'pink castle',
  'camp',
  'zombie',
  'gold',
];

const DIRECTIONS = ['ahead', 'ahead on your left', 'to your left', 'behind on your left', 'behind you'];
const RIGHT_SIDE = { 1: 'ahead on your right', 2: 'to your right', 3: 'behind on your right' };

function directionOf(position) {
  const angle = Math.atan2(position.x - P.p.x, position.z - P.p.z) - P.yaw;
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  const step = Math.round(Math.abs(turn) / (Math.PI / 4));
  return turn < 0 && RIGHT_SIDE[step] ? RIGHT_SIDE[step] : DIRECTIONS[step];
}

/** Point the marker at what this asks for, and say how far it is. */
function look(wish) {
  closeModal();
  const target = findTarget(wish);
  S.target = target;
  if (!target) {
    say(whyNoPortal(wish.toLowerCase()) || `The eye can\u2019t see \u201c${wish}\u201d in this world.`);
    return;
  }
  const distance = Math.round(target.p.distanceTo(P.p));
  say(`${target.n}: ${distance} blocks away, ${directionOf(target.p)}.`);
}

export function openFinder() {
  if (!hasPower('eye')) {
    openInventory();
    return;
  }
  const input = el('input', {
    id: 'find',
    maxLength: 60,
    placeholder: 'What are you looking for?',
    'aria-label': 'What are you looking for?',
    autocomplete: 'off',
    style: 'flex:1 1 240px',
  });
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Energy eye' }), backButton()),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          if (input.value.trim()) {
            look(input.value.trim());
          }
        },
      },
      input,
      el('button', { className: 'go', textContent: 'Find it' }),
    ),
    el(
      'div',
      { className: 'row' },
      ...IDEAS.map((idea) => el('button', { textContent: idea, onclick: () => look(idea) })),
      S.target
        ? el('button', {
            textContent: 'Stop looking',
            onclick() {
              S.target = null;
              closeModal();
            },
          })
        : '',
    ),
  );
  input.focus();
}
