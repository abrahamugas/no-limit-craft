/*
 * Sending somebody out of a world for good.
 *
 * What: the owner removes a player, who can't come back until the owner lets them in again.
 * How: the world record keeps `blocked`: [{ a account, u player id, n nickname }]. At the game's own web address
 *   the server does it and also ends their connection (net/sharing.js, server/rules.js). On the Claude page the
 *   host tells everybody ("out"): the player's own game leaves, and all others stop showing and hearing them.
 * Exports: removePlayer, letBackIn, isBlocked, handleOut, beSentOut, isOut.
 * Careful: somebody who comes with another browser and another account is a new player. Only the owner may
 *   do this, and the owner is always the host.
 */
import { G, NET } from '../core/state.js';
import { store, persist } from '../core/storage.js';
import { isOwnAddress } from '../core/service.js';
import { removeModel } from '../entities/models.js';
import { quitToMenu } from '../session.js';
import { showTab } from '../ui/menu.js';
import { accountOf, changeGuests } from './away.js';
import { joinNote } from './connection.js';
import { netSend } from './link.js';
import { changeSharing } from './sharing.js';

const MAX_BLOCKED = 200;

export const isOut = (peerId) => NET.out.has(peerId);

export const isBlocked = (world, uid, account) =>
  (world.blocked || []).some((other) => (!!uid && other.u === uid) || (!!account && other.a === account));

function hide(peerId) {
  NET.out.add(peerId);
  const other = NET.others.get(peerId);
  if (other) {
    removeModel(other.g);
    NET.others.delete(peerId);
  }
}

/** Host: tell everybody that this page is out. */
export function sendOut(peerId) {
  hide(peerId);
  netSend({ k: 'out', p: peerId });
}

/** friend is an entry of NET.others. Returns the message to show. */
export async function removePlayer({ id, uid, name }) {
  const world = G.world;
  const account = accountOf(id);
  const done = `${name} was removed and can\u2019t come back. To undo it, look under Invite friends.`;
  if (isOwnAddress()) {
    const { problem } = await changeSharing(world, 'block', account);
    return problem || done;
  }
  world.blocked = [...(world.blocked || []), { a: account, u: uid, n: name }].slice(-MAX_BLOCKED);
  sendOut(id);
  const isThem = (guest) => (uid && guest.u === uid) || (account && guest.a === account);
  await changeGuests(world, () => {
    world.guests = (world.guests || []).filter((guest) => !isThem(guest));
  });
  return done;
}

/** Returns a problem as text, or nothing. */
export async function letBackIn(world, player) {
  if (isOwnAddress()) {
    return (await changeSharing(world, 'unblock', player.a)).problem;
  }
  world.blocked = world.blocked.filter((other) => other !== player);
  persist();
  return '';
}

/** This page was sent out. */
export function beSentOut() {
  const id = G.world?.visit || String(NET.joined?.id ?? '');
  quitToMenu();
  store.invites = (store.invites || []).filter((invite) => String(invite.id) !== id);
  persist();
  showTab('join');
  joinNote('The owner of this world has removed you.');
}

/** Client: the host says that somebody is out. */
export function handleOut(peerId) {
  if (peerId === NET.me) {
    beSentOut();
  } else if (typeof peerId === 'string') {
    hide(peerId);
  }
}
