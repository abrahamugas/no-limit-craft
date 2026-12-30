/*
 * Changing blocks during play.
 *
 * What: applies a list of block changes, shares them with friends, and keeps an undo history.
 * How: an edit list is [[voxelIndex, blockId], ...]. setBlocks() writes each change that is real,
 *   then sends them to friends in batches of 250. placeWithUndo() first records what was there so the
 *   "undo" command can put it back, and keeps the last 20 such records.
 *   Moss from the Gloomroot power is left alone here (world/moss.js).
 *   So is every other Gloomroot block outside a private dimension of your own, from the land or placed by hand. Only putBack() replaces it, for a
 *   player with the Gloomroot power who breaks it (player/tools.js), and for what goes away by itself or by its
 *   maker's word: a Gloom Domain, raised blocks, builds and "undo".
 *   With `broken` the blocks were hit or blown up: everybody notes them in world/broken.js, for the mending circle.
 *   rememberForUndo() adds a record for something that is placed bit by bit (player/snow-building.js).
 *   In somebody's private space (world/private-space.js) setBlocks() only changes something for those who may enter:
 *   the local player, or on the host the friend whose command it is, see onBehalfOf().
 *   A private chest stays unless its owner does this, and whoever places one owns it (world/chests.js).
 * Exports: onBehalfOf, setBlocks, putBack, placeWithUndo, rememberForUndo, undoLast.
 * Careful: big builds can bury the player, so `liftPlayer` moves them up out of solid blocks.
 *   Opening a door deliberately bypasses setBlocks (see player/tools.js) because visitors may do it.
 */
import { FIRST_POCKET_CELL } from '../core/pocket-map.js';
import { G, W, NET, pocketAt } from '../core/state.js';
import { netSend, otherPlayers } from '../net/link.js';
import { unstickPlayer } from '../player/status.js';
import { writeBlock, isCell, middleOf, readCell } from './voxels.js';
import { flushMoss } from './moss.js';
import { mayRule } from './pockets.js';
import { mayReach } from './private-space.js';
import { playerId } from '../core/identity.js';
import { isGloomroot } from '../data/blocks.js';
import { noteBroken } from './broken.js';
import { mayBreakChest } from './chests.js';
import { noteChests } from '../net/chest-messages.js';

const BATCH = 250;
const UNDO_LIMIT = 20;

/** The lasting id of the player whose blocks these are, when it is not the local one. */
let author = 0;

/** Host: run a friend's command, so that it may change what that friend may. Returns what `work` returns. */
export function onBehalfOf(uid, work) {
  author = uid;
  try {
    return work();
  } finally {
    author = 0;
  }
}

/** In their own private dimension Gloomroot is ground like any other. */
function isOwnGround(index) {
  const pocket = index >= FIRST_POCKET_CELL && pocketAt(middleOf(index));
  return !!pocket && mayRule(pocket, author || playerId(), !author && G.role === 'headmaster');
}

const mayChange = (index) =>
  (!isGloomroot(readCell(index)) || isOwnGround(index)) &&
  (!W.realms.length || !isCell(index) || mayReach(author || playerId(), middleOf(index)));

export const setBlocks = (edits, liftPlayer, broken) =>
  write(
    edits.filter(([index]) => mayChange(index)),
    liftPlayer,
    broken,
  );

/** The same, but Gloomroot goes too. */
export const putBack = (edits, liftPlayer, broken) => write(edits, liftPlayer, broken);

function write(edits, liftPlayer, broken) {
  const applied = [];
  const changes = [];
  const uid = author || playerId();
  flushMoss();
  for (const [index, block] of edits) {
    if (!isCell(index) || W.moss.has(index) || readCell(index) === block || !mayBreakChest(index, uid)) {
      continue;
    }
    changes.push([index, readCell(index), block]);
    if (broken && !block) {
      noteBroken(index, readCell(index));
    }
    writeBlock(index, block);
    applied.push([index, block]);
  }
  for (let start = 0; start < applied.length; start += BATCH) {
    netSend({
      k: 'set',
      e: applied.slice(start, start + BATCH),
      ...(broken ? { b: 1 } : {}),
      ...(author ? { u: author } : {}),
    });
  }
  const id = author ? otherPlayers().find((friend) => friend.uid === author)?.id : NET.me;
  noteChests(changes, { id, uid }, broken);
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
  edits = edits.filter(([index]) => isCell(index) && mayChange(index));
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
