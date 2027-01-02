/*
 * The pause screen (Esc or M).
 *
 * What: game mode buttons, the list of players with their ranks, opening the world to friends,
 *   settings, help, and saving and quitting.
 * How: one dialog, rebuilt from scratch after every change. The rank drop-down for "You" is only
 *   usable by the world's creator; the drop-downs and the "Commands" button for friends are only
 *   usable by an operator or headmaster, and offer only ranks that they may give.
 * Exports: openPause, initHudButtons.
 * Careful: mode buttons are disabled for players who are neither the creator nor allowed commands.
 *   The "Commands: allowed" button only appears for members, because other ranks do not need it.
 *   For a client the quit button reads "Leave" and nothing is saved.
 */
import { $, el } from '../core/utils.js';
import { RANK, MODES } from '../core/constants.js';
import { G, NET } from '../core/state.js';
import { otherPlayers } from '../net/link.js';
import { announceWorld, hostWorld } from '../net/connection.js';
import { accountOf, changeGuests, startOnline } from '../net/away.js';
import { isOwnAddress } from '../core/service.js';
import { removePlayer } from '../net/removing.js';
import { changeSharing } from '../net/sharing.js';
import { canUseCommands, rankRefusal, setOwnRole, setRank, setCommandsAllowed } from '../ranks.js';
import { setMode } from '../player/status.js';
import { quitToMenu } from '../session.js';
import { say } from './log.js';
import { showModal, closeModal, backButton, openChat, openCommandBar } from './modal.js';
import { openChestOfThings } from './inventory-screen.js';
import { isLoggedIn } from '../net/account.js';
import { openSocialBox } from './mailbox.js';
import { inviteForm } from './invite-screen.js';
import { openHelp } from './help.js';
import { buildSettings } from './settings.js';

const RANKS_HIGH_TO_LOW = Object.keys(RANK).reverse();

/** One row of the player list. `mayBecome(rank)` says which other ranks the viewer may choose. */
function playerRow(name, role, mayBecome, onChange, ...extra) {
  const ranks = RANKS_HIGH_TO_LOW.filter((rank) => rank === role || mayBecome(rank));
  const select = el(
    'select',
    {
      'aria-label': 'Rank for ' + name,
      onchange() {
        onChange(select.value);
        openPause();
      },
    },
    ...ranks.map((rank) => el('option', { value: rank, textContent: rank, selected: rank === role })),
  );
  select.disabled = ranks.length < 2;
  return el('div', { className: 'pl' }, el('b', { textContent: name, style: 'flex:1' }), select, ...extra);
}

/** At the game's own web address the owner's choice also counts the next time this friend comes. */
function keepRank({ id }, rank) {
  const guest = (G.world.guests || []).find((other) => other.a === accountOf(id));
  if (G.owner && isOwnAddress() && guest && ['member', 'visitor'].includes(rank)) {
    changeSharing(G.world, 'changeGuest', guest.a, { r: rank === 'member' ? 1 : 0, b: guest.b });
  }
}

function friendRow(friend) {
  const mayManage = RANK[G.role] >= 2;
  const role = G.roles[friend.id] || 'member';
  const commandsButton =
    mayManage && role === 'member'
      ? el('button', {
          textContent: G.allow[friend.id] ? 'Commands: allowed' : 'Commands: not allowed',
          'aria-pressed': !!G.allow[friend.id],
          onclick() {
            say(setCommandsAllowed(friend.id, !G.allow[friend.id]));
            openPause();
          },
        })
      : '';
  const removeButton = el('button', {
    textContent: 'Remove',
    'aria-label': 'Remove ' + friend.name,
    async onclick() {
      if (removeButton.dataset.sure) {
        removeButton.disabled = true;
        say(await removePlayer(friend));
        openPause();
      } else {
        removeButton.dataset.sure = 1;
        removeButton.textContent = 'Really remove?';
      }
    },
  });
  return playerRow(
    friend.name,
    role,
    (rank) => !rankRefusal(G.role, role, rank),
    (rank) => {
      say(setRank(friend.id, rank));
      keepRank(friend, rank);
    },
    commandsButton,
    G.owner ? removeButton : '',
  );
}

function friendsSection() {
  if (!G.owner || isOwnAddress()) {
    return '';
  }
  if (NET.openToAll) {
    return el('p', {
      style: 'margin:0',
      textContent:
        'Open to everybody who can open this game page. They pick Join a friend on the start screen while you play.',
    });
  }
  return el('button', {
    textContent: 'Open this world to friends',
    onclick: async (event) => {
      event.target.disabled = true;
      event.target.textContent = 'Opening\u2026';
      const result = await hostWorld();
      if (result !== true) {
        say(result);
        closeModal();
      } else {
        openPause();
      }
    },
  });
}

/** Invite somebody into the world being played, without leaving it. */
function inviteSection() {
  if (!G.owner) {
    return [];
  }
  const world = G.world;
  return [
    el('h3', { textContent: 'Invite friends' }),
    inviteForm({
      chosenWorld: () => world,
      worldToInvite: () => world,
      async onInvited() {
        const result = NET.hosting ? await announceWorld() : await hostWorld(false);
        if (typeof result === 'string') {
          say(result);
        }
        await (world.online ? changeGuests(world, () => {}) : startOnline(world));
      },
    }),
  ];
}

export function openPause() {
  const modeButtons = el(
    'div',
    { className: 'row' },
    ...MODES.map((mode) =>
      el('button', {
        textContent: mode[0].toUpperCase() + mode.slice(1),
        'aria-pressed': G.mode === mode,
        disabled: !(G.owner || canUseCommands()),
        onclick() {
          setMode(mode);
          openPause();
        },
      }),
    ),
  );
  const players = el('div', { style: 'display:grid;gap:8px' });
  players.append(playerRow('You', G.role, () => G.owner, setOwnRole));
  for (const friend of otherPlayers()) {
    players.append(friendRow(friend));
  }
  showModal(
    el(
      'div',
      { className: 'row' },
      el('h2', { textContent: G.world.name }),
      backButton(),
      el('button', { textContent: 'Help', onclick: openHelp }),
      isLoggedIn() ? el('button', { textContent: 'Friends and mail', onclick: () => openSocialBox() }) : '',
      el('button', {
        textContent: NET.client || G.world.away ? 'Leave' : 'Save and quit',
        onclick: quitToMenu,
      }),
    ),
    el('h3', { textContent: 'Game mode' }),
    modeButtons,
    el('h3', { textContent: 'Players and ranks' }),
    el('p', {
      style: 'margin:0',
      textContent:
        'Only the person who made the world can be headmaster, and only the headmaster chooses operators. Operators can do almost anything. Members can build, and use commands if allowed. Visitors can only open doors.',
    }),
    players,
    friendsSection(),
    ...inviteSection(),
    el('h3', { textContent: 'Settings' }),
    ...buildSettings(),
  );
}

/** The three always-visible buttons in the top right corner. */
export function initHudButtons() {
  $('b-chat').onclick = openChat;
  $('b-cmd').onclick = openCommandBar;
  $('b-inv').onclick = openChestOfThings;
  $('b-menu').onclick = openPause;
}
