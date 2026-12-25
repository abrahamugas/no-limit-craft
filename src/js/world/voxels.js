/*
 * Voxel storage and queries.
 *
 * What: reads and writes single blocks in the world grid, and remembers which chunks need re-meshing.
 * How: W.vox is a 16-bit number per cell holding a block id (0 is air). A cell's index is
 *   x + z * WORLD_X + y * WORLD_X * WORLD_Z. writeBlock() is the only place that changes a cell after
 *   generation: it also records the edit for saving, marks chunk meshes dirty and tracks timer blocks.
 * Exports: voxelIndex, inWorld, getBlock, isSolid, topY, groundY, isTimerBlock, writeBlock, dirtyChunks,
 *   markDirty, markAllDirty.
 * Careful: the index formula is part of the save format and the network protocol. isSolid() treats
 *   everything beyond the sides of the world as solid (an invisible wall) but above and below as empty.
 *   writeBlock() does not tell friends about the change; use setBlocks() in world/edits.js for that.
 */
import { WORLD_X, WORLD_Y, WORLD_Z, CHUNK_SIZE } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W } from '../core/state.js';
import { BLOCKS, LEAF, LOG } from '../data/blocks.js';

export const voxelIndex = (x, y, z) => x + z * WORLD_X + y * WORLD_X * WORLD_Z;

export const inWorld = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WORLD_X && y < WORLD_Y && z < WORLD_Z;

export const getBlock = (x, y, z) => (inWorld(x, y, z) ? W.vox[voxelIndex(x, y, z)] : 0);

export function isSolid(x, y, z) {
  if (x < 0 || z < 0 || x >= WORLD_X || z >= WORLD_Z) {
    return true;
  }
  if (y < 0 || y >= WORLD_Y) {
    return false;
  }
  const block = W.vox[voxelIndex(x, y, z)];
  return block > 0 && !!BLOCKS[block] && !BLOCKS[block].soft;
}

/** Height of the highest block in a column that is not part of a tree, or -1. */
export function topY(x, z) {
  x = clamp(Math.floor(x), 0, WORLD_X - 1);
  z = clamp(Math.floor(z), 0, WORLD_Z - 1);
  for (let y = WORLD_Y - 1; y >= 0; y--) {
    const block = W.vox[voxelIndex(x, y, z)];
    if (block && block !== LEAF && block !== LOG) {
      return y;
    }
  }
  return -1;
}

/** Height of the first empty cell above everything in a column, or -1 when the column is empty. */
export function groundY(x, z) {
  x = clamp(Math.floor(x), 0, WORLD_X - 1);
  z = clamp(Math.floor(z), 0, WORLD_Z - 1);
  for (let y = WORLD_Y - 1; y >= 0; y--) {
    if (W.vox[voxelIndex(x, y, z)]) {
      return y + 1;
    }
  }
  return -1;
}

/** Blocks that do something on a timer rather than on touch. Today that is only pie cannons. */
export const isTimerBlock = (block) => BLOCKS[block] && BLOCKS[block].fx.includes('pie');

/** Chunk keys "cx,cz" whose meshes are out of date. world/chunks.js empties this a few per frame. */
export const dirtyChunks = new Set();

/** Mark the chunk holding column (x, z) dirty, and its neighbours when the column is on an edge. */
export function markDirty(x, z) {
  const chunkX = Math.floor(x / CHUNK_SIZE);
  const chunkZ = Math.floor(z / CHUNK_SIZE);
  const candidates = [
    [chunkX, chunkZ],
    [Math.floor((x - 1) / CHUNK_SIZE), chunkZ],
    [Math.floor((x + 1) / CHUNK_SIZE), chunkZ],
    [chunkX, Math.floor((z - 1) / CHUNK_SIZE)],
    [chunkX, Math.floor((z + 1) / CHUNK_SIZE)],
  ];
  for (const [cx, cz] of candidates) {
    if (cx >= 0 && cz >= 0 && cx < WORLD_X / CHUNK_SIZE && cz < WORLD_Z / CHUNK_SIZE) {
      dirtyChunks.add(cx + ',' + cz);
    }
  }
}

export function markAllDirty() {
  for (let cx = 0; cx < WORLD_X / CHUNK_SIZE; cx++) {
    for (let cz = 0; cz < WORLD_Z / CHUNK_SIZE; cz++) {
      dirtyChunks.add(cx + ',' + cz);
    }
  }
}

/** Change one cell locally: store it, record the edit, mark meshes dirty, track timer blocks. */
export function writeBlock(index, block) {
  const previous = W.vox[index];
  W.vox[index] = block;
  W.edits.set(index, block);
  const x = index % WORLD_X;
  const z = Math.floor(index / WORLD_X) % WORLD_Z;
  markDirty(x, z);
  if (isTimerBlock(block)) {
    W.special.add(index);
  } else if (isTimerBlock(previous)) {
    W.special.delete(index);
  }
}
