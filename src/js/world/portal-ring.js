/*
 * The portals between a domain and its maker's private dimension: where they are and the ring around them.
 *
 * What: a ring of glowing blocks around an opening that you walk into. The swirl in it is drawn by
 *   entities/portal-look.js.
 * How: a door is { x, y, z the middle cell of its opening at the height of somebody's feet, axis 'x' or 'z', the way you
 *   walk through it }. ringCells() gives the blocks around it. The lowest of them are in the ground.
 * Exports: PORTAL_RADIUS, PORTAL_UP, ringCells, openingCells, doorMiddle, isInDoor, doorAhead.
 * Careful: the ring in a private dimension is part of its land, so a change here changes saved worlds.
 */
import { DEEPICE, GLOOMGLOW, GLOOMROOT, GLOWBUD, SNOWLAMP, VINEWOOD } from '../data/blocks.js';

/** From the middle of the opening to the blocks of the ring, and how far that middle is above the feet. */
export const PORTAL_RADIUS = 2.6;
export const PORTAL_UP = 2;
const RING_REACH = 3;

/** [most of the ring, every third block]. */
const RINGS = {
  gloom: [GLOOMGLOW, GLOOMROOT],
  frost: [DEEPICE, SNOWLAMP],
  garden: [VINEWOOD, GLOWBUD],
};

/** Cells [x, y, z, block] around the opening for which `test(distance)` is true. */
function cellsAround({ x, y, z, axis }, test, blockAt) {
  const cells = [];
  for (let across = -RING_REACH; across <= RING_REACH; across++) {
    for (let up = -RING_REACH; up <= RING_REACH; up++) {
      if (test(Math.hypot(across, up))) {
        const [dx, dz] = axis === 'x' ? [0, across] : [across, 0];
        cells.push([x + dx, y + PORTAL_UP + up, z + dz, blockAt(across, up)]);
      }
    }
  }
  return cells;
}

export function ringCells(kind, door) {
  const [most, some] = RINGS[kind];
  return cellsAround(
    door,
    (distance) => distance >= 2.6 && distance < 3.7,
    (across, up) => ((across * 5 + up * 7 + 99) % 3 ? most : some),
  );
}

/** The cells to walk through, all empty. */
export const openingCells = (door) =>
  cellsAround(
    door,
    (distance) => distance < 2.6,
    () => 0,
  ).filter(([, y]) => y >= door.y);

export const doorMiddle = ({ x, y, z }) => new THREE.Vector3(x + 0.5, y + PORTAL_UP + 0.5, z + 0.5);

const parts = (door, { x, y, z }) => {
  const middle = doorMiddle(door);
  const [along, across] = door.axis === 'x' ? [x - middle.x, z - middle.z] : [z - middle.z, x - middle.x];
  return { along, across, up: y - middle.y };
};

/** Does somebody with their feet here stand in the opening? */
export function isInDoor(door, feet) {
  const { along, across, up } = parts(door, feet);
  return Math.abs(along) < 0.75 && Math.hypot(across, up + 0.9) < PORTAL_RADIUS + 0.4;
}

/** How far away somebody looks at the portal, or Infinity. */
export function doorAhead(door, from, direction) {
  const start = parts(door, from);
  const speed = direction[door.axis];
  const distance = Math.abs(speed) > 1e-6 ? -start.along / speed : -1;
  if (distance < 0) {
    return Infinity;
  }
  const { across, up } = parts(door, from.clone().addScaledVector(direction, distance));
  return Math.hypot(across, up) < RING_REACH + 0.7 ? distance : Infinity;
}
