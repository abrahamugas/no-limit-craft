/*
 * The box for your private space (O, inside your own domain).
 *
 * What: without a space you choose how big it gets and where. With one you choose who may come in, move it or
 *   take it away.
 * How: a plain dialog. player/private-space.js does the rest. The box draws itself again after every choice; a friend
 *   gets the new state from the host a moment later, so the buttons show what was asked for until then.
 * Exports: openSpaceBox.
 */
import { el } from '../core/utils.js';
import { otherPlayers } from '../net/link.js';
import { hasPower } from '../player/abilities.js';
import { askSpace, myDomain, putSpaceHere, startPlacing, stopPlacing } from '../player/private-space.js';
import { LET_OWN, LET_WILD, SPACE_SIZES } from '../world/private-space.js';
import { REALM_KINDS } from '../world/frost-realm.js';
import { say } from './log.js';
import { backButton, closeModal, showModal } from './modal.js';

/** The size chosen last. */
let picked = 1;

/** Quiet for players who can't have a domain. */
export function openSpaceBox() {
  stopPlacing();
  const realm = myDomain();
  if (!realm) {
    if (['snowcrown', 'plant', 'gloomroot'].some(hasPower)) {
      say('A private space is only possible inside your own open domain.');
    }
    return;
  }
  if (realm.space) {
    openRules(realm);
  } else {
    openChoice(realm);
  }
}

const head = () =>
  el('div', { className: 'row' }, el('h2', { textContent: 'Your private space' }), backButton());
const line = (textContent) => el('p', { style: 'margin:0', textContent });

function openChoice(realm) {
  const sizes = SPACE_SIZES.map(({ name, r }, i) =>
    el('button', {
      type: 'button',
      textContent: `${name}, ${r * 2} blocks`,
      onclick() {
        picked = i;
        light();
      },
    }),
  );
  const light = () => sizes.forEach((button, i) => button.setAttribute('aria-pressed', i === picked));
  light();
  const { n } = REALM_KINDS[realm.kind];
  showModal(
    head(),
    line(
      `Choose a part of your ${n} that is only for you. Nothing else gets in, not your golems either, until you let them.`,
    ),
    el('div', { className: 'row small', id: 'spacesizes' }, ...sizes),
    el(
      'div',
      { className: 'row' },
      el('button', {
        className: 'go',
        textContent: 'Choose where',
        onclick() {
          closeModal();
          startPlacing(SPACE_SIZES[picked].r);
        },
      }),
      el('button', {
        textContent: 'Right here, around me',
        onclick() {
          closeModal();
          putSpaceHere(SPACE_SIZES[picked].r);
        },
      }),
    ),
  );
}

/** A button that is lit while they may come in. */
function letButton(name, what, allowed) {
  const button = el('button', { type: 'button' });
  const draw = () => {
    button.textContent = `${name}: ${allowed ? 'may come in' : 'stay out'}`;
    button.setAttribute('aria-pressed', allowed);
  };
  button.onclick = () => {
    allowed = !allowed;
    draw();
    askSpace({ a: 'let', w: what, v: allowed ? 1 : 0 });
  };
  draw();
  return button;
}

function openRules({ space }) {
  const friends = otherPlayers().filter(({ uid }) => uid);
  showModal(
    head(),
    line('Tap to choose who may come in. Everybody else stays outside.'),
    el(
      'div',
      { className: 'row small', id: 'spacelets' },
      ...friends.map(({ id, uid, name }) => letButton(name, id, space.ok.includes(uid))),
      letButton('Your golems and servants', 'own', !!(space.lets & LET_OWN)),
      letButton('Wild creatures', 'wild', !!(space.lets & LET_WILD)),
    ),
    el(
      'div',
      { className: 'row' },
      el('button', {
        textContent: 'Move it',
        onclick() {
          closeModal();
          startPlacing(space.r);
        },
      }),
      el('button', {
        textContent: 'Take it away',
        onclick() {
          closeModal();
          askSpace({ a: 'end' });
        },
      }),
    ),
  );
}
