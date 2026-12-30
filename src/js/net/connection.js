/*
 * Opening, joining and leaving a shared world.
 *
 * What: connects this browser to friends through the page's "room" service.
 * How: core/service.js provides `room`, on the Claude page and at the game's own address. Everyone on the page sits in one
 *   lobby; a host advertises an open world in their lobby presence as { h: { c code, n world name,
 *   w host nickname, id world id, i invited player ids, g their accounts, f players called in just now, o 1 when
 *   open to everybody } } (net/invites.js explains i, g and f; net/away.js adds k, a and ow) and opens a second room named "ww-<code>". A friend who picks that world
 *   joins the same room and keeps sending "hello" every three seconds until the host answers with the
 *   world ("init", handled in net/messages.js). The host simulates creatures; everyone shares blocks.
 * Exports: getLobby, hostWorld, announceWorld, welcomeGuests, joinNote, joinWorld, leaveWorld.
 * Careful: elsewhere there is no room service and all of this quietly does nothing.
 *   The "ww-" prefix and the presence shape are shared with other players' browsers; do not rename
 *   them. leaveWorld() must undo everything open/host/join set up, because the same page can host or
 *   join again later.
 */
import { $ } from '../core/utils.js';
import { hasServices, isOwnAddress, useService } from '../core/service.js';
import { G, NET } from '../core/state.js';
import { removeModel } from '../entities/models.js';
import { playerId } from '../core/identity.js';
import { drawHosts } from '../ui/menu.js';
import { refreshInvites } from '../ui/invite-screen.js';
import { say } from '../ui/log.js';
import { announceWaiting } from './invites.js';
import { runInfo, yieldIfAsked } from './away.js';
import { yieldOwn } from './own-worlds.js';
import { beSentOut } from './removing.js';
import { nickname } from './link.js';
import { handleMessage } from './messages.js';
import { handlePeers } from './peers.js';
import { leaveVoice } from './voice.js';
import { forgetSteals } from './steal-messages.js';
import { forgetChests } from './chest-messages.js';

function learnOwnPeerId(lobby) {
  const self = lobby.peers().find((peer) => peer.sameTab);
  if (self) {
    NET.me = self.peer;
  }
}

/** The page-wide lobby, or null when friends cannot connect from this view. */
export async function getLobby() {
  if (NET.lobby) {
    return NET.lobby;
  }
  try {
    NET.lobby = await useService('room');
  } catch (error) {
    // No room service here.
  }
  if (NET.lobby) {
    NET.lobby.onPeers(
      (change) => {
        const self = change.peers.find((peer) => peer.sameTab);
        if (self) {
          NET.me = self.peer;
        }
        if (!$('menu').hidden && !$('t-join').hidden) {
          drawHosts();
        }
        refreshInvites();
        yieldOwn();
        yieldIfAsked();
      },
      () => {
        NET.lobby = null;
      },
    );
  }
  return NET.lobby;
}

/** key says which world it is, for the server at the game's own address. */
async function openRoom(code, key) {
  NET.out.clear();
  NET.room = isOwnAddress() ? await NET.lobby.join('ww-' + code, key) : await NET.lobby.join('ww-' + code);
  NET.unsubscribe = [
    NET.room.on('g', (message) => {
      if (!message.sameTab && message.data && typeof message.data === 'object') {
        try {
          handleMessage(message.peer, message.data);
        } catch (error) {
          // A malformed message from another player must never break the game.
        }
      }
    }),
    NET.room.onPeers((change) => handlePeers(change)),
    ...(NET.room.onOut ? [NET.room.onOut(beSentOut)] : []),
  ];
}

/** Host: show the open world, and who is invited, to everybody in the lobby. */
export function announceWorld() {
  if (!NET.hosting) {
    return Promise.resolve();
  }
  const { id, name, guests = [] } = G.world;
  const world = {
    c: NET.code,
    n: name.slice(0, 24),
    w: nickname(),
    id,
    i: isOwnAddress() ? [] : guests.map((guest) => guest.u),
  };
  // At the game's own address the server knows who is invited, and tells nobody else about the world.
  const invited = isOwnAddress() ? [] : guests;
  const accounts = invited.map((guest) => guest.a).filter(Boolean);
  const how = { g: accounts, f: NET.called, o: NET.openToAll ? 1 : 0, ...runInfo() };
  return NET.lobby.presence({ h: { ...world, ...how } });
}

let opening = Promise.resolve();

/**
 * Open the current world, to everybody on the page or only to invited players. Returns true, or a message
 * explaining why it could not. One call waits for the one before, so that no world is opened twice.
 */
export function hostWorld(everybody = true) {
  const world = G.world;
  opening = opening.then(() => openWorld(world, everybody));
  return opening;
}

async function openWorld(world, everybody) {
  const lobby = await getLobby();
  if (!lobby) {
    return 'Friends can\u2019t join from here. Open the game\u2019s own page while signed in, and share it with them.';
  }
  if (isOwnAddress() && !runInfo().k) {
    return 'The game\u2019s server can\u2019t be reached, so friends can\u2019t come in right now.';
  }
  const stillPlaying = () => G.on && G.world === world && !NET.client;
  if (!stillPlaying()) {
    return 'You left the world.';
  }
  try {
    if (!NET.hosting) {
      const code = Math.random().toString(36).slice(2, 8);
      learnOwnPeerId(lobby);
      await openRoom(code, runInfo().k);
      if (!stillPlaying()) {
        leaveWorld();
        return 'You left the world.';
      }
      NET.code = code;
      NET.hosting = true;
    }
    NET.openToAll = NET.openToAll || everybody;
    await announceWorld();
    return true;
  } catch (error) {
    leaveWorld();
    return 'Couldn\u2019t open the world to friends right now. Try again in a minute.';
  }
}

/** A world with invited players opens for them by itself whenever its owner plays it. */
export async function welcomeGuests(world) {
  const callingSomebody = NET.called.length > 0;
  if (!(world.guests?.length || world.access) || (!hasServices() && !callingSomebody)) {
    return;
  }
  const result = await hostWorld(false);
  if (result !== true && G.on && G.world === world) {
    say(result);
  }
}

/** Show a line above the list on the Join tab. An empty text hides it. */
export function joinNote(text) {
  $('joinsay').textContent = text;
  $('joinsay').hidden = !text;
}

function failToJoin(text) {
  leaveWorld();
  joinNote(text);
  announceWaiting(true);
  drawHosts();
}

/** Join a host found in the lobby: { peer, c code, h what the host shows there }. */
export async function joinWorld(host) {
  try {
    learnOwnPeerId(NET.lobby);
    NET.client = true;
    joinNote('');
    announceWaiting(false);
    NET.hostId = host.peer;
    NET.joined = host.h || null;
    await openRoom(host.c, host.h?.k);
    NET.waiting = true;
    const askForWorld = () => {
      if (!NET.waiting || !NET.room) {
        return;
      }
      NET.room.emit('g', { k: 'hello', u: playerId() }).catch(() => {
        failToJoin(
          isOwnAddress()
            ? 'Couldn\u2019t join. Try again in a minute.'
            : 'You may look at this page but not play together yet. Ask your friend to share it with you as Editor.',
        );
      });
      NET.retryTimer = setTimeout(askForWorld, 3000);
    };
    askForWorld();
  } catch (error) {
    failToJoin('Couldn\u2019t join. Try again in a minute.');
  }
}

export function leaveWorld() {
  leaveVoice();
  clearTimeout(NET.retryTimer);
  NET.unsubscribe.forEach((unsubscribe) => unsubscribe());
  NET.unsubscribe = [];
  NET.room?.leave().catch(() => {});
  if (NET.hosting) {
    NET.lobby?.presence({ h: null }).catch(() => {});
  }
  NET.room = null;
  NET.queue = [];
  NET.claims = {};
  forgetSteals();
  forgetChests();
  NET.called = [];
  NET.client = NET.hosting = NET.waiting = NET.openToAll = false;
  for (const other of NET.others.values()) {
    removeModel(other.g);
  }
  NET.others.clear();
}
