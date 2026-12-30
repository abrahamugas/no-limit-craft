/*
 * The boxes for telling the ice (Snowcrown, J), the moss (Gloomroot, P) and the plants (Thornbloom, P) what to do, inside
 * your own domain or your own private dimension of that kind.
 *
 * What: type an order, or tap one of the ideas. For an order to make something you can choose how big.
 * How: a plain dialog. runIceOrder() in commands/ice-orders.js does the rest. Somebody can have both powers of P, so the
 *   place decides which box it opens.
 * Exports: openIceBox, openMossBox, openPlantBox, openDomainBox.
 */
import { el } from '../core/utils.js';
import { ICE_IDEAS, MOSS_IDEAS, PLANT_IDEAS, runIceOrder } from '../commands/ice-orders.js';
import { snowcrownLevel } from '../player/snowcrown.js';
import { activePower, hasPower } from '../player/abilities.js';
import { ownPlace } from '../world/order-place.js';
import { say } from './log.js';
import { sizePicker } from './size-picker.js';
import { showModal, closeModal, backButton } from './modal.js';

/** Does nothing for players without Snowcrown, so that J stays quiet for them. */
export function openIceBox() {
  if (hasPower('snowcrown') && ownPlace('frost')) {
    openBox(
      'ice',
      ICE_IDEAS,
      'Everything in here obeys you. Say what to make, or what to do to someone in here.',
    );
  } else if (snowcrownLevel()) {
    say(
      'The ice only listens inside your own Frost Realm or your Frost Dimension. Press C to open your realm.',
    );
  }
}

/** Quiet for players without Gloomroot. */
export function openMossBox() {
  if (!hasPower('gloomroot')) {
    return;
  }
  if (!ownPlace('gloom')) {
    say(
      'The moss only listens inside your own open Gloom Domain or your Gloom Dimension. Press H at level 10 to open your domain.',
    );
    return;
  }
  openBox(
    'moss',
    MOSS_IDEAS,
    'Everything in here obeys you. Say anything: what to do to someone in here, what to make, or any other command.',
  );
}

/** Quiet for players without Thornbloom. */
export function openPlantBox() {
  if (!hasPower('plant')) {
    return;
  }
  if (!ownPlace('garden')) {
    say(
      'The plants only listen inside your own open plant domain or your Plant Dimension. Press H at level 10 to open your domain.',
    );
    return;
  }
  openBox(
    'plants',
    PLANT_IDEAS,
    'Your garden obeys you. It can hold somebody, build, grow plants that fight for you, and heal you. Anything else is an ordinary command.',
  );
}

/** P. Outside of both places it speaks about the power you are using. */
export function openDomainBox() {
  const isGarden = ownPlace()
    ? !!ownPlace('garden')
    : activePower()?.key === 'plant' || !hasPower('gloomroot');
  (isGarden ? openPlantBox : openMossBox)();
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
