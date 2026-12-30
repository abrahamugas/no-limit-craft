/*
 * Building helpers for landmarks.
 *
 * What: boxes, hollow rooms, cylinders, cones and trees at positions relative to a site.
 * How: brush(put, x, y, z) returns drawing functions whose coordinates count from that corner. y 0 is the
 *   ground block; y 1 is the first block above it.
 * Exports: brush, lib.
 * Careful: put() must write straight away, since later shapes carve into earlier ones. lib() looks a
 *   library block up by name and throws when the name is wrong, so a typo shows up in the first test.
 */
import { BLOCKS } from '../../data/blocks.js';

const idsByName = new Map();

/** Block id for an exact block name. */
export function lib(name) {
  if (!idsByName.size) {
    BLOCKS.forEach((block, id) => block && !block.custom && idsByName.set(block.n, id));
  }
  const id = idsByName.get(name);
  if (!id) {
    throw new Error('Unknown block: ' + name);
  }
  return id;
}

export function brush(put, originX, originY, originZ) {
  const set = (x, y, z, block) =>
    put(Math.round(originX + x), Math.round(originY + y), Math.round(originZ + z), block);
  const box = (x0, y0, z0, x1, y1, z1, block) => {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const here = typeof block === 'function' ? block(x, y, z) : block;
          // A function can leave a place as it is.
          if (here !== undefined) {
            set(x, y, z, here);
          }
        }
      }
    }
  };
  /** Four walls and air inside. No floor or roof. */
  const room = (x0, y0, z0, x1, y1, z1, wall) =>
    box(x0, y0, z0, x1, y1, z1, (x, y, z) =>
      x === x0 || x === x1 || z === z0 || z === z1 ? (typeof wall === 'function' ? wall(x, y, z) : wall) : 0,
    );
  const disc = (cx, y, cz, radius, block) => {
    const reach = Math.ceil(radius);
    for (let x = -reach; x <= reach; x++) {
      for (let z = -reach; z <= reach; z++) {
        if (Math.hypot(x, z) <= radius + 0.3) {
          set(cx + x, y, cz + z, typeof block === 'function' ? block(x, z) : block);
        }
      }
    }
  };
  /** A round tower wall with air inside. */
  const tube = (cx, y0, cz, radius, height, block) => {
    for (let y = 0; y < height; y++) {
      disc(cx, y0 + y, cz, radius, (x, z) =>
        Math.hypot(x, z) > radius - 0.9 ? (typeof block === 'function' ? block(x, y, z) : block) : 0,
      );
    }
  };
  /** A pointed roof. */
  const cone = (cx, y0, cz, radius, height, block) => {
    for (let y = 0; y < height; y++) {
      disc(cx, y0 + y, cz, radius * (1 - y / height), block);
    }
  };
  const ball = (cx, cy, cz, radius, block) => {
    const reach = Math.ceil(radius);
    for (let x = -reach; x <= reach; x++) {
      for (let y = -reach; y <= reach; y++) {
        for (let z = -reach; z <= reach; z++) {
          if (Math.hypot(x, y, z) <= radius + 0.25) {
            set(cx + x, cy + y, cz + z, block);
          }
        }
      }
    }
  };
  const tree = (x, z, height, radius, trunk, leaves) => {
    ball(x, height + 1, z, radius, leaves);
    box(x, 1, z, x, height, z, trunk);
  };
  return { set, box, room, disc, tube, cone, ball, tree };
}
