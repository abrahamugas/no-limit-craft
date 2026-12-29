/*
 * Fixed numbers and names shared by every module.
 *
 * What: world size, chunk size, sea level, the save key and the rank ladder.
 * How: plain constants, except the world size, which setWorldSize() changes when a world loads. Importers
 *   always see the current value, because ES module imports are live.
 *   A world has a middle of WORLD_X by WORLD_Z columns, from 0, which is always in memory. Worlds that players
 *   make are GROWTH times as wide and deep, at home and in every other dimension: their land goes from LAND_FROM up
 *   to, but not including, LAND_TO in both directions. Only the menu's backdrop is just a middle.
 * Exports: SMALL_WORLD, BIG_WORLD, DIMENSION_WORLD, WORLD_X, WORLD_Y, WORLD_Z, LAND_FROM, LAND_TO,
 *   setWorldSize, CHUNK_SIZE,
 *   SEA_LEVEL, STORAGE_KEY, RANK, MODES.
 * Careful: the world size fixes the voxel index formula (world/voxels.js) that saved edits and network
 *   messages rely on, so a world must always be loaded with the size it was created with. Worlds saved
 *   before sizes existed are SMALL_WORLD. Never copy WORLD_X and friends into a constant at load time.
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
}
export const CHUNK_SIZE = 16;
export const SEA_LEVEL = 12;

export const STORAGE_KEY = 'wobblewild';

/** Higher number means more rights. See ranks.js for what each rank may do. */
export const RANK = { visitor: 0, member: 1, operator: 2, headmaster: 3 };

export const MODES = ['creative', 'survival', 'adventure', 'spectator'];
