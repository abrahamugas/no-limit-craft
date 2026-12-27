/*
 * "Join a friend" at the game's own web address.
 *
 * What: opens invite links, and lists the worlds this player was invited to and the public ones.
 * How: openInviteLink() runs once when the page has started. With a code at the end of the address it goes in,
 *   or first asks somebody new for their name. drawOpenWorlds() fills the Join tab. The public list is asked
 *   for again after LIST_MS at the earliest, because the lobby redraws the tab often.
 * Exports: openInviteLink, drawOpenWorlds.
 * Careful: the names of worlds and owners were typed by strangers: only ever set them as text.
 */
import { $, el } from '../core/utils.js';
import { NET } from '../core/state.js';
import { store, persist } from '../core/storage.js';
import { accountIn, keyOf } from '../net/online.js';
import { needsLogin } from '../net/account.js';
import { codeInAddress, goInto, publicWorlds } from '../net/sharing.js';
import { showTab } from './menu.js';

const LIST_MS = 10000;
let list = null;
let listedAt = -Infinity;
/** The code of a link that waits for a name. */
let waitingCode = '';

export function openInviteLink() {
  const code = codeInAddress();
  if (!code) {
    return;
  }
  waitingCode = store.nick ? '' : code;
  showTab('join');
  if (!waitingCode) {
    goInto({ code });
  }
}

function askName(code) {
  return [
    el('p', { textContent: 'A friend invited you. Type your name above, then go in.' }),
    el('button', {
      className: 'go',
      textContent: 'Go in',
      onclick() {
        store.nick = $('nick').value.trim().slice(0, 16);
        persist();
        waitingCode = '';
        $('hosts').replaceChildren();
        goInto({ code });
      },
    }),
  ];
}

const openButton = (text, small, key) =>
  el(
    'button',
    {
      className: 'world',
      onclick(event) {
        event.currentTarget.disabled = true;
        goInto({ key }).finally(() => drawOpenWorlds());
      },
    },
    text,
    el('small', { textContent: small }),
  );

const playing = (count) => (count === 1 ? '1 player there now' : `${count} players there now`);

export async function drawOpenWorlds() {
  const show = (...rows) => $('hosts').replaceChildren(...rows);
  if (waitingCode) {
    show(...askName(waitingCode));
    return;
  }
  if (performance.now() - listedAt > LIST_MS) {
    listedAt = performance.now();
    list = await publicWorlds().catch(() => null);
  }
  const me = await accountIn();
  if ($('t-join').hidden || $('menu').hidden || NET.client || waitingCode) {
    return;
  }
  const invites = [...(store.invites || [])].reverse();
  const invited = new Set(invites.map((invite) => keyOf(invite.o, invite.id)));
  const busy = new Set((NET.lobby?.peers() || []).map((peer) => peer.presence?.h?.k).filter(Boolean));
  const strangers = (list || []).filter((world) => world.o !== me && !invited.has(keyOf(world.o, world.id)));
  show(
    ...invites.map((invite) => {
      const key = keyOf(invite.o, invite.id);
      return openButton(invite.n, `by ${invite.w}${busy.has(key) ? ', being played now' : ''}`, key);
    }),
    ...(invites.length
      ? []
      : [el('p', { textContent: 'To play with a friend, open the link they send you.' })]),
    ...(needsLogin()
      ? [el('p', { textContent: 'Log in to see public worlds and make your own.' })]
      : publicRows(strangers)),
  );
}

function publicRows(strangers) {
  return [
    el('h3', { textContent: 'Public worlds' }),
    ...strangers.map((world) =>
      openButton(
        world.n,
        `by ${world.w}, ${world.rank ? 'you can build' : 'look around'}${world.on ? ', ' + playing(world.on) : ''}`,
        keyOf(world.o, world.id),
      ),
    ),
    ...(strangers.length
      ? []
      : [
          el('p', {
            textContent: list ? 'There are none right now.' : 'The list can\u2019t be loaded right now.',
          }),
        ]),
  ];
}
