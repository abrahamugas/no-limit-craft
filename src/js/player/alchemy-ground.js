/*
 * Paying with the ground: what the alchemy power makes things of.
 *
 * What: Z turns the ground around a circle into whatever was typed. This finds the blocks for it, decides which of
 *   them goes where in the design, and knows which words mean a real weapon or suit.
 * How: takeGround() looks at the columns around the place, not under it, and takes blocks from the top of each one.
 *   The hole is a bowl: deep near the circle and shallow at its rim, only as wide as needed. payWith() then gives
 *   every solid block of a design one of those blocks, so nothing comes from nothing: the kind there is most of makes
 *   the walls, and the kinds there are fewest of make lamps and trimmings. Cells of 0 are carved out.
 *   A block may be taken when it is a natural kind (NATURAL) that nobody ever changed. W.edits has every cell that a
 *   player or a power changed. Ground that alchemy took and gave back again counts as untouched (`takenBefore`).
 * Exports: takeGround, noteTaken, payWith, realItem, forgetGround, groundName, ITEM_PRICE.
 * Careful: never take what somebody built, moss, or anything in or under the school, castles and camps. Columns whose
 *   top is not natural ground, such as trees and houses, are left standing, and the lowest layer of the world too.
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { W } from '../core/state.js';
import {
  BLOCKS,
  BERRYSNOW,
  CANDY,
  CLOUD,
  CRYSTAL,
  GOLD,
  ICE,
  NIGHT,
  SAND,
  SNOW,
  SNOWLAMP,
  SOIL,
  STONE,
  TURF,
  WHITE,
} from '../data/blocks.js';
import { RECIPES } from '../data/recipes.js';
import { WEAPONS } from '../data/weapons.js';
import { lib } from '../world/landmarks/shapes.js';
import { farSiteNear, siteEdge } from '../world/sites.js';
import { inWorld, getBlock, voxelIndex } from '../world/voxels.js';

/** Blocks that a real weapon or suit costs. */
export const ITEM_PRICE = 8;
const DEEPEST = 9;
const WIDEST = 44;
/** Ground this much higher or lower than the circle is left alone. */
const LEVEL = 9;

let natural = null;
const isNatural = (block) => {
  natural ??= new Set([
    TURF,
    SOIL,
    STONE,
    SAND,
    SNOW,
    ICE,
    NIGHT,
    CANDY,
    WHITE,
    CLOUD,
    GOLD,
    CRYSTAL,
    lib('Raw granite'),
    lib('Raw duskstone'),
  ]);
  return natural.has(block);
};

/** What was taken so far: index -> the block. The same block there again means that it was put back. */
let takenBefore = new Map();
export const noteTaken = (taken) => taken.forEach(([index, block]) => takenBefore.set(index, block));
export function forgetGround() {
  takenBefore = new Map();
}

const BUILT = ['spawn', 'school', 'castle', 'camp', 'shrine'];

/** Does this column belong to a building of the world itself? */
function isLandmark(x, z) {
  const far = farSiteNear(x, z);
  return [...W.sites, ...(far ? [far] : [])].some(
    (site) => BUILT.includes(site.type) && siteEdge(site, x, z) < 1,
  );
}

/** The blocks that may be taken from one column, from the top: [[index, block], ...] */
function columnFrom(x, z, level) {
  let y = Math.min(WORLD_TOP - 1, level + LEVEL);
  // Something stands higher than that: a hill, or a tall building.
  if (getBlock(x, y + 1, z)) {
    return [];
  }
  while (y > level - LEVEL && !getBlock(x, y, z)) {
    y--;
  }
  const blocks = [];
  for (; y > WORLD_BOTTOM && blocks.length < DEEPEST; y--) {
    const block = getBlock(x, y, z);
    const index = voxelIndex(x, y, z);
    const untouched = !W.edits.has(index) || takenBefore.get(index) === block;
    if (!isNatural(block) || !untouched || W.moss.has(index)) {
      break;
    }
    blocks.push([index, block]);
  }
  return blocks;
}

/**
 * `count` blocks out of the ground around a box of columns [x0, z0, x1, z1] whose floor is at `level`, the top ones
 * first: [[index, block], ...]. Null when there isn't enough.
 */
export function takeGround([x0, z0, x1, z1], level, count) {
  /** Columns by their distance from the box. */
  const rings = [];
  for (let out = 1; out <= WIDEST; out++) {
    const ring = [];
    for (let x = x0 - out - 1; x <= x1 + out + 1; x++) {
      for (let z = z0 - out - 1; z <= z1 + out + 1; z++) {
        const away = Math.max(x0 - 1 - x, x - x1 - 1, z0 - 1 - z, z - z1 - 1);
        if (away === out && inWorld(x, 1, z) && !isLandmark(x, z)) {
          const blocks = columnFrom(x, z, level);
          if (blocks.length) {
            ring.push(blocks);
          }
        }
      }
    }
    rings.push(ring);
    // How deep to dig in each ring for a bowl that ends here.
    const deepest = Math.min(DEEPEST, 1 + out);
    const depthOf = (i) => Math.max(1, Math.round(deepest * (1 - ((i + 0.5) / out) ** 2)));
    const cuts = rings.flatMap((columns, i) => columns.map((blocks) => blocks.slice(0, depthOf(i))));
    if (cuts.reduce((sum, { length }) => sum + length, 0) >= count) {
      const taken = [];
      for (let layer = 0; taken.length < count; layer++) {
        for (const cut of cuts) {
          if (cut[layer] && taken.length < count) {
            taken.push(cut[layer]);
          }
        }
      }
      return taken;
    }
  }
  return null;
}

/** Kinds of the design that are only trimmings. */
const TRIMS = [BERRYSNOW, SNOWLAMP];

/**
 * Swap the blocks of a design for blocks of the ground. cells: [[index, block], ...] with the design's own blocks.
 * Returns { cells, taken } or null when the ground has too little.
 */
export function payWith(cells, box, level) {
  const solid = cells.filter(([, block]) => block);
  const taken = takeGround(box, level, solid.length);
  if (!taken) {
    return null;
  }
  const bag = new Map();
  taken.forEach(([, block]) => bag.set(block, (bag.get(block) || 0) + 1));
  const kinds = [...bag.keys()].sort((a, b) => bag.get(b) - bag.get(a));
  const next = (list) => {
    const kind = list.find((block) => bag.get(block) > 0);
    bag.set(kind, bag.get(kind) - 1);
    return kind;
  };
  const rarest = [...kinds].reverse();
  const material = new Map();
  // The trimmings first, or the walls would use up what makes them stand out.
  for (const [index, block] of solid) {
    if (TRIMS.includes(block)) {
      material.set(index, next(rarest));
    }
  }
  for (const [index, block] of solid) {
    if (!TRIMS.includes(block)) {
      material.set(index, next(kinds));
    }
  }
  return { taken, cells: cells.map(([index]) => [index, material.get(index) || 0]) };
}

// ---- real weapons and suits ----

/** Weapons and suits that can be crafted, except those of spark ore, which somebody has to find. */
const craftable = () =>
  RECIPES.filter(({ key, rows }) => /^[wa]:/.test(key) && !rows.join('').includes('K')).map(({ key }) => key);

const SMALL_WORDS =
  /\b(a|an|the|me|my|some|new|real|good|make|build|create|give|i|want|please|of|suit|armou?r|set)\b/g;
/** Everyday words for them, besides their own names. */
const SHORT = { 'w:axe': 'axe', 'w:hammer': 'hammer', 'w:club': 'club' };

/** The item key that these words ask for, if they ask for nothing but that, or null. "giant sword" is a sculpture. */
export function realItem(words) {
  const text = words.toLowerCase().replace(/[^a-z ]/g, ' ');
  const left = text.replace(SMALL_WORDS, ' ').replace(/\s+/g, ' ').trim();
  const isSuit = /\b(suit|armou?r)\b/.test(text);
  if (isSuit && !left) {
    return 'a:max';
  }
  const nameOf = (key) => (isSuit ? key.slice(2) : WEAPONS[key.slice(2)].n.toLowerCase());
  return (
    craftable()
      .filter((key) => key.startsWith(isSuit ? 'a:' : 'w:'))
      .find((key) => left === nameOf(key) || left === SHORT[key]) || null
  );
}

/** What the ground there is made of, for the message. */
export const groundName = (taken) => {
  const count = new Map();
  taken.forEach(([, block]) => count.set(block, (count.get(block) || 0) + 1));
  const [[most]] = [...count].sort((a, b) => b[1] - a[1]);
  return BLOCKS[most].n.toLowerCase();
};
