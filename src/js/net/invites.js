/*
 * Inviting players by name.
 *
 * What: finds a player who is waiting on "Join a friend", invites them into a world, and remembers who
 *   may always come back into it.
 * How: a waiting player shows { j: { n nickname, u player id } } in their lobby presence. An invitation
 *   writes that player into the world record (guests: [{ u, n, a, b }], with a their account and b 1 when
 *   they may build while the owner is away), so it lasts, and calls their open page
 *   in (NET.called: [[peer id, stamp]]). While the world is played, net/connection.js advertises both
 *   lists as h.i and h.f. The friend's page goes in by itself when it finds its own peer id in h.f with a
 *   stamp it has not answered yet, and offers a button when it finds its player id in h.i. Worlds a
 *   player was invited to are kept in store.invites: [{ id world id, n world name, w owner's nickname, o owner's account }].
 * Exports: announceWaiting, waitingPlayers, invitePlayer, removeGuest, mayEnter, openWorlds, answerCall,
 *   myInvites, isInviteOnly.
 * Careful: everything in presence is written by other browsers, so it is checked here. A player id is not
 *   a password: an invitation keeps a world out of other people's lists, but it is no lock against
 *   somebody who changes the game. An invitation belongs to a browser and, when the page service names one, to an account.
 *   Only the account decides who may do what while the owner is away (net/away.js).
 */
import { NET } from '../core/state.js';
import { isOwnAddress } from '../core/service.js';
import { store, persist } from '../core/storage.js';
import { playerId } from '../core/identity.js';
import { nickname } from './link.js';
import { isAccount } from './online.js';
import { isBlocked } from './removing.js';

const MAX_GUESTS = 40;
const MAX_CALLS = 20;
const MAX_INVITES = 30;

/** Stamps of the calls this page has already followed, so that leaving a world does not pull you back. */
const answered = new Set();

const isPlayerId = (value) => Number.isSafeInteger(value) && value > 0;
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Tell the lobby whether this player is waiting on "Join a friend". */
export function announceWaiting(waiting) {
  if (isOwnAddress()) {
    return; // Strangers are on this page too, and links work without names.
  }
  NET.lobby?.presence({ j: waiting ? { n: nickname(), u: playerId() } : null }).catch(() => {});
}

/** Everybody waiting on "Join a friend": [{ peer, n, u }]. */
export function waitingPlayers() {
  return (NET.lobby?.peers() || [])
    .filter(
      (peer) => !peer.sameTab && typeof peer.presence?.j?.n === 'string' && isPlayerId(peer.presence.j.u),
    )
    .map((peer) => ({
      peer: peer.peer,
      n: peer.presence.j.n.slice(0, 16),
      u: peer.presence.j.u,
      a: isAccount(peer.by) ? peer.by : null,
    }));
}

/**
 * Invite the waiting player called `name` into the world that getWorld() returns. It is only asked for
 * once the player is found. Returns { world, text }; world is missing when nobody was invited.
 */
export function invitePlayer(name, getWorld, mayBuild) {
  if (!name.trim()) {
    return { text: 'Type the name of the player first.' };
  }
  const found = waitingPlayers().filter((player) => sameName(player.n, name));
  if (!found.length) {
    return {
      text: `Nobody called ${name.trim()} is waiting. Ask them to open Join a friend and tell you the name they typed there.`,
    };
  }
  if (found.length > 1) {
    return {
      text: `${found.length} players called ${found[0].n} are waiting. Ask one to change their name.`,
    };
  }
  const [player] = found;
  const world = getWorld();
  const others = (world.guests || []).filter(
    (guest) => guest.u !== player.u && !(guest.a && guest.a === player.a),
  );
  if (others.length >= MAX_GUESTS) {
    return { text: `This world has ${MAX_GUESTS} invited players already. Remove one first.` };
  }
  world.guests = [...others, { u: player.u, n: player.n, a: player.a, b: mayBuild ? 1 : 0 }];
  persist();
  NET.called = [...NET.called.filter(([peer]) => peer !== player.peer), [player.peer, Date.now()]].slice(
    -MAX_CALLS,
  );
  return { world, text: `${player.n} is invited and on the way.` };
}

export function removeGuest(world, guest) {
  world.guests = (world.guests || []).filter((other) => other.u !== guest.u);
}

/** Host: may this player come into the open world? */
export const mayEnter = (world, uid, account) =>
  !isBlocked(world, uid, account) &&
  (NET.openToAll ||
    (world.guests || []).some((guest) => (guest.u && guest.u === uid) || (guest.a && guest.a === account)));

export const isInviteOnly = (host) => host.o !== 1;

/** Friend: the open worlds this player can see, as [{ peer, h, invited }]. */
export function openWorlds() {
  const me = playerId();
  const account = NET.lobby?.peers().find((peer) => peer.sameTab)?.by;
  const has = (list, value) => Array.isArray(list) && !!value && list.includes(value);
  return (NET.lobby?.peers() || [])
    .filter((peer) => !peer.sameTab && /^[a-z0-9]{3,8}$/.test(peer.presence?.h?.c))
    .map((peer) => ({
      peer: peer.peer,
      h: peer.presence.h,
      invited: has(peer.presence.h.i, me) || has(peer.presence.h.g, account),
    }))
    .filter((world) => world.invited || !isInviteOnly(world.h));
}

/** Friend: the world that is calling this page in right now, if any. Every call is answered once. */
export function answerCall(worlds) {
  for (const world of worlds) {
    const calls = Array.isArray(world.h.f) ? world.h.f : [];
    const call = calls.find((entry) => Array.isArray(entry) && entry[0] === NET.me);
    const stamp = call && `${world.h.c} ${call[1]}`;
    if (stamp && world.invited && !answered.has(stamp)) {
      answered.add(stamp);
      return world;
    }
  }
  return null;
}

/** Friend: bring the list of worlds this player was invited to up to date and return it. */
export function myInvites(worlds) {
  const before = Array.isArray(store.invites) ? store.invites : [];
  const online = worlds
    .filter((world) => world.invited)
    .map(({ h }) => ({
      id: String(h.id).slice(0, 30),
      n: String(h.n).slice(0, 24),
      w: String(h.ow || h.w).slice(0, 16),
      ...(isAccount(h.a) ? { o: h.a } : {}),
    }));
  // A world that is being played but no longer lists this player has taken the invitation back.
  const playing = (NET.lobby?.peers() || []).map((peer) => String(peer.presence?.h?.id));
  const offline = before.filter((invite) => !playing.includes(invite.id));
  const after = [...offline, ...online].slice(-MAX_INVITES);
  if (JSON.stringify(after) !== JSON.stringify(before)) {
    store.invites = after;
    persist();
  }
  return { offline };
}
