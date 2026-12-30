/*
 * The land of the private dimensions.
 *
 * What: an island that floats in nothing, 220 blocks from side to side, made of what its domain is made of: dark rock
 *   with Gloomroot and glowing roots, snow with spires of ice, or a meadow with giant flowers. Flat in the middle, where
 *   the portal back stands.
 * How: generatePocketPiece() fills 16 x 16 columns when somebody comes near, like generatePiece() in world/terrain.js.
 *   Things that stand on the ground are drawn from up to MARGIN columns outside the piece too, so that they are whole.
 *   Every dimension has a seed of its own, so its land is the same wherever its world is at the moment.
 * Exports: POCKET_GROUND, pocketMiddle, pocketDoor, generatePocketPiece.
 * Careful: only what players change is saved, so changing this changes the land under what they built. Nothing may be
 *   higher than 47, which is the top of the land in the oldest worlds.
 */
import { CHUNK_SIZE, POCKET_SIDE, POCKET_STEP, POCKET_X, POCKET_Z, WORLD_Y } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W, pocketAt } from '../core/state.js';
import {
  CRYSTAL,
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
import { ringCells } from './portal-ring.js';

/** Height of the ground block in the middle. */
export const POCKET_GROUND = 18;
const RADIUS = 110;
/** Flat up to FLAT columns from the middle, and hills from HILLS on. */
const FLAT = 12;
const HILLS = 34;
const MARGIN = 4;

const middleX = (number) => POCKET_X + number * POCKET_STEP + POCKET_SIDE / 2;
const MIDDLE_Z = POCKET_Z + POCKET_SIDE / 2;

/** [x, y, z] of the cell in which somebody stands in the middle of this private dimension. */
export const pocketMiddle = ({ number }) => [middleX(number), POCKET_GROUND + 1, MIDDLE_Z];

/** { top, bottom } of a column, or null where there is only air. dx and dz count from the middle. */
function columnAt(dx, dz) {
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
    ground(dx, dz, deep) {
      const mossy = fractalNoise(dx / 11, dz / 11, 5) > 0.5;
      if (deep === 0 && mossy) {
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

function fill(pocket, x0, z0, put) {
  const land = LANDS[pocket.kind];
  const [mx, , mz] = pocketMiddle(pocket);
  for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
    for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
      const column = columnAt(x - mx, z - mz);
      for (let y = column?.bottom; column && y <= column.top; y++) {
        put(x, y, z, land.ground(x - mx, z - mz, column.top - y));
      }
    }
  }
  for (let x = x0 - MARGIN; x < x0 + CHUNK_SIZE + MARGIN; x++) {
    for (let z = z0 - MARGIN; z < z0 + CHUNK_SIZE + MARGIN; z++) {
      const [dx, dz] = [x - mx, z - mz];
      const isFar = Math.hypot(dx, dz) > FLAT + 6;
      const column = isFar && hash2(dx, dz, 9) < land.chance ? columnAt(dx, dz) : null;
      if (column) {
        land.grow((a, b, c, block) => put(x + a, column.top + 1 + b, z + c, block), hash2(dx, dz, 10));
      }
    }
  }
  for (const [x, y, z, block] of ringCells(pocket.kind, pocketDoor(pocket))) {
    put(x, y, z, block);
  }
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
  const { seed } = W;
  // The noise reads the seed of the world.
  W.seed = pocket.seed;
  try {
    fill(pocket, x0, z0, (x, y, z, block) => {
      const [a, b] = [x - x0, z - z0];
      if (a >= 0 && b >= 0 && a < CHUNK_SIZE && b < CHUNK_SIZE && y >= 0 && y < WORLD_Y) {
        data[a + b * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE] = block;
      }
    });
  } finally {
    W.seed = seed;
  }
}
