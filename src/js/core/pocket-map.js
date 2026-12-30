/*
 * Where the private dimensions lie, and the numbers of their cells.
 *
 * What: a private dimension (world/pockets.js) is a square of POCKET_SIDE columns, as big as the land of a normal world. They lie
 *   beside the land, at the same place in every world and dimension: three next to each other along x, in rows along z.
 * How: they began as islands in a box of BOX_SIDE columns and BOX_TOP high. That box is now the middle of each one,
 *   and its cells kept their numbers, from FIRST_POCKET_CELL up. All other cells are counted from FIRST_WIDE_CELL.
 *   The first dimension is still where it was. The others moved, so saved creatures need liveCreature().
 * Exports: BOX_HALF, FIRST_POCKET_CELL, pocketCorner, pocketNumberAt, pocketCell, pocketCellPlace, movePocketCell,
 *   liveCreature, savedCreature, isSavedCreature.
 * Careful: saves and friends rely on the cell numbers and on savedCreature(). The places may change, but the coordinates of
 *   all of them have to stay small (below about 20,000), or the picture starts to shake.
 */
import {
  MOST_POCKETS,
  POCKET_SIDE,
  POCKET_STEP,
  POCKET_TOP,
  POCKET_X,
  POCKET_Z,
  WORLD_BOTTOM,
} from './constants.js';

/** The box in the middle, that was all there was at first. */
const BOX_SIDE = 256;
const BOX_TOP = 512;
export const BOX_HALF = BOX_SIDE / 2;
const BOX_FROM = POCKET_SIDE / 2 - BOX_HALF;
/** Far above every number of a cell of the land. */
export const FIRST_POCKET_CELL = 2 ** 40;
const BOX_CELLS = BOX_SIDE ** 2 * BOX_TOP;
const FIRST_WIDE_CELL = 2 ** 41;
const LAYER = POCKET_SIDE ** 2;
const WIDE_CELLS = LAYER * (POCKET_TOP - WORLD_BOTTOM);

const ACROSS = 3;
const ROWS = Math.ceil(MOST_POCKETS / ACROSS);

/** The first [x, z] of private dimension `number`. Rows go 0, -1, 1, -2, 2, ... */
export function pocketCorner(number) {
  const order = Math.floor(number / ACROSS);
  const row = order % 2 ? -(order + 1) / 2 : order / 2;
  return [POCKET_X + (number % ACROSS) * POCKET_STEP, POCKET_Z + row * POCKET_STEP];
}

/** The number of the private dimension that has this column, opened or not, or -1. */
export function pocketNumberAt(x, z) {
  const column = Math.floor((x - POCKET_X) / POCKET_STEP);
  const row = Math.floor((z - POCKET_Z) / POCKET_STEP);
  const order = row < 0 ? -2 * row - 1 : 2 * row;
  const isGap =
    x - POCKET_X - column * POCKET_STEP >= POCKET_SIDE || z - POCKET_Z - row * POCKET_STEP >= POCKET_SIDE;
  return column < 0 || column >= ACROSS || order >= ROWS || isGap ? -1 : order * ACROSS + column;
}

/** The number of a cell that is in a private dimension. */
export function pocketCell(x, y, z) {
  const number = pocketNumberAt(x, z);
  const [x0, z0] = pocketCorner(number);
  const [a, b] = [x - x0, z - z0];
  const [boxA, boxB] = [a - BOX_FROM, b - BOX_FROM];
  if (boxA >= 0 && boxB >= 0 && boxA < BOX_SIDE && boxB < BOX_SIDE && y >= 0 && y < BOX_TOP) {
    return FIRST_POCKET_CELL + boxA + boxB * BOX_SIDE + (y + number * BOX_TOP) * BOX_SIDE ** 2;
  }
  return FIRST_WIDE_CELL + a + b * POCKET_SIDE + (y - WORLD_BOTTOM) * LAYER + number * WIDE_CELLS;
}

/** [x, y, z] of such a number. */
export function pocketCellPlace(index) {
  if (index < FIRST_WIDE_CELL) {
    const place = index - FIRST_POCKET_CELL;
    const level = Math.floor(place / BOX_SIDE ** 2);
    const [x0, z0] = pocketCorner(Math.floor(level / BOX_TOP));
    return [
      x0 + BOX_FROM + (place % BOX_SIDE),
      level % BOX_TOP,
      z0 + BOX_FROM + (Math.floor(place / BOX_SIDE) % BOX_SIDE),
    ];
  }
  const place = index - FIRST_WIDE_CELL;
  const inside = place % WIDE_CELLS;
  const [x0, z0] = pocketCorner(Math.floor(place / WIDE_CELLS));
  return [
    x0 + (inside % POCKET_SIDE),
    Math.floor(inside / LAYER) + WORLD_BOTTOM,
    z0 + (Math.floor(inside / POCKET_SIDE) % POCKET_SIDE),
  ];
}

/** The number of the same cell in dimension `to`, for a cell of dimension `from`. Others stay as they are. */
export function movePocketCell(index, from, to) {
  const [first, size] =
    index < FIRST_WIDE_CELL ? [FIRST_POCKET_CELL, BOX_CELLS] : [FIRST_WIDE_CELL, WIDE_CELLS];
  return Math.floor((index - first) / size) === from ? index + (to - from) * size : index;
}

// ---- creatures in a save ----

/*
 * A saved creature is [key, x, y, z, ...]. In a private dimension SAVED is added to its x, to tell it from one that was
 * saved when they were islands in one row, OLD_STEP apart.
 */
const SAVED = 1e6;
const [OLD_X, OLD_Z, OLD_STEP] = [4096, 128, 384];

/** Is this saved row of a creature in a private dimension? */
export const isSavedCreature = ([, x]) => x >= POCKET_X;
export const savedCreature = ([key, x, ...rest]) => [key, +(x + SAVED).toFixed(1), ...rest];

export function liveCreature([key, x, y, z, ...rest]) {
  if (x >= SAVED) {
    return [key, +(x - SAVED).toFixed(1), y, z, ...rest];
  }
  const number = Math.min(MOST_POCKETS - 1, Math.max(0, Math.floor((x - OLD_X) / OLD_STEP)));
  const [x0, z0] = pocketCorner(number);
  return [key, x0 + BOX_FROM + (x - OLD_X - number * OLD_STEP), y, z0 + BOX_FROM + (z - OLD_Z), ...rest];
}
