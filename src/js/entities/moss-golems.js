/*
 * Cairnroots that climb out of the moss by themselves.
 *
 * What: as long as you have a patch of your own moss of 5 by 5 blocks, on the ground or on a wall, one
 *   more Cairnroot climbs out of it every 10 seconds. There is no limit to how many.
 * How: stepMossGolems() runs on the host. For every player in the world who has Gloomroot it counts down
 *   while there is a patch, and then raises one guardian there (raiseFromMoss in guardians.js, which marks
 *   it with `born`). However many patches a player has, it is one guardian every 10 seconds, each time out
 *   of a patch picked at random. findPatch() starts at a random piece of moss and stops at the first
 *   that is the middle of a patch: 25 pieces next to each other that face the same way, up or sideways.
 *   A piece may be two blocks higher or lower than the middle (one block in or out on a wall), so hills
 *   and rough cliffs work too. A ceiling doesn't.
 *   "stop growing golems" puts the player's id in G.world.stillMoss, which is saved with the world.
 * Exports: stepMossGolems, setMossGolems, MOSS_SECONDS.
 * Careful: host only. Looking for a patch goes through all moss when there is none, so it isn't done
 *   every frame. Moss around a trapped creature doesn't count.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { G, W } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { inWorld, isSolid, voxelIndex } from '../world/voxels.js';
import { hasPower } from '../player/abilities.js';
import { holderFor } from '../player/claims.js';
import { raiseFromMoss, tellPlayer } from './guardians.js';

export const MOSS_SECONDS = 10;
const LOOK_AGAIN = 1;
const HALF = 2;

/** For each player id: { patch { index, side } or null, left seconds until the next one, look timer, told }. */
let growth = new Map();
let worldOfGrowth = null;

/** The ways moss can face: up, or out of a wall. For each: the way out, and the two directions along it. */
const SIDES = [
  { out: [0, 1, 0], a: [1, 0, 0], b: [0, 0, 1], steps: [0, 1, -1, 2, -2] },
  ...[1, -1].flatMap((way) => [
    { out: [way, 0, 0], a: [0, 0, 1], b: [0, 1, 0], steps: [0, 1, -1] },
    { out: [0, 0, way], a: [1, 0, 0], b: [0, 1, 0], steps: [0, 1, -1] },
  ]),
];

/** Is this a piece of the owner's moss with nothing in front of it on that side? */
function isOpen(x, y, z, { out }, owner) {
  const piece = inWorld(x, y, z) && W.moss.get(voxelIndex(x, y, z));
  return !!piece && piece.o === owner && !piece.t && !isSolid(x + out[0], y + out[1], z + out[2]);
}

const cellOf = (index) => [
  index % WORLD_X,
  Math.floor(index / WORLD_X / WORLD_Z),
  Math.floor(index / WORLD_X) % WORLD_Z,
];

/** Where a guardian would come out here, or null when it doesn't fit. */
function wayOut(index, { out }) {
  const [x, y, z] = cellOf(index).map((value, i) => value + out[i]);
  for (let up = 0; up < 3; up++) {
    if (!inWorld(x, y + up, z) || isSolid(x, y + up, z)) {
      return null;
    }
  }
  return new THREE.Vector3(x + 0.5, y + 0.02, z + 0.5);
}

function isMiddleOfPatch(index, side, owner) {
  const [x, y, z] = cellOf(index);
  if (!isOpen(x, y, z, side, owner) || !wayOut(index, side)) {
    return false;
  }
  const { out, a, b, steps } = side;
  for (let i = -HALF; i <= HALF; i++) {
    for (let j = -HALF; j <= HALF; j++) {
      const at = (axis, step) => a[axis] * i + b[axis] * j + out[axis] * step;
      if (!steps.some((step) => isOpen(x + at(0, step), y + at(1, step), z + at(2, step), side, owner))) {
        return false;
      }
    }
  }
  return true;
}

/** Any patch of this owner: { index of the middle, side }, or null. */
function findPatch(owner) {
  const all = [...W.moss.keys()];
  const start = Math.floor(Math.random() * all.length);
  const turn = Math.floor(Math.random() * SIDES.length);
  for (let i = 0; i < all.length; i++) {
    const index = all[(start + i) % all.length];
    for (let j = 0; j < SIDES.length; j++) {
      const side = SIDES[(turn + j) % SIDES.length];
      if (isMiddleOfPatch(index, side, owner)) {
        return { index, side };
      }
    }
  }
  return null;
}

const isStillThere = (patch, owner) => isMiddleOfPatch(patch.index, patch.side, owner);

/** The host doesn't see a friend's powers; it only trusts what a headmaster gave (net/messages.js). */
function hasGloomroot(uid) {
  return uid === playerId()
    ? hasPower('gloomroot')
    : (G.world.gloom || []).includes(uid) && !holderFor(uid, ['gloomroot']);
}

/** Every frame, with the players in the world: [{ id, uid, p }]. */
export function stepMossGolems(dt, players) {
  if (worldOfGrowth !== G.world) {
    worldOfGrowth = G.world;
    growth = new Map();
  }
  for (const { id, uid } of W.moss.size ? players : []) {
    if (!uid || G.world.stillMoss?.includes(uid) || !hasGloomroot(uid)) {
      growth.delete(uid);
      continue;
    }
    const state = growth.get(uid) || { patch: null, left: MOSS_SECONDS, look: 0 };
    growth.set(uid, state);
    state.left -= dt;
    state.look -= dt;
    if (state.look <= 0) {
      state.look = LOOK_AGAIN;
      if (state.patch === null || !isStillThere(state.patch, uid)) {
        const before = state.patch;
        state.patch = findPatch(uid);
        if (before === null) {
          state.left = MOSS_SECONDS;
        }
      }
    }
    if (state.patch === null || state.left > 0) {
      continue;
    }
    state.left += MOSS_SECONDS;
    if (!isStillThere(state.patch, uid)) {
      state.look = 0;
      continue;
    }
    const { index, side } = state.patch;
    const isWall = !side.out[1];
    raiseFromMoss(uid, wayOut(index, side), new THREE.Vector3(...side.out).multiplyScalar(isWall ? 5 : 0));
    if (!state.told) {
      state.told = true;
      tellPlayer(
        id,
        `A Cairnroot climbed out of your moss. Another comes every ${MOSS_SECONDS} seconds. To stop it, say: stop growing golems`,
      );
    }
    // The next one may come out of another patch.
    state.patch = findPatch(uid);
  }
}

/** Host: let Cairnroots climb out of this player's moss, or not. Returns the message to show. */
export function setMossGolems(uid, on) {
  const others = (G.world.stillMoss || []).filter((other) => other !== uid);
  G.world.stillMoss = on ? others : [...others, uid];
  return on
    ? `Golems grow again: one every ${MOSS_SECONDS} seconds out of a patch of your moss, 5 by 5 blocks.`
    : 'No more golems will climb out of your moss. To let them again, say: start growing golems';
}
