/*
 * The floor plan of the PowerSchool.
 *
 * What: every size and place in the big school, as numbers. Nothing is built here.
 * How: positions count from the front door: x sideways, z away from spawn, y 0 is the ground floor's floor
 *   block. The building is a long main block with three classrooms on each of its five storeys, and a wing
 *   in front of it with the entrance hall, the stairs and the shared rooms.
 *     classSpot(site, index)   where class `index` is in the world: { x, y, z middle of its floor,
 *                              box [x0, z0, x1, z1] of the free floor, teacher { x, y, z }, door { x, y, z },
 *                              sign { z } its height is up to entities/teachers.js, way }
 *     roomsOf(site)            the box of every storey of both parts, for drawing (world/indoors.js)
 *   Class numbers follow the order of CLASSES in data/classes.js: three on each storey, from the ground up, and
 *   the next three in the basement. Storey numbers start at 0 on the ground floor; the basement is -1.
 *   The basement came later: only sites with `cellar` have it (school version 3).
 *   With `vault` (version 4) there is one more class in the basement, where the hall and a side room of the wing
 *   were. It is the only one that is entered from the other side, so its spot has way -1: the teacher stands at
 *   the front and looks towards +z. Everywhere else way is 1.
 *   With `circle` (version 5) the other side of that wing is a class too, instead of the boiler room. It lies next to
 *   the vault and is entered the same way. A passage of two blocks stays free beside the stairs.
 * Exports: STOREYS, STOREY, CELLAR, MAIN, WING, PADS, VAULT, VAULT_CLASS, CIRCLE, CIRCLE_CLASS, CLASS_X, CLASS_WALLS, ROOM_Z, STAIR, SIDE_ROOM, GYM, REGISTER_SPOT,
 *   storeyFloor, storeysOf, storeyOfClass, classCount, classSpot,
 *   groupFor, fromGroup, roomsOf.
 * Careful: this is part of how worlds are generated. Changing a number changes everybody's school, so add a new
 *   school version (world/sites.js) instead. This file imports nothing, because sites.js needs it.
 */

/** Storeys above the ground. */
export const STOREYS = 5;
export const CELLAR = -1;
/** Blocks from one floor to the next. */
export const STOREY = 9;

/** Outer walls: [x0, z0, x1, z1]. The wing shares its back wall with the main block. */
export const MAIN = [-100, 26, 100, 61];
export const WING = [-42, 0, 42, 26];
/** Flat ground: around the main block, and the front yard with the wing. */
export const PADS = [
  [-102, 24, 102, 63],
  [-44, -11, 44, 24],
];

/** Middle of the three classrooms, and the walls between them. */
export const CLASS_X = [-66, 0, 66];
export const CLASS_WALLS = [-33, 33];
/** The corridor is in front of ROOM_Z[0] and the classrooms go from there to ROOM_Z[1]. */
export const ROOM_Z = [34, 60];

/** The classes in the wing of the basement: their free floor, and the middle of it. */
export const VAULT = { x0: -10, x1: 28, z0: 1, z1: 25, x: 9, z: 13 };
export const VAULT_CLASS = 18;
export const CIRCLE = { x0: -34, x1: -12, z0: 1, z1: 25, x: -23, z: 13 };
export const CIRCLE_CLASS = 19;

/** Stairs at both ends of the wing: `x` is the outer side, they climb from z0 to z1. */
export const STAIR = { x: 38, wide: 4, z0: 4, z1: 21, open: 13 };
/** The rooms left and right of the hall in the wing: [nearest x, furthest x, z0, z1]. */
export const SIDE_ROOM = [12, 28, 1, 20];
/** Middle of the gym floor, on the ground floor of the wing. */
export const GYM = { x: 20, y: 1, z: 9 };
export const REGISTER_SPOT = { x: 0, y: 1, z: 12 };

export const storeyFloor = (storey) => storey * STOREY;

/** The storeys of a school, from the lowest. */
export const storeysOf = (site) => [...(site.cellar ? [CELLAR] : []), 0, 1, 2, 3, 4];

export const storeyOfClass = (index) => (index < STOREYS * 3 ? Math.floor(index / 3) : CELLAR);

/** How many classrooms a school has. */
export const classCount = (site) => storeysOf(site).length * 3 + (site.vault ? 1 : 0) + (site.circle ? 1 : 0);

/** A class in the wing, `room` is VAULT or CIRCLE. It is entered from the corridor on the other side. */
function wingSpot(site, room) {
  const x = site.x + room.x + 0.5;
  const y = site.y + storeyFloor(CELLAR) + 1;
  const at = (z) => ({ x, y, z: site.z + z + 0.5 });
  return {
    ...at(room.z),
    storey: CELLAR,
    box: [site.x + room.x0, site.z + room.z0 + 1, site.x + room.x1 + 1, site.z + room.z1],
    teacher: at(5),
    door: at(30),
    sign: { z: site.z + WING[3] + 1.03 },
    way: -1,
  };
}

export function classSpot(site, index) {
  if (index === VAULT_CLASS || index === CIRCLE_CLASS) {
    return wingSpot(site, index === VAULT_CLASS ? VAULT : CIRCLE);
  }
  const storey = storeyOfClass(index);
  const middle = CLASS_X[index % 3];
  const x = site.x + middle + 0.5;
  const y = site.y + storeyFloor(storey) + 1;
  const at = (dx, z) => ({ x: x + dx, y, z: site.z + z + 0.5 });
  return {
    ...at(0, 46),
    storey,
    box: [x - 29, site.z + ROOM_Z[0] + 1, x + 29, site.z + 57],
    teacher: at(0, 54),
    door: at(0, 30),
    sign: { z: site.z + ROOM_Z[0] - 1.03 },
    way: 1,
  };
}

/** The number of an indoor space, and back: the main block or the wing of one storey. */
export const groupFor = (storey, inWing) => (storey - CELLAR) * 2 + (inWing ? 1 : 0);
export const fromGroup = (group) => ({ storey: Math.floor(group / 2) + CELLAR, inWing: group % 2 === 1 });

/** The indoor spaces that are drawn and hidden together: { group, x0, y0, z0, x1, y1, z1 }, all inclusive. */
export function roomsOf(site) {
  const rooms = [];
  const add = (group, [x0, z0, x1, z1], storey) =>
    rooms.push({
      group,
      x0: site.x + x0,
      x1: site.x + x1,
      z0: site.z + z0,
      z1: site.z + z1,
      y0: site.y + storeyFloor(storey),
      y1: site.y + storeyFloor(storey) + STOREY - 1,
    });
  for (const storey of storeysOf(site)) {
    add(groupFor(storey, false), [MAIN[0] + 1, MAIN[1] + 1, MAIN[2] - 1, MAIN[3] - 1], storey);
    add(groupFor(storey, true), [WING[0] + 1, WING[1] + 1, WING[2] - 1, WING[3]], storey);
  }
  return rooms;
}
