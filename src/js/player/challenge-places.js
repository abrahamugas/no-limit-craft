/*
 * Where a challenge happens.
 *
 * What: the school's challenges can run around the school, or in a classroom when a teacher sets them.
 * How: a place says where everything goes:
 *     dummies   five [x, y, z] spots for straw dummies
 *     ring(n)   where the n-th ring of the dash is          start      where the dash begins [x, y, z]
 *     stand     where you stand for target practice         target(i, tries)   a spot for one target
 *     again     how to try once more                    yaw        which way you look at the start
 *   schoolPlace() is for the challenge bell, classPlace() for a classroom.
 * Exports: schoolPlace, classPlace.
 */
import { rnd } from '../core/utils.js';
import { P } from '../core/state.js';
import { groundY } from '../world/voxels.js';
import { nearestSite } from '../world/sites.js';
import { SCHOOL_GYM } from '../world/landmarks/school.js';
import { GYM } from '../world/landmarks/big-school-plan.js';

const RING_TURN = 2.4;
const around = (n, x, z, wide, deep) => {
  const angle = n * RING_TURN + 0.6;
  return [x + Math.cos(angle) * wide, z + Math.sin(angle) * deep];
};
const row = (x, y, z) => [0, 1, 2, 3, 4].map((i) => [x + (i - 2) * 3, y + 0.1, z + (i % 2) * 2]);

/** The first spread is even; when a tree or a wall is in the way later tries are random. */
const sideways = (i, tries) => (tries ? rnd(-15, 15) : i * 4 - 14);

function smallSchool({ x, y, z }) {
  return {
    dummies: row(x + SCHOOL_GYM.x, y + SCHOOL_GYM.y, z + SCHOOL_GYM.z),
    ring(n) {
      const [rx, rz] = around(n, x, z, 21, 23);
      return [rx, Math.max(y + 1, groundY(rx, rz)) + 1.3, rz];
    },
    start: [x, groundY(x, z - 19) + 0.1, z - 19],
    stand: [x, groundY(x, z - 27) + 0.1, z - 27],
    target: (i, tries) => [x + sideways(i, tries), y + rnd(12, 17) + tries * 0.1, z - 17 - rnd(0, 6)],
  };
}

/** The big school: dummies in the gym, rings and targets in front of the building. */
function bigSchool({ x, y, z }) {
  return {
    dummies: row(x + GYM.x + 0.5, y + GYM.y, z + GYM.z),
    ring(n) {
      const [rx, rz] = around(n, x, z - 12, 17, 8);
      return [rx, Math.max(y + 1, groundY(rx, rz)) + 1.3, rz];
    },
    start: [x + 0.5, groundY(x, z - 12) + 0.1, z - 12],
    stand: [x + 0.5, groundY(x, z - 25) + 0.1, z - 25],
    target: (i, tries) => [x + sideways(i, tries), y + rnd(9, 16) + tries * 0.1, z - 9 - rnd(0, 5)],
  };
}

export function schoolPlace() {
  const school = nearestSite('school', P.p.x, P.p.z);
  if (!school) {
    return null;
  }
  return { ...(school.pads ? bigSchool : smallSchool)(school), again: 'Ring the bell to try again.' };
}

/** `spot` comes from classSpot() in world/landmarks/big-school-plan.js. */
export function classPlace({ x, y, z, way, box }, who) {
  // Most rooms are wider than this needs. In a narrow one everything moves closer together.
  const wide = Math.min(1, (box[2] - box[0]) / 2 / 13.5);
  return {
    dummies: row(x, y, z - way),
    ring(n) {
      const [rx, rz] = around(n, x, z - way, 10 * wide, 7);
      return [rx, y + 1.3, rz];
    },
    start: [x, y + 0.1, z - way],
    stand: [x, y + 0.1, z - 10 * way],
    target: (i) => [x + ((i - 3.5) * 3.2 + rnd(-0.6, 0.6)) * wide, y + rnd(2.6, 5.6), z + rnd(1, 6) * way],
    yaw: way > 0 ? 0 : Math.PI,
    again: `Ask ${who} to try again.`,
  };
}
