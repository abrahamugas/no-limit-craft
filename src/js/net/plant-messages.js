/*
 * The messages of the plant power that Snowcrown doesn't have.
 *
 * What: healing friends, and the giant plants of the domain. Poison and opening the domain use "core" and
 *   "realm" of net/snow-messages.js with `v: 1`.
 * How: from a client to the host:
 *     herbs { l peer ids }                heal these players
 *     snapling { n how many }             my garden grows fighters (entities/snaplings.js)
 *   from the host:
 *     herbed { to, n name, h health }     somebody's herbs heal you
 *     sprout { p, y yaw, h height }       a giant plant comes out of the ground here
 *     bitten { to, n name }               a giant plant of this player's domain got you
 * Exports: handlePlantRequest, handlePlantAnswer.
 * Careful: messages.js has checked that a request comes from at least a member and an answer from the host. The
 *   host works out how much is healed from the level in the sender's presence.
 */
import { clamp } from '../core/utils.js';
import { NET, P } from '../core/state.js';
import { showSprout } from '../entities/garden-plants.js';
import { holderFor, ownsPower, powerNames } from '../player/claims.js';
import { beBitten, beHealed, growForGarden, healForPlayer } from '../player/plants.js';

const HEAL_REACH = 45;
/** A little less than the shortest wait of the move, in milliseconds. */
const PAUSE = 4000;

export function handlePlantRequest(from, message) {
  const sender = NET.others.get(from);
  if (message.k === 'snapling') {
    if (sender?.uid && sender.mode !== 'spectator' && ownsPower(sender, 'plant')) {
      growForGarden({ id: from, uid: sender.uid, p: sender.p.clone(), yaw: sender.yaw }, message.n);
    }
    return;
  }
  if (message.k !== 'herbs' || !Array.isArray(message.l) || !sender?.uid || !sender.plants) {
    return;
  }
  const now = performance.now();
  const allowed =
    sender.mode !== 'spectator' &&
    !holderFor(sender.uid, powerNames({ key: 'plant' })) &&
    !(now - sender.herbsAt < PAUSE);
  if (!allowed) {
    return;
  }
  sender.herbsAt = now;
  const placeOf = (id) => (id === NET.me ? P.p : NET.others.get(id)?.p);
  const near = message.l
    .slice(0, 20)
    .filter((id) => id !== from && placeOf(id)?.distanceTo(sender.p) < HEAL_REACH);
  healForPlayer({ uid: sender.uid, name: sender.name }, near, 8 + sender.plants);
}

export function handlePlantAnswer(message) {
  if (message.k === 'sprout') {
    const { p, y, h } = message;
    if (Array.isArray(p) && p.length === 3 && [...p, y, h].every(Number.isFinite)) {
      showSprout(new THREE.Vector3(...p), y, clamp(h, 1, 12));
    }
    return;
  }
  if (message.to !== NET.me) {
    return;
  }
  const name = String(message.n || 'Somebody').slice(0, 16);
  if (message.k === 'herbed' && Number.isFinite(message.h)) {
    beHealed(name, clamp(message.h, 0, 20));
  }
  if (message.k === 'bitten') {
    beBitten(name);
  }
}
