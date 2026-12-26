/*
 * The "Invite friends" form.
 *
 * What: type the name of a player who is waiting on "Join a friend" to bring them into your world, see
 *   who is waiting, and take invitations back. Used on the start menu and on the pause screen.
 * How: inviteForm(options) builds the form once; its refresh() redraws only the lists around the name box,
 *   so that somebody arriving in the lobby never clears what is being typed. The start menu picks a world
 *   and starts it with the invitation; the pause screen invites into the world being played.
 * Exports: drawInviteTab, refreshInvites, inviteForm.
 * Careful: the rules are in net/invites.js. Names come from other browsers: only ever set them as text.
 */
import { $, el } from '../core/utils.js';
import { store } from '../core/storage.js';
import { announceWorld, getLobby } from '../net/connection.js';
import { invitePlayer, removeGuest, waitingPlayers } from '../net/invites.js';

/** The form on the screen, if any. */
let shown = null;

/** Redraw the lists after somebody came or left. */
export function refreshInvites() {
  if (shown?.isConnected) {
    shown.refresh();
  }
}

function guestRow(world, guest) {
  return el(
    'div',
    { className: 'pl' },
    el('b', { textContent: guest.n, style: 'flex:1' }),
    el('button', {
      textContent: 'Remove',
      'aria-label': 'Remove the invitation of ' + guest.n,
      onclick() {
        removeGuest(world, guest);
        announceWorld();
        refreshInvites();
      },
    }),
  );
}

/**
 * chosenWorld() is the world whose invitations are listed, or undefined when there is none yet.
 * worldToInvite() is the world to invite into, made if needed. onInvited(world, text) runs afterwards.
 */
export function inviteForm({ chosenWorld, worldToInvite, onInvited, picker = '' }) {
  const name = el('input', { maxLength: 16, id: 'invname', autocomplete: 'off' });
  const note = el('p', { role: 'status', id: 'invsay' });
  const waiting = el('div', { className: 'row', id: 'invwait' });
  const guests = el('div', { className: 'form', id: 'invguests' });
  const send = el('button', { className: 'go', textContent: 'Invite', type: 'submit' });
  const form = el(
    'form',
    {
      className: 'form invite',
      async onsubmit(event) {
        event.preventDefault();
        send.disabled = true;
        const lobby = await getLobby();
        send.disabled = false;
        if (!form.isConnected) {
          return;
        }
        const { world, text } = lobby
          ? invitePlayer(name.value, worldToInvite)
          : { text: 'Inviting works on the game\u2019s shared page, while you are signed in.' };
        note.textContent = text;
        if (world) {
          name.value = '';
          onInvited(world, text);
          refreshInvites();
        }
      },
    },
    el('p', {
      textContent:
        'Your friend opens the game, picks Join a friend and types a name. Type the same name here and they come into your world.',
    }),
    picker,
    el('label', {}, 'Player name', name),
    waiting,
    send,
    note,
    guests,
  );
  form.refresh = () => {
    const players = waitingPlayers();
    waiting.replaceChildren(
      players.length ? 'Waiting now:' : 'Nobody is waiting on Join a friend right now.',
      ...players.map((player) =>
        el('button', {
          type: 'button',
          textContent: player.n,
          onclick() {
            name.value = player.n;
            name.focus();
          },
        }),
      ),
    );
    const world = chosenWorld();
    const list = world?.guests || [];
    guests.hidden = !list.length;
    guests.replaceChildren(
      el('p', { textContent: `Invited to ${world?.name}. They can come in whenever you play it:` }),
      ...list.map((guest) => guestRow(world, guest)),
    );
  };
  shown = form;
  form.refresh();
  getLobby().then(refreshInvites);
  return form;
}

/** The start menu's tab. start(world) plays it; createWorld() makes the first one. */
export function drawInviteTab(start, createWorld) {
  const select = el(
    'select',
    { id: 'invworld', onchange: refreshInvites },
    ...store.worlds.map((world, index) => el('option', { value: index, textContent: world.name })),
  );
  const chosenWorld = () => store.worlds[+select.value || 0];
  $('t-invite').replaceChildren(
    inviteForm({
      chosenWorld,
      worldToInvite: () => chosenWorld() || createWorld(),
      onInvited: start,
      picker: store.worlds.length ? el('label', {}, 'Your world', select) : '',
    }),
  );
}
