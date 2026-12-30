/*
 * The box for your private space (O, inside your own domain).
 *
 * What: without a space, or while you choose its corners, O marks a corner where you stand. With one it opens a box: who
 *   may come in, new corners, or take it away.
 * How: a plain dialog. player/private-space.js does the rest. The box draws itself again after every choice; a friend
 *   gets the new state from the host a moment later, so the buttons show what was asked for until then.
 * Exports: openSpaceBox.
 */
import { el } from '../core/utils.js';
import { otherPlayers } from '../net/link.js';
import { hasPower } from '../player/abilities.js';
import { askSpace, chooseCorners, isChoosing, markCorner, myDomain } from '../player/private-space.js';
import { LET_OWN, LET_WILD } from '../world/private-space.js';
import { say } from './log.js';
import { backButton, closeModal, showModal } from './modal.js';

/** Quiet for players who can't have a domain. */
export function openSpaceBox() {
  const realm = myDomain();
  if (!realm) {
    if (['snowcrown', 'plant', 'gloomroot'].some(hasPower)) {
      say('A private space is only possible inside your own open domain.');
    }
    return;
  }
  if (realm.space && !isChoosing()) {
    openRules(realm);
  } else {
    markCorner();
  }
}

const head = () =>
  el('div', { className: 'row' }, el('h2', { textContent: 'Your private space' }), backButton());
const line = (textContent) => el('p', { style: 'margin:0', textContent });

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
        textContent: 'Choose new corners',
        onclick() {
          closeModal();
          chooseCorners();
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
