/*
 * Voxel storage and queries.
 *
 * What: reads and writes single blocks in the world grid, and remembers which chunks need re-meshing.
 * How: a block id (0 is air) is kept per cell: the middle of the world in W.vox, the land around it in pieces
 *   (world/far-land.js). Every cell has a number, its index:
 *     in the middle  x + z * WORLD_X + y * WORLD_X * WORLD_Z, which is also its place in W.vox
 *     around it      the same kind of number for the whole land, counted on from the end of the middle
 *   So everything saved before the world grew still means the same cell. writeBlock() is the only place that
 *   changes a cell after generation: it also records the edit for saving, marks chunk meshes dirty and tracks
 *   timer blocks.
 * Exports: voxelIndex, cellOf, middleOf, isCell, inWorld, inMiddle, onLand, getBlock, readCell, isSolid, topY,
 *   groundY, isTimerBlock, writeBlock, dirtyChunks, markDirty, markAllDirty.
 * Careful: the index is part of the save format and the network protocol. Get positions back with cellOf(), never
 *   by hand, and read with getBlock() or readCell(), never from W.vox. isSolid() treats
 *   everything beyond the sides of the world as solid (an invisible wall) but above and below as empty.
 *   writeBlock() does not tell friends about the change; use setBlocks() in world/edits.js for that.
 */
import { WORLD_X, WORLD_Y, WORLD_Z, LAND_FROM, LAND_TO, CHUNK_SIZE } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W } from '../core/state.js';
import { BLOCKS, LEAF, LOG } from '../data/blocks.js';
import { farBlock, setFarBlock } from './far-land.js';

export const inMiddle = (x, z) => x >= 0 && z >= 0 && x < WORLD_X && z < WORLD_Z;

export const inWorld = (x, y, z) =>
  x >= LAND_FROM && y >= 0 && z >= LAND_FROM && x < LAND_TO && y < WORLD_Y && z < LAND_TO;

/** The number of a cell, or -1 when it is outside the world. */
export function voxelIndex(x, y, z) {
  if (!inWorld(x, y, z)) {
    return -1;
  }
  const layer = WORLD_X * WORLD_Z;
  if (inMiddle(x, z)) {
    return x + z * WORLD_X + y * layer;
  }
  const side = LAND_TO - LAND_FROM;
  return layer * WORLD_Y + (x - LAND_FROM) + (z - LAND_FROM) * side + y * side * side;
}

/** [x, y, z] of a cell's number. */
export function cellOf(index) {
  const inside = index - WORLD_X * WORLD_Z * WORLD_Y;
  if (inside < 0) {
    return [index % WORLD_X, Math.floor(index / (WORLD_X * WORLD_Z)), Math.floor(index / WORLD_X) % WORLD_Z];
  }
  const side = LAND_TO - LAND_FROM;
  return [
    (inside % side) + LAND_FROM,
    Math.floor(inside / (side * side)),
    (Math.floor(inside / side) % side) + LAND_FROM,
  ];
}

/** The point in the middle of a cell. */
export function middleOf(index) {
  const [x, y, z] = cellOf(index);
  return new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
}

/** Is this the number of a cell? Check it for everything that comes from a save or from friends. */
export function isCell(index) {
  if (!Number.isInteger(index) || index < 0) {
    return false;
  }
  if (index < W.vox.length) {
    return true;
  }
  const [x, y, z] = cellOf(index);
  return inWorld(x, y, z) && !inMiddle(x, z);
}

/** Move a coordinate, x or z, onto the land, at least `margin` columns from its edge. */
export const onLand = (value, margin = 0) => clamp(value, LAND_FROM + margin, LAND_TO - 1 - margin);

export function getBlock(x, y, z) {
  if (y < 0 || y >= WORLD_Y) {
    return 0;
  }
  if (x >= 0 && z >= 0 && x < WORLD_X && z < WORLD_Z) {
    return W.vox[x + z * WORLD_X + y * WORLD_X * WORLD_Z];
  }
  return x >= LAND_FROM && z >= LAND_FROM && x < LAND_TO && z < LAND_TO ? farBlock(x, y, z) : 0;
}

/** The block in a cell, by number. 0 when there is no such cell. */
export function readCell(index) {
  if (index < W.vox.length) {
    return W.vox[index] || 0;
  }
  return isCell(index) ? farBlock(...cellOf(index)) : 0;
}

export function isSolid(x, y, z) {
  if (x < LAND_FROM || z < LAND_FROM || x >= LAND_TO || z >= LAND_TO) {
    return true;
  }
  const block = getBlock(x, y, z);
  return block > 0 && !!BLOCKS[block] && !BLOCKS[block].soft;
}

/** Height of the highest block in a column that is not part of a tree, or -1. */
export function topY(x, z) {
  x = onLand(Math.floor(x));
  z = onLand(Math.floor(z));
  for (let y = WORLD_Y - 1; y >= 0; y--) {
    const block = getBlock(x, y, z);
    if (block && block !== LEAF && block !== LOG) {
      return y;
    }
  }
  return -1;
}

/** Height of the first empty cell above everything in a column, or -1 when the column is empty. */
export function groundY(x, z) {
  x = onLand(Math.floor(x));
  z = onLand(Math.floor(z));
  for (let y = WORLD_Y - 1; y >= 0; y--) {
    if (getBlock(x, y, z)) {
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
    const [from, to] = [LAND_FROM / CHUNK_SIZE, LAND_TO / CHUNK_SIZE];
    if (cx >= from && cz >= from && cx < to && cz < to) {
      dirtyChunks.add(cx + ',' + cz);
    }
  }
}

/** Only the middle. Chunks of the land around it are found by world/chunks.js when somebody comes near. */
export function markAllDirty() {
  for (let cx = 0; cx < WORLD_X / CHUNK_SIZE; cx++) {
    for (let cz = 0; cz < WORLD_Z / CHUNK_SIZE; cz++) {
      dirtyChunks.add(cx + ',' + cz);
    }
  }
}

/** Change one cell locally: store it, record the edit, mark meshes dirty, track timer blocks. */
export function writeBlock(index, block) {
  if (!isCell(index)) {
    return;
  }
  const previous = readCell(index);
  const [x, y, z] = cellOf(index);
  if (index < W.vox.length) {
    W.vox[index] = block;
  } else {
    setFarBlock(x, y, z, block);
  }
  W.edits.set(index, block);
  markDirty(x, z);
  if (isTimerBlock(block)) {
    W.special.add(index);
  } else if (isTimerBlock(previous)) {
    W.special.delete(index);
  }
}
