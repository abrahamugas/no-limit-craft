/*
 * PowerSchool challenges.
 *
 * What: four timed tests at the school. Passing one raises your power by a level. The bell in the gym starts them,
 *   and so does every teacher, in their own classroom.
 * How: startChallenge(key) sets up the test and stepChallenge() runs it each frame:
 *     smash   land hits on straw dummies (counted in creatures.js through countHit),
 *     dash    touch glowing rings one after the other,
 *     aim     hit floating targets with any shot. Each power move throws a spark while this runs.
 *     drill   use the moves on Z, X and C, twice each (player/moves.js calls countMove).
 *   player/challenge-places.js says where each of them happens.
 *   Rings and targets are drawn only for you and are not part of the world.
 * Exports: CHALLENGES, startChallenge, stepChallenge, stopChallenge, challengeStatus, countHit,
 *   countMove, isAiming.
 * Careful: stopChallenge() must run when the player leaves the world, so that no rings stay behind.
 *   Dummies are real creatures that vanish after two minutes; a friend asks the host to spawn them.
 */
import { P, E, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { netSend } from '../net/link.js';
import { isSolid } from '../world/voxels.js';
import { powerInfo } from '../data/powers.js';
import { burst } from '../entities/particles.js';
import { spawnCreature } from '../entities/creatures.js';
import { say } from '../ui/log.js';
import { activePower, levelUp } from './abilities.js';
import { schoolPlace } from './challenge-places.js';

export const CHALLENGES = {
  smash: { n: 'Dummy smash', note: 'Land 14 hits on the straw dummies.', time: 35, goal: 14 },
  dash: { n: 'Beacon dash', note: 'Run through 7 glowing rings.', time: 50, goal: 7 },
  aim: {
    n: 'Target practice',
    note: 'Hit 8 floating targets with your power (Z, X, C) or a bow.',
    time: 45,
    goal: 8,
  },
  drill: {
    n: 'Power drill',
    note: 'Use each of your moves on Z, X and C twice.',
    time: 45,
    goal: 6,
  },
};
const DRILL_TIMES = 2;
const DUMMY_LIFE = 120;

/** { key, goal, count, left, props: [{ mesh, p }], place } while a challenge is running */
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
  addProp(ringGeometry, ...running.place.ring(running.count));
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
  smash({ dummies }) {
    for (const at of dummies) {
      if (NET.client) {
        netSend({ k: 'egg', m: 'dummy', p: at, l: 1 });
      } else {
        spawnCreature('dummy', ...at, { life: DUMMY_LIFE });
      }
    }
  },
  dash({ start }) {
    P.p.set(...start);
    addNextRing();
  },
  aim({ stand, target }) {
    P.p.set(...stand);
    P.yaw = 0;
    P.pitch = 0.35;
    for (let i = 0; i < CHALLENGES.aim.goal; i++) {
      const spot = new THREE.Vector3();
      // A tree can stand in the way, so look for a place that the player can see.
      for (let tries = 0; tries < 60; tries++) {
        spot.set(...target(i, tries));
        if (canSee(spot)) {
          break;
        }
      }
      addProp(targetGeometry, spot.x, spot.y, spot.z);
    }
  },
  drill() {
    running.used = [0, 0, 0];
  },
};

/** The moves that count in the Power drill: Z, X and C, but not one that you hold down. */
const drillSlots = () =>
  powerInfo(activePower())
    .moves.slice(0, 3)
    .map((move, slot) => (move.hold ? -1 : slot))
    .filter((slot) => slot >= 0);

/** `place` comes from player/challenge-places.js; without one it is around the school. */
export function startChallenge(key, place = schoolPlace()) {
  if (!activePower()) {
    return 'Choose a power at the front desk first. Then the challenge can make it stronger.';
  }
  if (!place) {
    return 'The challenges need a PowerSchool.';
  }
  stopChallenge();
  const goal = key === 'drill' ? drillSlots().length * DRILL_TIMES : CHALLENGES[key].goal;
  running = { key, goal, count: 0, left: CHALLENGES[key].time, props: [], place };
  SETUPS[key](place);
  tone(660, 0.3, 'triangle', 880);
  return CHALLENGES[key].note + ' Go!';
}

/** player/moves.js: the player used the move on this key. */
export function countMove(slot) {
  if (running?.key === 'drill' && slot < 3 && running.used[slot] < DRILL_TIMES) {
    running.used[slot]++;
    score();
  }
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
    ? `${CHALLENGES[running.key].n}: ${running.count} of ${running.goal}, ${Math.ceil(running.left)} seconds left`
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
  const { again } = running.place;
  stopChallenge();
  if (!passed) {
    say(`Time is up for ${n}. ${again}`);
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
    if (running.count > before && running.count < running.goal) {
      addNextRing();
    }
  }
  if (running.key === 'aim') {
    collect(({ p }) => E.shots.some((shot) => !shot.mob && !shot.ghost && shot.p.distanceTo(p) < 1.3));
  }
  if (running.count >= running.goal) {
    finish(true);
  } else if (running.left <= 0) {
    finish(false);
  }
}
