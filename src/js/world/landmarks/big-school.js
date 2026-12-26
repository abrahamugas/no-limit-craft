/*
 * The big PowerSchool.
 *
 * What: the school of worlds made since teachers came: five storeys, fifteen classrooms (one per class in
 *   data/classes.js), an entrance hall with the register, a gym with the challenge bell, and shared rooms.
 * How: buildBigSchool() draws it around the front door, with the sizes from big-school-plan.js. The front faces
 *   -z, towards spawn. SIDE_ROOMS furnishes the rooms left and right of the hall, two per storey.
 *   A site with `cellar` also gets a basement with three more classrooms, built just like the other storeys.
 *   One with `vault` has a class more in the wing of the basement (vaultClass), instead of the hall and the
 *   trophy room there, and one with `circle` another one instead of the boiler room (circleClass).
 *   Teachers are not blocks; entities/teachers.js puts them in the rooms. World version 1 keeps the small
 *   school in school.js.
 * Exports: buildBigSchool.
 * Careful: later shapes carve into earlier ones, so walls come first, then openings, then furniture. Keep the
 *   middle of each classroom free, because teachers battle there, and the way in front of the stairs.
 */
import {
  REGISTER,
  CHALLENGE,
  CHALKBOARD,
  BOOKSHELF,
  CLASSBOARD,
  GRAVELPATH,
  PORTAL,
  LAMP,
  DOOR,
  GLASS,
  LAVA,
  CHEST,
  CRYSTAL,
  FRUITS,
} from '../../data/blocks.js';
import { CLASSES } from '../../data/classes.js';
import { brush, lib } from './shapes.js';
import {
  STOREYS,
  STOREY,
  MAIN,
  WING,
  CLASS_X,
  CLASS_WALLS,
  ROOM_Z,
  STAIR,
  SIDE_ROOM,
  GYM,
  REGISTER_SPOT,
  CELLAR,
  VAULT,
  VAULT_CLASS,
  CIRCLE,
  CIRCLE_CLASS,
  classCount,
  storeyFloor,
  storeyOfClass,
  storeysOf,
} from './big-school-plan.js';

const TOP = STOREYS * STOREY;

function outerWalls(b, [x0, z0, x1, z1], { wall, trim, pillar }) {
  b.room(x0, 1, z0, x1, TOP, z1, (x, y, z) => {
    const onSide = x === x0 || x === x1;
    const along = onSide ? z - z0 : x - x0;
    const corner = onSide && (z === z0 || z === z1);
    const high = y % STOREY;
    if (corner || high === 0) {
      return trim;
    }
    if (along % 11 === 0) {
      return pillar;
    }
    const pane = along % 11;
    return high > 2 && high < 8 && pane > 2 && pane < 9 && pane !== 5 && pane !== 6 ? GLASS : wall;
  });
}

/** A roof with two sloping sides over a rectangle, filled in so that nothing inside needs drawing. */
function roofOver(b, [x0, z0, x1, z1], y, roof, trim, alongX) {
  const half = Math.floor((alongX ? z1 - z0 : x1 - x0) / 2) + 1;
  for (let rise = 0; rise * 2 <= half; rise++) {
    const inset = rise * 2 - 1;
    const block = rise ? roof : trim;
    if (alongX) {
      b.box(x0 - 1, y + rise, z0 + inset, x1 + 1, y + rise, z1 - inset, block);
    } else {
      b.box(x0 + inset, y + rise, z0 - 1, x1 - inset, y + rise, z1 + 1, block);
    }
  }
}

function stairs(b, side, storey, { step, slab, rail }) {
  const floor = storeyFloor(storey);
  const near = side * STAIR.x;
  const far = side * (STAIR.x + STAIR.wide - 1);
  const [x0, x1] = [Math.min(near, far), Math.max(near, far)];
  const inner = side * (STAIR.x - 1);
  if (storey === STOREYS - 1) {
    return;
  }
  const next = floor + STOREY;
  // The opening in the floor above, with a railing on the side you could fall from.
  b.box(x0, next - 1, STAIR.open, x1, next, STAIR.z1, 0);
  b.box(inner, next + 1, STAIR.open - 1, inner, next + 1, STAIR.z1, rail);
  b.box(x0, next + 1, STAIR.open - 1, x1, next + 1, STAIR.open - 1, rail);
  for (let i = 0; i <= STAIR.z1 - STAIR.z0; i++) {
    const z = STAIR.z0 + i;
    const y = floor + 1 + Math.floor(i / 2);
    b.box(x0, y, z, x1, y, z, i % 2 ? step : slab);
    if (y > floor + 1) {
      b.box(x0, y - 1, z, x1, y - 1, z, step);
    }
  }
}

function classroom(b, entry, index, { wall, plaster, trim }) {
  const storey = storeyOfClass(index);
  const middle = CLASS_X[index % 3];
  const y = storeyFloor(storey);
  const [z0, z1] = ROOM_Z;
  const x0 = middle - 32;
  const x1 = middle + 32;
  const accent = lib(entry.room.accent);
  const pool = lib(entry.room.pool);
  const art = lib(entry.room.art);
  const table = lib('Maple panel');
  const seat = lib('Maple slab');

  // Floor: planks with an accent border, and a rug where the battles are.
  b.box(x0, y, z0, x1, y, z1, (x, _, z) => {
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    return edge < 2 || edge === 3 ? accent : lib('Maple parquet');
  });
  b.disc(middle, y, 46, 9, (x, z) => (Math.hypot(x, z) > 7.6 ? accent : lib(entry.room.rug)));

  // The wall to the corridor: a wide doorway in the middle and accent posts.
  b.box(x0, y + 1, z0 - 1, x1, y + 8, z0 - 1, (x, high) => {
    const out = Math.abs(x - middle);
    if (out < 3 && high < y + 6) {
      return 0;
    }
    return out < 5 || out % 8 === 0 ? accent : high === y + 7 ? trim : high < y + 3 ? wall : plaster;
  });

  // The teacher's end: chalkboard, shelves and a long desk out of the way.
  b.box(middle - 9, y + 2, z1, middle + 9, y + 6, z1, (x, high) =>
    Math.abs(x - middle) === 9 || high === y + 2 || high === y + 6 ? lib('Walnut panel') : CHALKBOARD,
  );
  for (const side of [-1, 1]) {
    const from = middle + side * 12;
    b.box(Math.min(from, from + side * 5), y + 1, z1, Math.max(from, from + side * 5), y + 4, z1, BOOKSHELF);
    b.box(middle + side * 6, y + 1, z1 - 3, middle + side * 6 + side, y + 1, z1 - 2, lib('Walnut panel'));
  }
  b.set(middle + 6, y + 2, z1 - 2, LAMP);

  for (const side of [-1, 1]) {
    // Basin with something to practise with.
    const cx = middle + side * 25;
    b.box(cx - 4, y + 1, z1 - 7, cx + 4, y + 1, z1 - 2, accent);
    b.box(cx - 3, y + 1, z1 - 6, cx + 3, y + 1, z1 - 3, pool);
    if (pool === LAVA) {
      b.box(cx - 3, y + 2, z1 - 6, cx + 3, y + 2, z1 - 3, GLASS);
    }
    for (const dx of [-4, 4]) {
      b.box(cx + dx, y + 2, z1 - 7, cx + dx, y + 3, z1 - 7, accent);
      b.set(cx + dx, y + 4, z1 - 7, art);
    }
    // Desks in rows, all outside the battle rug.
    for (let row = 0; row < 3; row++) {
      for (let place = 0; place < 3; place++) {
        const x = middle + side * (14 + place * 5);
        const z = z0 + 4 + row * 5;
        b.box(Math.min(x, x + side), y + 1, z, Math.max(x, x + side), y + 1, z, table);
        b.set(x, y + 1, z - 1, seat);
      }
    }
    // Two pillars that carry the ceiling lamps.
    b.box(middle + side * 12, y + 1, z1 - 9, middle + side * 12, y + 8, z1 - 9, accent);
  }
  for (const dx of [-24, -12, 0, 12, 24]) {
    b.set(middle + dx, y + 8, 40, LAMP);
    b.set(middle + dx, y + 8, 52, LAMP);
  }
}

/** Every shared room gets a brush whose x 0 is its middle, y 0 its floor and z 0 its front wall. Free: -8..8, 0..19. */
const SIDE_ROOMS = [
  // Ground floor: canteen, and the gym.
  function canteen(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Red checks'));
    for (const z of [3, 8, 13]) {
      for (const x of [-5, 1]) {
        b.box(x, 1, z, x + 4, 1, z, lib('Oakheart panel'));
        b.box(x, 1, z - 1, x + 4, 1, z - 1, lib('Oakheart slab'));
        b.box(x, 1, z + 1, x + 4, 1, z + 1, lib('Oakheart slab'));
      }
    }
    b.box(-7, 1, 18, 7, 1, 18, lib('Steel tiles'));
    FRUITS.slice(0, 6).forEach((fruit, i) => b.set(-6 + i * 2, 2, 18, fruit));
  },
  function gym(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Maple parquet'));
    b.box(-2, 0, 17, 2, 1, 19, lib('Marble tiles'));
    b.set(0, 2, 18, CHALLENGE);
    b.set(-7, 1, 18, CHEST);
    b.set(7, 1, 18, CHEST);
  },
  // First floor: library and art room.
  function library(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Walnut parquet'));
    for (const z of [2, 6, 10, 14]) {
      b.box(-7, 1, z, -2, 4, z, BOOKSHELF);
      b.box(2, 1, z, 7, 4, z, BOOKSHELF);
    }
    b.box(-4, 1, 18, 4, 1, 18, lib('Walnut panel'));
    b.set(0, 2, 18, LAMP);
  },
  function artRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Ivory checks'));
    ['Red', 'Orange', 'Yellow', 'Lime', 'Teal', 'Blue', 'Purple', 'Pink'].forEach((dye, i) => {
      const x = -7 + (i % 4) * 4 + (i % 4 > 1 ? 2 : 0);
      const z = i < 4 ? 5 : 13;
      b.box(x, 1, z, x, 3, z, lib('Birchwood beam'));
      b.box(x, 2, z, x, 3, z, lib(dye + ' concrete'));
    });
  },
  // Second floor: greenhouse and music room.
  function greenhouse(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Meadow grass'));
    b.box(-1, 0, 0, 1, 0, 19, GRAVELPATH);
    FRUITS.slice(4, 12).forEach((fruit, i) => {
      const x = i % 2 ? 5 : -5;
      const z = 2 + Math.floor(i / 2) * 5;
      b.box(x - 1, 1, z, x + 1, 1, z + 1, lib('Flowering hedge'));
      b.set(x, 2, z, fruit);
    });
  },
  function musicRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Cherrywood parquet'));
    b.box(-6, 0, 12, 6, 1, 19, lib('Cherrywood planks'));
    b.box(-3, 2, 15, 2, 3, 16, lib('Ebony panel'));
    b.box(-3, 2, 14, 2, 2, 14, lib('White concrete'));
    for (const x of [-6, -5, 5, 6]) {
      b.box(x, 2, 18, x, 4 + (Math.abs(x) % 2), 18, lib('Brass plate'));
    }
  },
  // Third floor: map room and workshop.
  function mapRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Teak parquet'));
    b.box(-5, 1, 6, 5, 1, 13, (x, _, z) => {
      const land = Math.sin(x * 0.9) + Math.cos(z * 1.1) > 0.2;
      return lib(land ? 'Green concrete' : 'Blue concrete');
    });
    b.box(-7, 2, 19, 7, 5, 19, lib('Ivory canvas'));
  },
  function workshop(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Gray concrete'));
    for (const z of [4, 10]) {
      b.box(-6, 1, z, -2, 1, z + 1, lib('Hickory planks'));
      b.box(2, 1, z, 6, 1, z + 1, lib('Hickory planks'));
    }
    b.box(-7, 1, 18, 7, 2, 18, lib('Oakheart crate'));
    b.set(-4, 2, 4, lib('Iron ingot stack'));
    b.set(4, 2, 10, lib('Copper ingot stack'));
  },
  // Top floor: star room and the teachers' room.
  function starRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Navy concrete'));
    b.box(0, 1, 9, 0, 3, 10, lib('Brass plate'));
    b.box(0, 4, 8, 0, 4, 12, lib('Brass plate'));
    for (const [x, z] of [
      [-6, 3],
      [5, 5],
      [-4, 15],
      [6, 16],
      [-7, 10],
    ]) {
      b.set(x, 7, z, lib('Stargem cluster'));
    }
  },
  function teachersRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Oakheart herringbone floor'));
    b.box(-4, 0, 5, 4, 0, 14, lib('Forest wool'));
    b.box(-3, 1, 9, 3, 1, 10, lib('Walnut panel'));
    for (const z of [7, 12]) {
      b.box(-3, 1, z, 3, 1, z, lib('Forest quilt'));
    }
    b.box(-7, 1, 18, 7, 1, 18, lib('Walnut panel'));
    b.set(-6, 2, 18, LAMP);
  },
  // Basement: boiler room and trophy room. These two stay last, see wingStorey().
  function boilerRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Gray concrete'));
    for (const x of [-5, 0, 5]) {
      b.box(x - 1, 1, 14, x + 1, 4, 16, lib('Copper plate'));
      b.box(x, 5, 15, x, 7, 15, lib('Steel tiles'));
      b.set(x, 2, 13, LAMP);
    }
    b.box(-7, 7, 15, 7, 7, 15, lib('Copper plate'));
    b.box(-7, 1, 4, -4, 2, 6, lib('Oakheart crate'));
  },
  function trophyRoom(b) {
    b.box(-8, 0, 0, 8, 0, 19, lib('Walnut parquet'));
    for (const z of [4, 9, 14]) {
      for (const x of [-5, 0, 5]) {
        b.set(x, 1, z, lib('Marble pillar'));
        b.set(x, 2, z, lib(x ? 'Brass plate' : 'Pure gold trim'));
      }
    }
    b.box(-7, 1, 19, 7, 4, 19, BOOKSHELF);
  },
];

/**
 * The class under the entrance hall, entered from the corridor behind it: a dark observatory with a brass model of the
 * planets under the ceiling, and benches full of flasks.
 */
function vaultClass(b, entry, { wall, plaster, trim, pillar }) {
  const y = storeyFloor(CELLAR);
  const { x0, x1, z0, z1, x: middle, z: centre } = VAULT;
  const accent = lib(entry.room.accent);
  const art = lib(entry.room.art);
  const brass = lib('Brass plate');
  const bench = lib('Walnut panel');
  const side = (_, high) => (high === y + 7 ? trim : high < y + 3 ? wall : plaster);

  b.box(x0, y, z0, x1, y, z1, (x, _, z) => {
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    return edge < 1 || edge === 2 ? accent : lib('Navy concrete');
  });
  b.disc(middle, y, centre, 9, (x, z) => (Math.hypot(x, z) > 7.6 ? brass : lib(entry.room.rug)));
  // The rest of the hall is closed off. What is on the other side keeps its door to the stairs.
  b.box(x0 - 1, y + 1, z0, x0 - 1, y + 8, z1, side);
  b.box(x1 + 1, y + 1, z0, x1 + 1, y + 8, z1, side);
  b.box(x0 - 1, y + 1, WING[3], x1 + 1, y + 8, WING[3], (x, high) => {
    const out = Math.abs(x - middle);
    if (out < 3 && high < y + 6) {
      return 0;
    }
    return out < 5 ? accent : (x - middle) % 11 === 0 ? pillar : side(x, high);
  });

  // The teacher's end.
  b.box(middle - 8, y + 2, z0, middle + 8, y + 6, z0, (x, high) =>
    Math.abs(x - middle) === 8 || high === y + 2 || high === y + 6 ? bench : CHALKBOARD,
  );
  b.box(x0, y + 1, z0, x0 + 6, y + 5, z0, BOOKSHELF);
  b.box(x1 - 6, y + 1, z0, x1, y + 5, z0, BOOKSHELF);

  // Benches with flasks along the right wall, desks on the left.
  const flasks = ['Lime', 'Pink', 'Teal', 'Orange', 'Purple', 'Yellow'].map((dye) =>
    lib(dye + ' stained glass'),
  );
  b.box(x1 - 2, y + 1, 5, x1 - 1, y + 1, 21, bench);
  for (let i = 0; i < 9; i++) {
    b.set(x1 - 1 - (i % 2), y + 2, 5 + i * 2, i === 4 ? LAMP : flasks[i % flasks.length]);
  }
  for (const z of [6, 11, 16, 21]) {
    b.box(x0 + 3, y + 1, z, x0 + 6, y + 1, z, lib('Maple panel'));
    b.box(x0 + 3, y + 1, z + 1, x0 + 6, y + 1, z + 1, lib('Maple slab'));
  }
  for (const x of [x0 + 1, x1 - 1]) {
    b.set(x, y + 1, z1 - 1, pillar);
    b.set(x, y + 2, z1 - 1, art);
  }

  // The planets: a lamp in the middle, two rings and a ball on each.
  b.set(middle, y + 7, centre, LAMP);
  b.set(middle, y + 8, centre, brass);
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    for (const [reach, high] of [
      [3, 7],
      [6, 8],
    ]) {
      b.set(
        middle + Math.round(Math.cos(angle) * reach),
        y + high,
        centre + Math.round(Math.sin(angle) * reach),
        brass,
      );
    }
  }
  b.set(middle + 3, y + 7, centre, lib('Amethyst cluster'));
  b.set(middle - 6, y + 7, centre, lib('Orange concrete'));
  b.set(middle, y + 7, centre + 6, lib('Teal concrete'));
  for (const x of [x0 + 3, x1 - 3]) {
    for (const z of [5, 13, 21]) {
      b.set(x, y + 8, z, LAMP);
    }
  }
  b.set(middle, y + 8, 3, LAMP);
  b.set(middle, y + 8, 23, LAMP);
}

/**
 * The class at the foot of the stairs, next to the vault: a workshop with a big circle of gold in the floor, and along
 * the walls pairs of things to turn into each other.
 */
function circleClass(b, entry, { wall, plaster, trim, pillar }) {
  const y = storeyFloor(CELLAR);
  const { x0, x1, z0, z1, x: middle, z: centre } = CIRCLE;
  const accent = lib(entry.room.accent);
  const gold = lib(entry.room.pool);
  const bench = lib('Walnut panel');
  const side = (_, high) => (high === y + 7 ? trim : high < y + 3 ? wall : plaster);

  b.box(x0, y, z0, x1, y, z1, (x, _, z) => {
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    return edge < 1 ? accent : lib('Raw duskstone');
  });
  // Two rings, a square standing on its corner between them, and a cross of dots inside.
  b.disc(middle, y, centre, 9, (x, z) => {
    const far = Math.hypot(x, z);
    const isLine =
      Math.abs(far - 8.5) < 0.6 || Math.abs(Math.abs(x) + Math.abs(z) - 8) < 0.5 || Math.abs(far - 3) < 0.5;
    const isDot = (x === 0 || z === 0) && Math.abs(far - 5.5) < 0.6;
    return isLine || isDot || far < 0.5 ? gold : lib(entry.room.rug);
  });

  b.box(x0 - 1, y + 1, z0, x0 - 1, y + 8, z1, side);
  b.box(x0 - 1, y + 1, WING[3], x1 + 1, y + 8, WING[3], (x, high) => {
    const out = Math.abs(x - middle);
    if (out < 3 && high < y + 6) {
      return 0;
    }
    return out < 5 ? accent : side(x, high);
  });

  // The teacher's end.
  b.box(middle - 7, y + 2, z0, middle + 7, y + 6, z0, (x, high) =>
    Math.abs(x - middle) === 7 || high === y + 2 || high === y + 6 ? bench : CHALKBOARD,
  );
  b.box(x0, y + 1, z0, x0 + 3, y + 5, z0, BOOKSHELF);
  b.box(x1 - 3, y + 1, z0, x1, y + 5, z0, BOOKSHELF);

  // Something, and what it became, on benches along both walls.
  const pairs = [
    [lib('Raw granite'), lib('Iron ingot stack')],
    [lib('Oakheart log'), lib('Oakheart crate')],
    [lib('Raw duskstone'), lib('Copper ingot stack')],
    [GLASS, CRYSTAL],
  ];
  for (const x of [x0, x1]) {
    pairs.forEach(([before, after], i) => {
      const z = 4 + i * 5;
      b.box(x, y + 1, z, x, y + 1, z + 2, bench);
      b.set(x, y + 2, z, before);
      b.set(x, y + 2, z + 2, after);
    });
  }
  for (const x of [x0, x1]) {
    b.box(x, y + 1, z1, x, y + 7, z1, pillar);
  }

  // Lamps around the circle, hanging from a ring of brass.
  for (let i = 0; i < 56; i++) {
    const angle = (i / 56) * Math.PI * 2;
    b.set(middle + Math.round(Math.cos(angle) * 8), y + 8, centre + Math.round(Math.sin(angle) * 8), accent);
  }
  for (const [dx, dz] of [
    [-8, 0],
    [8, 0],
    [0, -8],
    [0, 8],
    [0, 0],
  ]) {
    b.set(middle + dx, y + 8, centre + dz, LAMP);
  }
  for (const x of [x0 + 2, x1 - 2]) {
    for (const z of [3, 23]) {
      b.set(x, y + 8, z, LAMP);
    }
  }
}

/** The class board, where you pick a class to go to. */
function classBoard(b, y, z) {
  b.box(-6, y + 1, z, -4, y + 1, z, lib('Walnut panel'));
  b.box(-6, y + 2, z, -4, y + 3, z, CLASSBOARD);
}

function wingStorey(put, site, b, storey, { plaster, wall, trim, pillar }) {
  const y = storeyFloor(storey);
  const [near, far, z0, z1] = SIDE_ROOM;
  const isVault = site.vault && storey === CELLAR;
  const isCircle = site.circle && storey === CELLAR;
  for (const side of [-1, 1]) {
    const isClass = side > 0 ? isVault : isCircle;
    for (const z of [5, 14]) {
      b.set(side * (isCircle && side < 0 ? 36 : 34), y + 8, z, LAMP);
    }
    if (isClass) {
      continue;
    }
    const x0 = side * near;
    const x1 = side * far;
    const [low, high] = [Math.min(x0, x1), Math.max(x0, x1)];
    // Walls around the room, with a doorway to the hall.
    b.box(side * (near - 1), y + 1, z0, side * (near - 1), y + 8, z1 + 1, (_, dy, z) =>
      Math.abs(z - 10) < 2 && dy < y + 5 ? 0 : dy === y + 7 ? trim : plaster,
    );
    b.box(side * (far + 1), y + 1, z0, side * (far + 1), y + 8, z1 + 1, wall);
    b.box(low, y + 1, z1 + 1, high, y + 8, z1 + 1, (x, dy) =>
      Math.abs(x - side * 20) < 2 && dy < y + 5 ? 0 : dy === y + 7 ? trim : plaster,
    );
    // Counted from the end for the basement, which is storey -1.
    SIDE_ROOMS.at(storey * 2 + (side > 0 ? 1 : 0))(brush(put, site.x + side * 20, site.y + y, site.z + z0));
    for (const z of [5, 14]) {
      b.set(side * 20, y + 8, z, LAMP);
    }
  }
  // Out of the stairs to the corridor.
  for (const side of [-1, 1]) {
    const from = side * (isCircle && side < 0 ? 36 : 30);
    b.box(Math.min(from, side * 40), y + 1, WING[3], Math.max(from, side * 40), y + 7, WING[3], 0);
  }
  if (isVault) {
    vaultClass(b, CLASSES[VAULT_CLASS], { wall, plaster, trim, pillar });
    if (isCircle) {
      circleClass(b, CLASSES[CIRCLE_CLASS], { wall, plaster, trim, pillar });
    }
    classBoard(b, y, WING[3] + 1);
    return;
  }
  // Hall: carpet, lamps and pillars. The back opens to the corridor.
  b.box(-2, y, 1, 2, y, WING[3] + 6, lib('Crimson wool'));
  for (const side of [-1, 1]) {
    for (const z of [7, 15]) {
      b.box(side * 8, y + 1, z, side * 8, y + 8, z, pillar);
    }
    b.set(side * 5, y + 8, 11, LAMP);
  }
  b.set(0, y + 8, 18, LAMP);
  b.box(-10, y + 1, WING[3], 10, y + 7, WING[3], 0);
  for (const side of [-1, 1]) {
    b.box(side * 10, y + 1, WING[3], side * 10, y + 8, WING[3], pillar);
  }
  classBoard(b, y, 21);
}

/** Dig out the basement: walls without windows, a floor, and a ceiling under the ground floor. */
function cellar(b, { wall, trim, pillar }, floor, ceiling) {
  const y = storeyFloor(CELLAR);
  for (const [x0, z0, x1, z1] of [MAIN, WING]) {
    b.room(x0, y + 1, z0, x1, -1, z1, (x, high, z) => {
      const along = x === x0 || x === x1 ? z - z0 : x - x0;
      return high === y + STOREY - 1 ? trim : along % 11 === 0 ? pillar : wall;
    });
    b.box(x0, y, z0, x1, y, z1, floor);
    b.box(x0 + 1, -1, z0 + 1, x1 - 1, -1, z1 - 1, ceiling);
  }
}

export function buildBigSchool(put, site) {
  const b = brush(put, site.x, site.y, site.z);
  const blocks = {
    wall: lib('Limestone bricks'),
    trim: lib('Bluestone panel'),
    pillar: lib('Marble pillar'),
    plaster: lib('Ivory plaster'),
    step: lib('Marble tiles'),
    slab: lib('Marble slab'),
    rail: lib('Bronze grate'),
  };
  const roof = lib('Navy roof tiles');
  const floor = lib('Marble checks');
  const ceiling = lib('White plaster');

  // Path from spawn, floors and walls.
  b.box(-2, 0, -22, 2, 0, -1, GRAVELPATH);
  outerWalls(b, MAIN, blocks);
  outerWalls(b, WING, blocks);
  if (site.cellar) {
    cellar(b, blocks, floor, ceiling);
  }
  for (let storey = 0; storey <= STOREYS; storey++) {
    const y = storeyFloor(storey);
    // The ends of the floors stay hidden behind the walls.
    const out = storey ? 0 : 1;
    b.box(MAIN[0] + 1 - out, y, MAIN[1] + 1, MAIN[2] - 1 + out, y, MAIN[3] - 1 + out, floor);
    b.box(WING[0] + 1 - out, y, WING[1] + 1 - out, WING[2] - 1 + out, y, MAIN[1], floor);
    if (storey) {
      // A plain ceiling, so that nobody sees the rugs of the class above.
      b.box(MAIN[0] + 1, y - 1, MAIN[1] + 1, MAIN[2] - 1, y - 1, MAIN[3] - 1, ceiling);
      b.box(WING[0] + 1, y - 1, WING[1] + 1, WING[2] - 1, y - 1, MAIN[1], ceiling);
    }
  }
  roofOver(b, MAIN, TOP + 1, roof, blocks.trim, true);
  roofOver(b, [WING[0], WING[1], WING[2], MAIN[1] + 8], TOP + 1, roof, blocks.trim, false);

  // Classrooms along the corridor.
  const storeys = storeysOf(site);
  for (const storey of storeys) {
    const y = storeyFloor(storey);
    for (const x of CLASS_WALLS) {
      b.box(x, y + 1, ROOM_Z[0] - 1, x, y + 8, ROOM_Z[1], (_, high) =>
        high === y + 7 ? blocks.trim : high < y + 3 ? blocks.wall : blocks.plaster,
      );
    }
    for (let x = -90; x <= 90; x += 15) {
      b.set(x, y + 8, 30, LAMP);
    }
    wingStorey(put, site, b, storey, blocks);
  }
  // The ones after these are part of the wing.
  CLASSES.slice(0, Math.min(VAULT_CLASS, classCount(site))).forEach((entry, index) =>
    classroom(b, entry, index, blocks),
  );
  for (const storey of storeys) {
    stairs(b, -1, storey, blocks);
    stairs(b, 1, storey, blocks);
  }

  // Porch and front doors.
  for (const x of [-8, -4, 4, 8]) {
    b.box(x, 1, -3, x, 7, -3, blocks.pillar);
  }
  b.box(-9, 0, -3, 9, 0, -1, floor);
  b.box(-10, 8, -4, 10, 8, -1, blocks.trim);
  b.box(-9, 9, -3, 9, 9, -1, roof);
  b.box(-2, 1, 0, 2, 4, 0, blocks.trim);
  b.box(-1, 1, 0, 1, 2, 0, DOOR);
  b.box(-1, 3, 0, 1, 3, 0, GLASS);

  // Front desk: the register is the first thing you meet.
  const { x, y, z } = REGISTER_SPOT;
  const desk = lib('Walnut panel');
  b.box(x - 3, y, z, x + 3, y, z, desk);
  b.box(x - 3, y, z + 1, x - 3, y, z + 1, desk);
  b.box(x + 3, y, z + 1, x + 3, y, z + 1, desk);
  b.set(x, y, z, REGISTER);
  b.set(x - 3, y + 1, z, LAMP);
  b.set(x + 3, y + 1, z, LAMP);
  b.box(GYM.x - 1, GYM.y - 1, GYM.z, GYM.x + 1, GYM.y - 1, GYM.z, lib('Yellow concrete'));

  // Bell tower where the wing meets the main block, and a small turret at each end.
  b.room(-4, TOP + 4, 22, 4, TOP + 12, 30, (tx, ty, tz) => {
    const open = ty > TOP + 7 && ty < TOP + 12 && (Math.abs(tx) < 3 || Math.abs(tz - 26) < 3);
    return open ? 0 : blocks.wall;
  });
  b.box(-4, TOP + 7, 22, 4, TOP + 7, 30, blocks.trim);
  b.set(0, TOP + 9, 26, CRYSTAL);
  b.cone(0, TOP + 13, 26, 6, 5, roof);
  for (const tx of [MAIN[0] + 3, MAIN[2] - 3]) {
    b.tube(tx, TOP + 1, MAIN[1] + 3, 4, 7, blocks.wall);
    b.cone(tx, TOP + 8, MAIN[1] + 3, 5, 9, roof);
  }

  // Portal arch and fruit trees in the yard.
  b.box(33, 0, -8, 37, 0, -4, lib('Duskstone paving'));
  b.box(33, 1, -6, 33, 5, -6, lib('Duskstone pillar'));
  b.box(37, 1, -6, 37, 5, -6, lib('Duskstone pillar'));
  b.box(33, 6, -6, 37, 6, -6, lib('Carved duskstone'));
  b.box(34, 1, -6, 36, 5, -6, PORTAL);
  FRUITS.slice(0, 4).forEach((fruit, i) => {
    const tx = -38 + i * 6;
    b.tree(tx, -6, 3, 1.5, lib('Applewood log'), lib('Oakheart leaves'));
    b.set(tx, 3, -8, fruit);
    b.set(tx + 1, 3, -8, fruit);
  });
}
