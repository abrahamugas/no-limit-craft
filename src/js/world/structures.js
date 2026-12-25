/*
 * Small ready-made structures.
 *
 * What: the starter hut and the trees that terrain generation and the "build a house" command place.
 * How: each function calls put(x, y, z, blockId) for every cell. The caller decides what put does:
 *   generation writes straight into the voxel array, the builder collects an undoable edit list.
 * Exports: buildHut, buildTree.
 * Careful: buildTree reads the world to avoid replacing existing blocks with leaves, so it only gives
 *   the intended shape when put writes immediately (as generation does).
 */
import { W } from '../core/state.js';
import { BRICK, GLASS, DOOR, CHEST, LAMP, LOG, LEAF } from '../data/blocks.js';
import { voxelIndex, inWorld } from './voxels.js';
import { hash2 } from './noise.js';

/** A 6 x 6 hut with foundations, a door, windows, a chest, a lamp and a cleared porch. */
export function buildHut(originX, originY, originZ, put, wall) {
  for (let x = 0; x < 6; x++) {
    for (let z = 0; z < 6; z++) {
      for (let y = -3; y <= 0; y++) {
        put(originX + x, originY + y, originZ + z, wall);
      }
      for (let y = 1; y < 5; y++) {
        const onEdge = x === 0 || z === 0 || x === 5 || z === 5;
        const isWindow = ((x === 2 || x === 3) && z === 5 && y === 2) || (z === 3 && y === 2);
        let block = 0;
        if (y === 4) {
          block = BRICK;
        } else if (onEdge) {
          block = isWindow ? GLASS : wall;
        }
        put(originX + x, originY + y, originZ + z, block);
      }
    }
  }
  put(originX + 2, originY + 1, originZ, DOOR);
  put(originX + 2, originY + 2, originZ, DOOR);
  put(originX + 4, originY + 1, originZ + 4, CHEST);
  put(originX + 1, originY + 3, originZ + 4, LAMP);
  for (let x = 0; x < 6; x++) {
    for (let y = 1; y < 4; y++) {
      for (let z = -2; z < 0; z++) {
        put(originX + x, originY + y, originZ + z, 0);
      }
    }
  }
  for (let x = 1; x < 4; x++) {
    for (let z = -2; z < 0; z++) {
      put(originX + x, originY, originZ + z, wall);
    }
  }
}

/** A trunk of 4 to 6 blocks with a rounded crown of leaves. */
export function buildTree(x, y, z, put) {
  const height = 4 + Math.floor(hash2(x, z, 3) * 3);
  for (let i = 0; i < height; i++) {
    put(x, y + i, z, LOG);
  }
  for (let dx = -2; dx < 3; dx++) {
    for (let dz = -2; dz < 3; dz++) {
      for (let dy = -1; dy < 2; dy++) {
        const distance = Math.abs(dx) + Math.abs(dz) + Math.abs(dy) * 1.4;
        const leafX = x + dx;
        const leafY = y + height + dy;
        const leafZ = z + dz;
        if (
          distance < 3.2 &&
          (dx || dz || dy > 0) &&
          inWorld(leafX, leafY, leafZ) &&
          !W.vox[voxelIndex(leafX, leafY, leafZ)]
        ) {
          put(leafX, leafY, leafZ, LEAF);
        }
      }
    }
  }
}
