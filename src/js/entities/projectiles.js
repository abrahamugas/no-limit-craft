/*
 * Projectiles and explosions.
 *
 * What: everything that flies (arrows, staff bolts, pies, creature shots) and the confetti explosion.
 * How: a shot is { m mesh, p position, v velocity, l seconds left, dmg, fx, col, mob, ghost }.
 *     mob    fired by a creature: can only hit the local player.
 *     ghost  a copy of another player's shot: drawn, but hits nothing (their browser decides hits).
 *     threat set this on a ghost that can hurt the local player, so that the energy eye sees it coming.
 *     blast  it explodes, so coming close is enough. In a "shot" message this is x: 1.
 *   stepShots() moves each shot in sub-steps of at most 0.35 blocks, checks creatures and blocks, and on
 *   impact bursts, and for "boom" shots explodes. explode() pushes and hurts the local player and,
 *   on the machine that simulates creatures, launches every creature in range.
 * Exports: shoot, stepShots, clearShots, explode, creatureHitBy.
 * Careful: explosions are announced over the network by the caller with two different messages:
 *   "bomb" from a client asks the host to apply it to creatures, "boom" from the host only shows it.
 *   Shots with the fan effect (bubbles) fall slowly.
 */
import { P, E, W, NET, playerIsTarget } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { netSend } from '../net/link.js';
import { playerId } from '../core/identity.js';
import { isSolid } from '../world/voxels.js';
import { cutsOff, stopsShot } from '../world/private-space.js';
import { hurtPlayer } from '../player/status.js';
import { hitFoe } from '../player/duel.js';
import { foresee, seeComing } from '../player/eye.js';
import { ownSpeed, shotSpeed } from '../player/slow-time.js';
import { burst, CONFETTI } from './particles.js';
import { hurtCreature, hitCreature, targets } from './creatures.js';

/** Shots pile up while somebody slows down time. Beyond this many the oldest disappear. */
const MOST_SHOTS = 200;

const ballGeometry = new THREE.SphereGeometry(0.16, 8, 6);

const roundedArray = (vector) => vector.toArray().map((value) => +value.toFixed(1));

/** options: { dmg, fx, col, mob, ghost, by name of the creature that fired it, from that creature, size, onHit(creature) for a power move,
 * byPower 'form' for a shape's own shot, onPlayer() for a teacher's } */
export function shoot(origin, direction, speed, options) {
  const mesh = new THREE.Mesh(ballGeometry, new THREE.MeshBasicMaterial({ color: options.col }));
  mesh.scale.setScalar(options.size || 1);
  mesh.position.copy(origin);
  scene.add(mesh);
  if (E.shots.length >= MOST_SHOTS) {
    const oldest = E.shots.shift();
    scene.remove(oldest.m);
    oldest.m.material.dispose();
  }
  E.shots.push({ m: mesh, p: origin.clone(), v: direction.clone().multiplyScalar(speed), l: 3, ...options });
}

export function clearShots() {
  for (const shot of E.shots) {
    scene.remove(shot.m);
  }
  E.shots = [];
}

/** A confetti explosion of radius `radius`. `mine` if the player shot it, so that the energy eye needs no warning. */
export function explode(centre, radius, damage, mine = false) {
  burst(centre, CONFETTI, 40, 8);
  tone(90, 0.35, 'sawtooth', 40);
  const isHit = () => P.p.distanceTo(centre) < radius + 1 && !cutsOff(centre, P.p);
  const land = () => {
    const push = P.p.clone().sub(centre).normalize();
    P.v.add(push.multiplyScalar(9));
    P.v.y = 9;
    hurtPlayer(damage * 0.4, 'a confetti bomb');
  };
  if (isHit()) {
    if (mine) {
      land();
    } else {
      seeComing('Explosion', land, { p: centre.clone(), isHit });
    }
  }
  if (E.duel && E.duel.foe.p.distanceTo(centre) < radius) {
    hitFoe(damage, 'launch', null, false);
  }
  if (NET.client) {
    return;
  }
  for (const creature of [...E.mobs]) {
    if (creature.p.distanceTo(centre) < radius && !cutsOff(centre, creature.p)) {
      hurtCreature(creature, damage, 'launch', creature.p.clone().sub(centre).normalize());
    }
  }
}

const touchesPlayer = (shot) =>
  Math.hypot(shot.p.x - P.p.x, shot.p.z - P.p.z) < 0.6 && shot.p.y > P.p.y && shot.p.y < P.p.y + 1.9;

/** May this shot hurt the player now? One that hangs still in slow motion can't, and the energy eye sees every other. */
const mayHit = (shot) =>
  touchesPlayer(shot) &&
  shotSpeed(shot) >= ownSpeed() &&
  foresee(shot, {
    p: shot.p,
    n: 'Incoming!',
    alone: !!shot.onPlayer,
    stays: () => E.shots.includes(shot) && touchesPlayer(shot),
  });

/** The creature that a point (shot.p) touches, or null. */
export function creatureHitBy(shot, list = targets()) {
  for (const creature of list) {
    const size = creature.t.s * creature.s;
    const radius = 0.55 * size + 0.25;
    const centreY = creature.p.y + 0.8 * size;
    if (
      Math.hypot(shot.p.x - creature.p.x, shot.p.z - creature.p.z) < radius &&
      Math.abs(shot.p.y - centreY) < radius + 0.5
    ) {
      return creature;
    }
  }
  return null;
}

function finishShot(shot) {
  burst(shot.p, [shot.col, '#fff'], 6, 2);
  if (shot.fx === 'boom' && !shot.ghost) {
    if (NET.client) {
      netSend({ k: 'bomb', p: roundedArray(shot.p), d: shot.dmg });
    } else {
      netSend({ k: 'boom', p: roundedArray(shot.p) });
    }
    explode(shot.p, 4.5, shot.dmg, true);
  }
  scene.remove(shot.m);
  shot.m.material.dispose();
}

export function stepShots(frameTime) {
  const shots = E.shots;
  for (let i = shots.length; i--;) {
    const shot = shots[i];
    const dt = frameTime * shotSpeed(shot);
    shot.l -= dt;
    shot.v.y -= (shot.fx === 'fan' ? 1 : 7) * dt;
    const steps = Math.ceil((shot.v.length() * dt) / 0.35);
    let done = shot.l <= 0;
    for (let step = 0; step < steps && !done; step++) {
      const from = W.realms.length ? shot.p.clone() : null;
      shot.p.addScaledVector(shot.v, dt / steps);
      if (from && !shot.ghost && !shot.onPlayer && stopsShot(shot, from, shot.p, playerId())) {
        // It bursts outside, or an explosion would count as one inside.
        shot.p.copy(from);
        done = true;
      } else if (shot.onPlayer) {
        // Thrown by a teacher in a battle, which has health of its own.
        if (mayHit(shot)) {
          shot.onPlayer();
          done = true;
        }
      } else if (shot.mob) {
        if (playerIsTarget() && mayHit(shot)) {
          hurtPlayer(shot.dmg, shot.by || 'a flying thing', 'hit', shot.from);
          done = true;
        }
      } else if (!shot.ghost) {
        const creature = creatureHitBy(shot);
        if (creature) {
          if (shot.fx !== 'boom') {
            hitCreature(
              creature,
              shot.dmg,
              shot.fx,
              shot.v.clone().normalize(),
              shot.byPower || !!shot.onHit,
            );
          }
          shot.onHit?.(creature);
          done = true;
        }
      }
      if (!done && isSolid(Math.floor(shot.p.x), Math.floor(shot.p.y), Math.floor(shot.p.z))) {
        done = true;
      }
    }
    shot.m.position.copy(shot.p);
    if (done) {
      finishShot(shot);
      shots.splice(i, 1);
    }
  }
}
