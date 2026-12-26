/*
 * Choosing which powers to keep.
 *
 * What: a friend who has more than two powers, from before there was a limit, picks the two they keep.
 * How: stepKeepPowers() runs every frame and opens the screen while hasTooMany() (player/abilities.js) is
 *   true and nothing else is open. Closing it without choosing brings it back at once. The powers that
 *   aren't kept are free for others as soon as the host hears about it (player/claims.js).
 * Exports: stepKeepPowers.
 * Careful: the world's creator never sees this, also not while they play with a lower rank, because they
 *   would lose what they collected as headmaster.
 */
import { $, el } from '../core/utils.js';
import { G, NET } from '../core/state.js';
import { POWER_LIMIT, powerInfo } from '../data/powers.js';
import { hasPower, hasTooMany, keepPowers, mainPowers, withEnergy } from '../player/abilities.js';
import { say } from './log.js';
import { showModal, closeModal } from './modal.js';

function openKeepPowers() {
  const chosen = new Set();
  const keep = el('button', { className: 'go', disabled: true });
  const powers = mainPowers();
  const cards = powers.map((owned) => {
    const { n, c } = powerInfo(owned);
    const brings = owned.key === 'energy' ? withEnergy(hasPower) : '';
    return el(
      'button',
      { className: 'pc', style: `--power:${c}`, onclick: () => toggle(owned) },
      el('b', { textContent: n }),
      el('small', { textContent: `Level ${owned.level}${brings}` }),
    );
  });
  function draw() {
    cards.forEach((card, i) => {
      card.setAttribute('aria-pressed', chosen.has(powers[i]));
      card.disabled = chosen.size === POWER_LIMIT && !chosen.has(powers[i]);
    });
    keep.disabled = chosen.size !== POWER_LIMIT;
    keep.textContent = keep.disabled
      ? `Pick ${POWER_LIMIT - chosen.size} more`
      : `Keep ${[...chosen].map((owned) => powerInfo(owned).n).join(' and ')}`;
  }
  function toggle(owned) {
    if (!chosen.delete(owned)) {
      chosen.add(owned);
    }
    draw();
  }
  keep.onclick = () => {
    keepPowers([...chosen]);
    closeModal();
    say(
      `You keep ${mainPowers()
        .map((owned) => powerInfo(owned).n)
        .join(' and ')}, for good.`,
    );
  };
  draw();
  showModal(
    el('h2', { textContent: `Pick ${POWER_LIMIT} powers to keep` }),
    el('p', {
      style: 'margin:0',
      textContent: `Everybody can have ${POWER_LIMIT} powers now. The others, with their levels, open up for your friends. Only the headmaster can switch powers later.`,
    }),
    el('div', { id: 'pcs' }, ...cards),
    el('div', { className: 'row' }, keep),
  );
}

export function stepKeepPowers() {
  if (G.on && !NET.waiting && $('modal').hidden && hasTooMany()) {
    openKeepPowers();
  }
}
