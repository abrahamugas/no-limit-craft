/*
 * Terrain generation.
 *
 * What: fills the voxel array for the current seed and terrain type.
 * How: generate() clears the world, then for each column either stacks dream islands or builds one
 *   height-mapped column (surface, two blocks of subsoil, slate with gold and crystal specks, then sea).
 *   A second pass adds trees and crystal spikes, then the starter hut, then the landmarks of big worlds
 *   and dimensions (world/sites.js says where, world/landmarks/ says what).
 *   generatePiece() does the same for 16 x 16 columns of the land around the middle, when somebody comes near.
 *   It draws trees from just outside the piece too, so that crowns are whole, and landmarks from a "stamp".
 *   Private dimensions have their own land (world/pocket-land.js).
 *   deepBlock() gives any cell below the land by itself (world/tall-land.js).
 * Exports: generate, generatePiece, deepBlock.
 * Careful: generation must give the same result for the same seed and terrain every time, because a
 *   saved world stores only its edits on top of it. Do not use Math.random here; use world/noise.js.
 */
import {
  WORLD_X,
  WORLD_Y,
  WORLD_Z,
  LAND_FROM,
  LAND_TO,
  CHUNK_SIZE,
  SEA_LEVEL,
  POCKET_X,
} from '../core/constants.js';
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
  LEAF,
  LOG,
} from '../data/blocks.js';
import { voxelIndex, inMiddle, getBlock } from './voxels.js';
import { hash2, fractalNoise } from './noise.js';
import { generatePocketPiece } from './pocket-land.js';
import { buildHut, buildTree } from './structures.js';
import { farSiteNear, schoolSite, shapeGround, siteEdge } from './sites.js';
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

/** Like topY() in voxels.js, but only in the land, which is all there is while a world is made. */
function topY(x, z) {
  x = clamp(Math.floor(x), LAND_FROM, LAND_TO - 1);
  z = clamp(Math.floor(z), LAND_FROM, LAND_TO - 1);
  for (let y = WORLD_Y - 1; y >= 0; y--) {
    const block = getBlock(x, y, z);
    if (block && block !== LEAF && block !== LOG) {
      return y;
    }
  }
  return -1;
}

/*
 * The steps below work on a `land`: { put(x, y, z, block), get(x, y, z), topOf(x, z), sites(x, z) }.
 * sites() gives the places that can have to do with a column.
 */
const MIDDLE = {
  put(x, y, z, block) {
    if (inMiddle(x, z) && y >= 0 && y < WORLD_Y) {
      W.vox[voxelIndex(x, y, z)] = block;
    }
  },
  get: getBlock,
  topOf: topY,
  sites: () => W.sites,
};

/** Dream world: two layers of floating islands, with a guaranteed island under the spawn area. */
function generateDreamColumn(x, z, { put, sites: sitesAt }) {
  // Landmarks float on a solid island of their own. The big school reaches into the edges of its neighbours.
  const near = sitesAt(x, z);
  const school = near === W.sites ? schoolSite() : null;
  const sites = school && siteEdge(school, x, z) < 3 ? [school] : near;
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

const LIQUIDS = { ember: LAVA, frost: ICE };
const AMPLITUDE = { frost: 34, dunes: 14, tide: 13, peaks: 44, umbra: 20 };

/** Columns to the nearest shore: the edge of the middle, or of the world. Below 0 on the other side of it. */
function toShore(x, z) {
  if (inMiddle(x, z)) {
    return Math.min(x, z, WORLD_X - 1 - x, WORLD_Z - 1 - z);
  }
  const toMiddle = Math.max(-1 - x, -1 - z, x - WORLD_X, z - WORLD_Z);
  return Math.min(toMiddle, x - LAND_FROM, z - LAND_FROM, LAND_TO - 1 - x, LAND_TO - 1 - z);
}

function columnHeight(x, z, terrain) {
  const distanceToEdge = toShore(x, z);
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

/** Rock with specks of gold and crystal. */
function rockAt(x, y, z) {
  if (hash2(x + y * 131, z, 5) < 0.02) {
    return GOLD;
  }
  return hash2(x, z + y * 97, 6) < 0.02 ? CRYSTAL : STONE;
}

/** What is below the land, from -1 down, in every world that isn't made of floating islands. */
export const deepBlock = rockAt;

function generateSolidColumn(x, z, { put, sites }) {
  const terrain = W.terrain;
  const surface = SURFACE[terrain];
  const liquid = LIQUIDS[terrain] || WATER;
  const { height, island } = shapeGround(x, z, columnHeight(x, z, terrain), sites(x, z));
  for (let y = 0; y <= height; y++) {
    let block;
    if (island && y > height - 12) {
      block = islandSurface(island.style, y, height);
    } else if (y === height) {
      const isBeach = height <= SEA_LEVEL && !['ember', 'flat', 'umbra'].includes(terrain);
      block = isBeach ? SAND : surface[0];
    } else if (y > height - 3) {
      block = surface[1];
    } else {
      block = rockAt(x, y, z);
    }
    put(x, y, z, block);
  }
  for (let y = height + 1; y <= SEA_LEVEL; y++) {
    // Frozen seas are water with a single layer of ice on top.
    put(x, y, z, liquid === ICE && y < SEA_LEVEL ? WATER : liquid);
  }
}

const generateColumn = (x, z, land) =>
  (W.terrain === 'dream' ? generateDreamColumn : generateSolidColumn)(x, z, land);

const SPIKES = { candy: RAINBOW, umbra: GLOOMGLOW };

/** Trees grow only here, if the ground is right. */
const mayHoldTree = (x, z) =>
  hash2(x, z, 9) < (W.terrain === 'flat' ? 0.002 : 0.012) && !TREELESS.includes(W.terrain);

function scatterTreesAndSpikes(x0, z0, x1, z1, land) {
  const { put, get } = land;
  const terrain = W.terrain;
  const surface = SURFACE[terrain];
  for (let x = x0; x < x1; x++) {
    for (let z = z0; z < z1; z++) {
      if (toShore(x, z) < 4) {
        continue;
      }
      const chance = hash2(x, z, 9);
      const y = land.topOf(x, z);
      if (get(x, y, z) !== surface[0] || land.sites(x, z).some((site) => siteEdge(site, x, z) < 2)) {
        continue;
      }
      if (mayHoldTree(x, z)) {
        buildTree(x, y + 1, z, put, get);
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
    buildHut(x, Math.max(y, 1), z, MIDDLE.put, PLANK);
  }
}

/** Fill the middle of the world. */
export function generate() {
  W.vox.fill(0);
  for (let x = 0; x < WORLD_X; x++) {
    for (let z = 0; z < WORLD_Z; z++) {
      generateColumn(x, z, MIDDLE);
    }
  }
  scatterTreesAndSpikes(0, 0, WORLD_X, WORLD_Z, MIDDLE);
  if (!DIMENSIONS[W.dimension]?.terrain) {
    placeHut(W.terrain);
  }
  for (const site of W.sites) {
    if (site.type !== 'castle' || W.castles) {
      BUILDERS[site.type]?.(MIDDLE.put, site, topY);
    }
  }
  stamps = new Map();
}

// ---- the land around the middle, in pieces ----

const farSites = (x, z) => {
  const site = farSiteNear(x, z);
  return site ? [site] : [];
};

/** A box of blocks in memory to draw on. What is put outside it gets lost. */
function drawingBoard(x0, z0, side, empty = 0) {
  const data = new Uint16Array(side * side * WORLD_Y).fill(empty);
  const has = (x, y, z) => x >= x0 && z >= z0 && x < x0 + side && z < z0 + side && y >= 0 && y < WORLD_Y;
  const placeOf = (x, y, z) => x - x0 + (z - z0) * side + y * side * side;
  return {
    get: (x, y, z) => (has(x, y, z) ? data[placeOf(x, y, z)] : empty),
    put(x, y, z, block) {
      if (has(x, y, z)) {
        data[placeOf(x, y, z)] = block;
      }
    },
  };
}

/**
 * The same drawing in less memory, to read from only: without the empty layers above and below it, and with one byte
 * for a block instead of two, as no landmark has more than 255 kinds.
 */
function shrinkBoard(board, x0, z0, side) {
  const kinds = [UNTOUCHED];
  const numbers = new Map([[UNTOUCHED, 0]]);
  const layers = [];
  for (let y = 0; y < WORLD_Y; y++) {
    const layer = new Uint8Array(side * side);
    let isEmpty = true;
    for (let place = 0; place < layer.length; place++) {
      const block = board.get(x0 + (place % side), y, z0 + Math.floor(place / side));
      if (block === UNTOUCHED) {
        continue;
      }
      if (!numbers.has(block)) {
        if (kinds.length > 255) {
          return board;
        }
        numbers.set(block, kinds.length);
        kinds.push(block);
      }
      layer[place] = numbers.get(block);
      isEmpty = false;
    }
    layers.push(isEmpty ? null : layer);
  }
  return {
    get(x, y, z) {
      const isOn = x >= x0 && z >= z0 && x < x0 + side && z < z0 + side;
      const layer = isOn && layers[y];
      return layer ? kinds[layer[x - x0 + (z - z0) * side]] : UNTOUCHED;
    },
  };
}

/** Trees reach two columns into the next piece, so a piece is made with this much land around it. */
const MARGIN = 3;

/** Nothing was drawn here. */
const UNTOUCHED = 65535;
const MOST_STAMPS = 6;
/** Landmarks reach a little over their radius. */
const STAMP_MARGIN = 10;
/** Site -> a drawing board with only the landmark on it. A landmark covers many pieces, so it is kept for a while. */
let stamps = new Map();

function stampOf(site) {
  let stamp = stamps.get(site);
  if (!stamp) {
    const reach = site.r + STAMP_MARGIN;
    const board = [site.x - reach, site.z - reach, reach * 2 + 1];
    stamp = drawingBoard(...board, UNTOUCHED);
    const topOf = (x, z) => {
      let ground = -1;
      generateColumn(x, z, {
        sites: farSites,
        put: (cellX, y) => (ground = Math.max(ground, y)),
      });
      for (let y = WORLD_Y - 1; y >= 0; y--) {
        const drawn = stamp.get(x, y, z);
        if (drawn === UNTOUCHED ? y <= ground : drawn) {
          return y;
        }
      }
      return -1;
    };
    BUILDERS[site.type](stamp.put, site, topOf);
    stamp = shrinkBoard(stamp, ...board);
    if (stamps.size >= MOST_STAMPS) {
      stamps.delete(stamps.keys().next().value);
    }
    stamps.set(site, stamp);
  }
  return stamp;
}
/** Fill `data` with the 16 x 16 columns from (x0, z0). See world/far-land.js. */
export function generatePiece(x0, z0, data) {
  if (x0 >= POCKET_X) {
    generatePocketPiece(x0, z0, data);
    return;
  }
  const board = drawingBoard(x0 - MARGIN, z0 - MARGIN, CHUNK_SIZE + 2 * MARGIN);
  const land = {
    ...board,
    sites: farSites,
    topOf(x, z) {
      for (let y = WORLD_Y - 1; y >= 0; y--) {
        const block = board.get(x, y, z);
        if (block && block !== LEAF && block !== LOG) {
          return y;
        }
      }
      return -1;
    },
  };
  const [from, to] = [-MARGIN, CHUNK_SIZE + MARGIN];
  for (let x = x0 + from; x < x0 + to; x++) {
    for (let z = z0 + from; z < z0 + to; z++) {
      const isInside = x >= x0 && z >= z0 && x < x0 + CHUNK_SIZE && z < z0 + CHUNK_SIZE;
      // Around the piece only the columns matter that a tree may stand on.
      if ((isInside || mayHoldTree(x, z)) && toShore(x, z) >= 0 && !inMiddle(x, z)) {
        generateColumn(x, z, land);
      }
    }
  }
  scatterTreesAndSpikes(x0 + from, z0 + from, x0 + to, z0 + to, land);
  const site = farSiteNear(x0, z0);
  const middle = CHUNK_SIZE / 2;
  const isClose =
    site &&
    (site.type !== 'castle' || W.castles) &&
    Math.max(Math.abs(x0 + middle - site.x), Math.abs(z0 + middle - site.z)) < site.r + STAMP_MARGIN + middle;
  const stamp = isClose ? stampOf(site) : null;
  let place = 0;
  for (let y = 0; y < WORLD_Y; y++) {
    for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
      for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
        const drawn = stamp ? stamp.get(x, y, z) : UNTOUCHED;
        data[place] = drawn === UNTOUCHED ? board.get(x, y, z) : drawn;
        place++;
      }
    }
  }
}
