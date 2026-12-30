/*
 * The messages of the shadow hands, and of attacks that are stronger against players.
 *
 * What: what a friend's game may ask the host for.
 * How: from a client to the host:
 *     smite { l peer ids, d damage to a creature, w power key }   my power hits these players (player/smite.js)
 *     hands { p [x, y, z] }                    shadow hands come up here
 *     handorder { c call or leave }            an order for all of my hands
 *     handtask { i creature id, t text, b both }   a task for one of them, or for all
 *   The host answers with "struck" and "tell" (net/messages.js).
 * Exports: SHADOW_REQUESTS, handleShadowRequest.
 * Careful: the host checks in its own list that the sender has the power. messages.js has already checked that they
 *   are at least a member.
 */
import { clamp } from '../core/utils.js';
import { G, NET } from '../core/state.js';
import { RANK, WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { ownsMoves } from '../player/claims.js';
import { handOrderForPlayer, handTaskForPlayer, raiseHandsForPlayer } from '../player/shadow-hands.js';
import { smiteForPlayer, strongKey } from '../player/smite.js';

export const SHADOW_REQUESTS = ['smite', 'hands', 'handorder', 'handtask'];
/** A move reaches this far, and the host sees friends a little late. */
const HANDS_REACH = 60;
const HANDS_PAUSE = 1500;

/** `hardest` is the most damage this friend can do to a creature with one hit. */
export function handleShadowRequest(from, message, role, hardest) {
  const sender = NET.others.get(from);
  if (!sender?.uid || sender.mode === 'spectator') {
    return;
  }
  if (message.k === 'smite') {
    const known = typeof message.w === 'string' && strongKey({ key: message.w }) === message.w;
    if (known && ownsMoves(sender, message.w) && Array.isArray(message.l)) {
      smiteForPlayer(
        { id: from, p: sender.p, name: sender.name },
        message.l.slice(0, 40),
        clamp(+message.d || 0, 0, hardest),
      );
    }
    return;
  }
  if (!ownsMoves(sender, 'shadow')) {
    return;
  }
  const mayCommand = RANK[role] >= 2 || !!G.allow[from];
  const who = { id: from, uid: sender.uid, p: sender.p.clone(), yaw: sender.yaw, role, mayCommand };
  if (message.k === 'hands') {
    const valid = Array.isArray(message.p) && message.p.length === 3 && message.p.every(Number.isFinite);
    const now = performance.now();
    if (!valid || now - (sender.handsAt ?? -1e9) < HANDS_PAUSE) {
      return;
    }
    const spot = new THREE.Vector3(...message.p);
    spot.y = clamp(spot.y, WORLD_BOTTOM, WORLD_TOP);
    if (spot.distanceTo(who.p) < HANDS_REACH) {
      sender.handsAt = now;
      raiseHandsForPlayer(who, spot);
    }
  }
  if (message.k === 'handorder') {
    handOrderForPlayer(who, message.c);
  }
  if (message.k === 'handtask' && typeof message.t === 'string') {
    handTaskForPlayer(who, message.i, message.t.slice(0, 200), !!message.b);
  }
}
