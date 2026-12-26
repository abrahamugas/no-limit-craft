/*
 * What was broken lately.
 *
 * What: a list of blocks that somebody broke or blew up, so that the alchemy power's mending circle can put them back.
 * How: setBlocks(edits, lift, true) calls noteBroken() for every block that it takes away, and friends' games do the
 *   same when they hear of it, so everybody has the list. brokenNear() gives the cells near a point that are still
 *   empty, the lowest first. What is older than REMEMBER_MS, or no longer empty, is dropped.
 * Exports: noteBroken, brokenNear, forgetBroken.
 * Careful: only for blocks that were hit or blown up. Builds that melt, walls that go away again, "undo" and the holes
 *   of the alchemy power itself are not in it. Chests are left out, because what was in them is gone, and so are
 *   Sparkstone and blocks that do something.
 */
import { BLOCKS, CHEST, SPARKORE } from '../data/blocks.js';
import { middleOf, readCell } from './voxels.js';

const REMEMBER_MS = 10 * 60 * 1000;
const MOST = 6000;

/** index -> { block, at }. */
let broken = new Map();

export function noteBroken(index, block) {
  const record = BLOCKS[block];
  if (!record || [CHEST, SPARKORE].includes(block) || record.act || record.liquid || record.fruit) {
    return;
  }
  broken.delete(index);
  broken.set(index, { block, at: performance.now() });
  if (broken.size > MOST) {
    broken.delete(broken.keys().next().value);
  }
}

/** [[index, block], ...] that can be put back within `reach` of p. */
export function brokenNear(p, reach) {
  const now = performance.now();
  const found = [];
  for (const [index, { block, at }] of broken) {
    if (now - at > REMEMBER_MS || readCell(index)) {
      broken.delete(index);
    } else if (middleOf(index).distanceTo(p) <= reach) {
      found.push([index, block]);
    }
  }
  return found.sort((a, b) => a[0] - b[0]);
}

export function forgetBroken() {
  broken = new Map();
}
