/*
 * Terrain generation.
 *
 * What: fills the voxel array for the current seed and terrain type.
 * How: generate() clears the world, then for each column either stacks dream islands or builds one
 *   height-mapped column (surface, two blocks of subsoil, slate with gold and crystal specks, then sea).
 *   A second pass adds trees and crystal spikes, then the starter hut, then the landmarks of big worlds
 *   and dimensions (world/sites.js says where, world/landmarks/ says what).
 * Exports: generate.
 * Careful: generation must give the same result for the same seed and terrain every time, because a
 *   saved world stores only its edits on top of it. Do not use Math.random here; use world/noise.js.
 */
import { WORLD_X, WORLD_Y, WORLD_Z, SEA_LEVEL } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W } from '../core/state.js';
import { DIMENSIONS } from '../data/dimensions.js';
import {
  TURF,
  SOIL,
  STONE,
  SAND,
  WATER,
  SNOW,
  ICE,
  LAVA,
  GOLD,
  CRYSTAL,
  CLOUD,
  RAINBOW,
  CANDY,
  NIGHT,
  WHITE,
  PLANK,
  GLOOMROOT,
  GLOOMGLOW,
} from '../data/blocks.js';
import { voxelIndex, inWorld, getBlock, topY } from './voxels.js';
import { hash2, fractalNoise } from './noise.js';
import { buildHut, buildTree } from './structures.js';
import { schoolSite, shapeGround, siteAt, siteEdge } from './sites.js';
import { lib } from './landmarks/shapes.js';
import { buildSchool } from './landmarks/school.js';
import { buildBigSchool } from './landmarks/big-school.js';
import { buildCastle } from './landmarks/castle.js';
import { buildCamp } from './landmarks/camp.js';
import { buildIsland, islandSurface } from './landmarks/island.js';
import { buildShrine } from './landmarks/shrine.js';

/** [surface block, block for the two layers under it] per terrain. */
const SURFACE = {
  isles: [TURF, SOIL],
  dunes: [SAND, SAND],
  frost: [SNOW, SOIL],
  ember: [NIGHT, NIGHT],
  candy: [CANDY, WHITE],
  flat: [TURF, SOIL],
  dream: [TURF, CLOUD],
  tide: [SAND, SAND],
  peaks: [lib('Raw granite'), STONE],
  umbra: [lib('Raw duskstone'), GLOOMROOT],
};

const TREELESS = ['dunes', 'ember', 'tide', 'peaks', 'umbra'];
const BUILDERS = {
  school: (put, site) => (site.pads ? buildBigSchool : buildSchool)(put, site),
  castle: buildCastle,
  camp: buildCamp,
  island: buildIsland,
  shrine: buildShrine,
};

/** Where the starter hut stands: [small worlds, big worlds]. */
const HUT = [
  [54, 50],
  [207, 184],
];

function put(x, y, z, block) {
  if (inWorld(x, y, z)) {
    W.vox[voxelIndex(x, y, z)] = block;
  }
}

/** Dream world: two layers of floating islands, with a guaranteed island under the spawn area. */
function generateDreamColumn(x, z) {
  // Landmarks float on a solid island of their own. The big school reaches into the edges of its neighbours.
  const school = schoolSite();
  const sites = school && siteEdge(school, x, z) < 3 ? [school] : W.sites;
  for (const site of sites) {
    const inside = 3 - siteEdge(site, x, z);
    if (inside > 0) {
      const depth = 2 + Math.floor(inside * 0.35);
      for (let i = 0; i <= Math.min(depth, site.y); i++) {
        put(x, site.y - i, z, i === 0 ? TURF : i < 3 ? SOIL : CLOUD);
      }
    }
    if (inside > -5) {
      return;
    }
  }
  for (let layer = 0; layer < 2; layer++) {
    const n = fractalNoise(x / 17 + layer * 50, z / 17, layer * 31);
    const centreBoost = layer
      ? 0
      : 0.1 * Math.max(0, 1 - Math.hypot(x - WORLD_X / 2, z - WORLD_Z / 2) / 20) * 4;
    const thickness = n - 0.5 + centreBoost;
    if (thickness > 0) {
      const y = 13 + layer * 14 + Math.floor(thickness * 9);
      const depth = Math.floor(thickness * 26) + 1;
      for (let i = 0; i <= depth; i++) {
        let block = TURF;
        if (i) {
          block = i < 3 ? SOIL : i % 4 === 3 ? CRYSTAL : CLOUD;
        }
        put(x, y - i, z, block);
      }
    }
  }
}

const AMPLITUDE = { frost: 34, dunes: 14, tide: 13, peaks: 44, umbra: 20 };

function columnHeight(x, z, terrain) {
  const distanceToEdge = Math.min(x, z, WORLD_X - 1 - x, WORLD_Z - 1 - z);
  const edgeFade = clamp(distanceToEdge / 14, 0, 1);
  let height;
  if (terrain === 'flat') {
    height = 14;
  } else {
    const n = fractalNoise(x / 26, z / 26, 1);
    const amplitude = AMPLITUDE[terrain] || 22;
    const peaks = terrain === 'frost' || terrain === 'peaks' ? Math.max(0, n - 0.55) * 30 : 0;
    height = Math.floor(3 + edgeFade * (4 + n * amplitude + peaks));
  }
  return clamp(height, 2, WORLD_Y - 12);
}

function generateColumn(x, z, terrain, surface, liquid) {
  const { height, island } = shapeGround(x, z, columnHeight(x, z, terrain));
  for (let y = 0; y <= height; y++) {
    let block;
    if (island && y > height - 12) {
      block = islandSurface(island.style, y, height);
    } else if (y === height) {
      const isBeach = height <= SEA_LEVEL && !['ember', 'flat', 'umbra'].includes(terrain);
      block = isBeach ? SAND : surface[0];
    } else if (y > height - 3) {
      block = surface[1];
    } else if (hash2(x + y * 131, z, 5) < 0.02) {
      block = GOLD;
    } else if (hash2(x, z + y * 97, 6) < 0.02) {
      block = CRYSTAL;
    } else {
      block = STONE;
    }
    put(x, y, z, block);
  }
  for (let y = height + 1; y <= SEA_LEVEL; y++) {
    // Frozen seas are water with a single layer of ice on top.
    put(x, y, z, liquid === ICE && y < SEA_LEVEL ? WATER : liquid);
  }
}

const SPIKES = { candy: RAINBOW, umbra: GLOOMGLOW };

function scatterTreesAndSpikes(terrain, surface) {
  for (let x = 4; x < WORLD_X - 4; x++) {
    for (let z = 4; z < WORLD_Z - 4; z++) {
      const chance = hash2(x, z, 9);
      const y = topY(x, z);
      if (getBlock(x, y, z) !== surface[0] || (W.sites.length && siteAt(x, z))) {
        continue;
      }
      if (chance < (terrain === 'flat' ? 0.002 : 0.012) && !TREELESS.includes(terrain)) {
        buildTree(x, y + 1, z, put);
      } else if (chance > 0.997) {
        for (let i = 1; i < 3 + ((chance * 1000) % 3); i++) {
          put(x, y + i, z, SPIKES[terrain] || CRYSTAL);
        }
      }
    }
  }
}

/** A starter hut with a door and a treasure chest near the middle, unless that spot is under the sea. */
function placeHut(terrain) {
  const [x, z] = HUT[W.sites.length ? 1 : 0];
  const y = topY(x + 2, z + 2);
  if (y > SEA_LEVEL || terrain === 'dream' || terrain === 'flat') {
    buildHut(x, Math.max(y, 1), z, put, PLANK);
  }
}

export function generate() {
  W.vox.fill(0);
  const terrain = W.terrain;
  const surface = SURFACE[terrain];
  const liquid = terrain === 'ember' ? LAVA : terrain === 'frost' ? ICE : WATER;
  for (let x = 0; x < WORLD_X; x++) {
    for (let z = 0; z < WORLD_Z; z++) {
      if (terrain === 'dream') {
        generateDreamColumn(x, z);
      } else {
        generateColumn(x, z, terrain, surface, liquid);
      }
    }
  }
  scatterTreesAndSpikes(terrain, surface);
  if (!DIMENSIONS[W.dimension]?.terrain) {
    placeHut(terrain);
  }
  for (const site of W.sites) {
    if (site.type !== 'castle' || W.castles) {
      BUILDERS[site.type]?.(put, site);
    }
  }
}
