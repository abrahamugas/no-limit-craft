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
 *   `obstacles` are bodies that can't be walked through (entities/bumping.js), and `box` { half, height } is
 *   how big this body is to them. They stop a body like a wall but never set body.wall, so nobody tries to
 *   climb or jump over them. body.passes(block), if there, says which blocks
 *   it goes through sideways and upwards; it still stands on them (player/domain-powers.js). body.falls lets it down through them as well. Whoever is inside one already can always leave, and is lifted onto it when
 *   they stand high enough.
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

/**
 * passes(block) says which blocks don't stop this body. Cells below `floor` do in any case, so that it can stand on them.
 */
export function collides(position, halfWidth, height, passes = null, floor = -Infinity) {
  for (let x = Math.floor(position.x - halfWidth); x <= Math.floor(position.x + halfWidth); x++) {
    for (let y = Math.floor(position.y); y <= Math.floor(position.y + height); y++) {
      for (let z = Math.floor(position.z - halfWidth); z <= Math.floor(position.z + halfWidth); z++) {
        if (isSolid(x, y, z) && !(passes && y >= floor && passes(getBlock(x, y, z)))) {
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

/** Would this body bump into an obstacle after moving `delta` along `axis`? Returns the obstacle or null. */
function bumpedInto(obstacles, position, axis, delta, box) {
  const reaches = (obstacle, shift) => {
    const apart = (name) => Math.abs(position[name] - (axis === name ? shift : 0) - obstacle.p[name]);
    const feet = position.y - (axis === 'y' ? shift : 0);
    return (
      apart('x') < box.half + obstacle.half &&
      apart('z') < box.half + obstacle.half &&
      feet < obstacle.p.y + obstacle.height &&
      feet + box.height > obstacle.p.y
    );
  };
  for (const obstacle of obstacles) {
    if (!reaches(obstacle, 0)) {
      continue;
    }
    const wasInside = reaches(obstacle, delta);
    if (axis !== 'y') {
      const closer = (obstacle.p[axis] - position[axis] + delta) * delta > 0;
      if (!obstacle.low && (!wasInside || closer)) {
        return obstacle;
      }
    } else if (delta > 0 ? !wasInside && !obstacle.lifts : standsOn(obstacle, position.y - delta)) {
      return obstacle;
    }
  }
  return null;
}

const standsOn = (obstacle, feet) => obstacle.low || feet >= obstacle.p.y + obstacle.height / 2;

export function moveAndSlide(body, dt, halfWidth, height, obstacles = [], box = null) {
  const position = body.p;
  const velocity = body.v;
  body.wall = false;
  const fastest = Math.max(Math.abs(velocity.x), Math.abs(velocity.y), Math.abs(velocity.z));
  const steps = Math.max(1, Math.ceil((fastest * dt) / 0.4));
  const onGround = body.ground;
  const hits = (floor) => collides(position, halfWidth, height, body.passes, floor);
  body.ground = false;
  const stepUp = (axis) => {
    if (axis === 'y' || !onGround) {
      return false;
    }
    position.y += STEP_UP;
    if (hits()) {
      position.y -= STEP_UP;
      return false;
    }
    body.ground = true;
    return true;
  };
  for (let i = 0; i < steps; i++) {
    for (const axis of ['x', 'z', 'y']) {
      const delta = (velocity[axis] * dt) / steps;
      if (!delta) {
        continue;
      }
      const floor = axis === 'y' && delta < 0 && !body.falls ? Math.floor(position.y) : undefined;
      position[axis] += delta;
      if (hits(floor) && !stepUp(axis)) {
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
        continue;
      }
      const obstacle = obstacles.length && bumpedInto(obstacles, position, axis, delta, box);
      if (obstacle) {
        position[axis] -= delta;
        if (axis !== 'y') {
          // Go as close as possible. A gap would keep a shape out of reach of what it should push.
          for (let part = delta / 2; Math.abs(part) > 0.005; part /= 2) {
            position[axis] += part;
            if (hits() || bumpedInto(obstacles, position, axis, part, box)) {
              position[axis] -= part;
            }
          }
        }
        // Keep some speed sideways, so that pushing somebody along feels smooth.
        velocity[axis] *= axis === 'y' ? 0 : 0.5;
        if (axis === 'y' && delta < 0) {
          body.ground = true;
          const feet = position.y;
          position.y = obstacle.p.y + obstacle.height;
          if (hits()) {
            position.y = feet;
          }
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
