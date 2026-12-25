/*
 * The PowerSchool.
 *
 * What: the school near spawn: a front desk with the register, four element halls, a gym with the
 *   challenge bell, and a portal in the yard.
 * How: buildSchool() draws it around the site's centre. The front faces -z, towards spawn. Using the
 *   register opens ui/power-register.js, and using the bell opens ui/challenge-screen.js.
 * Exports: buildSchool, SCHOOL_GYM.
 */
import {
  REGISTER,
  CHALLENGE,
  CHALKBOARD,
  BOOKSHELF,
  GRAVELPATH,
  PORTAL,
  LAMP,
  DOOR,
  GLASS,
  LAVA,
  ICE,
  WATER,
  CRYSTAL,
  CHEST,
  FRUITS,
} from '../../data/blocks.js';
import { brush, lib } from './shapes.js';

/** Middle of the gym floor, relative to the site's centre. */
export const SCHOOL_GYM = { x: 0, y: 1, z: 8 };

export function buildSchool(put, site) {
  const b = brush(put, site.x, site.y, site.z);
  const wall = lib('Limestone bricks');
  const trim = lib('Bluestone panel');
  const floor = lib('Marble checks');
  const pillar = lib('Marble pillar');
  const roof = lib('Navy roof tiles');
  const desk = lib('Walnut panel');
  const carpet = lib('Crimson wool');

  // Path from spawn and the front yard.
  b.box(-2, 0, -40, 2, 0, -13, GRAVELPATH);
  b.box(-17, 0, -14, 17, 0, 17, floor);

  // Main building, two storeys high with tall windows.
  b.room(-17, 1, -11, 17, 8, 17, (x, y, z) => {
    const corner = Math.abs(x) === 17 && (z === -11 || z === 17);
    const along = Math.abs(x) === 17 ? z + 11 : x + 17;
    if (corner || y === 8) {
      return trim;
    }
    return along % 4 === 2 && y > 2 && y < 7 ? GLASS : wall;
  });
  for (let rise = 0; rise < 7; rise++) {
    b.box(-18 + rise * 2, 9 + rise, -12, 18 - rise * 2, 9 + rise, 18, roof);
  }

  // Porch with pillars and a wide doorway.
  for (const x of [-8, -4, 4, 8]) {
    b.box(x, 1, -14, x, 7, -14, pillar);
  }
  b.box(-9, 8, -15, 9, 8, -11, trim);
  b.box(-1, 1, -11, 1, 3, -11, 0);
  b.box(0, 1, -11, 0, 2, -11, DOOR);
  b.box(-1, 1, -11, -1, 3, -11, trim);
  b.box(1, 1, -11, 1, 3, -11, trim);

  // Front desk: the register is the first thing you meet.
  b.box(-1, 0, -10, 1, 0, 16, carpet);
  b.box(-3, 1, -6, 3, 1, -6, desk);
  b.set(0, 1, -6, REGISTER);
  b.set(-3, 2, -6, LAMP);
  b.set(3, 2, -6, LAMP);
  b.box(-3, 1, -5, -3, 1, -5, desk);
  b.box(3, 1, -5, 3, 1, -5, desk);

  // Element halls along both sides.
  const hall = (side, z0, z1, feature, accent) => {
    const near = side * 7;
    const far = side * 16;
    const [x0, x1] = side < 0 ? [far, near] : [near, far];
    b.box(near, 1, z0, near, 5, z1, (x, y, z) => (z === Math.round((z0 + z1) / 2) && y < 4 ? 0 : wall));
    b.box(x0, 1, z1, x1, 5, z1, wall);
    b.box(x0, 0, z0, x1, 0, z1 - 1, accent);
    b.box(side * 13, 0, z0 + 1, side * 15, 0, z1 - 2, feature);
    b.box(side * 11, 3, z1 - 1, side * 13, 4, z1 - 1, CHALKBOARD);
    b.box(side * 9, 1, z1 - 1, side * 10, 3, z1 - 1, BOOKSHELF);
    b.set(side * 12, 5, z0 + 2, LAMP);
  };
  hall(-1, -10, -3, LAVA, lib('Lava rock tiles'));
  hall(1, -10, -3, ICE, lib('Moonstone tiles'));
  hall(-1, -2, 5, WATER, lib('Seastone tiles'));
  hall(1, -2, 5, lib('Thick moss with roots'), lib('Mosslime paving'));

  // Gym: open hall at the back with the challenge bell.
  b.box(-16, 0, 6, 16, 0, 16, lib('Maple parquet'));
  b.box(-2, 0, 14, 2, 1, 16, lib('Marble tiles'));
  b.set(0, 2, 15, CHALLENGE);
  for (const x of [-12, -6, 6, 12]) {
    b.set(x, 7, 11, LAMP);
  }
  b.set(-15, 1, 15, CHEST);
  b.set(15, 1, 15, CHEST);

  // Bell tower over the desk.
  b.room(-3, 14, -6, 3, 20, 0, (x, y) => (y > 16 && y < 20 && Math.abs(x) < 2 ? 0 : wall));
  b.set(0, 18, -3, CRYSTAL);
  b.cone(0, 21, -3, 4, 7, roof);

  // Portal arch and fruit trees in the yard.
  b.box(18, 0, -18, 22, 0, -14, lib('Duskstone paving'));
  b.box(18, 1, -16, 18, 5, -16, lib('Duskstone pillar'));
  b.box(22, 1, -16, 22, 5, -16, lib('Duskstone pillar'));
  b.box(18, 6, -16, 22, 6, -16, lib('Carved duskstone'));
  b.box(19, 1, -16, 21, 5, -16, PORTAL);
  FRUITS.slice(0, 4).forEach((fruit, i) => {
    const x = -20 + i * 3;
    b.tree(x, -17, 3, 1.5, lib('Applewood log'), lib('Oakheart leaves'));
    b.set(x, 3, -19, fruit);
    b.set(x + 1, 3, -19, fruit);
  });
}
