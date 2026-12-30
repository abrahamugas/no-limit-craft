/*
 * Numbers for columns of 16 x 16 cells.
 *
 * What: gives every column of the land, and of the private dimensions beside it, its own number, and the way back.
 * How: the land is counted row by row. Private dimensions (world/pockets.js) come after BESIDE.
 * Exports: columnNumber, columnStart.
 * Careful: only for keeping columns in memory. The numbers depend on the size of the world and are never saved.
 */
import { CHUNK_SIZE, LAND_FROM, LAND_TO, POCKET_STEP, POCKET_X, POCKET_Z } from '../core/constants.js';

/** More than the land has columns. */
const BESIDE = 1e6;
const BESIDE_ROW = 1024;
/** Below the z of every private dimension. */
const BESIDE_Z = POCKET_Z - 8 * POCKET_STEP;

const across = () => (LAND_TO - LAND_FROM) / CHUNK_SIZE;

export const columnNumber = (x, z) =>
  x >= POCKET_X
    ? BESIDE + ((x - POCKET_X) >> 4) + ((z - BESIDE_Z) >> 4) * BESIDE_ROW
    : ((x - LAND_FROM) >> 4) + ((z - LAND_FROM) >> 4) * across();

/** The first [x, z] of a column. */
export function columnStart(number) {
  const beside = number >= BESIDE;
  const place = beside ? number - BESIDE : number;
  const row = beside ? BESIDE_ROW : across();
  const [x0, z0] = beside ? [POCKET_X, BESIDE_Z] : [LAND_FROM, LAND_FROM];
  return [x0 + (place % row) * CHUNK_SIZE, z0 + Math.floor(place / row) * CHUNK_SIZE];
}
