/*
 * The toolbox behind every move.
 *
 * What: aiming, finding creatures, hurting them, showing looks, and moves that go on for a while.
 * How: makeCast() gives a move everything it needs in one object:
 *     move, info, owned, power   what is used, by which power and how strong
 *     direction, flat            where the camera looks, and the same without up and down
 *     reach, time, dmg           the move's numbers after levels
 *     near(point, reach), ahead(reach)   creatures around a point or under the crosshair. For Shadow, Energy and
 *                                Gloomroot also players, see player/smite.js
 *     hit(list, options)         hurt creatures: { dmg, fx, from, towards }, where from is
 *                                the point they fly away from and towards one they are dragged to
 *     look(type, p, options)     show it here and for friends
 *   keepGoing() runs a function every so often until its time is up; stepCasting() drives those each frame
 *   and remembers where the player was, for Rewind.
 * Exports: makeCast, keepGoing, stepCasting, stopCasting, creaturesNear, creatureAhead, spotAhead, whereIWas.
 * Careful: moves run in the game of whoever uses them, also for friends. Hits go to the host in one message
 *   per tick, so keep ticks at 0.2 seconds or slower. stopCasting() must run when the player leaves a world.
 */
import { clamp } from '../core/utils.js';
import { P } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { camera } from '../core/renderer.js';
import { netSend } from '../net/link.js';
import { isIndoors } from '../world/indoors.js';
import { groundY, isSolid } from '../world/voxels.js';
import { hitCreatures, targets } from '../entities/creatures.js';
import { showLook } from '../entities/power-looks.js';
import { gainXp } from './abilities.js';
import { friendAhead, friendsNear, smite, strongKey } from './smite.js';
import { aimCreature, raycastBlock } from './tools.js';

const MOST_HITS = 40;
const REMEMBER_SECONDS = 4;
const rounded = (vector, digits) => vector.toArray().map((value) => +value.toFixed(digits));

/** Moves that are still going: { left, every, wait, count, tick(count), frame(dt), end() } */
let going = [];
/** Where the player was, newest last: { p, hp, at } */
let trailOfPlaces = [];
let clock = 0;

const mine = (creature) => creature.owner && creature.owner === playerId();

/** Living creatures around a point, nearest first, never your own guardians. */
export const creaturesNear = (point, reach) =>
  targets()
    .filter(
      (creature) => !mine(creature) && creature.p.distanceTo(point) < reach + creature.t.s * creature.s * 0.4,
    )
    .sort((a, b) => a.p.distanceToSquared(point) - b.p.distanceToSquared(point))
    .slice(0, MOST_HITS);

/** The creature under the crosshair, unless a block is in front of it. */
export function creatureAhead(reach) {
  const aimed = aimCreature(reach);
  const block = raycastBlock(reach);
  return aimed && !mine(aimed.m) && (!block || aimed.t < block.t + 0.3) ? aimed.m : null;
}

/** The place the player looks at: a creature's feet, the top of a block, or the ground ahead. */
export function spotAhead(reach) {
  const creature = creatureAhead(reach);
  if (creature) {
    return creature.p.clone();
  }
  const block = raycastBlock(reach, true);
  if (block) {
    return new THREE.Vector3(block.x + 0.5 + block.n[0], block.y + 1, block.z + 0.5 + block.n[2]);
  }
  const ahead = camera.getWorldDirection(new THREE.Vector3()).setY(0);
  const spot = P.p.clone().addScaledVector(ahead.lengthSq() ? ahead.normalize() : ahead, reach * 0.6);
  spot.y = Math.min(P.p.y + 6, Math.max(0, groundY(spot.x, spot.z)));
  if (isIndoors(P.p)) {
    while (spot.y > 1 && !isSolid(Math.floor(spot.x), Math.floor(spot.y) - 1, Math.floor(spot.z))) {
      spot.y = Math.floor(spot.y) - 1;
    }
  }
  return spot;
}

export function makeCast({ move, info, owned, power }) {
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const flat = direction.clone().setY(0);
  if (flat.lengthSq() < 0.001) {
    flat.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  }
  flat.normalize();
  const counted = new Set();
  // Set for the powers that also hit players.
  const strong = strongKey(owned);
  return {
    move,
    info,
    owned,
    power,
    direction,
    flat,
    dmg: (move.dmg || 0) * power,
    reach: move.reach ? move.reach * (0.95 + owned.level * 0.03) : 0,
    time: move.time ? move.time * (0.9 + owned.level * 0.03) : 0,
    near(point, wide) {
      const creatures = creaturesNear(point, wide);
      return strong
        ? [...friendsNear(point, wide), ...creatures]
            .sort((a, b) => a.p.distanceToSquared(point) - b.p.distanceToSquared(point))
            .slice(0, MOST_HITS)
        : creatures;
    },
    ahead(far) {
      const creature = creatureAhead(far);
      const friend = strong && friendAhead(far);
      const nearer = !creature || (friend && friend.t < aimCreature(far).t);
      return friend && nearer ? friend.m : creature;
    },
    hit(list, { dmg = move.dmg, fx = move.fx, from = P.p, towards = null } = {}) {
      const targets = list.slice(0, MOST_HITS);
      const damage = clamp(dmg * power, 0, 25);
      const players = targets.filter((target) => target.peer);
      if (players.length) {
        smite(strong, players, damage);
      }
      const creatures = players.length ? targets.filter((target) => !target.peer) : targets;
      hitCreatures(creatures, damage, fx, (creature) => {
        if (towards) {
          // Shorter for creatures that are nearly there, so that they don't fly past.
          const there = towards.clone().sub(creature.p).setY(0);
          return there.divideScalar(Math.max(7, there.length()));
        }
        const away = creature.p.clone().sub(from).setY(0);
        return away.lengthSq() > 0.0001 ? away.normalize() : flat.clone();
      });
      // The same creature only teaches you something once per use.
      const before = counted.size;
      targets.forEach((creature) => counted.size < 5 && counted.add(creature.id));
      if (counted.size > before) {
        gainXp(owned, (counted.size - before) * 3);
      }
      return targets.length;
    },
    look(type, p, { v, s = 4, d = 0.6, follow = false, speed } = {}) {
      const look = {
        t: type,
        p: rounded(p, 1),
        v: v ? rounded(v, 2) : [0, 0, 0],
        s: +s.toFixed(1),
        d: +d.toFixed(2),
      };
      look.c = [info.c, info.c2 || '#ffffff'];
      if (speed) {
        look.speed = speed;
      }
      showLook(look, follow ? P : null);
      netSend({ k: 'look', ...look, ...(follow ? { f: 1 } : {}) });
    },
  };
}

/** Run tick(count) at once and then every `every` seconds until `seconds` are over. */
export function keepGoing(seconds, every, tick, { frame, end } = {}) {
  const entry = { left: seconds, every, wait: every, count: 0, tick, frame, end };
  going.push(entry);
  tick(entry.count++, entry);
  return entry;
}

export const whereIWas = () => trailOfPlaces[0] || null;

export function stopCasting() {
  going = [];
  trailOfPlaces = [];
}

export function stepCasting(dt) {
  clock += dt;
  if (!trailOfPlaces.length || clock - trailOfPlaces.at(-1).at > 0.25) {
    trailOfPlaces.push({ p: P.p.clone(), hp: P.hp, at: clock });
    trailOfPlaces = trailOfPlaces.filter(({ at }) => clock - at <= REMEMBER_SECONDS);
  }
  for (const entry of [...going]) {
    entry.left -= dt;
    entry.wait -= dt;
    entry.frame?.(dt, entry);
    // Leaving the world during a move empties the list.
    if (!going.includes(entry)) {
      continue;
    }
    if (entry.left <= 0) {
      going = going.filter((other) => other !== entry);
      entry.end?.();
    } else if (entry.wait <= 0) {
      entry.wait += entry.every;
      entry.tick(entry.count++, entry);
    }
  }
}
