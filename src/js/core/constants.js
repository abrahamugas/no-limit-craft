/*
 * Fixed numbers and names shared by every module.
 *
 * What: world size, chunk size, sea level, the save key and the rank ladder.
 * How: plain constants, except the world size, which setWorldSize() changes when a world loads. Importers
 *   always see the current value, because ES module imports are live.
 *   A world has a middle of WORLD_X by WORLD_Z columns, from 0, which is always in memory. Worlds that players
 *   make are GROWTH times as wide and deep, at home and in every other dimension: their land goes from LAND_FROM up
 *   to, but not including, LAND_TO in both directions. Only the menu's backdrop is just a middle.
 *   The land is made between heights 0 and WORLD_Y. Players can build above it, up to but not including WORLD_TOP,
 *   and dig below it, down to WORLD_BOTTOM (world/tall-land.js).
 *   Private dimensions (world/pockets.js) lie far beside the land, at the same place in every world and dimension.
 * Exports: SMALL_WORLD, BIG_WORLD, DIMENSION_WORLD, WORLD_X, WORLD_Y, WORLD_Z, WORLD_BOTTOM, WORLD_TOP,
 *   LAND_FROM, LAND_TO, setWorldSize, CHUNK_SIZE, POCKET_X, POCKET_Z, POCKET_SIDE, POCKET_STEP, POCKET_TOP, MOST_POCKETS,
 *   FIRST_POCKET_CELL, PRIVATE,
 *   SEA_LEVEL, STORAGE_KEY, RANK, MODES.
 * Careful: the world size fixes the voxel index formula (world/voxels.js) that saved edits and network
 *   messages rely on, so a world must always be loaded with the size it was created with. Worlds saved
 *   before sizes existed are SMALL_WORLD. Never copy WORLD_X and friends into a constant at load time.
 *   WORLD_Y is not the build limit: that is WORLD_TOP. The deep can grow only if voxelIndex() keeps the old numbers.
 *   To keep something inside the world use onLand() in world/voxels.js, not WORLD_X.
 *   STORAGE_KEY is where players' existing worlds live; it carries the game's first name on purpose.
 */

/** [width and depth, height] */
export const SMALL_WORLD = [96, 48];
export const BIG_WORLD = [384, 80];
export const DIMENSION_WORLD = [160, 64];

export let WORLD_X = SMALL_WORLD[0];
export let WORLD_Y = SMALL_WORLD[1];
export let WORLD_Z = SMALL_WORLD[0];

/** Room to build above the land, and blocks to dig below it, in every world. */
const SKY = 500;
const DEEP = 200;
export const WORLD_BOTTOM = -DEEP;
export let WORLD_TOP = WORLD_Y + SKY;

const GROWTH = 10;
export let LAND_FROM = 0;
export let LAND_TO = SMALL_WORLD[0];

/** Only world/loader.js should call this, right before it generates the world. */
export function setWorldSize([side, height], grown) {
  const around = grown ? (side * (GROWTH - 1)) / 2 : 0;
  LAND_FROM = -around;
  LAND_TO = side + around;
  WORLD_X = side;
  WORLD_Z = side;
  WORLD_Y = height;
  WORLD_TOP = height + SKY;
}
export const CHUNK_SIZE = 16;

/*
 * Every private dimension is a square of POCKET_SIDE columns, one each POCKET_STEP along x from POCKET_X. The gap between
 * them is wider than anybody can see. Never change these: saved cells rely on them.
 */
export const POCKET_X = 4096;
export const POCKET_Z = 128;
export const POCKET_SIDE = 256;
export const POCKET_STEP = 384;
export const POCKET_TOP = 512;
export const MOST_POCKETS = 24;
/** Their cells are counted from here, far above every number of a cell of the land. */
export const FIRST_POCKET_CELL = 2 ** 40;
/** The key in the `dims` of a world record under which they are saved. It is no dimension. */
export const PRIVATE = 'private';

export const SEA_LEVEL = 12;

export const STORAGE_KEY = 'wobblewild';

/** Higher number means more rights. See ranks.js for what each rank may do. */
export const RANK = { visitor: 0, member: 1, operator: 2, headmaster: 3 };

export const MODES = ['creative', 'survival', 'adventure', 'spectator'];
