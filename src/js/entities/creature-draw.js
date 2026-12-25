/*
 * Creature animation.
 *
 * What: copies a creature's simulated state onto its model each frame and animates it.
 * How: position and facing come from the record; the `flags` bits add the status animations (spinning,
 *   dancing sway, tickle wobble, squashed by a pie, frozen stiff). Blobs pulse, floaters bob, wings
 *   flap, Tickler arms wave and legs swing with the distance walked.
 * Exports: drawCreature.
 * Careful: this runs for clients too, driven only by what the host sends (position, yaw, size, flags),
 *   so it must not read status timers or anything else that only the host has.
 */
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
  const pulse = look === 'blob' ? 1 + Math.sin(clock * 6 + creature.id) * 0.08 : 1;
  group.scale.set(size / pulse, size * pulse * (pied ? 0.8 : 1), size / pulse);
  if (look === 'float') {
    group.position.y += Math.sin(clock * 2 + creature.id) * 0.15;
  }
  if (frozen) {
    group.rotation.z = 0;
  }

  const groundSpeed = Math.hypot(creature.v.x, creature.v.z);
  group.userData.legs.forEach((limb, i) => {
    if (limb.userData.w) {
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
