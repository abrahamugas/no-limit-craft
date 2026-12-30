/*
 * Flying rockets, their smoke and their explosions.
 *
 * What: everything you see of Rocket Fists in the air, for your own rockets and those of friends.
 * How: launchRocket() adds a record to E.rockets:
 *     { type, p position, v direction and speed, left seconds, age, m model, by peer id of who shot it,
 *       onBlast(type, p, rocket) what the explosion does in this game,
 *       ghost and threat as for shots (projectiles.js): a friend's, and able to hurt you }
 *   stepRockets() moves them in steps of at most 0.35 blocks. A rocket explodes on a block, a
 *   creature, a player or when its time is up.
 *   Every game flies its own copy of a friend's rocket and explodes it by itself. In the game of whoever shot it,
 *   onBlast hurts creatures and digs the hole. In everybody else's it only hurts the player of that game
 *   (player/rocket-fists.js), so what you see coming at you is what hits you, and you can dodge it.
 *   Smoke, flames and sparks are cubes of one shared InstancedMesh.
 * Exports: launchRocket, stepRockets, clearRockets.
 * Careful: a friend's copy can land a little differently, because creatures are not at exactly the same place in
 *   both games.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { rnd, pick } from '../core/utils.js';
import { E, NET, P, S, playerIsTarget } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { ROCKETS } from '../data/rockets.js';
import { isSolid } from '../world/voxels.js';
import { targets } from './creatures.js';
import { addPart, cubeGeometry, partMaterial, removeModel } from './models.js';
import { creatureHitBy } from './projectiles.js';
import { shotSpeed } from '../player/slow-time.js';

const MOST_ROCKETS = 60;
const CUBES = 900;
const STEEL = '#8b9299';
const DARK = '#34393f';
const BRASS = '#a98545';
const PAINT = { quick: '#b9bcb8', middle: '#5d6350', heavy: '#4c5560', giant: '#5d6350' };
const FLAMES = ['#fff3c4', '#ffc95a', '#ff8a2b', '#e2501c'];
const SMOKE = ['#8d8a86', '#6f6c69', '#a5a29d', '#575452'];
const FORWARD = new THREE.Vector3(0, 0, 1);
const TURN = Math.PI * 2;

// ---- smoke and fire ----

const mesh = new THREE.InstancedMesh(cubeGeometry, new THREE.MeshBasicMaterial({ toneMapped: false }), CUBES);
mesh.frustumCulled = false;
mesh.visible = false;
scene.add(mesh);
const puffs = Array.from({ length: CUBES }, () => ({
  life: 0,
  max: 1,
  size: 0,
  p: new THREE.Vector3(),
  v: new THREE.Vector3(),
}));
const matrix = new THREE.Matrix4();
const color = new THREE.Color();
let next = 0;

/** One cube that grows, slows down and shrinks away. */
function puff(p, v, size, life, colors) {
  const cube = puffs[next];
  cube.p.copy(p);
  cube.v.copy(v);
  cube.size = size;
  cube.life = cube.max = life;
  mesh.setColorAt(next, color.set(pick(colors)).convertSRGBToLinear());
  mesh.instanceColor.needsUpdate = true;
  mesh.visible = true;
  next = (next + 1) % CUBES;
}

function stepPuffs(dt) {
  if (!mesh.visible) {
    return;
  }
  let alive = false;
  puffs.forEach((cube, i) => {
    let size = 0;
    if (cube.life > 0) {
      cube.life -= dt;
      alive = true;
      cube.v.multiplyScalar(Math.max(0, 1 - dt * 3.5));
      cube.p.addScaledVector(cube.v, dt);
      const age = 1 - Math.max(0, cube.life) / cube.max;
      size = cube.size * Math.min(1, 0.45 + age * 2) * Math.min(1, (1 - age) * 2.5);
    }
    mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(cube.p));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = alive;
}

function showExplosion(p, reach) {
  const count = Math.round(16 + reach * 14);
  for (let i = 0; i < count; i++) {
    const way = new THREE.Vector3(rnd(-1, 1), rnd(-0.35, 1), rnd(-1, 1)).normalize();
    const smoky = i % 3 === 0;
    puff(
      p,
      way.multiplyScalar(reach * rnd(1, 3.4)),
      reach * rnd(0.1, 0.24) * (smoky ? 1.3 : 1),
      smoky ? rnd(0.8, 1.5) : rnd(0.25, 0.7),
      smoky ? SMOKE : FLAMES,
    );
  }
  tone(110 - reach * 5, 0.25 + reach * 0.07, 'sawtooth', 32);
  tone(420, 0.09, 'square', 70);
}

// ---- the model ----

const tubeGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 20).rotateX(Math.PI / 2);
const noseGeometry = new THREE.CylinderGeometry(0.06, 0.5, 1, 20).rotateX(Math.PI / 2);

/** A piece of the body: round in realistic graphics, a box in pixel graphics. */
function tube(group, paint, width, length, z) {
  if (!S.gfx) {
    return addPart(group, paint, width, width, length, 0, 0, z);
  }
  const part = new THREE.Mesh(tubeGeometry, partMaterial(paint));
  part.scale.set(width, width, length);
  part.position.z = z;
  part.castShadow = true;
  group.add(part);
  return part;
}

function nose(group, paint, width, length, z) {
  if (S.gfx) {
    const cone = tube(group, paint, width, length, z + length / 2);
    cone.geometry = noseGeometry;
    return;
  }
  for (let i = 0; i < 3; i++) {
    tube(group, paint, width * (0.86 - i * 0.28), length / 3, z + (length / 3) * (i + 0.5));
  }
}

/** One block long, pointing along +z. */
function buildRocket(type) {
  const rocket = new THREE.Group();
  const { c, size, wide } = ROCKETS[type];
  tube(rocket, PAINT[type], wide, 0.62, 0);
  tube(rocket, STEEL, wide * 1.06, 0.05, 0.26);
  tube(rocket, BRASS, wide * 1.05, 0.03, -0.12);
  tube(rocket, DARK, wide * 0.78, 0.12, -0.36);
  tube(rocket, c, wide * 1.03, 0.06, 0.14);
  nose(rocket, c, wide, 0.24, 0.31);
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group();
    side.rotation.z = (i / 4) * TURN + Math.PI / 4;
    rocket.add(side);
    addPart(side, STEEL, 0.025, wide * 0.8, 0.2, 0, wide * 0.75, -0.24);
    addPart(side, DARK, 0.028, wide * 0.5, 0.05, 0, wide * 0.9, -0.33);
  }
  rocket.scale.setScalar(size);
  scene.add(rocket);
  return rocket;
}

// ---- flying ----

/** options: { type, p, v direction, by, onBlast, threat } */
export function launchRocket({ type, p, v, by = NET.me, onBlast, threat }) {
  if (E.rockets.length >= MOST_ROCKETS) {
    removeModel(E.rockets.shift().m);
  }
  const { speed, life } = ROCKETS[type];
  const way = v.clone().normalize();
  const rocket = {
    type,
    p: p.clone(),
    v: way.multiplyScalar(speed),
    left: life,
    age: 0,
    smoke: 0,
    m: buildRocket(type),
    by,
    ghost: by !== NET.me,
    threat,
    onBlast,
  };
  E.rockets.push(rocket);
  placeModel(rocket);
  tone(type === 'giant' ? 90 : 240, type === 'giant' ? 1 : 0.3, 'sawtooth', type === 'giant' ? 260 : 700);
}

export function clearRockets() {
  E.rockets.forEach((rocket) => removeModel(rocket.m));
  E.rockets = [];
  puffs.forEach((cube) => (cube.life = 0));
}

function placeModel({ m, p, v, type, age }) {
  m.position.copy(p);
  m.quaternion.setFromUnitVectors(FORWARD, v.clone().normalize());
  // The giant one swells up as it leaves the fists, so that it doesn't fill the screen.
  m.scale.setScalar(ROCKETS[type].size * (type === 'giant' ? Math.min(1, 0.15 + age * 1.6) : 1));
}

const touches = (p, feet) =>
  Math.hypot(p.x - feet.x, p.z - feet.z) < 0.65 && p.y > feet.y && p.y < feet.y + 1.9;

/** Something is in the way. Nobody's own guardians and no spectators. */
function hitsSomething({ p, by }) {
  if (p.y < WORLD_BOTTOM || isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) {
    return true;
  }
  const mine = by === NET.me;
  const owner = mine ? playerId() : NET.others.get(by)?.uid;
  const others = targets().filter((creature) => !creature.owner || creature.owner !== owner);
  if (creatureHitBy({ p }, others)) {
    return true;
  }
  if (!mine && playerIsTarget() && touches(p, P.p)) {
    return true;
  }
  return [...NET.others.values()].some(
    (friend) => friend.id !== by && friend.mode !== 'spectator' && touches(p, friend.p),
  );
}

function explodeRocket(rocket) {
  const { type, p } = rocket;
  const { reach } = ROCKETS[type];
  // Step back out of the block it flew into.
  p.addScaledVector(rocket.v.clone().normalize(), -0.4);
  showExplosion(p, reach);
  rocket.onBlast(type, p, rocket);
}

function smokeTrail(rocket, dt) {
  const { size } = ROCKETS[rocket.type];
  rocket.smoke -= dt;
  if (rocket.smoke > 0) {
    return;
  }
  rocket.smoke = 0.025;
  const back = rocket.v.clone().normalize();
  const tail = rocket.p.clone().addScaledVector(back, -0.5 * rocket.m.scale.x);
  // A bigger rocket makes a thicker trail, not bigger cubes.
  const wide = Math.min(1.2, size) * 0.2;
  for (let i = 0; i < Math.max(1, size * 1.5); i++) {
    const loose = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(0.7 * size);
    const spot = tail.clone().addScaledVector(loose, 0.12);
    puff(spot, loose.clone().addScaledVector(back, -2), wide * 0.8, 0.14, FLAMES);
    puff(spot, loose, wide * rnd(0.7, 1.2), rnd(0.4, 0.8), SMOKE);
  }
}

export function stepRockets(seconds) {
  const done = new Set();
  for (const rocket of E.rockets) {
    const dt = seconds * shotSpeed(rocket);
    rocket.left -= dt;
    rocket.age += dt;
    const steps = Math.max(1, Math.ceil((rocket.v.length() * dt) / 0.35));
    let hit = rocket.left <= 0;
    for (let i = 0; i < steps && !hit; i++) {
      rocket.p.addScaledVector(rocket.v, dt / steps);
      hit = hitsSomething(rocket);
    }
    if (hit) {
      done.add(rocket);
      explodeRocket(rocket);
    } else {
      placeModel(rocket);
      smokeTrail(rocket, dt);
    }
  }
  if (done.size) {
    done.forEach((rocket) => removeModel(rocket.m));
    E.rockets = E.rockets.filter((rocket) => !done.has(rocket));
  }
  stepPuffs(seconds);
}
