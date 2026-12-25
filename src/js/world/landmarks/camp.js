/*
 * The giant camps.
 *
 * What: a big campsite: tents, a main campfire with log seats, cabins, a watchtower, a pond with a dock and
 *   canoe, picnic tables, an archery range, a climbing wall, hammocks and supply chests.
 * How: buildCamp() draws it around the site's centre. Supply chests are filled with camping gear when
 *   somebody opens them (ui/chest.js looks at which site a chest stands in).
 * Exports: buildCamp.
 */
import {
  CAMPFIRE,
  LANTERN,
  CANVAS_TAN,
  CANVAS_GREEN,
  CANVAS_RED,
  GRAVELPATH,
  CHEST,
  WATER,
  DOOR,
  GLASS,
  FRUITS,
} from '../../data/blocks.js';
import { brush, lib } from './shapes.js';

export function buildCamp(put, site) {
  const b = brush(put, site.x, site.y, site.z);
  const log = lib('Pinewood log');
  const beam = lib('Pinewood beam');
  const plank = lib('Pinewood planks');
  const slab = lib('Pinewood slab');
  const roof = lib('Cedar shingles');
  const quilt = [lib('Red quilt'), lib('Blue quilt'), lib('Green quilt'), lib('Amber quilt')];

  b.disc(0, 0, 0, 31, (x, z) => {
    const ring = Math.hypot(x, z);
    const onPath = Math.abs(x) < 2 || Math.abs(z) < 2 || Math.abs(ring - 15) < 1.2;
    return onPath || ring < 7 ? GRAVELPATH : lib('Meadow grass');
  });

  // Main fire with two rings of log seats.
  b.disc(0, 0, 0, 2, lib('Cobbled basalt'));
  for (const [x, z] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    b.set(x, 1, z, CAMPFIRE);
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    if (i % 4) {
      b.set(Math.cos(angle) * 5, 1, Math.sin(angle) * 5, slab);
    }
  }

  // Ridge tents in a circle, each with a bed, a lantern and some with a supply chest.
  const tent = (cx, cz, canvas, bed, withChest) => {
    for (let z = -3; z <= 3; z++) {
      for (let side = 0; side <= 3; side++) {
        b.set(cx - 3 + side, side + 1, cz + z, canvas);
        b.set(cx + 3 - side, side + 1, cz + z, canvas);
      }
    }
    for (let x = -2; x <= 2; x++) {
      for (let y = 1; y < 4 - Math.abs(x) + 0; y++) {
        b.set(cx + x, y, cz + 3, canvas);
      }
    }
    b.box(cx - 2, 0, cz - 2, cx + 2, 0, cz + 2, lib('Tan wool'));
    b.box(cx + 1, 1, cz, cx + 1, 1, cz + 2, bed);
    b.set(cx - 1, 1, cz + 2, LANTERN);
    if (withChest) {
      b.set(cx - 1, 1, cz + 1, CHEST);
    }
  };
  const canvases = [CANVAS_TAN, CANVAS_GREEN, CANVAS_RED];
  const tentSpots = [
    [-9, 10],
    [9, 10],
    [-19, 6],
    [19, 7],
    [-8, 21],
    [8, 22],
    [-18, 17],
    [18, 18],
  ];
  tentSpots.forEach(([x, z], i) => tent(x, z, canvases[i % 3], quilt[i % 4], i % 2 === 0));

  // Two cabins.
  const cabin = (cx, cz) => {
    b.box(cx - 4, 0, cz - 3, cx + 4, 0, cz + 3, plank);
    b.room(cx - 4, 1, cz - 3, cx + 4, 4, cz + 3, (x, y, z) =>
      y === 2 && (Math.abs(x - cx) === 2 || Math.abs(x - cx) === 4) && Math.abs(z - cz) !== 3 ? GLASS : beam,
    );
    for (let rise = 0; rise < 4; rise++) {
      b.box(cx - 5, 5 + rise, cz - 4 + rise, cx + 5, 5 + rise, cz + 4 - rise, roof);
    }
    b.box(cx, 1, cz + 3, cx, 2, cz + 3, DOOR);
    b.box(cx - 3, 1, cz - 2, cx - 2, 1, cz - 2, quilt[0]);
    b.box(cx + 2, 1, cz - 2, cx + 3, 1, cz - 2, quilt[1]);
    b.set(cx, 1, cz - 2, CHEST);
    b.set(cx, 4, cz, LANTERN);
  };
  cabin(-12, -20);
  cabin(1, -24);

  // Watchtower with a ladder of steps around it.
  for (const x of [15, 19]) {
    for (const z of [-23, -19]) {
      b.box(x, 1, z, x, 13, z, log);
    }
  }
  b.box(14, 12, -24, 20, 12, -18, plank);
  b.box(14, 13, -24, 20, 13, -18, (x, y, z) =>
    x === 14 || x === 20 || z === -24 || z === -18 ? lib('Pinewood lattice') : 0,
  );
  b.box(14, 17, -24, 20, 17, -18, roof);
  for (const x of [14, 20]) {
    for (const z of [-24, -18]) {
      b.box(x, 13, z, x, 16, z, log);
    }
  }
  const around = [];
  for (let i = 0; i < 7; i++) {
    around.push([13 + i, -17]);
  }
  for (let i = 1; i < 6; i++) {
    around.push([21, -17 - i]);
  }
  around.forEach(([x, z], i) => b.box(x, 1, z, x, i + 1, z, i % 3 ? plank : log));
  b.box(20, 13, -22, 20, 14, -21, 0);
  b.set(17, 13, -23, CHEST);

  // Pond with a dock and a canoe.
  b.disc(23, 0, -4, 6.5, (x, z) => (Math.hypot(x, z) > 5.6 ? lib('White sand') : WATER));
  b.disc(23, -1, -4, 5.5, WATER);
  b.box(15, 0, -4, 21, 0, -3, plank);
  b.box(23, 0, -7, 27, 0, -7, lib('Cedar planks'));
  b.set(22, 1, -7, lib('Cedar planks'));
  b.set(28, 1, -7, lib('Cedar planks'));

  // Picnic tables.
  for (const [x, z] of [
    [-22, -6],
    [-16, -6],
    [-22, -11],
  ]) {
    b.box(x - 1, 1, z, x + 1, 1, z, plank);
    b.box(x - 1, 1, z - 1, x + 1, 1, z - 1, slab);
    b.box(x - 1, 1, z + 1, x + 1, 1, z + 1, slab);
    b.set(x, 2, z, LANTERN);
  }

  // Archery targets, climbing wall and hammocks.
  for (const x of [-27, -24, -21]) {
    b.box(x, 1, 24, x, 2, 24, lib('Hay'));
    b.set(x, 2, 23, lib('Red glazed tiles'));
  }
  b.box(24, 1, 12, 28, 8, 13, (x, y, z) =>
    z === 12 && (x * 3 + y * 5) % 7 === 0 ? lib('Orange terracotta') : lib('Raw granite'),
  );
  for (const z of [-14, -16]) {
    b.box(-28, 1, z, -28, 3, z, log);
    b.box(-24, 1, z, -24, 3, z, log);
    b.box(-27, 2, z, -25, 2, z, quilt[z === -14 ? 2 : 3]);
  }

  // Flagpole, pines and a fruit bush.
  b.box(5, 1, -9, 5, 9, -9, lib('Birchwood log'));
  b.box(6, 8, -9, 8, 9, -9, lib('Orange wool'));
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + 0.1;
    const x = Math.round(Math.cos(angle) * 30);
    const z = Math.round(Math.sin(angle) * 30);
    if (Math.abs(z) < 4 || Math.abs(x) < 4) {
      continue;
    }
    b.cone(x, 4, z, 2.6, 8, lib('Pine needles'));
    b.box(x, 1, z, x, 6, z, log);
  }
  b.set(-4, 1, -8, FRUITS[9]);
  b.set(-5, 1, -8, FRUITS[10]);
}
