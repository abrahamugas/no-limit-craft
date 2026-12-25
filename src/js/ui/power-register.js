/*
 * The PowerSchool register.
 *
 * What: the front desk screen where you choose one power, or type any power you like.
 * How: a card for each of SCHOOL_POWERS (and Gloomroot for a headmaster) plus a text box. Choosing calls chooseSchoolPower() in
 *   player/abilities.js, which also holds the 48 hour rule.
 * Exports: openRegister.
 */
import { el } from '../core/utils.js';
import { P } from '../core/state.js';
import { POWERS, SCHOOL_POWERS, readPower, powerInfo } from '../data/powers.js';
import {
  mayHaveGloomroot,
  CHANGE_WINDOW_HOURS,
  schoolPower,
  mayChangeSchoolPower,
  chooseSchoolPower,
} from '../player/abilities.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

function choose(power) {
  closeModal();
  say(chooseSchoolPower(power));
}

function powerCard(key) {
  const power = POWERS[key];
  const moves = power.moves.map((move) => move.n).join(', ');
  const more = mayHaveGloomroot() ? 'shadow, Gloomroot' : 'shadow';
  const extra = key === 'energy' ? `Starts at full power, with ${more} and the energy eye. ` : '';
  return el(
    'button',
    { className: 'pc', style: `--power:${power.c}`, onclick: () => choose({ key }) },
    el('b', { textContent: power.n }),
    el('small', { textContent: extra + moves }),
  );
}

function statusLine() {
  const chosen = schoolPower();
  if (!chosen) {
    return `Choose one power. You can change your mind during your first ${CHANGE_WINDOW_HOURS} hours of playing after this. After that it is permanent.`;
  }
  const { n } = powerInfo(chosen);
  if (!mayChangeSchoolPower()) {
    return `Your power is ${n}. It is permanent now, and only a headmaster can change it.`;
  }
  const hours = Math.max(1, Math.ceil(CHANGE_WINDOW_HOURS - (P.played - chosen.at) / 3600));
  return `Your power is ${n}, level ${chosen.level}. You can still change it for about ${hours} more hours of playing. A new power starts again at level 1.`;
}

export function openRegister() {
  const input = el('input', {
    id: 'own',
    maxLength: 24,
    placeholder: 'or type any power',
    'aria-label': 'Type any power',
    autocomplete: 'off',
    style: 'flex:1 1 220px',
  });
  const content = [
    el('div', { className: 'row' }, el('h2', { textContent: 'PowerSchool' }), backButton()),
    el('p', { style: 'margin:0', textContent: statusLine() }),
  ];
  if (mayChangeSchoolPower()) {
    content.push(
      el(
        'div',
        { id: 'pcs' },
        ...[...SCHOOL_POWERS, ...(mayHaveGloomroot() ? ['gloomroot'] : [])].map(powerCard),
      ),
      el(
        'form',
        {
          className: 'row',
          onsubmit(event) {
            event.preventDefault();
            const power = readPower(input.value, true);
            if (power) {
              choose(power);
            }
          },
        },
        input,
        el('button', { className: 'go', textContent: 'Choose it' }),
      ),
    );
  }
  showModal(...content);
}
