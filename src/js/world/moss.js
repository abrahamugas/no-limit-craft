/*
 * Living moss, grown by the Gloomroot power.
 *
 * What: remembers which blocks are somebody's moss, what was there before, and lets only the maker and
 *   players with the power undo it.
 * How: W.moss maps a voxel index to { o owner (core/identity.js), b block that was there, t trap number }.
 *   The visible block is Gloomroot or Glowing Gloomroot. Pieces with the same t form one trap around a
 *   creature (entities/moss-trap.js): breaking one piece takes the whole trap away and frees the creature.
 *   Every change is made by the host and collected in `pending`; flushMoss() sends it to friends as "moss"
 *   rows [index, block, owner, trap], where owner 0 means "this is no longer moss".
 * Exports: MAX_MOSS, mayGrowInto, growPatch, placeMoss, breakMoss, clearMoss, clearMossIn, openTrap, trapOwner, newTrap, flushMoss, stepMoss,
 *   sendMossTo, sendTrapTo, applyMossRows, packMoss, unpackMoss.
 * Careful: setBlocks() and received edits skip moss (world/edits.js, net/messages.js), which is what makes
 *   it unbreakable. Plain Gloomroot from the land or the Items screen is not in W.moss, and only players with
 *   the power can break it (player/tools.js). It stays when the moss over it is broken.
 *   Send pending moss before other block changes, or friends would refuse those.
 */
import { W, E, NET } from '../core/state.js';
import { BLOCKS, isChest, GLOOMROOT, GLOOMGLOW, isGloomroot } from '../data/blocks.js';
import { netSend } from '../net/link.js';
import { isIn, isSheltered } from './private-space.js';
import {
  voxelIndex,
  inWorld,
  getBlock,
  isSolid,
  writeBlock,
  cellOf,
  isCell,
  middleOf,
  readCell,
} from './voxels.js';

/** Moss is saved with the world, and a browser only has a few megabytes for that. */
export const MAX_MOSS = 20000;
const ROWS_PER_MESSAGE = 200;
const SEND_EVERY = 0.2;

let pending = [];
let sendTimer = 0;

/** About a third of the moss carries lit seed pods, always the same ones for the same place. */
const lookOf = (index) => ((Math.imul(index, 2654435761) >>> 0) % 100 < 34 ? GLOOMGLOW : GLOOMROOT);

function change(index, block, owner, trap) {
  writeBlock(index, block);
  pending.push([index, block, owner, trap]);
}

/** Would a full block here end up inside one of these players? */
function hitsPlayer(x, y, z, players) {
  return players.some(
    ({ p }) =>
      x + 1 > p.x - 0.35 &&
      x < p.x + 0.35 &&
      z + 1 > p.z - 0.35 &&
      z < p.z + 0.35 &&
      y + 1 > p.y &&
      y < p.y + 1.8,
  );
}

/** Empty or passable cell that new moss may fill without burying a player. */
export const mayGrowInto = (x, y, z, players) =>
  inWorld(x, y, z) && !isSolid(x, y, z) && !hitsPlayer(x, y, z, players);

/** Turn these cells into moss. Returns how many changed. */
export function placeMoss(owner, cells, trap = 0) {
  let count = 0;
  for (const index of cells) {
    // A trap always closes, however much moss there is already.
    if (W.moss.has(index) || (!trap && W.moss.size >= MAX_MOSS)) {
      continue;
    }
    if (!trap && W.realms.length && isSheltered(middleOf(index))) {
      // Nothing of a domain grows into a private space.
      continue;
    }
    W.moss.set(index, { o: owner, b: readCell(index), t: trap });
    change(index, lookOf(index), owner, trap);
    count++;
  }
  return count;
}

const NEIGHBOURS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** Only what can be seen turns into moss: solid things next to something open, and the top of water. */
function isExposed(x, y, z, block) {
  const liquid = BLOCKS[block]?.liquid;
  return NEIGHBOURS.some(([dx, dy, dz]) => {
    const beside = getBlock(x + dx, y + dy, z + dz);
    const open = !beside || BLOCKS[beside]?.alpha || BLOCKS[beside]?.box || BLOCKS[beside]?.cut;
    return liquid ? !beside : open || !isSolid(x + dx, y + dy, z + dz);
  });
}

/**
 * Grow a round patch around one block: any kind of block, plants, chests and water included. `deep` takes what is hidden
 * behind other blocks as well, for a tunnel (player/domain-powers.js).
 */
export function growPatch(owner, index, radius, players, deep = false) {
  const [cx, cy, cz] = cellOf(index);
  const reach = Math.ceil(radius);
  const cells = [];
  for (let x = cx - reach; x <= cx + reach; x++) {
    for (let y = cy - reach; y <= cy + reach; y++) {
      for (let z = cz - reach; z <= cz + reach; z++) {
        const block = getBlock(x, y, z);
        if (!block || Math.hypot(x - cx, y - cy, z - cz) > radius) {
          continue;
        }
        const fillsCell = isSolid(x, y, z) && !BLOCKS[block]?.box;
        if (
          ((deep && fillsCell) || isExposed(x, y, z, block)) &&
          (fillsCell || !hitsPlayer(x, y, z, players))
        ) {
          cells.push(voxelIndex(x, y, z));
        }
      }
    }
  }
  return placeMoss(owner, cells);
}

/** Who grew this trap. Only for creatures that were loaded with the world. */
export const trapOwner = (trap) => [...W.moss.values()].find((piece) => piece.t === trap)?.o || -1;

export const newTrap = () => ++W.lastTrap;

function restore(index, block) {
  W.moss.delete(index);
  change(index, block, 0, 0);
}

/** Take a whole trap away and let its creature go. */
export function openTrap(trap) {
  for (const [index, piece] of [...W.moss]) {
    if (piece.t === trap) {
      restore(index, piece.b);
    }
  }
  for (const creature of E.mobs) {
    if (creature.trap === trap) {
      creature.trap = 0;
    }
  }
}

/** Break one piece. Returns false when it is not moss, or somebody else's and not `anybodys` (who has the power). */
export function breakMoss(index, owner, anybodys = false) {
  const piece = W.moss.get(index);
  if (!piece || (piece.o !== owner && !anybodys)) {
    return false;
  }
  if (piece.t) {
    openTrap(piece.t);
  } else {
    // Things that do something (chests, doors, portals, the register) and Gloomroot come back; the rest is gone.
    const { act, door } = BLOCKS[piece.b] || {};
    restore(index, act || door || isChest(piece.b) || isGloomroot(piece.b) ? piece.b : 0);
  }
  return true;
}

/** Put back everything that was there before this owner's moss. Returns how many blocks. */
export function clearMoss(owner) {
  let count = 0;
  const traps = new Set();
  for (const [index, piece] of [...W.moss]) {
    if (piece.o === owner) {
      restore(index, piece.b);
      count++;
      traps.add(piece.t);
    }
  }
  for (const creature of E.mobs) {
    if (creature.trap && traps.has(creature.trap)) {
      creature.trap = 0;
    }
  }
  return count;
}

/** Host: no moss stays in this private space, and nobody trapped by it. */
export function clearMossIn(space) {
  for (const [index, piece] of [...W.moss]) {
    if (W.moss.has(index) && isIn(space, middleOf(index))) {
      if (piece.t) {
        openTrap(piece.t);
      } else {
        restore(index, piece.b);
      }
    }
  }
}

export function flushMoss() {
  const rows = pending;
  pending = [];
  if (!NET.room || NET.client) {
    return;
  }
  for (let start = 0; start < rows.length; start += ROWS_PER_MESSAGE) {
    netSend({ k: 'moss', e: rows.slice(start, start + ROWS_PER_MESSAGE) });
  }
}

/** Host, every frame: painting changes many blocks, so send them a few times a second. */
export function stepMoss(dt) {
  sendTimer -= dt;
  if (sendTimer < 0) {
    sendTimer = SEND_EVERY;
    flushMoss();
  }
}

function sendPieces(peerId, pieces) {
  const rows = pieces.map(([index, piece]) => [index, readCell(index), piece.o, piece.t]);
  for (let start = 0; start < rows.length; start += ROWS_PER_MESSAGE) {
    netSend({ k: 'moss', to: peerId, e: rows.slice(start, start + ROWS_PER_MESSAGE) });
  }
}

/** Host: a newcomer needs all of it. */
export const sendMossTo = (peerId) => sendPieces(peerId, [...W.moss]);

/** Host: only one trap, for whoever is in it. */
export const sendTrapTo = (peerId, trap) =>
  sendPieces(
    peerId,
    [...W.moss].filter(([, piece]) => piece.t === trap),
  );

/** Client: apply rows from the host. */
export function applyMossRows(rows) {
  for (const row of Array.isArray(rows) ? rows.slice(0, 400) : []) {
    if (!Array.isArray(row) || !row.every(Number.isSafeInteger)) {
      continue;
    }
    const [index, block, owner, trap] = row;
    if (!isCell(index) || !(block === 0 || BLOCKS[block])) {
      continue;
    }
    if (owner) {
      W.moss.set(index, { o: owner, b: 0, t: trap || 0 });
    } else {
      W.moss.delete(index);
    }
    writeBlock(index, block);
  }
}

/** For saving: { o: [owners], c: [[index, block before, owner position, trap]] }. */
export function packMoss() {
  const owners = [...new Set([...W.moss.values()].map((piece) => piece.o))];
  return {
    o: owners,
    c: [...W.moss].map(([index, piece]) => [index, piece.b, owners.indexOf(piece.o), piece.t]),
  };
}

/** Read saved moss back, after the blocks themselves have been loaded. */
export function unpackMoss(saved) {
  pending = [];
  const owners = Array.isArray(saved?.o) ? saved.o : [];
  for (const [index, before, position, trap] of Array.isArray(saved?.c) ? saved.c : []) {
    const isMossBlock = isGloomroot(readCell(index));
    if (isMossBlock && owners[position]) {
      W.moss.set(index, { o: owners[position], b: BLOCKS[before] ? before : 0, t: trap || 0 });
      W.lastTrap = Math.max(W.lastTrap, trap || 0);
    }
  }
}
