/*
 * The land around the middle of a world.
 *
 * What: a world is ten times as wide and ten times as deep as the part that is always in memory (W.vox, "the
 *   middle"). This module keeps the rest, which would need gigabytes if it were all there at once.
 * How: far land is made in pieces of 16 x 16 columns, the first time anybody asks for a block in one. The generator
 *   (world/terrain.js) gives the same piece for the same seed every time, so a piece that nobody changed can be
 *   dropped and made again later. That happens to the ones that were not used for longest once there are more than
 *   MOST_PIECES. Pieces with changed blocks stay. Saved changes wait in `waiting` until their piece is made.
 *   Only the OPEN_PIECES used last are kept as they are. The rest is packed: a row of [how many, block] for what lies
 *   one after the other, which takes about a fifth of the space. It is unpacked when somebody asks for it.
 * Exports: startFarLand, forgetFarLand, farBlock, setFarBlock, addFarEdit, eachFarPiece, farLandSize, farLandBytes.
 * Careful: use getBlock() and writeBlock() from world/voxels.js, which know where a cell is kept. Positions here
 *   must be inside the world and outside its middle.
 */
import { CHUNK_SIZE, WORLD_Y } from '../core/constants.js';
import { columnNumber } from './columns.js';

const MOST_PIECES = 1200;
/** Drop down to this many, so that it does not happen all the time. */
const KEEP_PIECES = 900;

/** About 300 are around a player who looks at far land. */
const MOST_OPEN = 420;
const OPEN_PIECES = 340;

/** Number of a piece -> { data or packed, x, z, used, kept }. One of data and packed is null. */
let pieces = new Map();
/** How many of them have data. */
let open = 0;
/** Number of a piece -> [[place in data, block]]. */
let waiting = new Map();
let makePiece = null;
let clock = 0;
let lastNumber = -1;
let last = null;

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
  open = 0;
  lastNumber = -1;
  last = null;
}

function pack(data) {
  const runs = [];
  let from = 0;
  for (let place = 1; place <= data.length; place++) {
    if (place === data.length || data[place] !== data[from]) {
      runs.push(place - from, data[from]);
      from = place;
    }
  }
  return Uint16Array.from(runs);
}

function unpack(runs) {
  const data = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_Y);
  let place = 0;
  for (let i = 0; i < runs.length; i += 2) {
    data.fill(runs[i + 1], place, place + runs[i]);
    place += runs[i];
  }
  return data;
}

function packOldPieces() {
  const opened = [...pieces.values()].filter((piece) => piece.data).sort((a, b) => a.used - b.used);
  for (const piece of opened.slice(0, opened.length - OPEN_PIECES)) {
    piece.packed = pack(piece.data);
    piece.data = null;
  }
  open = Math.min(opened.length, OPEN_PIECES);
}

function dropOldPieces() {
  const unused = [...pieces].filter(([, piece]) => !piece.kept).sort((a, b) => a[1].used - b[1].used);
  for (const [number] of unused.slice(0, Math.max(0, pieces.size - KEEP_PIECES))) {
    open -= pieces.get(number).data ? 1 : 0;
    pieces.delete(number);
  }
}

function pieceAt(x, z) {
  const number = columnNumber(x, z);
  if (number === lastNumber) {
    return last;
  }
  let piece = pieces.get(number);
  if (!piece?.data && open >= MOST_OPEN) {
    packOldPieces();
  }
  if (piece && !piece.data) {
    piece.data = unpack(piece.packed);
    piece.packed = null;
    open++;
  }
  if (!piece) {
    if (pieces.size >= MOST_PIECES) {
      dropOldPieces();
    }
    piece = {
      data: new Uint16Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_Y),
      x: x - (x & 15),
      z: z - (z & 15),
      packed: null,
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
    open++;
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
  const number = columnNumber(x, z);
  if (!waiting.has(number)) {
    waiting.set(number, []);
  }
  waiting.get(number).push([placeOf(x, y, z), block]);
}

/**
 * visit(data, x, z) for every piece in memory. A place in data is x + z * 16 + y * 256, from its first column.
 * Only for reading: data can be a copy.
 */
export const eachFarPiece = (visit) =>
  pieces.forEach(({ data, packed, x, z }) => visit(data || unpack(packed), x, z));

export const farLandSize = () => pieces.size;

/** How many bytes the pieces take. */
export const farLandBytes = () =>
  [...pieces.values()].reduce((sum, { data, packed }) => sum + (data || packed).byteLength, 0);
