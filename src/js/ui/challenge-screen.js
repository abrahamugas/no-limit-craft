/*
 * The challenge bell.
 *
 * What: the screen in the PowerSchool gym where you pick a challenge.
 * How: one button per entry of CHALLENGES; player/challenges.js runs the challenge.
 * Exports: openChallenges.
 */
import { el } from '../core/utils.js';
import { CHALLENGES, startChallenge } from '../player/challenges.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

export function openChallenges() {
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'School challenges' }), backButton()),
    el('p', { style: 'margin:0', textContent: 'Pass a challenge and your power goes up one level.' }),
    el(
      'div',
      { id: 'pcs' },
      ...Object.entries(CHALLENGES).map(([key, challenge]) =>
        el(
          'button',
          {
            className: 'pc',
            onclick() {
              closeModal();
              say(startChallenge(key));
            },
          },
          el('b', { textContent: challenge.n }),
          el('small', { textContent: `${challenge.note} ${challenge.time} seconds.` }),
        ),
      ),
    ),
  );
}
