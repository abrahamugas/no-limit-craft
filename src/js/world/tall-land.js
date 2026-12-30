/*
 * The sky above the land and the deep below it.
 *
 * What: keeps the blocks from WORLD_BOTTOM up to 0 ("the deep") and from WORLD_Y up to WORLD_TOP ("the sky"), for the
 *   whole width of a world. The land between them is in W.vox and world/far-land.js.
 * How: almost all of it is never touched, so nothing is stored for that: the sky is air, and deepBlock() in
 *   world/terrain.js works out any cell of the deep when somebody asks. Only cubes of 16 x 16 x 16 cells ("sections")
 *   where a block changed are kept in memory. The number of a section is its height divided by 16, below 0 in the deep.
 *   When a hole opens next to a section of the deep that isn't kept yet, that one is made too. So the kept sections
 *   are exactly the ones with something to draw.
 * Exports: startTallLand, tallBlock, setTallBlock, openDeep, sectionsAt, eachSection, tallSections.
 * Careful: use getBlock() and writeBlock() from world/voxels.js, which know where a cell is kept. Positions here must
 *   be inside the world and outside the land. WORLD_Y is always a multiple of 16, so no section is half land.
 */
import { CHUNK_SIZE, LAND_FROM, LAND_TO, POCKET_X, WORLD_BOTTOM } from '../core/constants.js';
import { pocketAt } from '../core/state.js';
import { columnNumber, columnStart } from './columns.js';

const CELLS = CHUNK_SIZE ** 3;

/** Number of a 16 x 16 column -> Map of section number -> Uint16Array. */
let columns = new Map();
/** (x, y, z) -> block of the untouched deep, or null when there is only air down there. */
let landDeep = null;
/** The same for the private dimensions, which always have rock. */
let pocketDeep = null;
const deepAt = (x) => (x >= POCKET_X ? pocketDeep : landDeep);
let lastNumber = -1;
let last;

const placeOf = (x, y, z) => (x & 15) + (z & 15) * CHUNK_SIZE + (y & 15) * CHUNK_SIZE * CHUNK_SIZE;

function columnAt(x, z) {
  const number = columnNumber(x, z);
  if (number !== lastNumber) {
    lastNumber = number;
    last = columns.get(number);
  }
  return last;
}

/** Begin with nothing changed. */
export function startTallLand(makeDeep, makePocketDeep) {
  columns = new Map();
  landDeep = makeDeep;
  pocketDeep = makePocketDeep;
  lastNumber = -1;
  last = undefined;
}

export function tallBlock(x, y, z) {
  const data = columnAt(x, z)?.get(y >> 4);
  if (data) {
    return data[placeOf(x, y, z)];
  }
  return y < 0 ? (deepAt(x)?.(x, y, z) ?? 0) : 0;
}

/** The section with this cell, made when it isn't there yet. */
function sectionWith(x, y, z) {
  let column = columnAt(x, z);
  if (!column) {
    column = new Map();
    columns.set(lastNumber, column);
    last = column;
  }
  let data = column.get(y >> 4);
  if (!data) {
    data = new Uint16Array(CELLS);
    const deepBlock = y < 0 && deepAt(x);
    if (deepBlock) {
      const [x0, y0, z0] = [x - (x & 15), y - (y & 15), z - (z & 15)];
      for (let place = 0; place < CELLS; place++) {
        const cellY = y0 + (place >> 8);
        if (cellY >= WORLD_BOTTOM) {
          data[place] = deepBlock(x0 + (place & 15), cellY, z0 + ((place >> 4) & 15));
        }
      }
    }
    column.set(y >> 4, data);
  }
  return data;
}

/** A side of this cell of the deep can be seen now, so its section has to be drawn. */
export function openDeep(x, y, z) {
  const isInside =
    y < 0 &&
    y >= WORLD_BOTTOM &&
    ((x >= LAND_FROM && x < LAND_TO && z >= LAND_FROM && z < LAND_TO) || pocketAt({ x, z }));
  if (isInside && deepAt(x)) {
    sectionWith(x, y, z);
  }
}

export function setTallBlock(x, y, z, block) {
  sectionWith(x, y, z)[placeOf(x, y, z)] = block;
  if (y < 0) {
    openDeep(x - 1, y, z);
    openDeep(x + 1, y, z);
    openDeep(x, y - 1, z);
    openDeep(x, y + 1, z);
    openDeep(x, y, z - 1);
    openDeep(x, y, z + 1);
  }
}

/** The numbers of the kept sections in the column of 16 x 16 with this cell. */
export const sectionsAt = (x, z) => [...(columnAt(x, z)?.keys() || [])];

/** visit(data, x, y, z) for every kept section, with its first cell. A place in data is x + z * 16 + y * 256. */
export function eachSection(visit) {
  for (const [number, column] of columns) {
    const [x, z] = columnStart(number);
    column.forEach((data, section) => visit(data, x, section * CHUNK_SIZE, z));
  }
}

export const tallSections = () => [...columns.values()].reduce((sum, { size }) => sum + size, 0);
