/*
 * The mailbox page.
 *
 * What: write a mail to a friend, answer friend requests, and read, answer and delete mail.
 * How: a page like those in ui/friends-screen.js. Opening it marks all mail as read (net/friends.js). Those that were
 *   new stay marked until the page is closed. A mail can have a Join button, which takes the friend to a world of the
 *   sender. While playing that can only be the world being played.
 * Exports: mailPage.
 * Careful: names and texts were typed by other players: only ever set them as text.
 */
import { el } from '../core/utils.js';
import { G } from '../core/state.js';
import { store } from '../core/storage.js';
import { nameOf, readMail, sendMail, social } from '../net/friends.js';
import { goInto } from '../net/sharing.js';
import { quitToMenu } from '../session.js';
import { pressing } from './friends-screen.js';
import { showTab } from './menu.js';

const COME = 'Come to my world!';
const QUICK = ['Hey, wanna play?', COME, 'I\u2019ll be online later.'];

function whenOf(at) {
  const date = new Date(at);
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const worldsToOffer = () => (G.on ? store.worlds.filter((world) => world === G.world) : store.worlds);

/** Leave what is being played, which saves it, and go to the world of a mail. */
function joinFromMail(key) {
  if (G.on) {
    quitToMenu();
  }
  showTab('join');
  goInto({ key, mail: true });
}

/** to is the account of the friend to write to, if one was chosen already. */
export function mailPage(go, to = '') {
  const note = el('p', { role: 'status', className: 'note' });
  const whom = el('select', { name: 'to', 'aria-label': 'To' });
  const text = el('textarea', {
    name: 'mail',
    maxLength: 500,
    rows: 3,
    placeholder: 'Hey, wanna play?',
    'aria-label': 'Your mail',
  });
  const worlds = worldsToOffer();
  const where = el(
    'select',
    { name: 'world' },
    el('option', { value: '', textContent: 'No Join button' }),
    ...worlds.map(({ id, name }) => el('option', { value: id, textContent: `Join button to ${name}` })),
  );
  const send = el('button', { className: 'go', textContent: 'Send mail' });
  const form = el(
    'form',
    {
      className: 'form',
      async onsubmit(event) {
        event.preventDefault();
        if (!text.value.trim()) {
          note.textContent = 'Write something first.';
          return;
        }
        send.disabled = true;
        const name = nameOf(whom.value);
        const world = worlds.find(({ id }) => String(id) === where.value);
        note.textContent = world ? 'One moment\u2026' : '';
        const { problem } = await sendMail(whom.value, text.value, world);
        send.disabled = false;
        note.textContent = problem || `Sent to ${name}.`;
        if (!problem) {
          text.value = '';
          where.value = '';
        }
      },
    },
    el('label', {}, 'To', whom),
    text,
    el(
      'div',
      { className: 'row' },
      ...QUICK.map((words) =>
        el('button', {
          type: 'button',
          className: 'quick',
          textContent: words,
          onclick() {
            text.value = words;
            if (words === COME && !where.value && worlds.length) {
              where.value = worlds[0].id;
            }
            send.focus();
          },
        }),
      ),
    ),
    worlds.length ? el('label', {}, 'Take them to your world', where) : '',
    send,
  );
  const nobody = el(
    'div',
    { className: 'list' },
    el('p', { textContent: 'You can send mail to your friends. Add one first.' }),
    el('button', {
      type: 'button',
      className: 'go',
      textContent: 'Add friend',
      onclick: () => go('friends'),
    }),
  );
  const inbox = el('div', { className: 'list' });
  /** Mail that was new when this page showed it first. */
  const fresh = new Set();
  let shownFriends = '';

  function drawFriends() {
    const friends = [...social.friends].sort((a, b) => b.on - a.on || a.n.localeCompare(b.n));
    form.hidden = !friends.length;
    nobody.hidden = !!friends.length;
    const key = JSON.stringify(friends);
    if (key !== shownFriends) {
      shownFriends = key;
      const chosen = whom.value || to;
      whom.replaceChildren(
        ...friends.map(({ a, n, on }) =>
          el('option', {
            value: a,
            textContent: `${n} (${on ? 'online' : 'offline'})`,
            selected: a === chosen,
          }),
        ),
      );
    }
  }

  function mailRow({ id, a, n, t, at, w, wn }) {
    return el(
      'article',
      { className: 'mail' + (fresh.has(id) ? ' new' : '') },
      el('b', { textContent: n }),
      el('small', { textContent: (fresh.has(id) ? 'New, ' : '') + whenOf(at) }),
      el('p', { textContent: t }),
      el(
        'div',
        { className: 'row' },
        ...(wn
          ? [
              el('button', {
                type: 'button',
                className: 'go',
                textContent: `Join ${wn}`,
                onclick: () => joinFromMail(w),
              }),
            ]
          : []),
        ...(nameOf(a)
          ? [
              el('button', {
                type: 'button',
                textContent: 'Answer',
                'aria-label': `Answer ${n}`,
                onclick() {
                  whom.value = a;
                  form.scrollIntoView({ block: 'nearest' });
                  text.focus();
                },
              }),
            ]
          : []),
        pressing('Delete', note, ['deleteMail', id], { 'aria-label': `Delete this mail from ${n}` }),
      ),
    );
  }

  function draw() {
    const { asks, mail } = social;
    drawFriends();
    mail.filter(({ seen }) => !seen).forEach(({ id }) => fresh.add(id));
    inbox.replaceChildren(
      el('h3', { textContent: 'Your mail' }),
      ...asks.map(({ a, n }) =>
        el(
          'article',
          { className: 'mail new' },
          el('b', { textContent: n }),
          el('p', { textContent: 'wants to be your friend.' }),
          el(
            'div',
            { className: 'row' },
            pressing('Accept', note, ['accept', a], { className: 'go', 'aria-label': `Accept ${n}` }),
            pressing('No', note, ['remove', a], { 'aria-label': `Say no to ${n}` }),
          ),
        ),
      ),
      ...mail.map(mailRow),
      ...(asks.length || mail.length ? [] : [el('p', { textContent: 'No mail yet.' })]),
    );
    readMail();
  }

  return {
    element: el('div', { className: 'social' }, form, nobody, note, inbox),
    draw,
    start: () => to && text.focus(),
  };
}
