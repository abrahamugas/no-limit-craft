/*
 * Holes from explosions.
 *
 * What: takes a ball of blocks out of the world for good, for everybody.
 * How: craterCells() lists what goes, with a slightly ragged edge, and digCrater() removes it through
 *   setBlocks(), which tells friends and leaves everybody's Gloomroot moss alone.
 *   Gloomroot stays, whoever put it there.
 *   Things that people can't put back stay too: chests with what is in them, and blocks that do something, such as
 *   portals, shrines, bells and the register. So do water, lava and the lowest layer of the world.
 *   The rooms, walls and floors of the big PowerSchool stay as well, because lessons and battles happen in there.
 * Exports: digCrater.
 * Careful: call it only in the game of whoever caused the explosion, and only if they may build. "undo" does not
 *   bring the blocks back, because a few shots would push real builds out of its short list.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { W } from '../core/state.js';
import { BLOCKS, isChest, isGloomroot } from '../data/blocks.js';
import { hash2 } from './noise.js';
import { burst } from '../entities/particles.js';
import { getBlock, inWorld, voxelIndex } from './voxels.js';
import { setBlocks } from './edits.js';

const stays = (block) =>
  !block || isChest(block) || isGloomroot(block) || !!BLOCKS[block]?.act || !!BLOCKS[block]?.liquid;

/** In a room of the PowerSchool, or in a wall, floor or ceiling around one. */
const isSchool = (x, y, z) =>
  W.rooms.some(
    ({ x0, y0, z0, x1, y1, z1 }) =>
      x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1 && z >= z0 - 1 && z <= z1 + 1,
  );

function craterCells(centre, radius) {
  const cells = new Map();
  const reach = Math.ceil(radius);
  const [cx, cy, cz] = centre.toArray().map(Math.floor);
  const add = (x, y, z) => {
    const index = voxelIndex(x, y, z);
    const kept = stays(getBlock(x, y, z)) || W.moss.has(index) || isSchool(x, y, z);
    if (y > WORLD_BOTTOM && inWorld(x, y, z) && !kept) {
      cells.set(index, getBlock(x, y, z));
    }
  };
  for (let x = cx - reach; x <= cx + reach; x++) {
    for (let y = cy - reach; y <= cy + reach; y++) {
      for (let z = cz - reach; z <= cz + reach; z++) {
        const distance = Math.hypot(x + 0.5 - centre.x, y + 0.5 - centre.y, z + 0.5 - centre.z);
        if (distance > radius - hash2(x * 7 + y, z * 5 - y, 11) * 0.5) {
          continue;
        }
        add(x, y, z);
        // Never leave half a door.
        if (BLOCKS[getBlock(x, y, z)]?.door) {
          for (const other of [y - 1, y + 1]) {
            if (BLOCKS[getBlock(x, other, z)]?.door) {
              add(x, other, z);
            }
          }
        }
      }
    }
  }
  return cells;
}

/** Returns how many blocks went. */
export function digCrater(centre, radius) {
  const cells = craterCells(centre, radius);
  if (cells.size) {
    const colors = [...new Set([...cells.values()].slice(0, 200))].map((block) => BLOCKS[block].c);
    setBlocks(
      [...cells.keys()].map((index) => [index, 0]),
      false,
      true,
    );
    burst(centre, colors, 14 + Math.round(radius * 8), 3 + radius);
  }
  return cells.size;
}
