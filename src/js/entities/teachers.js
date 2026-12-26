/*
 * The teachers at the PowerSchool.
 *
 * What: one teacher per class, standing in their own classroom, with a sign over the door.
 * How: teachers are not creatures. Everybody's game makes the same ones from data/classes.js, so nothing about
 *   them is saved or sent, and no weapon, command, moss or freeze can touch them. stepTeachers() fills E.teachers
 *   when a world with the big school is loaded, builds models only for those near you, and turns them to face
 *   you. A record is
 *     { entry class record, index, spot from classSpot(), p, v, yaw, walk, g model, sign, gesture seconds left }
 *   While you battle one, player/duel.js moves it. That is in your game only: friends see the teacher at the
 *   desk, and can battle the same one at the same time.
 * Exports: stepTeachers, aimTeacher, teacherOf, placeInWords.
 * Careful: E.teachers is replaced when another world is loaded, so don't keep a teacher across that.
 */
import { G, P, W, E } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { CLASSES, classColors } from '../data/classes.js';
import {
  CELLAR,
  CIRCLE_CLASS,
  VAULT_CLASS,
  classCount,
  classSpot,
  storeyOfClass,
} from '../world/landmarks/big-school-plan.js';
import { schoolSite } from '../world/sites.js';
import { swingLimbs } from './form-model.js';
import { removeModel } from './models.js';
import { buildSign, buildTeacher, removeSign } from './teacher-model.js';

const SEE = 46;
const SEE_UP = 7;

/** The list of rooms the teachers were made for. A new world has a new list. */
let madeFor = null;

function dropModels(teacher) {
  if (teacher.g) {
    removeModel(teacher.g);
    removeSign(teacher.sign);
    teacher.g = null;
    teacher.sign = null;
  }
}

/** The way a teacher looks when nobody is there, and the side that the sign is on. */
const towardsDoor = (spot) => (spot.way > 0 ? Math.PI : 0);

function addModels(teacher) {
  const { entry, spot } = teacher;
  teacher.g = buildTeacher(entry.look);
  teacher.sign = buildSign(entry.n, entry.who, classColors(entry)[0]);
  teacher.sign.position.set(spot.door.x, spot.y + 5.9, spot.sign.z);
  teacher.sign.rotation.y = towardsDoor(spot);
}

function makeRoster() {
  E.teachers.forEach(dropModels);
  madeFor = W.rooms;
  const school = G.on ? schoolSite() : null;
  E.teachers = !school
    ? []
    : CLASSES.slice(0, classCount(school)).map((entry, index) => {
        const spot = classSpot(school, index);
        const { x, y, z } = spot.teacher;
        return {
          entry,
          index,
          spot,
          p: new THREE.Vector3(x, y, z),
          v: new THREE.Vector3(),
          yaw: towardsDoor(spot),
          walk: 0,
          g: null,
          sign: null,
          gesture: 0,
        };
      });
}

function turnTowards(teacher, yaw, dt) {
  const difference = Math.atan2(Math.sin(yaw - teacher.yaw), Math.cos(yaw - teacher.yaw));
  teacher.yaw += difference * Math.min(1, dt * 6);
}

function pose(teacher, dt, clock) {
  const { g, p, v } = teacher;
  g.position.copy(p);
  g.rotation.y = teacher.yaw;
  const speed = Math.hypot(v.x, v.z);
  teacher.walk += speed * dt * 3;
  swingLimbs(g, teacher.walk, Math.min(0.8, speed * 0.2));
  const [, , left, right] = g.userData.legs;
  if (teacher.gesture > 0) {
    teacher.gesture -= dt;
    left.rotation.x = -1.4;
    right.rotation.x = -1.4 + Math.sin(clock * 12) * 0.15;
  } else if (speed < 0.1) {
    right.rotation.x = Math.sin(clock * 1.3 + teacher.index) * 0.08;
  }
}

/** Every frame, also on the menu, where there are none. */
export function stepTeachers(dt, clock) {
  if (madeFor !== W.rooms || E.teachers.length > 0 !== (G.on && !!W.rooms.length)) {
    makeRoster();
  }
  for (const teacher of E.teachers) {
    const near = teacher.p.distanceTo(P.p) < SEE && Math.abs(teacher.spot.y - P.p.y) < SEE_UP;
    if (near && !teacher.g) {
      addModels(teacher);
    } else if (!near && teacher.g) {
      dropModels(teacher);
    }
    if (!teacher.g) {
      continue;
    }
    const inRoom = teacher.p.distanceTo(P.p) < 24;
    turnTowards(
      teacher,
      inRoom ? Math.atan2(P.p.x - teacher.p.x, P.p.z - teacher.p.z) : towardsDoor(teacher.spot),
      dt,
    );
    pose(teacher, dt, clock);
  }
}

/** The teacher under the crosshair: { m, t distance } or null. */
export function aimTeacher(maxDistance) {
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  let best = null;
  for (const teacher of E.teachers) {
    const to = teacher.p.clone().sub(origin);
    to.y += 0.95;
    const along = to.dot(direction);
    if (along < 0 || along > (best?.t ?? maxDistance)) {
      continue;
    }
    const miss = to.addScaledVector(direction, -along);
    if (Math.hypot(miss.x, miss.z) < 0.65 && Math.abs(miss.y) < 1.15) {
      best = { m: teacher, t: along };
    }
  }
  return best;
}

export const teacherOf = (entry) => E.teachers.find((teacher) => teacher.entry === entry) || null;

/** Where a class is, in words: "on the second floor, on the left". */
export function placeInWords(index) {
  const floors = ['ground floor', 'first floor', 'second floor', 'third floor', 'top floor'];
  // The corridor runs along x, and x grows to the left when you come in through the front door.
  const sides = ['on the right', 'in the middle', 'on the left'];
  if (index === VAULT_CLASS) {
    return 'in the basement, under the entrance hall';
  }
  if (index === CIRCLE_CLASS) {
    return 'in the basement, at the foot of the stairs on the right';
  }
  const storey = storeyOfClass(index);
  return `${storey === CELLAR ? 'in the basement' : `on the ${floors[storey]}`}, ${sides[index % 3]}`;
}
