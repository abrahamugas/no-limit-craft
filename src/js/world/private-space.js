/*
 * The private space inside a domain: a dome that nothing goes into except the domain's maker, until they let it in.
 *
 * What: every open Frost Realm, Plant Domain or Gloom Domain can have one. Other players, golems, servants and wild
 *   creatures are kept outside, and so are shots, explosions, bites and blows. Whoever is inside is sheltered from
 *   the domain itself as well: its cold, its moss, its plants and its hunters.
 * How: realm.space (see world/frost-realm.js) is null or { p middle on the ground, r radius, ok lasting ids of the
 *   players let in, lets LET_OWN + LET_WILD for creatures }. Friends get it along with the realms.
 *   The host moves creatures out with keepCreaturesOut(). Every player's own game moves that player out
 *   (player/private-space.js), as it also keeps them inside a domain.
 *   Everything that hurts or changes something from afar asks cutsOff(), isSheltered() or mayReach().
 * Exports: LET_OWN, LET_WILD, SPACE_SIZES, spaceAt, mayEnter, mayCreatureEnter, isSheltered, cutsOff, mayReach,
 *   stopsShot, leaveSpace, keepCreaturesOut, spaceRowOf, readSpaceRow.
 * Careful: this imports only the state and the blocks, so that every module can use it. Whoever is held in a moss
 *   trap stays where they are.
 */
import { E, W } from '../core/state.js';
import { groundY, isSolid } from './voxels.js';

/** Bits of space.lets: the maker's golems and servants, and all creatures that belong to nobody. */
export const LET_OWN = 1;
export const LET_WILD = 2;

/** Name and radius in blocks. */
export const SPACE_SIZES = [
  { name: 'Small', r: 5 },
  { name: 'Normal', r: 9 },
  { name: 'Big', r: 16 },
  { name: 'Giant', r: 30 },
];
const MOST_LET_IN = 40;
/** They end up this far outside the edge. */
const MARGIN = 0.3;

const isIn = (space, position) => space.p.distanceTo(position) < space.r;

/** The domain whose private space this place is in, or undefined. */
export const spaceAt = (position) => W.realms.find(({ space }) => space && isIn(space, position));

/** May the player with this lasting id go into the private space of this domain? */
export const mayEnter = (realm, uid) => uid === realm.uid || realm.space.ok.includes(uid);

export function mayCreatureEnter(realm, creature) {
  if (!creature.owner) {
    return !!(realm.space.lets & LET_WILD);
  }
  return creature.owner === realm.uid
    ? !!(realm.space.lets & LET_OWN)
    : realm.space.ok.includes(creature.owner);
}

/** Does the domain itself leave whoever is here alone? */
export const isSheltered = (position) => !!spaceAt(position);

/** Is `to` in a private space that `from` is outside of? */
export function cutsOff(from, to) {
  const realm = spaceAt(to);
  return !!realm && !isIn(realm.space, from);
}

/** May this player change or use something here? */
export function mayReach(uid, position) {
  const realm = spaceAt(position);
  return !realm || mayEnter(realm, uid);
}

/** Does a shot stop at the edge between these two places? `uid` is the player whose own shot it is. */
export function stopsShot(shot, from, to, uid) {
  const realm = spaceAt(to);
  if (!realm || isIn(realm.space, from)) {
    return false;
  }
  if (!shot.mob) {
    return !mayEnter(realm, uid);
  }
  return shot.from ? !mayCreatureEnter(realm, shot.from) : !(realm.space.lets & LET_WILD);
}

/** Move a body { p, v } sideways out of the space. Returns how far, or 0 when it is outside already. */
export function leaveSpace(space, { p, v }) {
  if (!isIn(space, p)) {
    return 0;
  }
  const dx = p.x - space.p.x;
  const dz = p.z - space.p.z;
  const height = p.y - space.p.y;
  const flat = Math.hypot(dx, dz);
  const [outX, outZ] = flat > 0.01 ? [dx / flat, dz / flat] : [1, 0];
  const edge = Math.sqrt(Math.max(0, space.r * space.r - height * height)) + MARGIN;
  p.x = space.p.x + outX * edge;
  p.z = space.p.z + outZ * edge;
  const inward = v.x * outX + v.z * outZ;
  if (inward < 0) {
    v.x -= inward * outX;
    v.z -= inward * outZ;
  }
  return edge - flat;
}

/** Host, every frame. */
export function keepCreaturesOut(realm) {
  const { space } = realm;
  if (!space) {
    return;
  }
  for (const creature of E.mobs) {
    if (creature.trap || creature.gone || !isIn(space, creature.p) || mayCreatureEnter(realm, creature)) {
      continue;
    }
    const moved = leaveSpace(space, creature);
    creature.gp = null;
    const { x, y, z } = creature.p;
    if (moved > 1 && isSolid(Math.floor(x), Math.floor(y + 0.1), Math.floor(z))) {
      creature.p.y = groundY(x, z) + 1;
    }
  }
}

/** For the "realms" message: [realm id, x, y, z, radius, lets, ...players let in]. */
export const spaceRowOf = ({ id, space }) => [
  id,
  ...space.p.toArray().map((value) => +value.toFixed(1)),
  space.r,
  space.lets,
  ...space.ok,
];

/** Client: the space of the realm with this id, or null. */
export function readSpaceRow(rows, realmId) {
  const row = Array.isArray(rows) && rows.find((one) => Array.isArray(one) && one[0] === realmId);
  if (!row || row.length < 6 || !row.every(Number.isFinite)) {
    return null;
  }
  const [, x, y, z, r, lets, ...ok] = row;
  return { p: new THREE.Vector3(x, y, z), r, lets, ok: ok.slice(0, MOST_LET_IN) };
}
