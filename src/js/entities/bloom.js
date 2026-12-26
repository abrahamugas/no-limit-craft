/*
 * The look of Bloomburst, the Gloomroot blast.
 *
 * What: a fan of tumbling petals and seeds that opens along the ground in front of the player.
 * How: a few bursts share one InstancedMesh. Every petal has its own angle inside the fan, its own speed
 *   and spin; it grows while it flies out, slows down and shrinks to nothing.
 * Exports: BLOOM_HALF_ANGLE, showBloom, stepBlooms.
 * Careful: this is only a picture. player/gloomroot.js decides who gets hurt. Friends draw it when they
 *   receive a "bloom" message.
 */
import { tone } from '../core/audio.js';
import { rnd, pick } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';

export const BLOOM_HALF_ANGLE = 0.6;
const PETALS = 140;
const BURSTS = 4;
const SECONDS = 0.8;
const COLORS = ['#ffb84a', '#ffd98a', '#a9b53c', '#7f8f35', '#8c4a2c', '#d9705a'];

const mesh = new THREE.InstancedMesh(
  cubeGeometry,
  new THREE.MeshBasicMaterial({ toneMapped: false }),
  PETALS * BURSTS,
);
mesh.frustumCulled = false;
mesh.visible = false;
scene.add(mesh);

const petals = Array.from({ length: PETALS * BURSTS }, () => ({ life: 0 }));
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const color = new THREE.Color();
let nextBurst = 0;

export function showBloom(origin, direction, reach, theirs = false) {
  const yaw = Math.atan2(direction.x, direction.z);
  const rise = Math.max(-0.7, Math.min(0.7, direction.y));
  for (let i = 0; i < PETALS; i++) {
    const slot = nextBurst * PETALS + i;
    const angle = yaw + rnd(-BLOOM_HALF_ANGLE, BLOOM_HALF_ANGLE);
    Object.assign(petals[slot], {
      life: SECONDS * rnd(0.7, 1),
      x: origin.x,
      y: origin.y + rnd(-0.6, 0.4),
      z: origin.z,
      dx: Math.sin(angle),
      dy: rise + rnd(-0.12, 0.16),
      dz: Math.cos(angle),
      reach: reach * rnd(0.45, 1),
      theirs,
      spin: rnd(-9, 9),
      size: rnd(0.16, 0.42),
    });
    mesh.setColorAt(slot, color.set(pick(COLORS)).convertSRGBToLinear());
  }
  mesh.instanceColor.needsUpdate = true;
  mesh.visible = true;
  nextBurst = (nextBurst + 1) % BURSTS;
  // A hollow wooden thump with a seed-rattle on top.
  tone(150, 0.4, 'triangle', 55);
  tone(420, 0.12, 'triangle', 300);
  tone(640, 0.3, 'sine', 240);
}

/** own and around: how much time went by for the player, and for what is around them. */
export function stepBlooms(own, around) {
  if (!mesh.visible) {
    return;
  }
  let alive = false;
  petals.forEach((petal, slot) => {
    if (petal.life > 0) {
      petal.life -= petal.theirs ? around : own;
      alive = true;
    }
    const age = 1 - Math.max(0, petal.life) / SECONDS;
    const out = petal.life > 0 ? 1 - (1 - age) * (1 - age) : 0;
    const size = petal.life > 0 ? petal.size * Math.sin(Math.PI * Math.min(1, age * 0.9 + 0.1)) : 0;
    position.set(
      (petal.x || 0) + (petal.dx || 0) * petal.reach * out || 0,
      (petal.y || 0) + (petal.dy || 0) * petal.reach * out || 0,
      (petal.z || 0) + (petal.dz || 0) * petal.reach * out || 0,
    );
    turn.setFromEuler(euler.set((petal.spin || 0) * age, (petal.spin || 0) * 0.7 * age, 0));
    mesh.setMatrixAt(slot, matrix.compose(position, turn, scale.set(size, size * 0.25, size * 0.7)));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = alive;
}
