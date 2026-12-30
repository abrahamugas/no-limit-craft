/*
 * Where somebody's surroundings obey them.
 *
 * What: inside your own open Frost Realm, plant domain or Gloom Domain, and in your own private dimension of one of
 *   these kinds, the ice, the garden or the moss does what you type (commands/ice-orders.js).
 * How: orderPlaceOf() gives the same kind of record for both:
 *     { id, uid, kind a key of REALM_KINDS, p middle (in a private dimension where its owner is), r reach, isPocket, has(position),
 *       spares(uid) is this player immune to it }
 *   ownPlace() is the one of the local player, for one kind or for any.
 *   ownCells() are the blocks of the place itself, which nothing with rooms may be dug through.
 * Exports: orderPlaceOf, ownPlace, ownCells, isStillThere.
 * Careful: a private dimension only obeys the one it belongs to, not a guest and not the headmaster. Whether somebody
 *   has the power is checked by whoever asks.
 */
import { P, W, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { cellsOfRealm, realmOf } from './frost-realm.js';
import { isSpared } from './immunity.js';
import { pocketDoor } from './pocket-land.js';
import { openingCells, ringCells } from './portal-ring.js';
import { voxelIndex } from './voxels.js';

/** Private dimensions are as big as a world, so whoever is spat out in one comes up this close to its owner. */
const POCKET_REACH = 160;

function pocketPlace(pocket, position) {
  return {
    id: `pocket ${pocket.number}`,
    uid: pocket.uid,
    kind: pocket.kind,
    p: position.clone(),
    r: POCKET_REACH,
    isPocket: true,
    spares: () => false,
    has: (position) => pocketAt(position)?.number === pocket.number,
  };
}

/** The place around this position that obeys the player with this lasting id, or null. */
export function orderPlaceOf(uid, position) {
  const pocket = pocketAt(position);
  if (pocket) {
    return pocket.uid === uid ? pocketPlace(pocket, position) : null;
  }
  const realm = realmOf(uid);
  if (!realm || realm.p.distanceTo(position) >= realm.r) {
    return null;
  }
  const { id, kind, p, r } = realm;
  return {
    ...{ id, uid, kind, p, r, isPocket: false },
    has: (other) => other.distanceTo(p) < r,
    spares: (other) => isSpared(realm, other),
  };
}

export function ownPlace(kind) {
  const place = orderPlaceOf(playerId(), P.p);
  return place && (!kind || place.kind === kind) ? place : null;
}

/** The indexes of the castle or roots of a domain, and of the portal of both, with the way through it. */
export function ownCells(place) {
  let cells = [];
  if (place.isPocket) {
    const door = pocketDoor(pocketAt(P.p));
    cells = [...ringCells(place.kind, door), ...openingCells(door)];
  } else {
    const realm = W.realms.find(({ id }) => id === place.id);
    cells = realm ? cellsOfRealm(realm) : [];
  }
  return new Set(cells.map(([x, y, z]) => voxelIndex(x, y, z)));
}

/** Can something still be built in this place? You have to be in your dimension, and a domain has to be open. */
export const isStillThere = (place) =>
  place.isPocket ? ownPlace()?.id === place.id : W.realms.some(({ id }) => id === place.id);
