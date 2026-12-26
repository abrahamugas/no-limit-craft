/*
 * The "Invite friends" form.
 *
 * What: type the name of a player who is waiting on "Join a friend" to bring them into your world, see
 *   who is waiting, and take invitations back. Used on the start menu and on the pause screen.
 * How: inviteForm(options) builds the form once; its refresh() redraws only the lists around the name box,
 *   so that somebody arriving in the lobby never clears what is being typed. The start menu picks a world
 *   and starts it with the invitation; the pause screen invites into the world being played.
 *   Each friend has a button for whether they may build while the owner is away. The start menu also lists the
 *   backups from before friends built (net/away.js).
 *   At the game's own web address the form of ui/share-screen.js, with links, takes its place.
 * Exports: drawInviteTab, refreshInvites, inviteForm.
 * Careful: the rules are in net/invites.js. Names come from other browsers: only ever set them as text.
 */
import { $, el } from '../core/utils.js';
import { store } from '../core/storage.js';
import { isOwnAddress } from '../core/service.js';
import { changeGuests, goBack } from '../net/away.js';
import { getLobby } from '../net/connection.js';
import { invitePlayer, removeGuest, waitingPlayers } from '../net/invites.js';
import { blockedRows, shareForm } from './share-screen.js';

/** The form on the screen, if any. */
let shown = null;

/** Redraw the lists after somebody came or left. */
export function refreshInvites() {
  if (shown?.isConnected) {
    shown.refresh();
  }
}

/** A button that may take a few seconds, because the online copy is brought up to date first. */
function slowButton(props, label, work, report) {
  return el('button', {
    type: 'button',
    textContent: label,
    ...props,
    async onclick(event) {
      const button = event.currentTarget;
      if (props.confirm && button.textContent !== props.confirm) {
        button.textContent = props.confirm;
        return;
      }
      shown.inert = true;
      button.textContent = 'One moment\u2026';
      const form = shown;
      const text = await work();
      form.inert = false;
      report(text || '');
      refreshInvites();
    },
  });
}

function guestRow(world, guest, report) {
  return el(
    'div',
    { className: 'pl' },
    el('b', { textContent: guest.n, style: 'flex:1' }),
    slowButton(
      {
        'aria-pressed': !!guest.b,
        disabled: !guest.a,
        title: guest.a ? '' : 'They have to be signed in when you invite them.',
      },
      guest.b ? 'Builds while you\u2019re away' : 'Only looks while you\u2019re away',
      () =>
        changeGuests(world, () => {
          guest.b = guest.b ? 0 : 1;
        }),
      report,
    ),
    slowButton(
      { 'aria-label': 'Remove the invitation of ' + guest.n },
      'Remove',
      () => changeGuests(world, () => removeGuest(world, guest)),
      report,
    ),
  );
}

function backupRow(world, backup, report) {
  const when = new Date(backup.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  return el(
    'div',
    { className: 'pl' },
    el('span', {
      textContent: `${when}, ${backup.by ? `before ${backup.by} built` : 'before you went back'}`,
      style: 'flex:1',
    }),
    slowButton({ confirm: 'Really go back?' }, 'Go back', () => goBack(world, backup), report),
  );
}

function backupRows(world, report) {
  const old = world?.online?.old || [];
  return old.length
    ? [
        el('p', { textContent: 'Versions from before your friends built:' }),
        ...old.map((backup) => backupRow(world, backup, report)),
      ]
    : [];
}

/**
 * chosenWorld() is the world whose invitations are listed, or undefined when there is none yet.
 * worldToInvite() is the world to invite into, made if needed. onInvited(world, text) runs afterwards.
 */
export function inviteForm({ chosenWorld, worldToInvite, onInvited, picker = '', withBackups }) {
  if (isOwnAddress()) {
    shown = shareForm({
      ...{ chosenWorld, picker, worldToShare: worldToInvite },
      backups: (world, report) => (withBackups ? backupRows(world, report) : []),
    });
    getLobby().then(refreshInvites);
    return shown;
  }
  const name = el('input', { maxLength: 16, id: 'invname', autocomplete: 'off' });
  const note = el('p', { role: 'status', id: 'invsay' });
  const waiting = el('div', { className: 'row', id: 'invwait' });
  const guests = el('div', { className: 'form', id: 'invguests' });
  const backups = el('div', { className: 'form', id: 'invbackups' });
  const blocked = el('div', { className: 'form', id: 'invblocked' });
  const mayBuild = el('input', { type: 'checkbox', id: 'invbuild' });
  const report = (text) => {
    note.textContent = text;
  };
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
          ? invitePlayer(name.value, worldToInvite, mayBuild.checked)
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
    el('label', { className: 'tick' }, mayBuild, 'May build while I\u2019m away'),
    send,
    note,
    guests,
    blocked,
    backups,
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
      el('p', { textContent: `Invited to ${world?.name}. They can come in whenever they want:` }),
      ...list.map((guest) => guestRow(world, guest, report)),
    );
    const old = withBackups ? backupRows(world, report) : [];
    backups.hidden = !old.length;
    backups.replaceChildren(...old);
    const removed = blockedRows(world, async (work) => {
      report(await work());
      refreshInvites();
    });
    blocked.hidden = !removed.length;
    blocked.replaceChildren(...removed);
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
    { id: 'invworld', onchange: () => (shown.load || refreshInvites)() },
    ...store.worlds.map((world, index) => el('option', { value: index, textContent: world.name })),
  );
  const chosenWorld = () => store.worlds[+select.value || 0];
  $('t-invite').replaceChildren(
    inviteForm({
      chosenWorld,
      worldToInvite: () => chosenWorld() || createWorld(),
      onInvited: start,
      withBackups: true,
      picker: store.worlds.length ? el('label', {}, 'Your world', select) : '',
    }),
  );
}
