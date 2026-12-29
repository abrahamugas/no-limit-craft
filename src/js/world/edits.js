/*
 * Changing blocks during play.
 *
 * What: applies a list of block changes, shares them with friends, and keeps an undo history.
 * How: an edit list is [[voxelIndex, blockId], ...]. setBlocks() writes each change that is real,
 *   then sends them to friends in batches of 250. placeWithUndo() first records what was there so the
 *   "undo" command can put it back, and keeps the last 20 such records.
 *   Moss from the Gloomroot power is left alone here (world/moss.js).
 *   So is every other Gloomroot block, from the land or placed by hand. Only putBack() replaces it, for a
 *   player with the Gloomroot power who breaks it (player/tools.js), and for what goes away by itself or by its
 *   maker's word: a Gloom Domain, raised blocks, builds and "undo".
 *   With `broken` the blocks were hit or blown up: everybody notes them in world/broken.js, for the mending circle.
 *   rememberForUndo() adds a record for something that is placed bit by bit (player/snow-building.js).
 * Exports: setBlocks, putBack, placeWithUndo, rememberForUndo, undoLast.
 * Careful: big builds can bury the player, so `liftPlayer` moves them up out of solid blocks.
 *   Opening a door deliberately bypasses setBlocks (see player/tools.js) because visitors may do it.
 */
import { G, W } from '../core/state.js';
import { netSend } from '../net/link.js';
import { unstickPlayer } from '../player/status.js';
import { writeBlock, isCell, readCell } from './voxels.js';
import { flushMoss } from './moss.js';
import { isGloomroot } from '../data/blocks.js';
import { noteBroken } from './broken.js';

const BATCH = 250;
const UNDO_LIMIT = 20;

export const setBlocks = (edits, liftPlayer, broken) =>
  write(
    edits.filter(([index]) => !isGloomroot(readCell(index))),
    liftPlayer,
    broken,
  );

/** The same, but Gloomroot goes too. */
export const putBack = (edits, liftPlayer, broken) => write(edits, liftPlayer, broken);

function write(edits, liftPlayer, broken) {
  const applied = [];
  flushMoss();
  for (const [index, block] of edits) {
    if (!isCell(index) || W.moss.has(index) || readCell(index) === block) {
      continue;
    }
    if (broken && !block) {
      noteBroken(index, readCell(index));
    }
    writeBlock(index, block);
    applied.push([index, block]);
  }
  for (let start = 0; start < applied.length; start += BATCH) {
    netSend({ k: 'set', e: applied.slice(start, start + BATCH), ...(broken ? { b: 1 } : {}) });
  }
  if (liftPlayer) {
    unstickPlayer();
  }
}

/** `previous` is [[voxelIndex, blockId from before], ...]. */
export function rememberForUndo(previous) {
  G.undo.push(previous);
  if (G.undo.length > UNDO_LIMIT) {
    G.undo.shift();
  }
}

/** Returns how many of these blocks may be changed. */
export function placeWithUndo(edits) {
  edits = edits.filter(([index]) => isCell(index) && !isGloomroot(readCell(index)));
  rememberForUndo(edits.map(([index]) => [index, readCell(index)]));
  setBlocks(edits, 1);
  return edits.length;
}

/** Put back the blocks from before the most recent build. Returns false when there is nothing to undo. */
export function undoLast() {
  const previous = G.undo.pop();
  if (!previous) {
    return false;
  }
  putBack(previous, 1);
  return true;
}
