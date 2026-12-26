/*
 * Opening, joining and leaving a shared world.
 *
 * What: connects this browser to friends through the page's "room" service.
 * How: the hosted game page provides `window.claude.use('room')`. Everyone on the page sits in one
 *   lobby; a host advertises an open world in their lobby presence as { h: { c code, n world name,
 *   w host nickname } } and opens a second room named "ww-<code>". A friend who picks that world
 *   joins the same room and keeps sending "hello" every three seconds until the host answers with the
 *   world ("init", handled in net/messages.js). The host simulates creatures; everyone shares blocks.
 * Exports: getLobby, hostWorld, joinWorld, leaveWorld.
 * Careful: outside the hosted page there is no room service and all of this quietly does nothing.
 *   The "ww-" prefix and the presence shape are shared with other players' browsers; do not rename
 *   them. leaveWorld() must undo everything open/host/join set up, because the same page can host or
 *   join again later.
 */
import { $, el } from '../core/utils.js';
import { G, NET } from '../core/state.js';
import { removeModel } from '../entities/models.js';
import { drawHosts } from '../ui/menu.js';
import { nickname } from './link.js';
import { handleMessage } from './messages.js';
import { handlePeers } from './peers.js';
import { forgetSteals } from './steal-messages.js';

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
    NET.lobby = (await window.claude?.use?.('room')) || null;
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
        if (!$('t-join').hidden) {
          drawHosts();
        }
      },
      () => {
        NET.lobby = null;
      },
    );
  }
  return NET.lobby;
}

async function openRoom(code) {
  NET.room = await NET.lobby.join('ww-' + code);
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
  ];
}

/** Open the current world to friends. Returns true, or a message explaining why it could not. */
export async function hostWorld() {
  const lobby = await getLobby();
  if (!lobby) {
    return 'Friends can\u2019t join from here. Open the game\u2019s own page while signed in, and share it with them.';
  }
  try {
    const code = Math.random().toString(36).slice(2, 8);
    learnOwnPeerId(lobby);
    await openRoom(code);
    NET.hosting = true;
    await lobby.presence({ h: { c: code, n: G.world.name.slice(0, 24), w: nickname() } });
    return true;
  } catch (error) {
    NET.room = null;
    return 'Couldn\u2019t open the world to friends right now. Try again in a minute.';
  }
}

function failToJoin(text) {
  clearTimeout(NET.retryTimer);
  leaveWorld();
  $('hosts').replaceChildren(el('p', { textContent: text }));
}

/** Join a host found in the lobby: { peer, c code }. */
export async function joinWorld(host) {
  try {
    learnOwnPeerId(NET.lobby);
    NET.client = true;
    NET.hostId = host.peer;
    await openRoom(host.c);
    NET.waiting = true;
    const askForWorld = () => {
      if (!NET.waiting || !NET.room) {
        return;
      }
      NET.room.emit('g', { k: 'hello' }).catch(() => {
        failToJoin(
          'You need the Contributor role on this page to join in. Ask your friend to change it in Share.',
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
  NET.client = NET.hosting = NET.waiting = false;
  for (const other of NET.others.values()) {
    removeModel(other.g);
  }
  NET.others.clear();
}
