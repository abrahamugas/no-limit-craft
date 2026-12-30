/*
 * Creature animation.
 *
 * What: copies a creature's simulated state onto its model each frame and animates it.
 * How: position and facing come from the record; the `flags` bits add the status animations (spinning,
 *   dancing sway, tickle wobble, squashed by a pie, frozen stiff). Blobs pulse, floaters bob, wings
 *   flap, a shadow hand sways and grabs, a Cairnroot's stones turn and its loose stones circle and strike, Tickler arms wave and legs swing with the distance walked.
 *   The bodies of the private dimensions have limbs that wave, wind or are raised before a strike: entities/native-models.js.
 * Exports: drawCreature.
 * Careful: this runs for clients too, driven only by what the host sends (position, yaw, size, flags),
 *   so it must not read status timers or anything else that only the host has.
 */
import { CORE_SECONDS, drawCore } from './core-frost.js';
import { drawVines } from './vines.js';
import { ROT_SECONDS, isServant } from './servants.js';
import { drawMoss, nameServant } from './servant-look.js';
import { P } from '../core/state.js';
import { GOLD_FLAG, drawGold } from './gold.js';
import { shareLeft } from './natives.js';

export function drawCreature(creature, dt, clock) {
  const group = creature.g;
  const flags = creature.flags || 0;
  const tickled = flags & 1;
  const spinning = flags & 2;
  const frozen = flags & 4;
  const dancing = flags & 8;
  const pied = flags & 16;
  const look = creature.t.look;

  group.position.copy(creature.p);
  let yaw = creature.yaw;
  if (spinning) {
    yaw = clock * 14;
  }
  if (dancing) {
    yaw += Math.sin(clock * 9) * 0.9;
  }
  group.rotation.set(0, yaw, tickled ? Math.sin(clock * 34) * 0.16 : 0);

  const size = creature.t.s * creature.s;
  const pulse = look === 'blob' && !(flags & GOLD_FLAG) ? 1 + Math.sin(clock * 6 + creature.id) * 0.08 : 1;
  group.scale.set(size / pulse, size * pulse * (pied ? 0.8 : 1), size / pulse);
  if (look === 'cairn' || look === 'hand' || look === 'sprig') {
    // Rise out of the ground once each time the host says so.
    const data = group.userData;
    data.rise = flags & 128 && !data.rose ? 1 : Math.max(0, (data.rise || 0) - dt * 1.4);
    data.rose = flags & 128;
    group.position.y -= data.rise * 1.7 * size;
    // It walks with a heavy rocking of the whole pile. A hand or a plant glides.
    group.rotation.z += look !== 'cairn' ? 0 : Math.sin(creature.walk * 0.5) * 0.05;
  }
  if (look === 'cairn' || look === 'hand' || look === 'sprig' || creature.t.native) {
    const data = group.userData;
    data.strike = (data.strike || 0) + ((flags & 64 ? 1 : 0) - (data.strike || 0)) * Math.min(1, dt * 14);
  }
  if (look === 'float' && !(flags & GOLD_FLAG)) {
    group.position.y += Math.sin(clock * 2 + creature.id) * 0.15;
  }
  if (frozen) {
    group.rotation.z = 0;
  }

  const coldFor = flags & 256 ? (group.userData.cold || 0) + dt : 0;
  group.userData.cold = coldFor;
  const upright = look === 'biped' || look === 'tickler';
  const ivy = flags & 512;
  drawCore(group, ivy ? 0 : coldFor / CORE_SECONDS, upright ? 0.5 : 0.7, upright ? 1.6 : 0.9);
  const wrapped = flags & 4096;
  group.userData.wrapped = wrapped ? (group.userData.wrapped || 0) + dt : 0;
  drawVines(
    group,
    ivy ? 'ivy' : wrapped ? 'thorns' : '',
    ivy ? coldFor / 2 : group.userData.wrapped * 1.5,
    upright ? 0.45 : 0.75,
    upright ? 1.6 : 0.9,
  );

  const data = group.userData;
  data.rot = flags & 2048 ? Math.min(1, (data.rot || 0) + dt / ROT_SECONDS) : 0;
  if (look !== 'cairn') {
    drawMoss(
      group,
      isServant(creature) || flags & 16384 ? 1 : Math.max(data.rot, flags & 8192 ? 0.6 : 0),
      upright ? 0.34 : 0.42,
      upright ? 1.6 : 1,
    );
    nameServant(group, creature.soul);
  }
  // Nobody sees the body they look out of.
  group.visible = creature.id !== P.turned?.id;
  const isGold = !!(flags & GOLD_FLAG);
  drawGold(group, isGold);
  if (isGold) {
    // A statue keeps the pose it had.
    return;
  }

  const groundSpeed = Math.hypot(creature.v.x, creature.v.z);
  group.userData.legs.forEach((limb, i) => {
    if (limb.userData.stone) {
      // Each stone of the pile grinds round by itself, more while walking or dancing.
      const swing = 0.06 + Math.min(0.3, groundSpeed * 0.06) + (dancing ? 0.9 : 0);
      limb.rotation.y = Math.sin(clock * (dancing ? 5 : 1.1) + limb.userData.stone * 2.1) * swing;
    } else if (limb.userData.orbit) {
      const strike = group.userData.strike || 0;
      const angle = frozen ? 0.6 : clock * 0.9 + strike * 2;
      const side = limb.userData.orbit;
      limb.position.set(
        Math.cos(angle) * 0.78 * side * (1 - strike * 0.7),
        0.85 + Math.sin(clock * 1.7 + side) * 0.08,
        Math.sin(angle) * 0.78 * side * (1 - strike) + strike * 0.95,
      );
      limb.rotation.set(clock * 0.7 * side, clock * 0.5, 0);
    } else if (limb.userData.reach) {
      // The arm sways and grabs, the fingers open and close.
      const strike = group.userData.strike || 0;
      const sway = frozen ? 0 : Math.sin(clock * (dancing ? 7 : 1.7) + creature.id * 1.3 + i * 0.7);
      const isArm = limb.userData.reach === 1;
      limb.rotation.x = isArm ? 0.12 + sway * 0.14 + strike * 0.8 : 0.3 + sway * 0.25 + strike * 0.7;
      if (isArm) {
        limb.rotation.z = frozen ? 0 : Math.cos(clock * 1.3 + creature.id) * 0.12;
      }
    } else if (limb.userData.jaw) {
      const strike = group.userData.strike || 0;
      const open = 0.42 + (frozen ? 0 : Math.sin(clock * (dancing ? 9 : 2.6) + creature.id) * 0.12);
      limb.rotation.x = -limb.userData.jaw * open * (limb.userData.gape ? 1 + strike : 1 - strike);
    } else if (limb.userData.sway !== undefined) {
      const wave = frozen ? 0 : Math.sin(clock * (dancing ? 7 : 2) + creature.id + limb.userData.sway * 0.9);
      const strong = limb.userData.whip ? 0.3 + (group.userData.strike || 0) * 0.5 : 0.14;
      limb.rotation.z = wave * strong;
      limb.rotation.x = Math.cos(clock * 1.6 + limb.userData.sway) * strong * (frozen ? 0 : 0.6);
    } else if (limb.userData.slither !== undefined) {
      const wave = creature.walk * 0.7 + clock * (frozen ? 0 : 1.2) - limb.userData.slither * 0.9;
      limb.position.x = Math.sin(wave) * 0.1;
      limb.rotation.y = Math.cos(wave) * 0.3;
    } else if (limb.userData.raise) {
      const strike = group.userData.strike || 0;
      const swing = Math.sin(creature.walk + (i % 2 ? Math.PI : 0)) * Math.min(0.6, groundSpeed * 0.3);
      limb.rotation.x = (frozen ? 0 : swing) * (1 - strike) - strike * 2.7;
    } else if (limb.userData.guard) {
      // Up in front of the body, down after a strike (flag 128), and broken when it is half beaten.
      const isDown = !!(flags & (128 | 64)) || frozen;
      const data = group.userData;
      data.down = (data.down || 0) + ((isDown ? 1 : 0) - (data.down || 0)) * Math.min(1, dt * 8);
      limb.rotation.set(-0.15 + data.down * 0.5, (1 - data.down) * 0.55 - data.down * 0.8, 0);
      limb.children.forEach((child) => {
        child.visible = !child.userData.breaks || shareLeft(creature) > 0.5;
      });
    } else if (limb.userData.w) {
      limb.rotation.z = Math.sin(clock * (creature.k === 'bee' ? 40 : 11)) * 0.6 * limb.userData.w;
    } else if (limb.userData.arm) {
      limb.rotation.x = Math.sin(clock * 10 + i * 2) * 0.5;
    } else if (frozen) {
      limb.rotation.x = 0;
    } else {
      const phase = creature.walk + (i % 2 ? Math.PI : 0) + (i > 1 && look === 'quad' ? 1.5 : 0);
      const armsSwingOpposite = look === 'biped' && i > 1 ? -1 : 1;
      limb.rotation.x = Math.sin(phase) * Math.min(0.8, groundSpeed * 0.5) * armsSwingOpposite;
    }
  });
}
