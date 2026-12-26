/*
 * The thin end of multiplayer that the rest of the game talks to.
 *
 * What: queueing a message for friends, listing the other players, and describing "who is acting".
 * How: netSend() only queues; net/sync.js drains the queue one message every 75 ms. When no room is
 *   open the message is dropped, so single-player code can call netSend() without checking.
 * Exports: netSend, otherPlayers, friendsAreHere, everyone, actor, syncEnvironment, nickname.
 * Careful: message shapes are a protocol shared with other players' browsers, which may run an older
 *   copy of the game. Keep the one-letter keys (k for kind, e for edits, p for position, ...) as they
 *   are. net/messages.js lists every kind.
 */
import { $ } from '../core/utils.js';
import { G, P, NET, playerIsTarget } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { isHidden } from '../player/body.js';

export function netSend(message) {
  if (NET.room) {
    NET.queue.push(message);
  }
}

export const otherPlayers = () => [...NET.others.values()];

/** True when somebody else is in this world. A world that is only open to friends does not count. */
export const friendsAreHere = () => NET.client || NET.others.size > 0;

/** Every player as { id, uid, p, target }; uid is the lasting player id (core/identity.js); target says whether creatures may attack them. */
export function everyone() {
  const others = otherPlayers().map((other) => ({
    id: other.id,
    uid: other.uid,
    p: other.p,
    target: !other.cloaked && (other.mode === 'survival' || other.mode === 'adventure'),
  }));
  return [{ id: NET.me, uid: playerId(), p: P.p, target: playerIsTarget() && !isHidden() }, ...others];
}

/** The local player as the "actor" of a world command: where they are, where they look, their rank. */
export const actor = () => ({
  id: NET.me,
  uid: playerId(),
  p: P.p,
  yaw: P.yaw,
  role: G.role,
  owner: G.owner,
});

/** Tell friends about the time of day, weather and gravity. */
export const syncEnvironment = () => netSend({ k: 'env', t: G.time, r: G.rain, g: G.g });

export const nickname = () => ($('nick').value.trim() || 'Player').slice(0, 16);
