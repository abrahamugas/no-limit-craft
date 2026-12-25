/*
 * Particles and floating words.
 *
 * What: confetti bursts (hits, pops, explosions) and short words that float up from creatures.
 * How: 260 tiny cubes share one InstancedMesh and are recycled round-robin; a dead particle is scaled
 *   to zero. Words are label sprites that rise and fade for one second, at most 25 at once.
 * Exports: CONFETTI, burst, floatWord, stepParticles.
 * Careful: because particles are recycled, a very large burst simply overwrites the oldest ones.
 */
import { rnd, pick } from '../core/utils.js';
import { scene, camera } from '../core/renderer.js';
import { cubeGeometry, makeLabel } from './models.js';

export const CONFETTI = ['#ff5f7a', '#ffd83d', '#74e3c5', '#3f8cff', '#b46bff'];

const PARTICLE_COUNT = 260;
const particleMesh = new THREE.InstancedMesh(cubeGeometry, new THREE.MeshBasicMaterial(), PARTICLE_COUNT);
const particles = [];
let nextParticle = 0;
const scratchMatrix = new THREE.Matrix4();
const scratchColor = new THREE.Color();

particleMesh.frustumCulled = false;
scene.add(particleMesh);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  particles.push({ life: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3() });
  particleMesh.setMatrixAt(i, scratchMatrix.makeScale(0, 0, 0));
  particleMesh.setColorAt(i, scratchColor.set('#fff'));
}

const words = [];

/** Throw `count` particles in random colours from `colors` out of a point with the given speed. */
export function burst(origin, colors, count = 14, speed = 4) {
  for (let i = 0; i < count; i++) {
    const particle = particles[nextParticle];
    particle.life = rnd(0.4, 0.9);
    particle.position.set(origin.x + rnd(-0.3, 0.3), origin.y + rnd(0, 0.8), origin.z + rnd(-0.3, 0.3));
    particle.velocity.set(rnd(-speed, speed), rnd(1, speed * 1.4), rnd(-speed, speed));
    particleMesh.setColorAt(nextParticle, scratchColor.set(pick(colors)));
    nextParticle = (nextParticle + 1) % PARTICLE_COUNT;
  }
  particleMesh.instanceColor.needsUpdate = true;
}

export function floatWord(origin, text) {
  if (words.length > 24) {
    return;
  }
  const sprite = makeLabel(text);
  sprite.position.set(origin.x + rnd(-0.4, 0.4), origin.y + 2, origin.z + rnd(-0.4, 0.4));
  scene.add(sprite);
  words.push({ sprite, life: 1 });
}

export function stepParticles(dt) {
  let anyAlive = false;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const particle = particles[i];
    if (particle.life <= 0) {
      continue;
    }
    anyAlive = true;
    particle.life -= dt;
    particle.velocity.y -= 12 * dt;
    particle.position.addScaledVector(particle.velocity, dt);
    // Shrink next to the camera, so that your own bursts do not cover the whole screen.
    const distance = particle.position.distanceTo(camera.position);
    const size = particle.life > 0 ? Math.min(0.12, Math.max(0, distance - 0.8) * 0.05) : 0;
    scratchMatrix.makeScale(size, size, size).setPosition(particle.position);
    particleMesh.setMatrixAt(i, scratchMatrix);
  }
  if (anyAlive) {
    particleMesh.instanceMatrix.needsUpdate = true;
  }
  for (let i = words.length; i--;) {
    const word = words[i];
    word.life -= dt;
    word.sprite.position.y += dt;
    word.sprite.material.opacity = Math.max(0, word.life * 2);
    if (word.life <= 0) {
      scene.remove(word.sprite);
      word.sprite.material.map.dispose();
      word.sprite.material.dispose();
      words.splice(i, 1);
    }
  }
}
