/*
 * The mailbox in the top right corner, and where the friends and mail pages are shown.
 *
 * What: the mailbox button with the number of new things, on the start menu and in the game, and the dialog with
 *   Friends and Mail that it opens while you play.
 * How: showSocial(box, page, about) puts a page of ui/friends-screen.js or ui/mail-screen.js in a box: a page of the
 *   start menu, or the dialog. One page is shown at a time. After every change (net/friends.js) it is drawn again,
 *   and so are the numbers.
 * Exports: initMailbox, showSocial, leaveSocial, openSocialBox, drawNumbers.
 * Careful: a page that is no longer on the screen must not count as reading. isShown() looks at the element itself, as
 *   dialogs are closed in many places.
 */
import { $, el } from '../core/utils.js';
import { isLoggedIn } from '../net/account.js';
import { newsCount, onSocial, openedGroup, social } from '../net/friends.js';
import { friendsPage, groupPage } from './friends-screen.js';
import { mailPage } from './mail-screen.js';
import { backButton, showModal } from './modal.js';

const PAGES = { friends: friendsPage, group: groupPage, mail: mailPage };

/** The page on the screen: { element, draw, group }, or null. */
let shown = null;
/** Shows a page that was asked for before the friends were here. */
let waitingFor = null;

const isShown = () => !!shown?.element.isConnected && shown.element.getClientRects().length > 0;

/** onPage(page) runs each time another page opens, also from inside the first. */
export function showSocial(box, page, about, onPage = () => {}) {
  if (!social) {
    shown = null;
    box.replaceChildren(
      el('p', {
        role: 'status',
        textContent: 'Getting your friends\u2026 If this stays, check the internet.',
      }),
    );
    // Once they are here, unless something else has taken the place.
    const waiting = box.firstChild;
    waitingFor = () => waiting.isConnected && showSocial(box, page, about, onPage);
    return;
  }
  const go = (next, more) => showSocial(box, next, more, onPage);
  onPage(page);
  const opened = PAGES[page](go, about);
  shown = opened;
  box.replaceChildren(opened.element);
  openedGroup(opened.group ?? null, () => shown === opened && isShown());
  opened.draw();
  if (shown === opened) {
    opened.start?.();
  }
}
export function leaveSocial() {
  shown = null;
  openedGroup(null);
}

function drawNumber(button, count, what) {
  const badge = button.querySelector('.count');
  badge.textContent = count > 99 ? '99+' : count;
  badge.hidden = !count;
  badge.setAttribute('aria-label', `${count} ${what}`);
}

export function drawNumbers() {
  const isIn = isLoggedIn();
  $('b-friends').hidden = !isIn;
  $('ways').classList.toggle('four', isIn);
  for (const button of [$('mailbox'), $('b-mail')]) {
    button.hidden = !isIn;
    drawNumber(button, newsCount('mail') + (button.id === 'b-mail' ? newsCount('groups') : 0), 'new');
  }
  drawNumber($('b-friends'), newsCount('groups'), 'new messages');
}

/** While playing: one dialog with both pages. */
export function openSocialBox(page = 'mail') {
  const box = el('div');
  const choose = (name, textContent) =>
    el('button', {
      type: 'button',
      textContent,
      'data-page': name,
      onclick: () => showSocial(box, name, undefined, mark),
    });
  const tabs = [choose('mail', 'Mail'), choose('friends', 'Friends and groups')];
  const mark = (now) =>
    tabs.forEach((tab) =>
      tab.setAttribute('aria-pressed', (now === 'mail') === (tab.dataset.page === 'mail')),
    );
  showModal(el('div', { className: 'row' }, ...tabs, backButton()), box);
  showSocial(box, page, undefined, mark);
}

export function initMailbox() {
  $('b-mail').onclick = () => {
    $('b-mail').blur();
    openSocialBox(!newsCount('mail') && newsCount('groups') ? 'friends' : 'mail');
  };
  onSocial(() => {
    if (waitingFor) {
      const show = waitingFor;
      waitingFor = null;
      show();
    } else if (isShown()) {
      shown.draw();
    } else if (shown) {
      leaveSocial();
    }
    drawNumbers();
  });
  drawNumbers();
}
