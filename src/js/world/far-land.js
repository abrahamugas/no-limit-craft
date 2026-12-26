/*
 * The land around the middle of a world.
 *
 * What: a world is ten times as wide and ten times as deep as the part that is always in memory (W.vox, "the
 *   middle"). This module keeps the rest, which would need gigabytes if it were all there at once.
 * How: far land is made in pieces of 16 x 16 columns, the first time anybody asks for a block in one. The generator
 *   (world/terrain.js) gives the same piece for the same seed every time, so a piece that nobody changed can be
 *   dropped and made again later. That happens to the ones that were not used for longest once there are more than
 *   MOST_PIECES. Pieces with changed blocks stay. Saved changes wait in `waiting` until their piece is made.
 * Exports: startFarLand, forgetFarLand, farBlock, setFarBlock, addFarEdit, eachFarPiece, farLandSize.
 * Careful: use getBlock() and writeBlock() from world/voxels.js, which know where a cell is kept. Positions here
 *   must be inside the world and outside its middle.
 */
import { CHUNK_SIZE, LAND_FROM, LAND_TO, WORLD_Y } from '../core/constants.js';

const MOST_PIECES = 1200;
/** Drop down to this many, so that it does not happen all the time. */
const KEEP_PIECES = 900;

/** Number of a piece -> { data, x, z, used, kept }. */
let pieces = new Map();
/** Number of a piece -> [[place in data, block]]. */
let waiting = new Map();
let makePiece = null;
let clock = 0;
let lastNumber = -1;
let last = null;

const numberOf = (x, z) =>
  ((x - LAND_FROM) >> 4) + ((z - LAND_FROM) >> 4) * ((LAND_TO - LAND_FROM) / CHUNK_SIZE);
const placeOf = (x, y, z) => (x & 15) + (z & 15) * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE;

/** Begin with no far land. `make(x, z, data)` fills in the piece whose first column is (x, z). */
export function startFarLand(make) {
  makePiece = make;
  waiting = new Map();
  forgetFarLand();
}

/** Drop everything that is in memory, changes too. */
export function forgetFarLand() {
  pieces = new Map();
  lastNumber = -1;
  last = null;
}

function dropOldPieces() {
  const unused = [...pieces].filter(([, piece]) => !piece.kept).sort((a, b) => a[1].used - b[1].used);
  for (const [number] of unused.slice(0, Math.max(0, pieces.size - KEEP_PIECES))) {
    pieces.delete(number);
  }
}

function pieceAt(x, z) {
  const number = numberOf(x, z);
  if (number === lastNumber) {
    return last;
  }
  let piece = pieces.get(number);
  if (!piece) {
    if (pieces.size >= MOST_PIECES) {
      dropOldPieces();
    }
    piece = {
      data: new Uint16Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_Y),
      x: x - (x & 15),
      z: z - (z & 15),
      kept: false,
    };
    makePiece(piece.x, piece.z, piece.data);
    const edits = waiting.get(number);
    if (edits) {
      edits.forEach(([place, block]) => (piece.data[place] = block));
      piece.kept = true;
      waiting.delete(number);
    }
    pieces.set(number, piece);
  }
  piece.used = ++clock;
  lastNumber = number;
  last = piece;
  return piece;
}

export const farBlock = (x, y, z) => pieceAt(x, z).data[placeOf(x, y, z)];

export function setFarBlock(x, y, z, block) {
  const piece = pieceAt(x, z);
  piece.data[placeOf(x, y, z)] = block;
  piece.kept = true;
}

/** A saved change, while a world loads. Costs nothing until somebody comes near. */
export function addFarEdit(x, y, z, block) {
  const number = numberOf(x, z);
  if (!waiting.has(number)) {
    waiting.set(number, []);
  }
  waiting.get(number).push([placeOf(x, y, z), block]);
}

/** visit(data, x, z) for every piece in memory. A place in data is x + z * 16 + y * 256, from its first column. */
export const eachFarPiece = (visit) => pieces.forEach(({ data, x, z }) => visit(data, x, z));

export const farLandSize = () => pieces.size;
