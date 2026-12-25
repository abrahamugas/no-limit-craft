/*
 * Ranks and permissions.
 *
 * What: answers "may this player do that?" and changes ranks.
 * How: ranks from highest to lowest are headmaster, operator, member, visitor (RANK in constants.js).
 *     headmaster  everything, including choosing other headmasters and Tickler settings.
 *     operator    commands, building, changing ranks below headmaster.
 *     member      building; commands only when a headmaster or operator has allowed them.
 *     visitor     can only open doors.
 *   The world's creator starts as operator and can set their own rank to anything at any time.
 *   The host keeps the truth in G.roles and G.allow and broadcasts it; a client asks the host.
 * Exports: canUseCommands, canBuild, setOwnRole, setRank, setCommandsAllowed, broadcastRoles.
 * Careful: these checks protect the local player's own actions. Requests from other players are
 *   checked again by the host in net/messages.js; change both places together. The world's creator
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

/** Change another player's rank. Returns the message to show. */
export function setRank(peerId, role) {
  if (RANK[G.role] < 2) {
    return 'Only the headmaster or operator can change ranks.';
  }
  if (role === 'headmaster' && G.role !== 'headmaster') {
    return 'Only a headmaster can choose another headmaster.';
  }
  if (G.roles[peerId] === 'headmaster' && G.role !== 'headmaster') {
    return 'You can\u2019t change a headmaster\u2019s rank.';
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
