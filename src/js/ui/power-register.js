/*
 * The PowerSchool register.
 *
 * What: the front desk screen where you choose one power, or type any power you like.
 * How: a card for each of SCHOOL_POWERS (and RESERVED_POWERS for a headmaster) plus a text box. Typed words go
 *   through player/word-lookup.js, which answers with a power or says that it isn't a word. Choosing calls chooseSchoolPower() in
 *   player/abilities.js, which also holds the 48 hour rule.
 *   A power that another player has is greyed out with their name (player/claims.js).
 * Exports: openRegister.
 */
import { $, el } from '../core/utils.js';
import { P } from '../core/state.js';
import { POWERS, SCHOOL_POWERS, RESERVED_POWERS, powerInfo } from '../data/powers.js';
import {
  mayHavePower,
  CHANGE_WINDOW_HOURS,
  schoolPower,
  mayChangeSchoolPower,
  chooseSchoolPower,
  withEnergy,
} from '../player/abilities.js';
import { takenBy, takenMessage } from '../player/claims.js';
import { lookUpPower } from '../player/word-lookup.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

function choose(power) {
  closeModal();
  say(chooseSchoolPower(power));
}

function powerCard(key) {
  const power = POWERS[key];
  const names = powerInfo({ key }).moves.map((move) => move.n);
  const moves = `${names.slice(0, 3).join(', ')}. Level 10: ${names[3]}`;
  const taken = takenBy({ key });
  const comes = (other) => mayHavePower(other) && !takenBy({ key: other });
  const extra = key === 'energy' ? `Starts at full power${withEnergy(comes)}. ` : '';
  return el(
    'button',
    { className: 'pc', style: `--power:${power.c}`, disabled: !!taken, onclick: () => choose({ key }) },
    el('b', { textContent: power.n }),
    el('small', { textContent: taken ? `Taken by ${taken}` : extra + moves }),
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
    placeholder: 'or type any word',
    'aria-label': 'Type any word',
    autocomplete: 'off',
    style: 'flex:1 1 220px',
  });
  const button = el('button', { className: 'go', textContent: 'Choose it' });
  const answer = el('p', { id: 'ownsay', style: 'margin:0', role: 'status' });
  const content = [
    el('div', { className: 'row' }, el('h2', { textContent: 'PowerSchool' }), backButton()),
    el('p', { style: 'margin:0', textContent: statusLine() }),
  ];
  if (mayChangeSchoolPower()) {
    content.push(
      el('div', { id: 'pcs' }, ...[...SCHOOL_POWERS, ...RESERVED_POWERS.filter(mayHavePower)].map(powerCard)),
      el(
        'form',
        {
          className: 'row',
          async onsubmit(event) {
            event.preventDefault();
            if (button.disabled) {
              return;
            }
            button.disabled = true;
            answer.textContent = 'Looking that up\u2026';
            const { power, message } = await lookUpPower(input.value);
            button.disabled = false;
            // The player may have walked away from the desk in the meantime.
            if (!input.isConnected || $('modal').hidden) {
              return;
            }
            answer.textContent = message || '';
            const taken = power && takenBy(power);
            if (taken) {
              answer.textContent = takenMessage(power, taken);
            } else if (power) {
              choose(power);
            }
          },
        },
        input,
        button,
      ),
      answer,
    );
  }
  showModal(...content);
}
