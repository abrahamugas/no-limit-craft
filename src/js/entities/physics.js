/*
 * Movement and collision shared by the player and creatures.
 *
 * What: moves a body through the block world without entering solid blocks, and reports which block
 *   effects it is touching.
 * How: a body is any object with a position `p` (its feet) and a velocity `v`. moveAndSlide() moves it
 *   in small sub-steps, one axis at a time (x, z, then y); when an axis would end inside a solid block
 *   that move is undone and the velocity on that axis is zeroed, which makes bodies slide along walls.
 *   It sets body.ground (landed this step) and body.wall (blocked sideways this step).
 *   Low blocks such as slabs and carpets collide only where their `box` is, and a body on the ground
 *   steps up half a block by itself.
 * Exports: collides, moveAndSlide, blockAt, touchedEffects.
 * Careful: sub-steps are capped at 0.4 blocks so fast bodies cannot tunnel through a wall. The body is
 *   a box of half-width `halfWidth` and height `height` standing on p.
 */
import { BLOCKS } from '../data/blocks.js';
import { getBlock, isSolid } from '../world/voxels.js';

const STEP_UP = 0.55;

/** Does the body box reach the part of a cell that a non-cube block fills? */
function overlapsBox(box, x, y, z, position, halfWidth, height) {
  return (
    position.x + halfWidth > x + box[0] &&
    position.x - halfWidth < x + box[3] &&
    position.y + height > y + box[1] &&
    position.y < y + box[4] &&
    position.z + halfWidth > z + box[2] &&
    position.z - halfWidth < z + box[5]
  );
}

export function collides(position, halfWidth, height) {
  for (let x = Math.floor(position.x - halfWidth); x <= Math.floor(position.x + halfWidth); x++) {
    for (let y = Math.floor(position.y); y <= Math.floor(position.y + height); y++) {
      for (let z = Math.floor(position.z - halfWidth); z <= Math.floor(position.z + halfWidth); z++) {
        if (isSolid(x, y, z)) {
          const box = BLOCKS[getBlock(x, y, z)]?.box;
          if (!box || overlapsBox(box, x, y, z, position, halfWidth, height)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function moveAndSlide(body, dt, halfWidth, height) {
  const position = body.p;
  const velocity = body.v;
  body.wall = false;
  const fastest = Math.max(Math.abs(velocity.x), Math.abs(velocity.y), Math.abs(velocity.z));
  const steps = Math.max(1, Math.ceil((fastest * dt) / 0.4));
  const onGround = body.ground;
  body.ground = false;
  for (let i = 0; i < steps; i++) {
    for (const axis of ['x', 'z', 'y']) {
      const delta = (velocity[axis] * dt) / steps;
      if (!delta) {
        continue;
      }
      position[axis] += delta;
      if (collides(position, halfWidth, height)) {
        if (axis !== 'y' && onGround) {
          position.y += STEP_UP;
          if (!collides(position, halfWidth, height)) {
            body.ground = true;
            continue;
          }
          position.y -= STEP_UP;
        }
        position[axis] -= delta;
        if (axis === 'y') {
          if (delta < 0) {
            body.ground = true;
          }
          velocity.y = 0;
        } else {
          body.wall = true;
          velocity[axis] = 0;
        }
      }
    }
  }
}

/** The block id at a position, optionally `dy` higher. */
export const blockAt = (position, dy = 0) =>
  getBlock(Math.floor(position.x), Math.floor(position.y + dy), Math.floor(position.z));

/** Effect names of the blocks just under the feet, at the feet and at chest height. */
export function touchedEffects(position) {
  const effects = new Set();
  for (const dy of [-0.08, 0.1, 0.9]) {
    (BLOCKS[blockAt(position, dy)]?.fx || []).forEach((effect) => effects.add(effect));
  }
  return effects;
}
