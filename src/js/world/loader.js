/*
 * Loading a world.
 *
 * What: rebuilds the whole voxel world from a seed, a terrain name, saved edits and invented blocks.
 * How: sets the world size, resets invented blocks, re-adds the saved ones (so their ids match the
 *   edits), regenerates the terrain, replays the edits on top and marks every chunk for re-meshing.
 *     options.size       [side, height]; SMALL_WORLD when missing, because old saves have no size
 *     options.grown      true for the big land around the middle (world/far-land.js)
 *     options.dimension  a key of DIMENSIONS; "home" when missing
 *     options.castles    false leaves the pink castles out
 *     options.school     version of the PowerSchool; 1, the small one, when missing
 *     options.pockets    the private dimensions, see world/pockets.js
 * Exports: loadWorld.
 * Careful: edits come from saved files, so indices and block ids are range-checked and bad entries are
 *   skipped silently. Unknown terrain names fall back to "isles". This does not touch creatures or the
 *   player; session.js does that.
 */
import { SMALL_WORLD, DIMENSION_WORLD, WORLD_Y, setWorldSize } from '../core/constants.js';
import { W } from '../core/state.js';
import { BLOCKS, isGoneBlock } from '../data/blocks.js';
import { TERRAINS } from '../data/terrains.js';
import { DIMENSIONS } from '../data/dimensions.js';
import { cellOf, dirtyChunks, dirtySections, isCell, isTimerBlock, markAllDirty } from './voxels.js';
import { clearChunks } from './chunks.js';
import { resetTiles } from './textures.js';
import { addCustomBlock, clearCustomBlocks } from './custom-blocks.js';
import { farSitesFor, schoolSite, sitesFor } from './sites.js';
import { roomsOf } from './landmarks/big-school-plan.js';
import { clearTempBlocks } from './temp-blocks.js';
import { clearOrderTraps } from '../player/order-traps.js';
import { addFarEdit, startFarLand } from './far-land.js';
import { openDeep, setTallBlock, startTallLand } from './tall-land.js';
import { pocketDeepBlock, startPocketLand } from './pocket-land.js';
import { cleanPockets } from './pockets.js';
import { deepBlock, generate, generatePiece } from './terrain.js';

export function loadWorld(seed, terrain, savedEdits, savedCustomBlocks, options = {}) {
  const customs = [...(savedCustomBlocks || [])];
  const dimension = DIMENSIONS[options.dimension]?.terrain ? options.dimension : 'home';
  const isHome = dimension === 'home';
  const size = isHome ? options.size || SMALL_WORLD : DIMENSION_WORLD;
  setWorldSize(size, options.grown);
  const cells = size[0] * size[0] * size[1];
  if (W.vox.length !== cells) {
    W.vox = new Uint16Array(cells);
  }
  W.dimension = dimension;
  W.castles = options.castles !== false;
  W.sites = sitesFor(size[0] > SMALL_WORLD[0], dimension, options.school);
  W.rooms = schoolSite() ? roomsOf(schoolSite()) : [];
  // Every dimension of a world has its own land.
  W.seed = isHome ? seed : (seed + 7919 * Object.keys(DIMENSIONS).indexOf(dimension)) | 0;
  W.terrain = isHome ? (TERRAINS[terrain] ? terrain : 'isles') : DIMENSIONS[dimension].terrain;
  clearCustomBlocks();
  resetTiles();
  customs.forEach(addCustomBlock);
  W.farSites = farSitesFor();
  W.pockets = cleanPockets(options.pockets);
  startPocketLand();
  startFarLand(generatePiece);
  startTallLand(W.terrain === 'dream' ? null : deepBlock, pocketDeepBlock);
  generate();
  clearTempBlocks();
  clearOrderTraps();
  W.edits = new Map();
  W.special = new Set();
  W.moss = new Map();
  W.locks = new Map();
  W.realms = [];
  W.lastTrap = 0;
  for (const [index, saved] of savedEdits || []) {
    // Where somebody put a block that the game no longer has, there is air.
    const block = isGoneBlock(saved) ? 0 : saved;
    if (isCell(index) && (block === 0 || BLOCKS[block])) {
      const [x, y, z] = cellOf(index);
      if (index < W.vox.length) {
        W.vox[index] = block;
      } else if (y >= 0 && y < WORLD_Y) {
        addFarEdit(x, y, z, block);
      } else {
        setTallBlock(x, y, z, block);
      }
      if (y === 0) {
        openDeep(x, -1, z);
      }
      W.edits.set(index, block);
      if (isTimerBlock(block)) {
        W.special.add(index);
      }
    }
  }
  clearChunks();
  dirtyChunks.clear();
  dirtySections.clear();
  markAllDirty();
}
