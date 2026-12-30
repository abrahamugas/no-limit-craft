/*
 * Blocks that go away again.
 *
 * What: the walls, bridges, towers, cages and forts that power moves raise for a few seconds.
 * How: raiseBlocks() fills only empty or liquid cells and remembers what was there; stepTempBlocks() puts
 *   it back when the time is up. The host or single player changes the world for everybody. A friend's game
 *   shows its own blocks at once, asks the host with a "rise" message, and tidies up its own copy too.
 *   digBlocks() is the other way round, for the pit of a trap (player/order-traps.js): solid cells are empty for a while.
 *   A pit doesn't close on anybody: a cell with somebody in it waits.
 * Exports: raiseBlocks, digBlocks, stepTempBlocks, clearTempBlocks, withoutTempBlocks, raiseForFriend.
 * Careful: a cell is only put back while it still holds the raised block, so anything built or broken there
 *   in the meantime stays. Moss on it is waited for. saveWorld() must save withoutTempBlocks(), or a world
 *   closed at the wrong moment would keep a wall for ever. Cells with a player or creature in them stay open.
 */
import { clamp } from '../core/utils.js';
import { W, E, NET } from '../core/state.js';
import {
  BLOCKS,
  STONE,
  ICE,
  SNOW,
  SAND,
  PLANK,
  LEAF,
  BRICK,
  GOLD,
  CRYSTAL,
  GLASS,
  CLOUD,
  RAINBOW,
  CANDY,
  WHITE,
  NIGHT,
  BARS,
  GLOOMROOT,
  VINEWOOD,
} from '../data/blocks.js';
import { netSend, everyone } from '../net/link.js';
import { inWorld, voxelIndex, writeBlock, cellOf, isCell, middleOf, readCell } from './voxels.js';
import { putBack } from './edits.js';
import { mayReach } from './private-space.js';
import { playerId } from '../core/identity.js';

const IDS = {
  stone: STONE,
  dark: NIGHT,
  ice: ICE,
  snow: SNOW,
  sand: SAND,
  wood: PLANK,
  leaves: LEAF,
  brick: BRICK,
  gold: GOLD,
  crystal: CRYSTAL,
  glass: GLASS,
  cloud: CLOUD,
  rainbow: RAINBOW,
  candy: CANDY,
  white: WHITE,
  metal: BARS,
  moss: GLOOMROOT,
  vines: VINEWOOD,
};
const MOST_AT_ONCE = 260;
const MOST_IN_WORLD = 2600;
const LONGEST = 20;

/** voxelIndex -> { block, before, edited, left } */
const raised = new Map();

/** Change cells for everybody, or only here when we are a friend. */
function change(edits) {
  if (NET.client) {
    edits.forEach(([index, block]) => writeBlock(index, block));
  } else {
    putBack(edits);
  }
}

function occupied(x, y, z, bodies) {
  return bodies.some(
    ({ p, tall }) =>
      Math.abs(p.x - x - 0.5) < 0.82 && Math.abs(p.z - z - 0.5) < 0.82 && y + 1 > p.y && y < p.y + tall,
  );
}

const bodiesHere = () => [
  ...everyone().map(({ p }) => ({ p, tall: 1.8 })),
  ...E.mobs.map((creature) => ({ p: creature.p, tall: Math.max(0.9, creature.t.s * creature.s * 1.5) })),
];

/** cells is a list of [x, y, z]. `uid` is who raises them. Returns how many blocks were raised. */
export function raiseBlocks(cells, name, seconds, uid = playerId()) {
  const block = IDS[name] || STONE;
  const bodies = bodiesHere();
  const edits = new Map();
  for (const [x, y, z] of cells.map((cell) => cell.map(Math.floor))) {
    if (edits.size >= MOST_AT_ONCE || raised.size + edits.size >= MOST_IN_WORLD) {
      break;
    }
    if (!inWorld(x, y, z)) {
      continue;
    }
    const index = voxelIndex(x, y, z);
    const before = readCell(index);
    const free = (!before || BLOCKS[before]?.liquid) && !W.moss.has(index) && !raised.has(index);
    if (free && mayReach(uid, middleOf(index)) && !occupied(x, y, z, bodies)) {
      raised.set(index, { block, before, edited: W.edits.has(index), left: clamp(seconds, 1, LONGEST) });
      edits.set(index, block);
    }
  }
  if (edits.size) {
    if (NET.client) {
      netSend({ k: 'rise', e: [...edits.keys()], b: name, s: seconds });
    }
    change([...edits]);
  }
  return edits.size;
}

/**
 * Host: empty these cells for a while. Chests, doors, machines, moss, and what a domain has grown stay.
 * Returns how many are empty now.
 */
export function digBlocks(cells, seconds, uid) {
  const edits = [];
  for (const [x, y, z] of cells.map((cell) => cell.map(Math.floor))) {
    const index = inWorld(x, y, z) ? voxelIndex(x, y, z) : -1;
    const before = index < 0 ? 0 : readCell(index);
    const { liquid, box, door, act } = BLOCKS[before] || {};
    const isKept = liquid || box || door || act || W.moss.has(index) || raised.has(index);
    const isGrown = W.realms.some((realm) => realm.before?.has(index));
    if (before && !isKept && !isGrown && mayReach(uid, middleOf(index))) {
      raised.set(index, { block: 0, before, edited: W.edits.has(index), left: clamp(seconds, 1, LONGEST) });
      edits.push([index, 0]);
    }
  }
  change(edits);
  return edits.length;
}

export function stepTempBlocks(dt) {
  if (!raised.size) {
    return;
  }
  const edits = [];
  let bodies = null;
  for (const [index, entry] of raised) {
    entry.left -= dt;
    if (entry.left > 0 || W.moss.has(index)) {
      continue;
    }
    if (!entry.block) {
      bodies ||= bodiesHere();
      if (occupied(...cellOf(index), bodies)) {
        continue;
      }
    }
    raised.delete(index);
    if (readCell(index) === entry.block) {
      edits.push([index, entry.before, entry.edited]);
    }
  }
  if (edits.length) {
    change(edits);
    // The world is as it was generated here, so there is nothing to save.
    edits.filter(([, , edited]) => !edited).forEach(([index]) => W.edits.delete(index));
  }
}

/** Forget them all. Only when the world they stand in is being left. */
export const clearTempBlocks = () => raised.clear();

/** The world's edits as they will be once every raised block is gone. */
export function withoutTempBlocks() {
  const edits = new Map(W.edits);
  for (const [index, { block, before, edited }] of raised) {
    if (edits.get(index) === block) {
      if (edited) {
        edits.set(index, before);
      } else {
        edits.delete(index);
      }
    }
  }
  return [...edits];
}

/** Host: check a friend's request. position is where the host sees them. */
export function raiseForFriend(message, position, uid) {
  const { e: list, b: name, s: seconds } = message;
  if (!Array.isArray(list) || !IDS[name] || !Number.isFinite(seconds)) {
    return;
  }
  const cells = list
    .slice(0, MOST_AT_ONCE)
    .filter(isCell)
    .map(cellOf)
    .filter(([x, y, z]) => Math.hypot(x - position.x, y - position.y, z - position.z) < 60);
  raiseBlocks(cells, name, seconds, uid);
}
