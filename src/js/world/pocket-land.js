/*
 * The land of the private dimensions.
 *
 * What: a land as big as that of a normal world, made of what its domain is made of: dark rock with Gloomroot and glowing
 *   roots, snow with spires of ice, or meadows with giant flowers. In the middle floats the island that was there first,
 *   220 blocks from side to side, where the portal back stands. Around it is a valley with four bridges, and then hills
 *   with caves (world/pocket-caves.js) that go down almost to the lowest rock.
 * How: generatePocketPiece() fills 16 x 16 columns when somebody comes near, like generatePiece() in world/terrain.js.
 *   Things that stand on the ground are drawn from up to MARGIN columns outside the piece too, so that they are whole.
 *   pocketDeepBlock() gives any cell below 0 by itself. Every dimension has a seed of its own, so its land is the same
 *   wherever its world is at the moment.
 * Exports: POCKET_GROUND, pocketMiddle, pocketDoor, pocketSurface, pocketLairs, pocketCaves, pocketSections, startPocketLand,
 *   generatePocketPiece, pocketDeepBlock.
 * Careful: only what players change is saved, so changing this changes the land under what they built. In the box around the
 *   island (BOX_HALF) nothing may change: people built there before there was land around it. Nothing may be
 *   higher than 47, which is the top of the land in the oldest worlds.
 */
import { CHUNK_SIZE, POCKET_SIDE, WORLD_Y } from '../core/constants.js';
import { BOX_HALF, pocketCorner } from '../core/pocket-map.js';
import { clamp } from '../core/utils.js';
import { W, pocketAt } from '../core/state.js';
import {
  CRYSTAL,
  DEEPICE,
  GOLD,
  GLOOMGLOW,
  GLOOMROOT,
  GLOWBUD,
  ICE,
  LEAF,
  LIVEHEDGE,
  LOG,
  PETALS,
  SNOW,
  SNOWLAMP,
  SOIL,
  STONE,
  SUNPETALS,
  TURF,
  VINEWOOD,
} from '../data/blocks.js';
import { fractalNoise, hash2 } from './noise.js';
import { lib } from './landmarks/shapes.js';
import { caveBlock, caveSections, cavesAround, isMouth, startCaves } from './pocket-caves.js';
import { ringCells } from './portal-ring.js';

/** Height of the ground block in the middle. */
export const POCKET_GROUND = 18;
const RADIUS = 110;
/** Flat up to FLAT columns from the middle, and hills from HILLS on. */
const FLAT = 12;
const HILLS = 34;
const MARGIN = 4;

/** The highest that new land gets: what grows on it needs the rest. */
const HIGHEST = 34;
/** The land rises from the bottom of the valley to its own height over this many columns, and falls to the outer edge. */
const VALLEY = 48;
const SHORE = 16;
const BRIDGE_HALF = 2;
/** Where a bridge ends on a ridge, counted from the box. */
const BRIDGE_END = 30;

/** [x, y, z] of the cell in which somebody stands in the middle of this private dimension. */
export function pocketMiddle({ number }) {
  const [x, z] = pocketCorner(number);
  return [x + POCKET_SIDE / 2, POCKET_GROUND + 1, z + POCKET_SIDE / 2];
}

/** Columns from the box around the island: 1 is the first one outside it. */
const outOfBox = (dx, dz) => Math.max(-BOX_HALF - dx, dx - BOX_HALF + 1, -BOX_HALF - dz, dz - BOX_HALF + 1);

/** Height of the new land, outside the box. */
function heightOf(dx, dz) {
  const out = outOfBox(dx, dz);
  const toEdge = POCKET_SIDE / 2 - 1 - Math.max(Math.abs(dx + 0.5), Math.abs(dz + 0.5));
  const hills = fractalNoise(dx / 34, dz / 34, 21);
  const wide = fractalNoise(dx / 150, dz / 150, 22);
  const mountains = Math.max(0, wide - 0.5) * 60;
  const own = 6 + hills * (14 + mountains) + wide * 6;
  const rise = clamp(out / VALLEY, 0, 1);
  const height = 1 + (own - 1) * rise * rise * (3 - 2 * rise) * clamp(toEdge / SHORE, 0.2, 1);
  // The ridge that a bridge ends on.
  const ridge = 18 - Math.max(0, out - BRIDGE_END - 6) * 0.4 - Math.max(0, acrossBridge(dx, dz) - 3) * 1.1;
  return clamp(Math.round(out >= BRIDGE_END ? Math.max(height, ridge) : height), 1, HIGHEST);
}

/** How far a column is from the line of the nearest of the four bridges. */
const acrossBridge = (dx, dz) => Math.min(Math.abs(dx), Math.abs(dz));

/** Heights of the island's edge where the four bridges begin: [distance, height] towards +x, -x, +z and -z. */
let rims = { seed: null, list: [] };
function rimTowards(side) {
  if (rims.seed !== W.seed) {
    const ways = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const list = ways.map(([a, b]) => {
      let away = RADIUS;
      while (!islandAt(a * away, b * away)) {
        away--;
      }
      return [away, islandAt(a * away, b * away).top];
    });
    rims = { seed: W.seed, list };
  }
  return rims.list[side];
}

/** Height of the bridge over this column, or null. */
function bridgeAt(dx, dz) {
  if (acrossBridge(dx, dz) > BRIDGE_HALF || outOfBox(dx, dz) >= BRIDGE_END) {
    return null;
  }
  const alongX = Math.abs(dx) > Math.abs(dz);
  const away = Math.abs(alongX ? dx : dz);
  const [from, height] = rimTowards(alongX ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3);
  if (away < from - 10) {
    return null;
  }
  return Math.round(height + (18 - height) * clamp((away - from) / 16, 0, 1));
}

/** { top, bottom } of a column of the island, or null where there is only air. dx and dz count from the middle. */
function islandAt(dx, dz) {
  const distance = Math.hypot(dx, dz);
  const inland = RADIUS - 12 + fractalNoise(dx / 15, dz / 15, 3) * 22 - distance;
  if (inland < 0 || distance > RADIUS) {
    return null;
  }
  const hills = clamp((distance - FLAT) / (HILLS - FLAT), 0, 1) * clamp(inland / 12, 0.3, 1);
  const top = POCKET_GROUND + Math.round((fractalNoise(dx / 24, dz / 24, 1) * 24 - 8) * hills);
  const depth = 3 + inland * 0.45 + fractalNoise(dx / 9, dz / 9, 2) * 6;
  return { top: Math.max(4, top), bottom: Math.max(0, Math.floor(top - depth)) };
}

/** Each land: ground(dx, dz, deep) is the block `deep` cells below the surface, and things(...) what may stand on it. */
const LANDS = {
  gloom: {
    rock: lib('Raw duskstone'),
    cave: {
      floor: lib('Raw duskstone'),
      patch: GLOOMROOT,
      light: GLOOMGLOW,
      pillar: GLOOMROOT,
    },
    ground(dx, dz, deep) {
      if (deep === 0 && fractalNoise(dx / 11, dz / 11, 5) > 0.5) {
        return hash2(dx, dz, 6) < 0.06 ? GLOOMGLOW : GLOOMROOT;
      }
      return deep > 0 && deep < 3 ? GLOOMROOT : lib('Raw duskstone');
    },
    chance: 0.006,
    /** A root that claws out of the ground and bends over, with a glowing tip. */
    grow(set, dice) {
      const tall = 5 + Math.floor(dice * 7);
      const angle = dice * 40;
      for (let y = 0; y <= tall; y++) {
        const bend = 3 * (y / tall) ** 2;
        const [x, z] = [Math.round(Math.sin(angle) * bend), Math.round(Math.cos(angle) * bend)];
        set(x, y, z, y === tall ? GLOOMGLOW : GLOOMROOT);
        if (y < tall / 2) {
          set(x + 1, y, z, GLOOMROOT);
          set(x, y, z + 1, y % 4 === 2 ? GLOOMGLOW : GLOOMROOT);
        }
      }
    },
  },
  frost: {
    rock: STONE,
    cave: { floor: SNOW, patch: ICE, light: SNOWLAMP, pillar: DEEPICE },
    ground(dx, dz, deep) {
      if (deep === 0 && fractalNoise(dx / 13, dz / 13, 5) > 0.66) {
        return ICE;
      }
      return deep < 3 ? SNOW : hash2(dx, dz + deep * 97, 6) < 0.02 ? CRYSTAL : deep % 9 === 5 ? ICE : STONE;
    },
    chance: 0.005,
    /** A spire of ice with a light in its tip. */
    grow(set, dice) {
      const tall = 4 + Math.floor(dice * 9);
      for (let y = 0; y <= tall; y++) {
        set(0, y, 0, y === tall ? SNOWLAMP : ICE);
        for (const [x, z] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          if (y < tall * (0.35 + 0.15 * (x + 2 * z))) {
            set(x, y, z, ICE);
          }
        }
      }
    },
  },
  garden: {
    rock: STONE,
    cave: { floor: TURF, patch: PETALS, light: GLOWBUD, pillar: VINEWOOD },
    ground: (dx, dz, deep) => (deep === 0 ? TURF : deep < 4 ? SOIL : STONE),
    chance: 0.009,
    /** A giant flower, or a round tree. */
    grow(set, dice) {
      const tall = 4 + Math.floor(dice * 6);
      const isTree = dice > 0.6;
      for (let y = 0; y <= tall; y++) {
        set(0, y, 0, isTree ? LOG : VINEWOOD);
      }
      const petals = dice < 0.3 ? PETALS : SUNPETALS;
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          const distance = Math.hypot(x, z);
          if (isTree) {
            for (let y = -1; y <= 2; y++) {
              if (Math.hypot(distance, y) < 2.5 && (x || z || y > 0)) {
                set(x, tall + y, z, (x + y * 3 + z * 5) % 7 ? LEAF : LIVEHEDGE);
              }
            }
          } else if (distance < 2.5) {
            set(x, tall + 1 + Math.floor(distance / 2), z, distance < 1 ? GLOWBUD : petals);
          }
        }
      }
    },
  },
};

/** Rock with specks of gold and crystal, as in every other world. */
function rockAt(land, dx, y, dz) {
  if (hash2(dx + y * 131, dz, 25) < 0.02) {
    return GOLD;
  }
  return hash2(dx, dz + y * 97, 26) < 0.02 ? CRYSTAL : land.rock;
}

function fillIsland(land, dx, dz, put) {
  const column = islandAt(dx, dz);
  for (let y = column?.bottom; column && y <= column.top; y++) {
    put(y, land.ground(dx, dz, column.top - y));
  }
  if (!column || column.bottom > 0) {
    // The bottom of the valley.
    put(0, land.ground(dx, dz, 0));
  }
  return column;
}

function fillNewLand(land, dx, dz, put) {
  const top = heightOf(dx, dz);
  for (let y = 0; y <= top; y++) {
    const block = top - y < 5 ? land.ground(dx, dz, top - y) : rockAt(land, dx, y, dz);
    const cave = caveBlock(dx, y, dz, land.cave);
    // Where a cave comes out, its floor is ground.
    put(y, cave && y === top ? block : (cave ?? block));
  }
}

function fill(pocket, x0, z0, put) {
  const land = LANDS[pocket.kind];
  const [mx, , mz] = pocketMiddle(pocket);
  for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
    for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
      const [dx, dz] = [x - mx, z - mz];
      const putHere = (y, block) => put(x, y, z, block);
      const isNew = outOfBox(dx, dz) > 0;
      const island = isNew ? fillNewLand(land, dx, dz, putHere) : fillIsland(land, dx, dz, putHere);
      const bridge = island ? null : bridgeAt(dx, dz);
      for (let deep = 0; deep < 3 && bridge !== null; deep++) {
        putHere(bridge - deep, land.ground(dx, dz, deep));
      }
    }
  }
  for (let x = x0 - MARGIN; x < x0 + CHUNK_SIZE + MARGIN; x++) {
    for (let z = z0 - MARGIN; z < z0 + CHUNK_SIZE + MARGIN; z++) {
      const [dx, dz] = [x - mx, z - mz];
      const top = hash2(dx, dz, 9) < land.chance || isMouth(dx, dz) ? growsOn(dx, dz, land) : null;
      if (top !== null) {
        land.grow((a, b, c, block) => put(x + a, top + 1 + b, z + c, block), hash2(dx, dz, 10));
      }
    }
  }
  for (const [x, y, z, block] of ringCells(pocket.kind, pocketDoor(pocket))) {
    put(x, y, z, block);
  }
}

/** Height of the ground that something can grow on in this column, or null. */
function growsOn(dx, dz, land) {
  const out = outOfBox(dx, dz);
  if (out <= 0) {
    return Math.hypot(dx, dz) > FLAT + 6 ? (islandAt(dx, dz)?.top ?? null) : null;
  }
  const top = heightOf(dx, dz);
  // Not in the box, not on the bridges, and not over the way into a cave.
  const isFree =
    out > MARGIN &&
    (out > BRIDGE_END + 20 || acrossBridge(dx, dz) > BRIDGE_HALF + MARGIN) &&
    caveBlock(dx, top, dz, land.cave) === null;
  return isFree ? top : null;
}

/** The portal back: a few steps behind whoever arrives. See world/portal-ring.js. */
export function pocketDoor(pocket) {
  const [x, y, z] = pocketMiddle(pocket);
  return { x, y, z: z - 6, axis: 'z' };
}

/** Fill `data` with the 16 x 16 columns from (x0, z0). See world/far-land.js. */
export function generatePocketPiece(x0, z0, data) {
  const pocket = pocketAt({ x: x0, z: z0 });
  if (!pocket) {
    return;
  }
  withSeed(pocket, () =>
    fill(pocket, x0, z0, (x, y, z, block) => {
      const [a, b] = [x - x0, z - z0];
      if (a >= 0 && b >= 0 && a < CHUNK_SIZE && b < CHUNK_SIZE && y >= 0 && y < WORLD_Y) {
        data[a + b * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE] = block;
      }
    }),
  );
}

/** The noise reads the seed of the world, and here it has to be that of the dimension. */
function withSeed(pocket, make) {
  const { seed } = W;
  W.seed = pocket.seed;
  try {
    return make();
  } finally {
    W.seed = seed;
  }
}

/** Forget the caves of the world before. */
export const startPocketLand = () => startCaves(heightOf);

/** Any cell below 0 that nobody changed. */
export function pocketDeepBlock(x, y, z) {
  const pocket = pocketAt({ x, z });
  if (!pocket) {
    return 0;
  }
  const [mx, , mz] = pocketMiddle(pocket);
  const land = LANDS[pocket.kind];
  const { seed } = W;
  W.seed = pocket.seed;
  const block = caveBlock(x - mx, y, z - mz, land.cave) ?? rockAt(land, x - mx, y, z - mz);
  W.seed = seed;
  return block;
}

/** The numbers of the cubes of 16 below 0 with a cave in them, for the 16 x 16 columns with this one. */
export function pocketSections(x, z) {
  const pocket = pocketAt({ x, z });
  if (!pocket) {
    return [];
  }
  const [mx, , mz] = pocketMiddle(pocket);
  return withSeed(pocket, () => caveSections(x - mx, z - mz));
}

/** Height of the top block of the ground as it was made, without what grows on it, or null where there is no land. */
export function pocketSurface(pocket, x, z) {
  const [mx, , mz] = pocketMiddle(pocket);
  const [dx, dz] = [Math.floor(x) - mx, Math.floor(z) - mz];
  return withSeed(pocket, () => {
    if (outOfBox(dx, dz) > 0) {
      return pocketAt({ x, z }) === pocket ? heightOf(dx, dz) : null;
    }
    return islandAt(dx, dz)?.top ?? bridgeAt(dx, dz) ?? 0;
  });
}

/**
 * The caves of a private dimension, nearest first: { mouth, halls, lair }, each { x, y, z, r }. x, y, z is a cell to stand in, and r
 * how much room there is around it. With a place only those of the nine squares around it, which is much quicker.
 */
export function pocketCaves(pocket, x, z) {
  const [mx, , mz] = pocketMiddle(pocket);
  const from = x === undefined ? [] : [Math.floor(x) - mx, Math.floor(z) - mz];
  const placeOf = ({ x: dx, y, z: dz, r }) => ({
    x: Math.round(dx) + mx,
    y,
    z: Math.round(dz) + mz,
    r: Math.floor(r),
  });
  const [nearX, nearZ] = x === undefined ? [mx, mz] : [x, z];
  return withSeed(pocket, () => cavesAround(...from))
    .map(({ mouth, halls, lair }) => ({
      mouth: placeOf({ x: mouth[0], y: mouth[1], z: mouth[2], r: 3 }),
      halls: halls.map(placeOf),
      lair: placeOf(lair),
    }))
    .sort(
      (a, b) =>
        Math.hypot(a.mouth.x - nearX, a.mouth.z - nearZ) - Math.hypot(b.mouth.x - nearX, b.mouth.z - nearZ),
    );
}

/** The big halls at the bottom of the caves: { x, y, z, r }. See pocketCaves(). */
export const pocketLairs = (pocket, x, z) => pocketCaves(pocket, x, z).map(({ lair }) => lair);
