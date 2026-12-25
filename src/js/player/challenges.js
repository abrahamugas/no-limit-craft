/*
 * PowerSchool challenges.
 *
 * What: three timed tests at the school. Passing one raises your power by a level.
 * How: startChallenge(key) sets up the test and stepChallenge() runs it each frame:
 *     smash   land hits on straw dummies in the gym (counted in creatures.js through countHit),
 *     dash    touch glowing rings around the school grounds in order,
 *     aim     hit floating targets with any shot. Each power move throws a spark while this runs.
 *   Rings and targets are drawn only for you and are not part of the world.
 * Exports: CHALLENGES, startChallenge, stepChallenge, stopChallenge, challengeStatus, countHit, isAiming.
 * Careful: stopChallenge() must run when the player leaves the world, so that no rings stay behind.
 *   Dummies are real creatures that vanish after two minutes; a friend asks the host to spawn them.
 */
import { rnd } from '../core/utils.js';
import { P, E, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { netSend } from '../net/link.js';
import { groundY, isSolid } from '../world/voxels.js';
import { nearestSite } from '../world/sites.js';
import { SCHOOL_GYM } from '../world/landmarks/school.js';
import { burst } from '../entities/particles.js';
import { spawnCreature } from '../entities/creatures.js';
import { say } from '../ui/log.js';
import { activePower, levelUp } from './abilities.js';

export const CHALLENGES = {
  smash: { n: 'Dummy smash', note: 'Land 14 hits on the straw dummies in the gym.', time: 35, goal: 14 },
  dash: { n: 'Beacon dash', note: 'Run through 7 glowing rings around the school.', time: 50, goal: 7 },
  aim: {
    n: 'Target practice',
    note: 'Hit 8 floating targets with your power (Z, X, C) or a bow.',
    time: 45,
    goal: 8,
  },
};
const DUMMIES = 5;
const DUMMY_LIFE = 120;

/** { key, count, left, props: [{ mesh, p }], school } while a challenge is running */
let running = null;

const ringGeometry = new THREE.TorusGeometry(1.3, 0.16, 8, 24);
const targetGeometry = new THREE.SphereGeometry(0.6, 12, 10);
const glowMaterial = new THREE.MeshBasicMaterial({ color: '#ffe27a' });

function addProp(geometry, x, y, z) {
  const mesh = new THREE.Mesh(geometry, glowMaterial);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  running.props.push({ mesh, p: mesh.position });
}

function addNextRing() {
  const angle = running.count * 2.4 + 0.6;
  const x = running.school.x + Math.cos(angle) * 21;
  const z = running.school.z + Math.sin(angle) * 23;
  addProp(ringGeometry, x, Math.max(running.school.y + 1, groundY(x, z)) + 1.3, z);
}

const AROUND = [
  [0, 0],
  [0.5, 0],
  [-0.5, 0],
  [0, 0.5],
  [0, -0.5],
];

/** No solid block between the player's eyes and a spot, with some room around the line. */
function canSee(spot) {
  const eyes = P.p.clone().setY(P.p.y + 1.6);
  const steps = Math.ceil(eyes.distanceTo(spot) * 4);
  for (let i = 1; i < steps; i++) {
    const p = eyes.clone().lerp(spot, i / steps);
    const blocked = ([dx, dy]) => isSolid(Math.floor(p.x + dx), Math.floor(p.y + dy), Math.floor(p.z));
    if (AROUND.some(blocked)) {
      return false;
    }
  }
  return true;
}

const SETUPS = {
  smash({ x, y, z }) {
    for (let i = 0; i < DUMMIES; i++) {
      const at = [x + SCHOOL_GYM.x + (i - 2) * 3, y + SCHOOL_GYM.y + 0.1, z + SCHOOL_GYM.z + (i % 2) * 2];
      if (NET.client) {
        netSend({ k: 'egg', m: 'dummy', p: at, l: 1 });
      } else {
        spawnCreature('dummy', ...at, { life: DUMMY_LIFE });
      }
    }
  },
  dash: addNextRing,
  aim({ x, y, z }) {
    P.p.set(x, groundY(x, z - 27) + 0.1, z - 27);
    P.yaw = 0;
    P.pitch = 0.35;
    for (let i = 0; i < CHALLENGES.aim.goal; i++) {
      const spot = new THREE.Vector3();
      // A tree can stand in the way, so look for a place that the player can see.
      for (let tries = 0; tries < 60; tries++) {
        const side = tries ? rnd(-15, 15) : i * 4 - 14;
        spot.set(x + side, y + rnd(12, 17) + tries * 0.1, z - 17 - rnd(0, 6));
        if (canSee(spot)) {
          break;
        }
      }
      addProp(targetGeometry, spot.x, spot.y, spot.z);
    }
  },
};

export function startChallenge(key) {
  const school = nearestSite('school', P.p.x, P.p.z);
  if (!activePower()) {
    return 'Choose a power at the front desk first. Then the challenge can make it stronger.';
  }
  if (!school) {
    return 'The challenges need a PowerSchool.';
  }
  stopChallenge();
  running = { key, count: 0, left: CHALLENGES[key].time, props: [], school };
  SETUPS[key](school);
  if (key === 'dash') {
    P.p.set(school.x, groundY(school.x, school.z - 19) + 0.1, school.z - 19);
  }
  tone(660, 0.3, 'triangle', 880);
  return CHALLENGES[key].note + ' Go!';
}

/** Target practice is running. player/moves.js then throws a spark for every move. */
export const isAiming = () => running?.key === 'aim';

export function stopChallenge() {
  running?.props.forEach(({ mesh }) => scene.remove(mesh));
  running = null;
}

/** Text for the top of the screen, or an empty string. */
export const challengeStatus = () =>
  running
    ? `${CHALLENGES[running.key].n}: ${running.count} of ${CHALLENGES[running.key].goal}, ${Math.ceil(running.left)} seconds left`
    : '';

function score() {
  running.count++;
  tone(500 + running.count * 60, 0.12, 'square', 900);
}

/** The local player hit a creature. */
export function countHit(creature) {
  if (running?.key === 'smash' && creature.k === 'dummy') {
    score();
  }
}

function collect(test) {
  running.props = running.props.filter((prop) => {
    if (!test(prop)) {
      return true;
    }
    scene.remove(prop.mesh);
    burst(prop.p, ['#ffe27a', '#ffffff'], 24, 5);
    score();
    return false;
  });
}

function finish(passed) {
  const { n } = CHALLENGES[running.key];
  stopChallenge();
  if (!passed) {
    say(`Time is up for ${n}. Ring the bell to try again.`);
    return;
  }
  const owned = activePower();
  if (!owned || !levelUp(owned)) {
    say(`You passed ${n}! Your power is already at full strength.`);
  }
}

export function stepChallenge(dt) {
  if (!running) {
    return;
  }
  running.left -= dt;
  if (running.key === 'dash') {
    const before = running.count;
    collect(({ p }) => Math.hypot(p.x - P.p.x, p.y - P.p.y - 1, p.z - P.p.z) < 2);
    running.props.forEach(({ mesh }) => {
      mesh.rotation.y += dt * 2;
    });
    if (running.count > before && running.count < CHALLENGES.dash.goal) {
      addNextRing();
    }
  }
  if (running.key === 'aim') {
    collect(({ p }) => E.shots.some((shot) => !shot.mob && !shot.ghost && shot.p.distanceTo(p) < 1.3));
  }
  if (running.count >= CHALLENGES[running.key].goal) {
    finish(true);
  } else if (running.left <= 0) {
    finish(false);
  }
}
