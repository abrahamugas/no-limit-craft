/*
 * Which indoor spaces are drawn.
 *
 * What: the PowerSchool has far more walls and furniture inside than anybody can see at once. Only the storeys
 *   near you are drawn; the windows of the others look dark.
 * How: W.rooms lists boxes, each with a `group` (landmarks/big-school-plan.js: a storey of the main block, or
 *   the same storey of the wing after those). world/chunks.js builds what is inside a group as separate meshes,
 *   only when the group is shown, plus dark panes that cover its windows and doorways while it is hidden.
 *   shownGroups() says which groups to show from a position:
 *     in the main block   that storey, and the wing next to it
 *     in the wing         that storey of the main block, and the wing one storey up and down
 *     close outside       the storey at your own height
 *   openSide() is for big builds ("build a castle"): the first way, starting with where you look, in which the
 *   build does not run into the school.
 * Exports: roomsNear, groupOf, shownGroups, openSide, isIndoors.
 * Careful: this is only about drawing. Collisions, aiming and saving use the blocks as always.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { W } from '../core/state.js';
import { STOREY, STOREYS } from './landmarks/big-school-plan.js';
import { schoolSite, siteEdge } from './sites.js';

const PEEK = 16;

/** Rooms that touch the columns x0 to x1 and z0 to z1. */
export const roomsNear = (x0, z0, x1, z1) =>
  W.rooms.filter((room) => room.x0 <= x1 && room.x1 >= x0 && room.z0 <= z1 && room.z1 >= z0);

/** The group a cell belongs to, or -1 outdoors. */
export function groupOf(rooms, x, y, z) {
  for (const room of rooms) {
    if (x >= room.x0 && x <= room.x1 && z >= room.z0 && z <= room.z1 && y >= room.y0 && y <= room.y1) {
      return room.group;
    }
  }
  return -1;
}

/** Does any of these saved positions fall in or on the school? */
const touchesSchool = (cells) =>
  cells.some(([index]) => {
    const x = index % WORLD_X;
    const z = Math.floor(index / WORLD_X) % WORLD_Z;
    return W.rooms.some((room) => x > room.x0 - 3 && x < room.x1 + 3 && z > room.z0 - 3 && z < room.z1 + 3);
  });

/**
 * plan(forwardX, forwardZ) returns { edits, ... } for one of the four ways. Returns the plan to use: the first
 * one that leaves the school alone, or the one straight ahead when you are in or above the school.
 */
export function openSide(origin, forwardX, forwardZ, plan) {
  const ahead = plan(forwardX, forwardZ);
  const overhead = W.rooms.length && origin.y > Math.max(...W.rooms.map((room) => room.y1));
  if (!W.rooms.length || overhead || isIndoors(origin) || !touchesSchool(ahead.edits)) {
    return ahead;
  }
  for (const [x, z] of [
    [-forwardZ, forwardX],
    [forwardZ, -forwardX],
    [-forwardX, -forwardZ],
  ]) {
    const other = plan(x, z);
    if (!touchesSchool(other.edits)) {
      return other;
    }
  }
  return ahead;
}

export const isIndoors = ({ x, y, z }) => groupOf(W.rooms, Math.floor(x), Math.floor(y), Math.floor(z)) >= 0;

export function shownGroups({ x, y, z }) {
  const shown = new Set();
  const school = W.rooms.length ? schoolSite() : null;
  if (!school) {
    return shown;
  }
  const inside = groupOf(W.rooms, Math.floor(x), Math.floor(y), Math.floor(z));
  const showStorey = (storey) => {
    if (storey >= 0 && storey < STOREYS) {
      shown.add(storey);
      shown.add(STOREYS + storey);
    }
  };
  if (inside >= 0) {
    const storey = inside % STOREYS;
    showStorey(storey);
    if (inside >= STOREYS) {
      for (const other of [storey - 1, storey + 1]) {
        if (other >= 0 && other < STOREYS) {
          shown.add(STOREYS + other);
        }
      }
    }
  } else if (siteEdge(school, x, z) < PEEK) {
    showStorey(Math.max(0, Math.floor((y - school.y) / STOREY)));
  }
  return shown;
}
