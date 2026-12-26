/*
 * Freezing from the inside out.
 *
 * What: the effect of Snowcrown's X. For ten seconds the victim is slower and loses health until it is
 *   knocked out, while ice grows out of its middle.
 * How: a creature gets st.core, the seconds left, and coreRate, the health it loses per second, worked out
 *   so that all the health it had is gone just before the time is up. creature-ai.js calls stepCore() and
 *   slows it down; flag 256 tells friends and creature-draw.js. drawCore() draws the ice on any model:
 *   shards start at the chest and push outwards as `amount` goes from 0 to 1.
 *   With `ivy` it is the poison of the plant power: the same loss of health, flag 512 as well, and vines
 *   (entities/vines.js) instead of ice.
 *   What it does to a player is in player/snowcrown.js.
 * Exports: CORE_SECONDS, CORE_SLOW, freezeCore, stepCore, drawCore.
 * Careful: freezeCore() and stepCore() are for the machine that simulates creatures. Healing can save the
 *   victim: whoever has health left when the time is up lives on.
 */
import { G } from '../core/state.js';
import { removeCreature } from './creatures.js';
import { burst, floatWord } from './particles.js';
import { cubeGeometry } from './models.js';

export const CORE_SECONDS = 10;
/** Share of the normal speed that is left. */
export const CORE_SLOW = 0.35;
const FLAKES = ['#ffffff', '#cfe6e0', '#e9c6cf'];
const IVY = ['#2f5a24', '#47762c', '#7a3226'];
const SHARDS = 22;

/** Returns false when this creature can't be frozen, or already is. */
export function freezeCore(creature, seconds = CORE_SECONDS, ivy = false) {
  if (creature.gone || creature.gold > 0 || creature.st.core > 0) {
    return false;
  }
  if (creature.k === 'tickler' && G.set.tickSafe) {
    floatWord(creature.p, ivy ? 'that tickles!' : 'can\u2019t freeze me!');
    return false;
  }
  if (creature.owner) {
    // There is nothing inside a Cairnroot that could freeze, and stone has no itch.
    floatWord(creature.p, 'clonk');
    return false;
  }
  creature.st.core = seconds;
  creature.ivy = ivy;
  creature.coreRate = creature.hp / (seconds - 0.4);
  if (creature.t.hos && !creature.order) {
    creature.mad = 8;
  }
  floatWord(creature.p, ivy ? 'itchy!' : 'so c-c-cold!');
  burst(creature.p, ivy ? IVY : FLAKES, 14, 2);
  return true;
}

/** Take away health. Returns true when that was the end of it. */
export function stepCore(creature, dt) {
  creature.hp -= creature.coreRate * dt;
  if (creature.hp > 0) {
    return false;
  }
  burst(creature.p, creature.ivy ? IVY : FLAKES, 40, 5);
  removeCreature(creature);
  return true;
}

const iceMaterial = new THREE.MeshLambertMaterial({
  color: new THREE.Color('#d3ece6').convertSRGBToLinear(),
  emissive: new THREE.Color('#5c8f8c').convertSRGBToLinear(),
  emissiveIntensity: 0.45,
  transparent: true,
  opacity: 0.88,
});
const heartMaterial = new THREE.MeshBasicMaterial({ color: '#ffd79a', toneMapped: false });

function buildIce() {
  const ice = new THREE.Group();
  const heart = new THREE.Mesh(cubeGeometry, heartMaterial);
  ice.add(heart);
  for (let i = 0; i < SHARDS; i++) {
    // Evenly spread directions (a golden spiral), longer towards the sides than up.
    const up = 1 - (2 * (i + 0.5)) / SHARDS;
    const around = i * 2.4;
    const flat = Math.sqrt(1 - up * up);
    const shard = new THREE.Mesh(cubeGeometry, iceMaterial);
    const direction = new THREE.Vector3(Math.cos(around) * flat, up, Math.sin(around) * flat);
    shard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    shard.userData = { direction, length: 0.55 + ((i * 7) % 5) * 0.11 };
    ice.add(shard);
  }
  return ice;
}

/** amount 0 takes the ice off. width and height describe the body in the model's own units. */
export function drawCore(group, amount, width = 0.5, height = 1.6) {
  let { ice } = group.userData;
  if (!(amount > 0)) {
    if (ice) {
      group.remove(ice);
      group.userData.ice = null;
    }
    return;
  }
  if (!ice) {
    ice = buildIce();
    group.userData.ice = ice;
    group.add(ice);
  }
  ice.position.y = height * 0.55;
  ice.scale.set(width * 1.5, height * 0.62, width * 1.5);
  const [heart, ...shards] = ice.children;
  heart.scale.setScalar(0.3 + 0.5 * amount);
  shards.forEach((shard, i) => {
    const grown = Math.max(0.001, Math.min(1, amount * 1.6 - (i % 5) * 0.12));
    const length = shard.userData.length * 1.5 * grown;
    shard.scale.set(0.12 + 0.16 * grown, length, 0.12 + 0.16 * grown);
    shard.position.copy(shard.userData.direction).multiplyScalar(length * 0.5);
  });
}
