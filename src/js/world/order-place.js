/*
 * Where somebody's surroundings obey them.
 *
 * What: inside your own open Frost Realm, plant domain or Gloom Domain, and in your own private dimension of one of
 *   these kinds, the ice, the garden or the moss does what you type (commands/ice-orders.js).
 * How: orderPlaceOf() gives the same kind of record for both:
 *     { id, uid, kind a key of REALM_KINDS, p middle, r reach, isPocket, has(position) }
 *   ownPlace() is the one of the local player, for one kind or for any.
 * Exports: orderPlaceOf, ownPlace, isStillThere.
 * Careful: a private dimension only obeys the one it belongs to, not a guest and not the headmaster. Whether somebody
 *   has the power is checked by whoever asks.
 */
import { P, W, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { realmOf } from './frost-realm.js';
import { pocketMiddle } from './pocket-land.js';

/** Somebody who is spat out in a private dimension stays this close to its middle, on the island. */
const POCKET_REACH = 95;

function pocketPlace(pocket) {
  const [x, y, z] = pocketMiddle(pocket);
  return {
    id: `pocket ${pocket.number}`,
    uid: pocket.uid,
    kind: pocket.kind,
    p: new THREE.Vector3(x + 0.5, y, z + 0.5),
    r: POCKET_REACH,
    isPocket: true,
    has: (position) => pocketAt(position)?.number === pocket.number,
  };
}

/** The place around this position that obeys the player with this lasting id, or null. */
export function orderPlaceOf(uid, position) {
  const pocket = pocketAt(position);
  if (pocket) {
    return pocket.uid === uid ? pocketPlace(pocket) : null;
  }
  const realm = realmOf(uid);
  if (!realm || realm.p.distanceTo(position) >= realm.r) {
    return null;
  }
  const { id, kind, p, r } = realm;
  return { id, uid, kind, p, r, isPocket: false, has: (other) => other.distanceTo(p) < r };
}

export function ownPlace(kind) {
  const place = orderPlaceOf(playerId(), P.p);
  return place && (!kind || place.kind === kind) ? place : null;
}

/** Can something still be built in this place? You have to be in your dimension, and a domain has to be open. */
export const isStillThere = (place) =>
  place.isPocket ? ownPlace()?.id === place.id : W.realms.some(({ id }) => id === place.id);
