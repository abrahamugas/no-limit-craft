/*
 * The floor plan of the PowerSchool.
 *
 * What: every size and place in the big school, as numbers. Nothing is built here.
 * How: positions count from the front door: x sideways, z away from spawn, y 0 is the ground floor's floor
 *   block. The building is a long main block with three classrooms on each of its five storeys, and a wing
 *   in front of it with the entrance hall, the stairs and the shared rooms.
 *     classSpot(site, index)   where class `index` is in the world: { x, y, z middle of its floor,
 *                              box [x0, z0, x1, z1] of the free floor, teacher { x, y, z }, door { x, y, z } }
 *     roomAt / roomsOf         which storey of which part a position is in, for drawing (world/indoors.js)
 *   Class numbers follow the order of CLASSES in data/classes.js: three on each storey, from the ground up.
 * Exports: STOREYS, STOREY, FLOOR_AREA, MAIN, WING, PADS, CLASS_X, ROOM_Z, STAIR, SIDE_ROOM, GYM, REGISTER_SPOT,
 *   storeyFloor, classSpot, roomsOf.
 * Careful: this is part of how worlds are generated. Changing a number changes everybody's school, so add a new
 *   school version (world/sites.js) instead. This file imports nothing, because sites.js needs it.
 */

export const STOREYS = 5;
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

/** Stairs at both ends of the wing: `x` is the outer side, they climb from z0 to z1. */
export const STAIR = { x: 38, wide: 4, z0: 4, z1: 21, open: 13 };
/** The rooms left and right of the hall in the wing: [nearest x, furthest x, z0, z1]. */
export const SIDE_ROOM = [12, 28, 1, 20];
/** Middle of the gym floor, on the ground floor of the wing. */
export const GYM = { x: 20, y: 1, z: 9 };
export const REGISTER_SPOT = { x: 0, y: 1, z: 12 };

export const storeyFloor = (storey) => storey * STOREY;

export function classSpot(site, index) {
  const storey = Math.floor(index / 3);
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
  };
}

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
  for (let storey = 0; storey < STOREYS; storey++) {
    add(storey, [MAIN[0] + 1, MAIN[1] + 1, MAIN[2] - 1, MAIN[3] - 1], storey);
    add(STOREYS + storey, [WING[0] + 1, WING[1] + 1, WING[2] - 1, WING[3]], storey);
  }
  return rooms;
}
