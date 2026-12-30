/*
 * Ranks and permissions.
 *
 * What: answers "may this player do that?" and changes ranks.
 * How: ranks from highest to lowest are headmaster, operator, member, visitor (RANK in constants.js).
 *     headmaster  everything, including choosing operators, powers and Tickler settings. Only the person who
 *                 made the world can be headmaster.
 *     operator    commands, building, making friends member or visitor.
 *     member      building; commands only when a headmaster or operator has allowed them.
 *     visitor     can only open doors.
 *   The world's creator starts as headmaster and can set their own rank to anything at any time.
 *   The host keeps the truth in G.roles and G.allow and broadcasts it; a client asks the host.
 *   Abilities work on a headmaster like on anybody else, except in creative mode (isSafeHeadmaster).
 * Exports: canUseCommands, canBuild, isSafeHeadmaster, setOwnRole, setRank, rankRefusal, readRank,
 *   setCommandsAllowed, broadcastRoles.
 * Careful: these checks protect the local player's own actions. Requests from other players are
 *   checked again by the host in net/messages.js, with the same rankRefusal(). The world's creator
 *   can always change their own rank back, even as a visitor.
 */
import { RANK } from './core/constants.js';
import { G, NET } from './core/state.js';
import { netSend } from './net/link.js';
import { drawHud } from './ui/hud.js';

export function canUseCommands() {
  if (RANK[G.role] >= 2) {
    return true;
  }
  if (G.role !== 'member') {
    return false;
  }
  return !!G.allow[NET.me];
}

/** Building also needs a game mode that allows it. Spectators may, so that they can haunt people. */
export const canBuild = () => G.role !== 'visitor' && G.mode !== 'adventure';

/** A headmaster in creative mode: orders of a domain never touch them, and moss never turns them. */
export function isSafeHeadmaster(peerId) {
  const isMe = peerId === NET.me;
  const role = isMe ? G.role : G.roles[peerId];
  const mode = isMe ? G.mode : NET.others.get(peerId)?.mode;
  return role === 'headmaster' && mode === 'creative';
}

/** The host tells everyone the current ranks and command permissions. */
export function broadcastRoles() {
  if (NET.hosting) {
    netSend({ k: 'roles', r: { ...G.roles, [NET.me]: G.role }, a: G.allow });
  }
}

/** Change the local player's own rank (only offered to the world's creator). */
export function setOwnRole(role) {
  G.role = role;
  drawHud();
  broadcastRoles();
}

/** The rank in a message from the host. Nobody but the creator is headmaster, whatever the message says. */
export function readRank(role) {
  if (role === 'headmaster') {
    return 'operator';
  }
  return Object.hasOwn(RANK, role) ? role : null;
}

/** Why somebody with rank `by` can't change a friend from rank `from` to rank `to`, or an empty text. */
export function rankRefusal(by, from, to) {
  if (!Object.hasOwn(RANK, to)) {
    return 'There is no such rank.';
  }
  if (to === 'headmaster' || from === 'headmaster') {
    return 'Only the person who made this world can be headmaster.';
  }
  if (RANK[by] < 2) {
    return 'Only the headmaster or operator can change ranks.';
  }
  if (by !== 'headmaster' && (to === 'operator' || from === 'operator')) {
    return 'Only the headmaster can choose who is an operator.';
  }
  return '';
}

/** Change another player's rank. Returns the message to show. */
export function setRank(peerId, role) {
  const refusal = rankRefusal(G.role, G.roles[peerId] || 'member', role);
  if (refusal) {
    return refusal;
  }
  if (NET.client) {
    netSend({ k: 'rank', id: peerId, r: role });
    return 'Asked for the rank change.';
  }
  G.roles[peerId] = role;
  broadcastRoles();
  return 'Rank changed to ' + role + '.';
}

/** Let a member use commands, or stop them. Returns the message to show. */
export function setCommandsAllowed(peerId, allowed) {
  if (RANK[G.role] < 2) {
    return 'Only the headmaster or operator can do that.';
  }
  if (NET.client) {
    netSend({ k: 'allow', id: peerId, v: allowed });
    return 'Asked.';
  }
  G.allow[peerId] = allowed;
  broadcastRoles();
  return allowed ? 'They can use commands now.' : 'Their commands are off.';
}
