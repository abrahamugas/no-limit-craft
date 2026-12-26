/*
 * Who is frozen with fear, and by whom.
 *
 * What: after Shock and fear, the player who did it can hurt the frightened ones with ordinary hits.
 * How: a list of pairs with the time they end. The host's list decides (player/golem-burst.js); the list of
 *   whoever did it only says whether to ask.
 * Exports: DREAD_SECONDS, shake, isShaken.
 */
export const DREAD_SECONDS = 5;

/** "player id of who did it : peer id of who is frightened" -> when it ends, in milliseconds. */
const shaken = new Map();

export function shake(uid, peerId, seconds) {
  shaken.set(`${uid}:${peerId}`, performance.now() + seconds * 1000);
}

export const isShaken = (uid, peerId) => (shaken.get(`${uid}:${peerId}`) ?? 0) > performance.now();
