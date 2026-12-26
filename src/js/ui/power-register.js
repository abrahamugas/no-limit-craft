/*
 * The PowerSchool register.
 *
 * What: the front desk screen where you choose your powers, or type any power you like.
 * How: a card for each of SCHOOL_POWERS (and RESERVED_POWERS for a headmaster) plus a text box. Typed words go
 *   through player/word-lookup.js, which answers with a power or says that it isn't a word. Choosing calls chooseSchoolPower() in
 *   player/abilities.js, which also holds the limit of two.
 *   Choosing is for good, so everybody but the headmaster is asked again first.
 *   A power that another player has is greyed out with their name (player/claims.js).
 * Exports: openRegister.
 */
import { $, el } from '../core/utils.js';
import { G } from '../core/state.js';
import { POWERS, POWER_LIMIT, SCHOOL_POWERS, RESERVED_POWERS, powerInfo } from '../data/powers.js';
import {
  mayHavePower,
  findPower,
  isLasting,
  mainPowers,
  chooseSchoolPower,
  withEnergy,
} from '../player/abilities.js';
import { takenBy, takenMessage } from '../player/claims.js';
import { lookUpPower } from '../player/word-lookup.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

const isHeadmaster = () => G.role === 'headmaster';
const isMine = (power) => {
  const owned = findPower(power);
  return !!owned && isLasting(owned);
};

function sign(power) {
  closeModal();
  say(chooseSchoolPower(power));
}

/** A headmaster can always switch. For everybody else this is for good, so ask once more. */
function choose(power) {
  if (isHeadmaster() || isMine(power) || !mayHavePower(power.key)) {
    sign(power);
    return;
  }
  const { n } = powerInfo(power);
  showModal(
    el('h2', { textContent: `Choose ${n} for good?` }),
    el('p', {
      style: 'margin:0',
      textContent: `You can have ${POWER_LIMIT} powers, and this is number ${mainPowers().length + 1}. You can\u2019t switch it later. Only the headmaster can.`,
    }),
    el(
      'div',
      { className: 'row' },
      el('button', { textContent: 'Go back', onclick: openRegister }),
      el('button', { className: 'go', textContent: `Yes, ${n}`, onclick: () => sign(power) }),
    ),
  );
}

function powerCard(key) {
  const power = POWERS[key];
  const names = powerInfo({ key }).moves.map((move) => move.n);
  const moves = `${names.slice(0, 3).join(', ')}. Level 10: ${names[3]}`;
  const taken = takenBy({ key });
  const mine = isMine({ key });
  const comes = (other) => mayHavePower(other) && !takenBy({ key: other });
  const extra = key === 'energy' ? `Starts at full power${withEnergy(comes)}. ` : '';
  return el(
    'button',
    {
      className: 'pc',
      style: `--power:${power.c}`,
      disabled: !!taken || mine,
      onclick: () => choose({ key }),
    },
    el('b', { textContent: power.n }),
    el('small', { textContent: mine ? 'You have this' : taken ? `Taken by ${taken}` : extra + moves }),
  );
}

function statusLine(mine) {
  const names = mine.map((owned) => `${powerInfo(owned).n} (level ${owned.level})`).join(' and ');
  if (isHeadmaster()) {
    return `You are the headmaster, so you can have as many powers as you like. ${names ? `You have ${names}. ` : ''}To switch one, type a command like: change my fire power to ice`;
  }
  if (!mine.length) {
    return `Choose ${POWER_LIMIT} powers. They are yours for good, so choose well. Only the headmaster can switch them.`;
  }
  return mine.length < POWER_LIMIT
    ? `You have ${names}. You can choose one more. It is for good, and only the headmaster can switch it.`
    : `You have ${names}. That is all: everybody has ${POWER_LIMIT} powers for good, and only the headmaster can switch them.`;
}

export function openRegister() {
  const mine = mainPowers();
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
    el('p', { style: 'margin:0', textContent: statusLine(mine) }),
  ];
  if (isHeadmaster() || mine.length < POWER_LIMIT) {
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
