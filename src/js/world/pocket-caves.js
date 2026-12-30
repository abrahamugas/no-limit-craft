/*
 * The caves of the private dimensions.
 *
 * What: a private dimension is divided into squares of SQUARE columns, and each has one cave, except those around
 *   the island in the middle. A cave has a mouth in the ground, a path that winds down, halls on the way with small side
 *   rooms that hold a chest, and a big hall at the bottom, the lair.
 * How: caveIn() works out the plan of one cave from the seed: tunnels (straight pieces with a level floor from side to
 *   side) and rooms (round, with a flat floor and a domed ceiling). All of it stays inside its square, so a column only needs the cave
 *   of its own square. pieceAt() turns that into stretches of air for 16 x 16 columns, and caveBlock() reads them: air, what
 *   covers the floor, and lights in the ceiling. The rock is made by world/pocket-land.js.
 *   Nothing below 0 is kept in memory (world/tall-land.js). caveSections() says which cubes of 16 there have a wall to draw.
 * Exports: startCaves, caveIn, cavesAround, caveBlock, isMouth, caveSections.
 * Careful: only what players change is saved, so changing a cave changes the land under what they built. Every position
 *   here counts from the middle of the dimension, and W.seed must be that of the dimension while something is made. The way down
 *   must stay walkable: no step higher than 1, and nothing standing in a tunnel.
 */
import { CHUNK_SIZE, POCKET_SIDE } from '../core/constants.js';
import { CHEST } from '../data/blocks.js';
import { W } from '../core/state.js';
import { hash2, noise2 } from './noise.js';

/** Everything of a cave is less than 76 columns from the middle of its square. */
const SQUARE = 160;
const SQUARES = POCKET_SIDE / SQUARE;
/** How far a tunnel goes down on each block of the way. */
const SLOPE = 0.45;
/** Heights of the floors of the halls. The last one is the lair. */
const FLOORS = [-22, -66, -112, -150, -187];
const LAIR = { r: 21, h: 16 };
/** The way in is open to the sky for this long. */
const OPEN = 16;
const SKY = 1000;

/** "seed/a/b" -> the plan of a cave, and "seed/cx/cz" -> the air in 16 x 16 columns. */
let plans = new Map();
let pieces = new Map();
let last = null;
const MOST_PIECES = 3000;

/** (dx, dz) -> height of the ground. */
let groundHeight = null;

export function startCaves(heightAt) {
  groundHeight = heightAt;
  plans = new Map();
  pieces = new Map();
  last = null;
}

const squareOf = (value) => Math.floor(value / SQUARE);
/** The island and the valley around it have no caves. */
const isFree = (a) => a >= -SQUARES / 2 && a < SQUARES / 2;
const hasCave = (a, b) => isFree(a) && isFree(b) && !(a >= -1 && a <= 0 && b >= -1 && b <= 0);

function planCave(a, b) {
  const dice = (salt) => hash2(a, b, 7000 + salt);
  const [cx, cz] = [(a + 0.5) * SQUARE, (b + 0.5) * SQUARE];
  const tunnels = [];
  const rooms = [];
  const halls = [];
  const turn = dice(0) < 0.5 ? 1 : -1;
  let angle = dice(1) * Math.PI * 2;
  let salt = 10;
  const spot = (at, away) => [cx + Math.cos(at) * away, cz + Math.sin(at) * away];
  const dig = (from, to, r = 3.6, h = 5) => tunnels.push({ from, to, r, h });

  const start = spot(angle, 62);
  const mouth = [start[0], groundHeight(Math.round(start[0]), Math.round(start[1])) + 1, start[1]];
  let here = mouth;
  /** Wind around the middle, down to height y. */
  const windDown = (y) => {
    while (here[1] > y) {
      const away = 40 + dice(salt++) * 24;
      const step = 0.28 * turn;
      angle += step;
      const [x, z] = spot(angle, away);
      const length = Math.hypot(x - here[0], z - here[2]);
      const next = [x, Math.max(y, here[1] - length * SLOPE), z];
      dig(here, next, 3.3 + dice(salt++) * 1.3, 5 + Math.floor(dice(salt++) * 3));
      here = next;
    }
  };

  FLOORS.forEach((y, number) => {
    windDown(y);
    if (number === FLOORS.length - 1) {
      dig(here, [cx, y, cz], 4, 7);
      rooms.push({ x: cx, y, z: cz, ...LAIR, isLair: true });
      return;
    }
    // The hall lies further along the path, level with it.
    const r = 10 + dice(salt++) * 5;
    angle += (0.42 + dice(salt++) * 0.1) * turn;
    const [x, z] = spot(angle, 52);
    const hall = { x, y, z, r, h: 8 + Math.floor(dice(salt++) * 6) };
    dig(here, [x, y, z], 4, 6);
    rooms.push(hall);
    halls.push(hall);
    // A side room towards the middle, with something in it.
    const [sx, sz] = spot(angle + (dice(salt++) - 0.5) * 0.7, 18 + dice(salt++) * 6);
    dig([x, y, z], [sx, y, sz], 2.6, 4);
    rooms.push({ x: sx, y, z: sz, r: 5.5, h: 6, chest: true });
    // And level on to the other side of the hall, before it goes down again.
    angle += 0.36 * turn;
    const [ex, ez] = spot(angle, 50);
    dig([x, y, z], [ex, y, ez], 4, 6);
    here = [ex, y, ez];
  });
  return { mouth, tunnels, rooms, halls, lair: { x: cx, y: FLOORS.at(-1), z: cz, r: LAIR.r - 4 } };
}

/** The cave of square (a, b), or null. */
export function caveIn(a, b) {
  if (!hasCave(a, b)) {
    return null;
  }
  const key = `${W.seed}/${a}/${b}`;
  if (!plans.has(key)) {
    plans.set(key, planCave(a, b));
  }
  return plans.get(key);
}

/** The caves of all squares, or only of the nine around a place. */
export function cavesAround(dx, dz) {
  const caves = [];
  const everywhere = dx === undefined;
  const [a0, b0, reach] = everywhere ? [0, 0, SQUARES / 2] : [squareOf(dx), squareOf(dz), 1];
  for (let a = a0 - reach; a <= a0 + reach; a++) {
    for (let b = b0 - reach; b <= b0 + reach; b++) {
      const cave = caveIn(a, b);
      if (cave) {
        caves.push(cave);
      }
    }
  }
  return caves;
}

/** Should something that marks the way in stand here? Eight things in a ring around it. */
export function isMouth(dx, dz) {
  const cave = caveIn(squareOf(dx), squareOf(dz));
  if (!cave) {
    return false;
  }
  const [x, , z] = cave.mouth;
  const away = Math.hypot(dx - x, dz - z);
  if (away < 7 || away > 11) {
    return false;
  }
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    if (dx === Math.round(x + Math.cos(angle) * 9) && dz === Math.round(z + Math.sin(angle) * 9)) {
      return true;
    }
  }
  return false;
}

/** Air in the column (dx, dz): rows [lowest, highest, room or null]. */
function airIn(cave, tunnels, rooms, dx, dz) {
  const air = [];
  for (const { from, to, r, h } of tunnels) {
    const [ax, az] = [to[0] - from[0], to[2] - from[2]];
    const length = ax * ax + az * az;
    const along = ((dx - from[0]) * ax + (dz - from[2]) * az) / (length || 1);
    if (along < 0) {
      // The end of the piece before is round and has this covered. Its floor is higher, and a second one would make a step.
      continue;
    }
    const t = Math.min(1, along);
    const away = Math.hypot(dx - from[0] - ax * t, dz - from[2] - az * t);
    if (away < r) {
      const low = Math.round(from[1] + (to[1] - from[1]) * t);
      const isOpen = Math.hypot(dx - cave.mouth[0], dz - cave.mouth[2]) < OPEN && low > FLOORS[0] / 2;
      air.push([low, isOpen ? SKY : low + 1 + Math.round((h - 2) * Math.sqrt(1 - (away / r) ** 2)), null]);
    }
  }
  for (const room of rooms) {
    const away = Math.hypot(dx - room.x, dz - room.z);
    const r = room.r * (room.isLair ? 1 : 0.85 + 0.3 * noise2(dx / 6, dz / 6, 7900));
    if (away < r) {
      const high = room.y + 1 + Math.round((room.h - 2) * Math.sqrt(1 - (away / r) ** 2));
      air.push([room.y, high, room]);
    }
  }
  return air;
}

function makePiece(x0, z0) {
  const cave = caveIn(squareOf(x0), squareOf(z0));
  const piece = { columns: null, sections: [], x0, z0 };
  // One block further on all sides, because the wall of a cave can be in the next piece.
  const [x1, z1] = [x0 + CHUNK_SIZE, z0 + CHUNK_SIZE];
  const touches = (lowX, highX, lowZ, highZ, r) =>
    highX + r >= x0 - 1 && lowX - r <= x1 && highZ + r >= z0 - 1 && lowZ - r <= z1;
  const tunnels = (cave?.tunnels || []).filter(({ from, to, r }) =>
    touches(
      Math.min(from[0], to[0]),
      Math.max(from[0], to[0]),
      Math.min(from[2], to[2]),
      Math.max(from[2], to[2]),
      r,
    ),
  );
  const rooms = (cave?.rooms || []).filter(({ x, z, r }) => touches(x, x, z, z, r * 1.2));
  if (!tunnels.length && !rooms.length) {
    return piece;
  }
  const sections = new Set();
  piece.columns = new Array(CHUNK_SIZE ** 2).fill(null);
  for (let x = x0 - 1; x <= x1; x++) {
    for (let z = z0 - 1; z <= z1; z++) {
      const air = airIn(cave, tunnels, rooms, x, z);
      if (!air.length) {
        continue;
      }
      if (x >= x0 && z >= z0 && x < x1 && z < z1) {
        piece.columns[x - x0 + (z - z0) * CHUNK_SIZE] = air;
      }
      for (const [low, high] of air) {
        for (let number = (low - 1) >> 4; number <= Math.min(-1, (high + 1) >> 4); number++) {
          sections.add(number);
        }
      }
    }
  }
  piece.sections = [...sections];
  return piece;
}

/** The air in the 16 x 16 columns with (dx, dz). */
function pieceAt(dx, dz) {
  const [x0, z0] = [dx - (dx & 15), dz - (dz & 15)];
  if (last && last.x0 === x0 && last.z0 === z0 && last.seed === W.seed) {
    return last;
  }
  const key = `${W.seed}/${x0}/${z0}`;
  let piece = pieces.get(key);
  if (!piece) {
    if (pieces.size >= MOST_PIECES) {
      pieces.clear();
    }
    piece = makePiece(x0, z0);
    piece.seed = W.seed;
    pieces.set(key, piece);
  }
  last = piece;
  return piece;
}

/** The numbers of the cubes of 16 below 0 in which there is something of a cave to see. */
export const caveSections = (dx, dz) => pieceAt(dx, dz).sections;

/** What stands in the halls: pillars from the floor, and points that hang from the ceiling. */
function inRoom(dx, y, dz, low, high, room, look) {
  if (room.chest) {
    return dx === Math.round(room.x) && dz === Math.round(room.z) && y === low ? CHEST : 0;
  }
  const away = Math.hypot(dx - room.x, dz - room.z);
  if (room.isLair) {
    // Twelve pillars of light along its wall, and nothing else, so that there is room to fight.
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const [x, z] = [room.x + Math.cos(angle) * 18, room.z + Math.sin(angle) * 18];
      if (Math.round(x) === dx && Math.round(z) === dz) {
        return y - low < 5 ? (y - low === 4 ? look.light : look.pillar) : 0;
      }
    }
    return 0;
  }
  const chance = hash2(dx, dz, 7901 + room.y);
  const tall = 1 + Math.floor(hash2(dx, dz, 7902 + room.y) * 4);
  if (chance < 0.05 && away > 3 && high - low > 4) {
    return y - low < Math.min(tall, high - low - 3) ? look.pillar : 0;
  }
  return chance > 0.9 && high - y < tall && y - low > 3 ? look.pillar : 0;
}

/**
 * What a cave makes of a cell: 0 for air, a block, or null where there is only rock.
 * `look` is { floor, patch, light, pillar }, the blocks of this kind of dimension.
 */
export function caveBlock(dx, y, dz, look) {
  const piece = pieceAt(dx, dz);
  const air = piece.columns?.[dx - piece.x0 + (dz - piece.z0) * CHUNK_SIZE];
  if (!air) {
    return null;
  }
  let inside = null;
  let isFloor = false;
  let isCeiling = false;
  for (const row of air) {
    if (y >= row[0] && y <= row[1]) {
      if (!row[2]) {
        return 0;
      }
      inside = row;
    }
    isFloor ||= y === row[0] - 1;
    isCeiling ||= y === row[1] + 1;
  }
  if (inside) {
    return inRoom(dx, y, dz, ...inside, look);
  }
  if (isFloor) {
    return noise2(dx / 5, dz / 5, 7903) > 0.68 ? look.patch : look.floor;
  }
  return isCeiling && hash2(dx, dz, 7904 + y) < 0.04 ? look.light : null;
}
