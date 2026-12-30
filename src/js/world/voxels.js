/*
 * Voxel storage and queries.
 *
 * What: reads and writes single blocks in the world grid, and remembers which chunks need re-meshing.
 * How: a block id (0 is air) is kept per cell: the middle of the world in W.vox, the land around it in pieces
 *   (world/far-land.js). Every cell has a number, its index:
 *     in the middle  x + z * WORLD_X + y * WORLD_X * WORLD_Z, which is also its place in W.vox
 *     around it      the same kind of number for the whole land, counted on from the end of the middle
 *     below and above it   (world/tall-land.js) again for the whole width, counted on from there: first the deep
 *                    from WORLD_BOTTOM up, then the sky from WORLD_Y up
 *     private dimensions   from FIRST_POCKET_CELL up, the same in every dimension (world/pockets.js)
 *   So everything saved before the world grew still means the same cell. writeBlock() is the only place that
 *   changes a cell after generation: it also records the edit for saving, marks chunk meshes dirty and tracks
 *   timer blocks.
 * Exports: voxelIndex, cellOf, middleOf, isCell, inWorld, inMiddle, onLand, keepInside, heightsNear, getBlock, readCell, isSolid, topY,
 *   groundY, isTimerBlock, writeBlock, dirtyChunks, dirtySections, markDirty, markAllDirty.
 * Careful: the index is part of the save format and the network protocol. Get positions back with cellOf(), never
 *   by hand, and read with getBlock() or readCell(), never from W.vox. isSolid() treats
 *   everything beyond the sides of the world as solid (an invisible wall) but above and below as empty.
 *   writeBlock() does not tell friends about the change; use setBlocks() in world/edits.js for that.
 */
import {
  WORLD_X,
  WORLD_Y,
  WORLD_Z,
  WORLD_BOTTOM,
  WORLD_TOP,
  LAND_FROM,
  LAND_TO,
  CHUNK_SIZE,
  POCKET_X,
  POCKET_Z,
  POCKET_SIDE,
  POCKET_STEP,
  POCKET_TOP,
  MOST_POCKETS,
  FIRST_POCKET_CELL,
} from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W, pocketAt } from '../core/state.js';
import { BLOCKS, LEAF, LOG } from '../data/blocks.js';
import { farBlock, setFarBlock } from './far-land.js';
import { openDeep, sectionsAt, setTallBlock, tallBlock } from './tall-land.js';

export const inMiddle = (x, z) => x >= 0 && z >= 0 && x < WORLD_X && z < WORLD_Z;

/** Is this a cell of a private dimension that somebody has opened? There is nothing below 0 in one. */
const inPocket = (x, y, z) => x >= POCKET_X && y >= 0 && y < POCKET_TOP && !!pocketAt({ x, z });

export const inWorld = (x, y, z) =>
  (x >= LAND_FROM && y >= WORLD_BOTTOM && z >= LAND_FROM && x < LAND_TO && y < WORLD_TOP && z < LAND_TO) ||
  inPocket(x, y, z);

/** Is this height in the land, not in the deep below or the sky above it? */
const inLand = (y) => y >= 0 && y < WORLD_Y;

/** How many numbers the land uses. Those of the deep and the sky begin here. */
const landCells = () => (WORLD_X * WORLD_Z + (LAND_TO - LAND_FROM) ** 2) * WORLD_Y;

/** The number of a cell, or -1 when it is outside the world. */
export function voxelIndex(x, y, z) {
  if (!inWorld(x, y, z)) {
    return -1;
  }
  if (x >= POCKET_X) {
    const number = Math.floor((x - POCKET_X) / POCKET_STEP);
    const across = x - POCKET_X - number * POCKET_STEP + (z - POCKET_Z) * POCKET_SIDE;
    return FIRST_POCKET_CELL + across + (y + number * POCKET_TOP) * POCKET_SIDE ** 2;
  }
  const layer = WORLD_X * WORLD_Z;
  const side = LAND_TO - LAND_FROM;
  if (!inLand(y)) {
    const level = y < 0 ? y - WORLD_BOTTOM : y - WORLD_Y - WORLD_BOTTOM;
    return landCells() + (x - LAND_FROM) + (z - LAND_FROM) * side + level * side * side;
  }
  if (inMiddle(x, z)) {
    return x + z * WORLD_X + y * layer;
  }
  return layer * WORLD_Y + (x - LAND_FROM) + (z - LAND_FROM) * side + y * side * side;
}

/** [x, y, z] of a cell's number. */
export function cellOf(index) {
  if (index >= FIRST_POCKET_CELL) {
    const place = index - FIRST_POCKET_CELL;
    const level = Math.floor(place / POCKET_SIDE ** 2);
    return [
      POCKET_X + Math.floor(level / POCKET_TOP) * POCKET_STEP + (place % POCKET_SIDE),
      level % POCKET_TOP,
      POCKET_Z + (Math.floor(place / POCKET_SIDE) % POCKET_SIDE),
    ];
  }
  const inside = index - WORLD_X * WORLD_Z * WORLD_Y;
  if (inside < 0) {
    return [index % WORLD_X, Math.floor(index / (WORLD_X * WORLD_Z)), Math.floor(index / WORLD_X) % WORLD_Z];
  }
  const side = LAND_TO - LAND_FROM;
  const beyond = index - landCells();
  if (beyond >= 0) {
    const level = Math.floor(beyond / (side * side)) + WORLD_BOTTOM;
    return [
      (beyond % side) + LAND_FROM,
      level < 0 ? level : level + WORLD_Y,
      (Math.floor(beyond / side) % side) + LAND_FROM,
    ];
  }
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
  // A number that is too big for the land must not become a cell of a private dimension.
  return inWorld(x, y, z) && x >= POCKET_X === index >= FIRST_POCKET_CELL && !(inLand(y) && inMiddle(x, z));
}

/** Where the private dimension begins that this x is in, or just outside of. */
const pocketStart = (x) =>
  POCKET_X +
  clamp(Math.floor((x - POCKET_X + (POCKET_STEP - POCKET_SIDE) / 2) / POCKET_STEP), 0, MOST_POCKETS - 1) *
    POCKET_STEP;
const isBeside = (x) => x > (LAND_TO + POCKET_X) / 2;

/**
 * Move a coordinate, x or z, onto the land, at least `margin` columns from its edge. An x in a private dimension stays in
 * it. Their z are all on the land too.
 */
export function onLand(value, margin = 0) {
  const from = isBeside(value) ? pocketStart(value) : LAND_FROM;
  const to = isBeside(value) ? from + POCKET_SIDE : LAND_TO;
  return clamp(value, from + margin, to - 1 - margin);
}

/** Keep a position between the sides of the land, or of the private dimension that it is in. */
export function keepInside(position, margin) {
  const beside = isBeside(position.x);
  const x0 = beside ? pocketStart(position.x) : LAND_FROM;
  const [z0, side] = beside ? [POCKET_Z, POCKET_SIDE] : [LAND_FROM, LAND_TO - LAND_FROM];
  position.x = clamp(position.x, x0 + margin, x0 + side - margin);
  position.z = clamp(position.z, z0 + margin, z0 + side - margin);
}

/** [lowest, highest] height to search when somebody looks around at height y: all of the land, or `reach` up and down. */
export const heightsNear = (y, reach) =>
  inLand(y)
    ? [0, WORLD_Y - 1]
    : [Math.max(WORLD_BOTTOM, Math.floor(y - reach)), Math.min(WORLD_TOP - 1, Math.floor(y + reach))];

export function getBlock(x, y, z) {
  if (!inLand(y)) {
    return inWorld(x, y, z) ? tallBlock(x, y, z) : 0;
  }
  if (x >= 0 && z >= 0 && x < WORLD_X && z < WORLD_Z) {
    return W.vox[x + z * WORLD_X + y * WORLD_X * WORLD_Z];
  }
  const isLand = x >= LAND_FROM && z >= LAND_FROM && x < LAND_TO && z < LAND_TO;
  return isLand || inPocket(x, y, z) ? farBlock(x, y, z) : 0;
}

/** The block in a cell, by number. 0 when there is no such cell. */
export function readCell(index) {
  if (index < W.vox.length) {
    return W.vox[index] || 0;
  }
  return isCell(index) ? getBlock(...cellOf(index)) : 0;
}

export function isSolid(x, y, z) {
  if ((x < LAND_FROM || z < LAND_FROM || x >= LAND_TO || z >= LAND_TO) && !pocketAt({ x, z })) {
    return true;
  }
  const block = getBlock(x, y, z);
  return block > 0 && !!BLOCKS[block] && !BLOCKS[block].soft;
}

/** The highest y in a column where counts(block) is true, or -1. Skips what is empty in the sky and the deep. */
function highest(x, z, counts) {
  const sections = sectionsAt(x, z);
  const from = Math.min(WORLD_TOP, (Math.max(-1, ...sections) + 1) * CHUNK_SIZE);
  for (let y = Math.max(WORLD_Y, from) - 1; y >= 0; y--) {
    if (counts(getBlock(x, y, z))) {
      return y;
    }
  }
  // Under a floating island there is nothing, unless somebody built there.
  const isEmpty = !getBlock(x, WORLD_BOTTOM, z) && !sections.some((section) => section < 0);
  for (let y = -1; y >= WORLD_BOTTOM && !isEmpty; y--) {
    if (counts(getBlock(x, y, z))) {
      return y;
    }
  }
  return -1;
}

/** Height of the highest block in a column that is not part of a tree, or -1. */
export const topY = (x, z) =>
  highest(onLand(Math.floor(x)), onLand(Math.floor(z)), (block) => block && block !== LEAF && block !== LOG);

/** Height of the first empty cell above everything in a column, or -1 when the column is empty. */
export function groundY(x, z) {
  x = onLand(Math.floor(x));
  z = onLand(Math.floor(z));
  const y = highest(x, z, Boolean);
  return y === -1 && !getBlock(x, y, z) ? -1 : y + 1;
}

/** Blocks that do something on a timer rather than on touch. Today that is only pie cannons. */
export const isTimerBlock = (block) => BLOCKS[block] && BLOCKS[block].fx.includes('pie');

/** Chunk keys "cx,cz" whose meshes are out of date. world/chunks.js empties this a few per frame. */
export const dirtyChunks = new Set();
/** The same for sections of the sky and the deep: "cx,cz,number". */
export const dirtySections = new Set();

/** Mark the chunk or section holding a cell dirty, and its neighbours when the cell is on an edge. */
export function markDirty(x, y, z) {
  const levels = new Set([y - 1, y, y + 1].map((level) => (inLand(level) ? 'land' : level >> 4)));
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
    if (inWorld(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE)) {
      for (const level of levels) {
        if (level === 'land') {
          dirtyChunks.add(cx + ',' + cz);
        } else {
          dirtySections.add(cx + ',' + cz + ',' + level);
        }
      }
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
  } else if (inLand(y)) {
    setFarBlock(x, y, z, block);
  } else {
    setTallBlock(x, y, z, block);
  }
  if (y === 0) {
    openDeep(x, -1, z);
  }
  W.edits.set(index, block);
  markDirty(x, y, z);
  if (isTimerBlock(block)) {
    W.special.add(index);
  } else if (isTimerBlock(previous)) {
    W.special.delete(index);
  }
}
