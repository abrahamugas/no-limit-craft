/*
 * The private space inside a domain: a box that nothing goes into except the domain's maker, until they let it in.
 *
 * What: every open Frost Realm, Plant Domain or Gloom Domain can have one. Other players, golems, servants and wild
 *   creatures are kept outside, and so are shots, explosions, bites and blows. Whoever is inside is sheltered from
 *   the domain itself as well: its cold, its moss, its plants and its hunters.
 * How: realm.space (see world/frost-realm.js) is null or { from, to its lowest and highest cell, both inside, ok lasting ids
 *   of the players let in, lets LET_OWN + LET_WILD for creatures }. Friends get it along with the realms.
 *   The host moves creatures out with keepCreaturesOut(). Every player's own game moves that player out
 *   (player/private-space.js), as it also keeps them inside a domain.
 *   The domain's own blocks and all moss are cleared out of it when it opens (clearBlocksIn in world/frost-realm.js),
 *   and none grow there later. Only who may enter can change its blocks: setBlocks() in world/edits.js.
 *   Everything that hurts or changes something from afar asks cutsOff(), isSheltered() or mayReach().
 * Exports: LET_OWN, LET_WILD, SPACE_DEEP, spaceBox, isIn, spaceAt, mayEnter, mayCreatureEnter, isSheltered, cutsOff, mayReach,
 *   stopsShot, leaveSpace, keepCreaturesOut, spaceRowOf, readSpaceRow.
 * Careful: this imports only the state and the blocks, so that every module can use it. Whoever is held in a moss
 *   trap stays where they are.
 */
import { E, W } from '../core/state.js';
import { groundY, isSolid } from './voxels.js';

/** Bits of space.lets: the maker's golems and servants, and all creatures that belong to nobody. */
export const LET_OWN = 1;
export const LET_WILD = 2;

/** It reaches this far below the lower corner, because the ground is rarely flat, */
export const SPACE_DEEP = 2;
/** and at least this many blocks above it, because both corners usually lie on the ground. */
const LEAST_HEIGHT = 6;
/** Whoever is this close under the top came from above, and stands on it. */
const LID = 1.5;
const MOST_LET_IN = 40;
/** They end up this far outside the edge. */
const MARGIN = 0.3;

/** The space between two corners, each the cell [x, y, z] where somebody stood: { from, to }. */
export function spaceBox(a, b) {
  const from = a.map((n, i) => Math.min(n, b[i]));
  const to = a.map((n, i) => Math.max(n, b[i]));
  to[1] = Math.max(to[1], from[1] + LEAST_HEIGHT - 1);
  from[1] -= SPACE_DEEP;
  return { from, to };
}

export const isIn = ({ from, to }, { x, y, z }) =>
  x >= from[0] && x < to[0] + 1 && y >= from[1] && y < to[1] + 1 && z >= from[2] && z < to[2] + 1;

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

/** Move a body { p, v } out of the space: to the nearest side, or onto it if it fell on top. Returns how far, or 0. */
export function leaveSpace(space, { p, v }) {
  if (!isIn(space, p)) {
    return 0;
  }
  const { from, to } = space;
  const top = to[1] + 1;
  if (p.y > top - LID) {
    const up = top - p.y;
    p.y = top;
    v.y = Math.max(0, v.y);
    return up;
  }
  const [side] = [
    { axis: 'x', way: -1, far: p.x - from[0] },
    { axis: 'x', way: 1, far: to[0] + 1 - p.x },
    { axis: 'z', way: -1, far: p.z - from[2] },
    { axis: 'z', way: 1, far: to[2] + 1 - p.z },
  ].sort((a, b) => a.far - b.far);
  p[side.axis] += side.way * (side.far + MARGIN);
  if (v[side.axis] * side.way < 0) {
    v[side.axis] = 0;
  }
  return side.far;
}

/** Host, every frame, after the creatures have moved. */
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

/** For the "realms" message: [realm id, ...lowest cell, ...highest cell, lets, ...players let in]. */
export const spaceRowOf = ({ id, space }) => [id, ...space.from, ...space.to, space.lets, ...space.ok];

/** Client: the space of the realm with this id, or null. */
export function readSpaceRow(rows, realmId) {
  const row = Array.isArray(rows) && rows.find((one) => Array.isArray(one) && one[0] === realmId);
  if (!row || row.length < 8 || !row.every(Number.isFinite)) {
    return null;
  }
  const [lets, ...ok] = row.slice(7);
  return { from: row.slice(1, 4), to: row.slice(4, 7), lets, ok: ok.slice(0, MOST_LET_IN) };
}
