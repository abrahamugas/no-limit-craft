/*
 * Castles and other builds with rooms in them.
 *
 * What: a castle in the shape of the pink ones, but in any color, with floors, stairs and rooms with furniture in them:
 *   an outer wall with a gate and round towers, a courtyard, and a keep with spires. Houses, igloos, pyramids and
 *   towers have the same rooms with something else around them (STYLES).
 * How: roomDesign(style, wish, scale, matter) draws a wish of commands/castle-words.js as { name, cells, sunk, notes }. Cells
 *   are for somebody looking towards +z, so the gate is at -z, and y 0 is the first layer above the ground. The floor
 *   lies at y -1, in the place of the ground (`sunk` says how deep it reaches).
 *     layout()   how wide everything is, from half the width and half the depth of the whole castle
 *     rooms      every floor has a corridor in the middle with the stairs, and two rooms on each side. assignRooms()
 *                gives them their kinds: first what was asked for, then the usual ones.
 *     FURNITURE  what is in each kind of room. Rooms are drawn from the inside: u 0 is at the door, u w - 1 at the
 *                outer wall, v runs along the corridor.
 *   Sizes are drawn, not enlarged, so that stairs can always be climbed and doorways stay doorways.
 *   designInBox() draws one for a selected space.
 * Exports: BIGGEST_CASTLE, styleOf, roomDesign, designInBox, describePlan, whereRooms, nameOfRoom, chestFor, listOf.
 * Careful: chests are STORAGE blocks, which start empty. Never use CHEST here: that one fills itself with treasure.
 */
import {
  BARS,
  BOING,
  CRAFTTABLE,
  DANCE,
  GOO,
  LAVA,
  PRIVATECHEST,
  SPIN,
  STORAGE,
  TICKLE,
} from '../data/blocks.js';
import { brush } from '../world/landmarks/shapes.js';
import { boundsOf, cellKey } from './build-size.js';
import { castlePalette, hasMaterial, mossPalette, snowPalette } from './castle-materials.js';
import { MOST_FLOORS, ROOMS } from './castle-words.js';

/**
 * What can have rooms: the words for it, half the width and depth at normal size, the usual number of floors, the least
 * width and depth with rooms that somebody can walk through, and the materials it has unless somebody asks for others.
 */
const STYLES = {
  castle: { words: /\b(castle|fort|fortress|palace)\b/, half: [17, 17], floors: 3, least: [19, 15] },
  house: {
    words: /\b(house|home|hut|cabin|mansion|villa)\b/,
    half: [11, 9],
    floors: 2,
    least: [17, 13],
    wall: 'oakheart planks',
    roof: 'red',
  },
  igloo: {
    words: /\b(igloo|snow ?(house|hut|dome))\b/,
    half: [15, 13],
    floors: 1,
    least: [27, 21],
    wall: 'white',
    roof: 'white',
  },
  pyramid: {
    words: /\bpyramid\b/,
    half: [17, 15],
    floors: 1,
    least: [31, 23],
    wall: 'yellow sandstone',
    roof: 'yellow sandstone',
  },
  tower: { words: /\btower\b/, half: [9, 8], floors: 6, least: [17, 13] },
};
/** Something bigger has more blocks than one build may have (MOST_BLOCKS in commands/build-size.js). */
export const BIGGEST_CASTLE = 2.8;
const MOAT = 3;
const ROOMS_PER_FLOOR = 4;
const USUAL_CHESTS = 6;

/** The rooms of somebody who asks for nothing, and what fills the rooms that are left over. */
const USUAL = [
  'throne',
  'chest',
  'dining',
  'kitchen',
  'library',
  'bed',
  'bed',
  'armory',
  'bed',
  'bed',
  'bed',
  'bed',
];
const REST = ['throne', 'dining', 'kitchen', 'library', 'armory', 'bed'];
const REST_AT_HOME = ['bed', 'kitchen', 'dining', 'library', 'bath'];

export const styleOf = (text) => Object.keys(STYLES).find((style) => STYLES[style].words.test(text)) || null;

/** The chest to build with: a private one when somebody asked for that. */
export const chestFor = (wish) => (wish.isPrivate ? PRIVATECHEST : STORAGE);

export const nameOfRoom = ({ kind, label }) =>
  label ? `${label} room` : ROOMS.find((room) => room.kind === kind).name;
const FLOOR_NAMES = [
  'ground',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];
const floorName = (floor) => `${FLOOR_NAMES[floor]} floor`;

const usualFloors = (style, scale) => STYLES[style].floors + (scale > 1 ? 1 : 0);
const usualHeight = (scale) => Math.max(4, Math.round(2 + 3 * scale));

/** How many floors: as asked, or enough for all the rooms. */
function countFloors(style, wish, scale) {
  if (wish.floors) {
    return wish.floors;
  }
  const placed = wish.rooms.filter(({ floor }) => floor !== 'each').length;
  const each = wish.rooms.length - placed;
  const highest = Math.max(0, ...wish.rooms.map(({ floor }) => (floor > 0 ? floor + 1 : 0)));
  const needed = Math.ceil(placed / Math.max(1, ROOMS_PER_FLOOR - each));
  return Math.min(MOST_FLOORS, Math.max(usualFloors(style, scale), needed, highest));
}

/** Give every room a kind. Returns { rooms: [[four of { kind, color }], ...] by floor, left: what didn't fit }. */
function assignRooms(style, wish, floors) {
  const rooms = Array.from({ length: floors }, () => Array(ROOMS_PER_FLOOR).fill(null));
  const left = [];
  const put = (floor, room) => {
    const free = rooms[floor]?.indexOf(null) ?? -1;
    if (free >= 0) {
      rooms[floor][free] = room;
    }
    return free >= 0;
  };
  const all = wish.rooms.flatMap((room) =>
    room.floor === 'each' ? rooms.map((_, floor) => ({ ...room, floor })) : [room],
  );
  const fixed = all.filter(({ floor }) => floor !== undefined);
  for (const room of fixed) {
    if (!put(room.floor === 'top' ? floors - 1 : room.floor, room)) {
      left.push(room);
    }
  }
  for (const room of all.filter(({ floor }) => floor === undefined)) {
    if (!rooms.some((_, floor) => put(floor, room))) {
      left.push(room);
    }
  }
  const isWanted = (kind) => !wish.never.includes(kind);
  const taken = all.map(({ kind }) => kind);
  const others = (style !== 'castle' ? REST_AT_HOME : all.length ? REST : USUAL).filter(
    (kind) => isWanted(kind) && (!all.length || kind === 'bed' || !taken.includes(kind)),
  );
  const spare = isWanted('bed') ? 'bed' : 'empty';
  for (const floor of rooms) {
    for (let i = 0; i < ROOMS_PER_FLOOR; i++) {
      floor[i] ||= { kind: wish.others ? others.shift() || spare : 'empty' };
    }
  }
  return { rooms, left };
}

/** Where the walls go. hx and hz are half the width and depth of everything but the moat. */
function layout(style, hx, hz) {
  const plain = { tower: 0, wx: hx, wz: hz, hasYard: false, oz: 0, spire: 0 };
  if (style !== 'castle') {
    // How much of the width is inside: the sides of a dome and a pyramid lean in.
    const part = { house: 1, tower: 1, igloo: 0.6, pyramid: 0.55 }[style];
    const kx = part < 1 ? Math.floor(hx * part) : hx - 1;
    const kz = part < 1 ? Math.floor(hz * part) : hz - 1;
    return { ...plain, kx, kz, cw: kx >= 13 ? 3 : 2 };
  }
  const least = Math.min(hx, hz);
  const tower = Math.max(1, Math.round(least * 0.13));
  // The towers stick out, and their rims a block more.
  const wx = hx - tower - 1;
  const wz = hz - tower - 1;
  const hasYard = Math.min(wx, wz) >= 13;
  const kx = hasYard ? wx - Math.max(3, Math.round(wx * 0.25)) : wx;
  const kz = hasYard ? Math.round(wz * 0.52) : wz;
  return {
    tower,
    wx,
    wz,
    hasYard,
    kx,
    kz,
    /** The middle of the keep. It stands at the back of the yard. */
    oz: hasYard ? wz - 3 - kz : 0,
    /** Half the width of the corridor. */
    cw: kx >= 13 ? 3 : 2,
    spire: hasYard ? Math.max(1, Math.round(tower * 0.8)) : tower,
  };
}

/** A pen for one room, see FURNITURE. */
function roomPen(b, { x0, z0, side, w, d, y, tall }) {
  const at = (u) => (side > 0 ? x0 + u : x0 - u);
  const box = (u0, y0, v0, u1, y1, v1, block) => {
    for (let u = Math.max(0, u0); u <= Math.min(w - 1, u1); u++) {
      for (let v = Math.max(0, v0); v <= Math.min(d - 1, v1); v++) {
        for (let h = y0; h <= Math.min(tall - 1, y1); h++) {
          b.set(at(u), y + h, z0 + v, typeof block === 'function' ? block(u, h, v) : block);
        }
      }
    }
  };
  return {
    box,
    set: (u, h, v, block) => box(u, h, v, u, h, v, block),
    w,
    d,
    tall,
    mid: Math.floor((d - 1) / 2),
  };
}

/** Places along the walls of a room, the outer wall first, never in front of the door. */
function alongWalls({ w, d }) {
  const places = [];
  for (let v = 0; v < d; v++) {
    places.push([w - 1, v]);
  }
  for (let u = w - 2; u > 0; u--) {
    places.push([u, 0], [u, d - 1]);
  }
  return places;
}

/** kind -> (room pen, palette, wish of this room). y -1 is the floor of the room. */
const FURNITURE = {
  chest(room, c, { chests, chest }) {
    const places = alongWalls(room);
    room.box(0, -1, 0, room.w, -1, room.d, c.path);
    const layers = Math.max(1, room.tall - 2);
    for (let i = 0; i < Math.min(chests, places.length * layers); i++) {
      const [u, v] = places[i % places.length];
      room.set(u, Math.floor(i / places.length), v, chest);
    }
  },
  throne({ box, set, w, d, mid }, c, { carpet }) {
    box(0, -1, mid - 1, w, -1, mid + 1, carpet);
    box(w - 2, 0, mid - 2, w - 1, 0, mid + 2, c.trim);
    box(w - 1, 1, mid, w - 1, 3, mid, c.gold);
    set(w - 2, 1, mid, carpet);
    set(w - 2, 1, mid - 1, c.gold);
    set(w - 2, 1, mid + 1, c.gold);
    for (const v of [0, d - 1]) {
      set(w - 1, 1, v, c.light);
      set(w - 1, 0, v, c.trim);
    }
  },
  bed({ box, set, w, d }, c, { carpet }) {
    box(w - 3, 0, 0, w - 2, 0, 1, carpet);
    box(w - 1, 0, 0, w - 1, 0, 1, c.pillow);
    box(w - 1, 1, 0, w - 1, 1, 1, c.wood);
    set(w - 1, 0, 2, c.crate);
    set(w - 1, 1, 2, c.light);
    box(w - 2, 0, d - 1, w - 1, 1, d - 1, c.books);
    box(1, -1, 2, w - 3, -1, d - 2, carpet);
  },
  library({ box, w, d, mid, tall }, c, { carpet }) {
    box(1, 0, 0, w - 1, tall - 2, 0, c.books);
    box(1, 0, d - 1, w - 1, tall - 2, d - 1, c.books);
    box(0, -1, 1, w - 1, -1, d - 2, carpet);
    box(w - 2, 0, mid, w - 2, 0, mid + 1, c.wood);
  },
  dining({ box, set, w, d, mid }, c, { carpet }) {
    box(1, -1, 0, w - 1, -1, d - 1, carpet);
    box(2, 0, mid, w - 2, 0, mid, c.wood);
    set(w - 2, 1, mid, c.light);
    for (let u = 2; u <= w - 2; u += 2) {
      set(u, 0, mid - 2, c.crate);
      set(u, 0, mid + 2, c.crate);
    }
  },
  kitchen({ box, set, w, d, tall }, c) {
    box(w - 1, 0, 0, w - 1, 0, d - 1, c.wood);
    box(w - 1, 0, 1, w - 1, tall - 1, 1, c.stove);
    set(w - 1, 0, 1, c.light);
    box(1, 0, 0, w - 2, 0, 0, c.crate);
    set(w - 2, 1, 0, c.crate);
    set(w - 1, 0, d - 1, c.water);
    set(w - 2, 0, d - 1, c.stove);
    set(w - 1, 0, d - 2, c.stove);
  },
  dungeon({ box, w, d, mid, tall }, c) {
    box(0, -1, 0, w - 1, -1, d - 1, c.stove);
    const line = Math.min(2, w - 2);
    box(line, 0, 0, line, tall - 1, d - 1, BARS);
    box(line, 0, mid, line, 1, mid, 0);
    box(w - 1, 0, 0, w - 1, 0, 1, c.crate);
  },
  armory({ box, set, w, d, mid }, c, { carpet }) {
    box(1, -1, 1, w - 2, -1, d - 2, carpet);
    for (let u = 1; u < w; u += 2) {
      for (const v of [0, d - 1]) {
        box(u, 0, v, u, 1, v, c.metal);
        set(u, 2, v, c.trim);
      }
    }
    set(w - 1, 0, mid, c.crate);
    set(w - 1, 1, mid, c.metal);
  },
  bath({ box, w, d }, c) {
    box(0, -1, 0, w - 1, -1, d - 1, c.trim);
    box(w - 3, 0, d - 3, w - 1, 0, d - 1, c.trim);
    box(w - 2, 0, d - 2, w - 1, 0, d - 1, c.water);
    box(w - 1, 0, 0, w - 1, 0, 0, c.wood);
    box(w - 1, 1, 0, w - 1, 1, 0, c.glass);
  },
  pool({ box, w, d }, c) {
    box(0, -1, 0, w - 1, -1, d - 1, c.trim);
    box(1, 0, 0, w - 1, 0, d - 1, c.trim);
    box(2, 0, 1, w - 2, 0, d - 2, c.water);
  },
  party({ box, w, d }) {
    box(0, -1, 0, w - 1, -1, d - 1, DANCE);
  },
  garden({ box, set, w, d, tall }, c) {
    box(0, -1, 0, w - 1, -1, d - 1, c.grass);
    for (const v of [0, d - 1]) {
      for (let u = 1; u < w; u += 2) {
        set(u, 0, v, c.flower);
      }
      box(w - 1, 0, v, w - 1, tall - 2, v, c.trunk);
      set(w - 1, tall - 2, v, c.leaf);
      set(w - 2, tall - 2, v, c.leaf);
    }
  },
  workshop({ box, set, w, d, mid }, c) {
    set(w - 1, 0, mid, CRAFTTABLE);
    box(w - 1, 0, 0, w - 1, 1, 0, c.crate);
    set(w - 2, 0, 0, c.crate);
    box(1, 0, d - 1, w - 1, 0, d - 1, c.wood);
  },
  trap({ box, w, d }, c) {
    box(1, -1, 0, w - 1, -1, d - 1, (u, h, v) => [BOING, TICKLE, SPIN][(((u + v) % 3) + 3) % 3]);
  },
  /** A room the game has no furniture for: made of what its name says, if that is a material, with a table. */
  other({ box, set, w, d, mid }, c, { carpet, label }) {
    const block = hasMaterial(label) ? c.wallFor(label) : 0;
    box(0, -1, 0, w - 1, -1, d - 1, block || carpet);
    if (block) {
      for (const v of [0, d - 1]) {
        box(w - 1, 0, v, w - 1, 1, v, block);
      }
    }
    box(w - 2, 0, mid, w - 2, 0, mid + 1, c.wood);
    set(w - 2, 1, mid, c.light);
  },
  empty() {},
};

/** `size` is { hx, hz, floor height, floors, scale }. */
function draw(style, wish, { hx, hz, height, floors, scale }, c) {
  const cells = new Map();
  const b = brush((x, y, z, block) => cells.set(cellKey(x, y, z), [x, y, z, block]), 0, 0, 0);
  const { tower, wx, wz, hasYard, kx, kz, oz, cw, spire } = layout(style, hx, hz);
  const top = floors * height;
  const front = oz - kz;
  const slit = (x, z, y, every) => y % every === every - 2 && (x === 0 || z === 0);
  /** A round tower with a rim, a pointed roof and a gold tip. `isInside` leaves cells out. */
  const roundTower = (x, z, radius, tall, isInside) => {
    // Drawn cell by cell, so that no tower sticks into a room.
    const reach = Math.ceil(radius);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        const far = Math.hypot(dx, dz);
        for (let y = -1; far <= radius + 0.3 && y < tall; y++) {
          if (!isInside?.(x + dx, y, z + dz)) {
            b.set(x + dx, y, z + dz, far > radius - 0.9 ? (slit(dx, dz, y, 6) ? c.glass : c.tower) : 0);
          }
        }
      }
    }
    b.disc(x, tall, z, radius + 1, c.trim);
    const peak = Math.round((radius + 1.5) * 2.3);
    b.cone(x, tall + 1, z, radius + 1, peak, c.roof);
    b.box(x, tall + 1 + peak, z, x, tall + 1 + peak + (radius > 2 ? 1 : 0), z, c.gold);
  };
  const higher = wish.tallTowers ? Math.round(height * 1.6) : 0;

  // The moat, with a bridge to the gate.
  const isOpen = style !== 'igloo' && style !== 'pyramid';
  if (wish.moat) {
    const liquid = { lava: LAVA, slime: GOO, water: c.water }[wish.moat];
    b.box(-hx - MOAT, -2, -hz - MOAT, hx + MOAT, -1, hz + MOAT, (x, y, z) => {
      const out = Math.max(Math.abs(x) - hx, Math.abs(z) - hz);
      return y === -2 || out < 1 || out === MOAT ? c.path : liquid;
    });
    b.box(-2, -1, -hz - MOAT, 2, -1, -hz, c.wood);
    for (const x of [-3, 3]) {
      b.box(x, 0, -hz - MOAT, x, 0, -hz, c.wood);
    }
  }

  if (hasYard) {
    const wallTop = Math.max(5, Math.round(height * 1.4));
    b.box(-wx, 0, -wz, wx, wallTop + 2, wz, 0);
    b.box(-wx, -1, -wz, wx, -1, wz, (x, y, z) => (Math.abs(x) < 2 && z < front ? c.path : c.grass));
    b.box(-wx, -1, -wz, wx, wallTop + 1, wz, (x, y, z) => {
      const d = Math.min(wx - Math.abs(x), wz - Math.abs(z));
      if (d > 1) {
        return y < 0 ? (Math.abs(x) < 2 && z < front ? c.path : c.grass) : 0;
      }
      if (d === 1) {
        // The walkway behind the battlements.
        return y < 0 ? c.path : y === wallTop - 1 ? c.trim : 0;
      }
      return y > wallTop
        ? 0
        : y === wallTop
          ? (x + z) % 2
            ? 0
            : c.trim
          : y === wallTop - 1
            ? c.trim
            : c.wall;
    });
    // The gate between two small towers.
    const gate = Math.max(2, Math.round(1.6 * scale));
    for (const x of [-gate - tower - 1, gate + tower + 1]) {
      roundTower(x, -wz, Math.max(1, tower - 1), wallTop + 3 + higher);
    }
    b.box(-gate - 1, 0, -wz, gate + 1, gate + 3, -wz, c.trim);
    b.box(-gate, 0, -wz - 1, gate, gate + 2, -wz + 1, (x, y) =>
      Math.abs(x) + Math.max(0, y - gate) <= gate ? 0 : c.trim,
    );
    b.box(-gate, -1, -wz, gate, -1, -wz, c.path);
    // Trees, and a fountain on each side of the path.
    const middle = Math.round((-wz + front) / 2);
    const aside = Math.round(wx * 0.52);
    const isWide = front + wz > 7;
    for (const x of [-aside, aside]) {
      if (isWide) {
        b.disc(x, 0, middle, 2, (dx, dz) => (Math.hypot(dx, dz) > 1.2 ? c.trim : c.water));
        b.box(x, 0, middle, x, 2, middle, c.trim);
        b.set(x, 3, middle, c.light);
      }
      const places = [front + 2, ...(wish.garden ? [oz + 2, wz - 3] : [])];
      for (const z of places) {
        const edge = Math.sign(x) * (wx - 3);
        b.tree(edge, z, 3, 1.4, c.trunk, c.leaf);
      }
      if (wish.garden) {
        for (let z = -wz + 2; z < front; z += 2) {
          b.set(Math.sign(x) * 2, 0, z, c.flower);
        }
      }
    }
    for (const x of [-wx, wx]) {
      for (const z of [-wz, wz]) {
        roundTower(x, z, tower, wallTop + height + higher);
      }
    }
  }

  if (!isOpen) {
    // The dome or the pyramid, with a tunnel to the front door.
    const high = style === 'igloo' ? Math.max(hz * 0.8, top * 1.75) : Math.max(hz, top * 2.3);
    const isInside = (x, y, z) =>
      y >= 0 &&
      (style === 'igloo'
        ? Math.hypot(x / (hx + 0.4), z / (hz + 0.4), y / high) <= 1
        : Math.max(Math.abs(x) - hx, Math.abs(z) - hz) <= -Math.ceil((y * hz) / high) && y < high);
    b.box(-hx, 0, -hz, hx, Math.ceil(high), hz, (x, y, z) => {
      if (!isInside(x, y, z)) {
        return undefined;
      }
      const isShell =
        !isInside(x, y + 1, z) ||
        !isInside(x + 1, y, z) ||
        !isInside(x - 1, y, z) ||
        !isInside(x, y, z + 1) ||
        !isInside(x, y, z - 1);
      return isShell ? c.wall : 0;
    });
    b.box(-3, 0, -hz - (style === 'igloo' ? 2 : 0), 3, 3, front, (x, y) =>
      Math.abs(x) < 3 && y < 3 ? 0 : c.wall,
    );
    b.box(-3, -1, -hz - 2, 3, -1, front, c.path);
  }

  // The keep: walls, windows and floors.
  const windowAt = (along, y) => {
    const h = ((y % height) + height) % height;
    return ((along % 4) + 4) % 4 === 2 && h >= 1 && h <= Math.max(2, height - 3) && y < top - 1;
  };
  b.box(-kx, -1, front, kx, top - 1, oz + kz, (x, y, z) => {
    const isEndWall = z === front || z === oz + kz;
    const isWall = isEndWall || Math.abs(x) === kx;
    const isSlab = (y + 1) % height === 0;
    if (isWall) {
      const isCorner = isEndWall && Math.abs(x) === kx;
      return isSlab
        ? c.trim
        : isOpen && !isCorner && windowAt(isEndWall ? Math.abs(x) + 2 : z - oz, y)
          ? c.glass
          : c.wall;
    }
    return isSlab ? c.floor : 0;
  });
  // The flat top under the roof.
  b.box(-kx, top - 1, front, kx, top - 1, oz + kz, c.trim);

  // Corridors, stairs and rooms.
  const w = kx - cw - 2;
  const d = kz - 1;
  const { rooms, left } = assignRooms(style, wish, floors);
  const chest = chestFor(wish);
  const chestRooms = rooms.flat().filter(({ kind }) => kind === 'chest').length;
  let chestsLeft = wish.chests || chestRooms * Math.round(USUAL_CHESTS * Math.max(1, scale));
  let roomsLeft = chestRooms;
  const placed = [];
  for (let f = 0; f < floors; f++) {
    const y = f * height;
    const tall = height - 1;
    // The wall between corridor and rooms, and between the rooms.
    for (const side of [-1, 1]) {
      b.box(side * (cw + 1), y, front + 1, side * (cw + 1), y + tall - 1, oz + kz - 1, c.wall);
      b.box(
        Math.min(side * (cw + 2), side * (kx - 1)),
        y,
        oz,
        Math.max(side * (cw + 2), side * (kx - 1)),
        y + tall - 1,
        oz,
        c.wall,
      );
    }
    b.box(0, y - 1, front + 1, 0, y - 1, oz + kz - 1, c.carpet);
    rooms[f].forEach((room, i) => {
      // Somebody who comes in has +x on the left.
      const side = i % 2 ? -1 : 1;
      const isBack = i > 1;
      const z0 = isBack ? oz + 1 : front + 1;
      const pen = roomPen(b, { x0: side * (cw + 2), z0, side, w, d, y, tall });
      const carpet = c.carpetFor(room.color, c.carpet);
      let chests = 0;
      if (room.kind === 'chest') {
        chests = Math.ceil(chestsLeft / roomsLeft--);
        chestsLeft -= chests;
      }
      FURNITURE[room.kind](pen, c, { carpet, chests, chest, label: room.label });
      // Lamps hang where nobody bumps into them.
      b.set(side * (cw + 2 + Math.floor(w / 2)), y + tall - 1, z0 + pen.mid, c.light);
      b.box(
        side * (cw + 1),
        y,
        z0 + pen.mid,
        side * (cw + 1),
        y + Math.min(2, tall - 1),
        z0 + pen.mid + (d > 4 ? 1 : 0),
        0,
      );
      placed.push({
        kind: room.kind,
        label: room.label,
        floor: f,
        side: side > 0 ? 'left' : 'right',
        isBack,
      });
    });
    for (const z of [front + 2, oz + kz - 2]) {
      b.set(0, y + tall - 1, z, c.light);
    }
  }
  // Each flight goes up on the other side of the corridor. After all floors, because it cuts through them.
  const run = height - 1;
  const start = oz - Math.floor(run / 2);
  for (let f = 0; f < floors - 1; f++) {
    const wide = cw > 2 ? 1 : 0;
    const inner = f % 2 ? -cw : cw - wide;
    for (let i = 0; i < run; i++) {
      b.box(inner, f * height, start + i, inner + wide, f * height + i, start + i, c.trim);
      b.box(inner, f * height + i + 1, start + i, inner + wide, (f + 1) * height - 1 + 1, start + i, 0);
    }
  }
  // The front door.
  const door = cw > 2 ? 2 : 1;
  b.box(-door - 1, 0, front, door + 1, 3, front, c.trim);
  b.box(-door, 0, front, door, 2, front, 0);
  b.box(-door, -1, front, door, -1, front, c.path);
  if (!hasYard && isOpen) {
    b.box(-door, 0, front - 2, door, 2, front - 1, 0);
  }

  const sorted = () => ({ cells: [...cells.values()].sort((p, q) => p[1] - q[1]), placed, left });
  if (style === 'igloo' || style === 'pyramid') {
    return sorted();
  }
  if (style === 'tower') {
    b.box(-hx, top, -hz, hx, top, hz, (x, y, z) =>
      Math.abs(x) >= kx || Math.abs(z) >= kz ? c.trim : c.roof,
    );
    b.box(-hx, top + 1, -hz, hx, top + 2, hz, (x, y, z) =>
      Math.abs(x) === hx || Math.abs(z) === hz ? (y === top + 1 || (x + z) % 2 ? c.wall : 0) : 0,
    );
    b.set(0, top + 1, 0, c.light);
    return sorted();
  }

  // The roof, hollow inside, with a gable at each end. That of a house sticks out.
  const over = style === 'house' ? 1 : 0;
  const steps = kz + over + 1;
  for (let rise = 0; rise < steps; rise++) {
    const half = kz + over - rise;
    b.box(-kx - over, top + rise, oz - half, kx + over, top + rise, oz + half, (x, y, z) =>
      Math.abs(z - oz) >= half || (over && Math.abs(x) > kx && Math.abs(z - oz) >= half)
        ? c.roof
        : Math.abs(x) === kx
          ? c.wall
          : 0,
    );
  }
  if (style === 'house') {
    b.box(kx - 3, top, kz - 3, kx - 2, top + steps, kz - 2, c.stove);
    return sorted();
  }
  const isInKeep = (x, y, z) => y < top && Math.abs(x) < kx && Math.abs(z - oz) < kz;
  for (const x of [-kx, kx]) {
    for (const z of [front, oz + kz]) {
      roundTower(x, z, spire, top + Math.round(height * 0.8) + higher, isInKeep);
    }
  }
  // The highest spire grows out of the roof.
  roundTower(
    0,
    oz,
    Math.min(spire + 1, cw + 1),
    top + steps + Math.round(height * 0.6) + higher,
    (x, y) => y < top,
  );
  return sorted();
}

const finish = (style, drawn, wish, matter, floors) => ({
  name: `${matter !== 'plain' ? `A ${matter}` : style === 'igloo' ? 'An' : 'A'} ${style}`,
  cells: drawn.cells,
  sunk: wish.moat ? 2 : 1,
  floors,
  placed: drawn.placed,
  left: drawn.left,
});

function paletteOf(style, wish, matter) {
  if (matter !== 'plain') {
    return matter === 'moss' ? mossPalette() : snowPalette();
  }
  const { wall, roof } = STYLES[style];
  const colors = { ...wish.colors };
  // The dome and the pyramid are one piece, so a new color for the walls is for all of it.
  colors.roof ||= colors.wall && (!roof || roof === wall) ? undefined : roof;
  colors.wall ||= wall;
  return castlePalette(colors);
}

/** `matter` is 'plain' for ordinary blocks, 'moss' for Gloomroot and dark wood, or 'snow'. */
export function roomDesign(style, wish, scale = 1, matter = 'plain') {
  const { half, least } = STYLES[style];
  const size = Math.min(BIGGEST_CASTLE, scale);
  const [hx, hz] = half.map((n, i) => Math.max((least[i] - 1) / 2, Math.round(n * size)));
  const floors = countFloors(style, wish, size);
  const shape = { hx, hz, height: usualHeight(size), floors, scale: size };
  return finish(style, draw(style, wish, shape, paletteOf(style, wish, matter)), wish, matter, floors);
}

/**
 * The one that comes closest to a space without being bigger, or null when the space is too small for rooms.
 * `tall` is the height over the ground, or 0 for any.
 */
export function designInBox(style, wish, wide, deep, tall, matter = 'plain') {
  const { half, least } = STYLES[style];
  const edge = wish.moat ? MOAT : 0;
  const [hx, hz] = [wide, deep].map(
    (n, i) => Math.floor((Math.min(n, 2 * half[i] * BIGGEST_CASTLE) - 1) / 2) - edge,
  );
  if (hx * 2 + 1 < least[0] || hz * 2 + 1 < least[1]) {
    return null;
  }
  const scale = Math.min(hx / half[0], hz / half[1]);
  let floors = countFloors(style, wish, scale);
  let height = usualHeight(scale);
  const palette = paletteOf(style, wish, matter);
  for (;;) {
    const drawn = draw(style, wish, { hx, hz, height, floors, scale }, palette);
    const { from, size } = boundsOf(drawn.cells);
    if (!tall || from[1] + size[1] <= tall || (height === 4 && (floors === 1 || wish.floors))) {
      return finish(style, drawn, wish, matter, floors);
    }
    // Lower rooms first, then fewer of them.
    if (height > 4) {
      height--;
    } else {
      floors--;
    }
  }
}

export const listOf = (words, or = 'and') =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} ${or} ${words.at(-1)}` : words[0] || '';
const plural = (count, name) =>
  count > 1 ? `${count} ${/[^aeiou]y$/.test(name) ? name.replace(/y$/, 'ies') : name + 's'}` : name;

/** What will be in it: { text: "3 floors: throne room, chest room and 4 bedrooms.", left: rooms that don't fit }. */
export function describePlan(style, wish, scale = 1) {
  const floors = countFloors(style, wish, Math.min(BIGGEST_CASTLE, scale));
  const { rooms, left } = assignRooms(style, wish, floors);
  const counts = new Map();
  rooms.flat().forEach((room) => counts.set(nameOfRoom(room), (counts.get(nameOfRoom(room)) || 0) + 1));
  const inside = listOf([...counts].map(([name, count]) => plural(count, name)));
  return { text: `${floors} floor${floors > 1 ? 's' : ''}: ${inside}.`, left };
}

/** Where the rooms are that somebody asked for: "The chest room is on the second floor, first door on the left." */
export function whereRooms(wish, placed) {
  const names = [...new Set(wish.rooms.map(nameOfRoom))].slice(0, 3);
  return names
    .map((name) => placed.find((room) => nameOfRoom(room) === name))
    .filter(Boolean)
    .map(
      (room) =>
        `The ${nameOfRoom(room)} is on the ${floorName(room.floor)}, ${room.isBack ? 'second' : 'first'} door on the ${room.side}.`,
    )
    .join(' ');
}
