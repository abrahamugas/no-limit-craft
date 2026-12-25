/*
 * The pink castles.
 *
 * What: a giant pink castle with peaked towers, a courtyard with blossom trees and a fountain, and a great
 *   hall with a throne. Pink cats live here (see entities/population.js).
 * How: buildCastle() draws it around the site's centre: outer wall and gate, corner towers, the keep with
 *   four tall spires, then the furniture. The gate faces the middle of the world.
 * Exports: buildCastle.
 * Careful: the tallest spire reaches about 60 blocks above the ground, so it only fits in big worlds.
 *   Castles are skipped when W.castles is false.
 */
import {
  PINKSTONE,
  PINKTRIM,
  PINKROOF,
  PINKFLOOR,
  PINKGLASS,
  PINKLEAF,
  LAMP,
  CHEST,
  WATER,
  GOLD,
  LOG,
} from '../../data/blocks.js';
import { brush, lib } from './shapes.js';
import { WORLD_MIDDLE } from '../sites.js';

export function buildCastle(put, site) {
  // Mirror the plan so that the gate looks towards the middle of the world.
  const facing = site.x < WORLD_MIDDLE ? 1 : -1;
  const b = brush(
    (x, y, z, block) => put(site.x + (x - site.x) * facing, y, z, block),
    site.x,
    site.y,
    site.z,
  );
  const carpet = lib('Magenta wool');
  const cushion = lib('Pink quilt');
  const marble = lib('Rose quartz tiles');

  // Courtyard.
  b.disc(0, 0, 0, 37, (x, z) => (Math.abs(z) < 3 && x > 0 ? marble : lib('Meadow grass')));
  b.box(-30, 0, -30, 30, 0, 30, (x, y, z) =>
    Math.abs(z) < 3 || Math.abs(x) < 3 ? marble : (x + z) % 11 === 0 ? PINKFLOOR : lib('Meadow grass'),
  );

  // Outer wall with a walkway and battlements.
  const onWall = (x, z) => Math.max(Math.abs(x), Math.abs(z));
  b.box(-30, 1, -30, 30, 11, 30, (x, y, z) => {
    const d = onWall(x, z);
    if (d < 28 || (d === 28 && y > 9)) {
      return 0;
    }
    if (y === 11) {
      return d === 30 && (x + z) % 2 === 0 ? PINKTRIM : 0;
    }
    if (y === 9) {
      return PINKTRIM;
    }
    return y < 9 ? (d === 29 ? 0 : PINKSTONE) : 0;
  });
  b.box(-30, 9, -30, 30, 9, 30, (x, y, z) => (onWall(x, z) >= 28 ? PINKTRIM : 0));

  // Gate.
  b.box(28, 1, -3, 30, 7, 3, (x, y, z) => (Math.abs(z) + Math.max(0, y - 4) < 4 ? 0 : PINKTRIM));
  for (const z of [-6, 6]) {
    b.tube(30, 1, z, 3, 17, PINKSTONE);
    b.cone(30, 18, z, 4.5, 11, PINKROOF);
    b.set(30, 29, z, GOLD);
  }

  // Corner towers with sharp peaks.
  for (const x of [-29, 29]) {
    for (const z of [-29, 29]) {
      b.tube(x, 1, z, 5, 24, (dx, y) =>
        y % 7 === 4 && (dx === 0 || Math.abs(dx) === 5) ? PINKGLASS : PINKSTONE,
      );
      b.disc(x, 24, z, 6, PINKTRIM);
      b.cone(x, 25, z, 6.5, 18, PINKROOF);
      b.box(x, 43, z, x, 45, z, GOLD);
      b.set(x, 12, z, LAMP);
    }
  }

  // The keep.
  b.box(-20, 0, -14, 10, 0, 14, PINKFLOOR);
  b.room(-20, 1, -14, 10, 20, 14, (x, y, z) => {
    const along = Math.abs(z) === 14 ? x + 20 : z + 14;
    if (y === 20 || y === 10) {
      return PINKTRIM;
    }
    return along % 5 === 2 && y % 10 > 2 && y % 10 < 8 ? PINKGLASS : PINKSTONE;
  });
  b.box(-19, 10, -13, 9, 10, 13, (x, y, z) => (x > -8 && Math.abs(z) < 8 ? 0 : PINKFLOOR));
  b.box(-20, 21, -14, 10, 21, 14, PINKTRIM);
  for (let rise = 0; rise < 13; rise++) {
    b.box(-20, 22 + rise, -14 + rise, 10, 22 + rise, 14 - rise, PINKROOF);
  }
  b.box(10, 1, -2, 10, 6, 2, (x, y, z) => (Math.abs(z) + Math.max(0, y - 4) < 3 ? 0 : PINKTRIM));

  // Four spires on the keep, and one giant spire in the middle.
  for (const x of [-20, 10]) {
    for (const z of [-14, 14]) {
      b.tube(x, 1, z, 4, 33, (dx, y) => (y % 8 === 5 && dx === 0 ? PINKGLASS : PINKSTONE));
      b.disc(x, 34, z, 5, PINKTRIM);
      b.cone(x, 35, z, 5.5, 17, PINKROOF);
      b.box(x, 52, z, x, 53, z, GOLD);
    }
  }
  b.tube(-8, 21, 0, 5, 19, (dx, y) => (y % 6 === 3 && dx === 0 ? PINKGLASS : PINKSTONE));
  b.disc(-8, 40, 0, 6, PINKTRIM);
  b.cone(-8, 41, 0, 6.5, 18, PINKROOF);
  b.box(-8, 59, 0, -8, 60, 0, GOLD);

  // Great hall: carpet, throne, lamps and treasure.
  b.box(-17, 0, -1, 9, 0, 1, carpet);
  b.box(-18, 1, -3, -15, 1, 3, PINKTRIM);
  b.box(-18, 2, -1, -18, 5, 1, cushion);
  b.box(-17, 2, -1, -17, 2, 1, cushion);
  b.set(-18, 6, 0, GOLD);
  for (const x of [-12, -4, 4]) {
    for (const z of [-9, 9]) {
      b.box(x, 1, z, x, 9, z, PINKTRIM);
      b.set(x, 5, z - Math.sign(z), LAMP);
    }
  }
  b.set(-16, 2, -3, CHEST);
  b.set(-16, 2, 3, CHEST);
  b.box(-19, 1, -12, -14, 1, -11, cushion);
  b.box(-19, 1, 11, -14, 1, 12, cushion);

  // Stairs to the upper floor.
  for (let i = 0; i < 10; i++) {
    b.box(-19 + i, 1, -8, -19 + i, i + 1, -7, PINKTRIM);
    b.box(-19 + i, i + 2, -8, -19 + i, 11, -7, 0);
  }
  b.set(-17, 11, 0, CHEST);

  // Fountain and blossom trees.
  b.disc(19, 1, 0, 4, (x, z) => (Math.hypot(x, z) > 3 ? PINKTRIM : WATER));
  b.box(19, 1, 0, 19, 4, 0, PINKTRIM);
  b.set(19, 5, 0, WATER);
  for (const [x, z] of [
    [20, -18],
    [20, 18],
    [4, -22],
    [4, 22],
    [-12, -22],
    [-12, 22],
    [-25, -10],
    [-25, 10],
  ]) {
    b.tree(x, z, 5, 2.6, LOG, PINKLEAF);
  }
}
