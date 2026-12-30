/*
 * Creature behaviour, once per frame per creature.
 *
 * What: decides where a creature wants to go, applies the blocks it touches, and moves it.
 * How: stepCreature() runs these stages in order:
 *     1. count down status timers,
 *     2. choose a goal: a command order first, then the Tickler's roaming, then chasing players when
 *        angry, otherwise wandering,
 *     3. turn towards the goal,
 *     4. react to touched blocks (launch pads, tickle machines, bombs, ...),
 *     5. apply velocity, gravity or hovering, and collide with the world and with players who changed
 *        shape (entities/bumping.js),
 *     A gold statue (entities/gold.js) skips everything and only falls.
 *     A creature held by a moss trap skips stages 2 to 5, and a guardian takes its goal from its task
 *     (entities/guardians.js).
 *     6. pack the status into `flags` bits for drawing and for sending to friends
 *        (1 tickled, 2 spinning, 4 frozen, 8 dancing, 16 pied; 64 striking and 128 rising
 *        for guardians, 256 frozen from the inside, 512 as well when that is poison ivy, 1024 a gold statue, 2048 turning into a servant,
 *        4096 wrapped in vines, 8192 infected, 16384 trapped in Gloomroot).
 * Exports: stepCreature.
 * Careful: only the host runs this; clients just glide creatures towards the positions the host sends.
 *   A creature can be removed in stage 4 (hurt blocks, bombs, fire), so the code checks hp afterwards
 *   and stops. The order of the stages and of the random calls is what keeps behaviour stable.
 */
import { WORLD_BOTTOM, WORLD_Y } from '../core/constants.js';
import { clamp, rnd, pick } from '../core/utils.js';
import { G, P, E, gravityScale } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { netSend } from '../net/link.js';
import { voxelIndex, groundY, onLand, readCell } from '../world/voxels.js';
import { setBlocks } from '../world/edits.js';
import { trapOwner } from '../world/moss.js';
import { moveAndSlide, blockAt, touchedEffects } from './physics.js';
import { creatureBox, pushAway, shapesFor } from './bumping.js';
import { burst } from './particles.js';
import { applyEffect, changeKind, hurtCreature, removeCreature, nearest, isAngry } from './creatures.js';
import { shoot, explode } from './projectiles.js';
import { stepGuardian } from './guardians.js';
import { NATIVE_SLOW, chaseAsNative, hasTask, hoverInCave, stepHelper } from './natives.js';
import { rot } from './servants.js';
import { CORE_SLOW, stepCore } from './core-frost.js';
import { GOLD_FLAG } from './gold.js';
import { REALM_SLOW } from '../world/frost-realm.js';

const REPEATING_EFFECTS = ['launch', 'bounce', 'fan', 'spin', 'freeze', 'dance'];
const TICKLER_PRANKS = ['tickle', 'tickle', 'spin', 'launch', 'dance', 'pie'];

/** Follow an order given by a command. Fills in plan.goal, plan.speed and plan.stop. */
function followOrder(creature, order, players, plan) {
  const who = order.who === 'me' ? players.find((player) => player.id === order.by) || players[0] : null;
  if (order.do === 'come' || order.do === 'follow') {
    plan.goal = who?.p;
    plan.stop = 2;
    plan.speed *= 1.6;
    if (order.do === 'come' && plan.goal && creature.p.distanceTo(plan.goal) < 2.6) {
      creature.order = null;
    }
  }
  if (order.do === 'away') {
    const from = order.from || who?.p || P.p;
    plan.goal = creature.p.clone().multiplyScalar(2).sub(from);
    plan.speed *= 1.7;
    if (creature.p.distanceTo(from) > 26) {
      creature.order = null;
    }
  }
  if (order.do === 'stay') {
    plan.speed = 0;
  }
  if (order.do === 'dance') {
    creature.st.dance = 0.5;
  }
  if (order.do === 'fight') {
    // Searching all creatures is slow in a crowd, so keep the same enemy for half a second.
    if (!creature.enemy || creature.enemy.gone || !(creature.st.foe > 0)) {
      creature.st.foe = rnd(0.4, 0.7);
      creature.enemy = nearest(
        creature.p,
        E.mobs,
        (other) =>
          other !== creature &&
          (order.kind ? other.k === order.kind : other.k !== creature.k) &&
          other.k !== 'tickler',
      );
    }
    const enemy = creature.enemy;
    if (enemy) {
      plan.goal = enemy.p;
      plan.stop = 1;
      plan.speed *= 1.5;
      if (creature.p.distanceTo(enemy.p) < 1.9 && creature.cd < 0) {
        creature.cd = 0.8;
        hurtCreature(enemy, 3, null, enemy.p.clone().sub(creature.p).normalize());
      }
    } else {
      creature.order = null;
    }
  }
}

/** The Tickler chases the nearest creature it has not pranked in the last few seconds. */
function ticklerRoam(tickler, plan) {
  if (!G.set.tickRoam) {
    plan.speed = 0;
    return;
  }
  const victim = nearest(
    tickler.p,
    E.mobs,
    (other) => other !== tickler && other.k !== 'tickler' && !(other.st.rest > 0),
  );
  if (!victim) {
    return;
  }
  plan.goal = victim.p;
  plan.stop = 1;
  plan.speed *= 1.5;
  if (tickler.p.distanceTo(victim.p) < 2.2 && tickler.cd < 0) {
    tickler.cd = 1.1;
    applyEffect(victim, pick(TICKLER_PRANKS));
    victim.st.rest = 6;
  }
}

/** Chase the nearest attackable player within 16 blocks. Ranged creatures keep their distance and shoot. */
function chasePlayers(creature, players, plan) {
  const type = creature.t;
  const prey = nearest(creature.p, players, (player) => player.target);
  if (!prey || !(creature.p.distanceTo(prey.p) < 16)) {
    return;
  }
  plan.goal = prey.p;
  plan.stop = type.hos === 2 ? 7 : 0.9;
  if (type.hos === 2 && creature.cd < 0 && creature.p.distanceTo(prey.p) < 13) {
    creature.cd = 2;
    const aimAt = prey.p.clone();
    aimAt.y += 1.2;
    const from = creature.p.clone();
    from.y += 1.4;
    shoot(from, aimAt.sub(from).normalize(), 15, {
      dmg: 3,
      col: '#efe6d2',
      mob: 1,
      by: 'a ' + type.n,
      from: creature,
    });
  }
}

/** A standing-on-a-bomb creature sets it off, for everyone. */
function triggerBombUnder(creature) {
  const index = voxelIndex(
    Math.floor(creature.p.x),
    Math.floor(creature.p.y - 0.08),
    Math.floor(creature.p.z),
  );
  if (BLOCKS[readCell(index)]?.fx.includes('boom')) {
    setBlocks([[index, 0]]);
    const centre = creature.p.clone();
    netSend({ k: 'boom', p: centre.toArray().map((value) => +value.toFixed(1)) });
    explode(centre, 5, 6);
  }
}

function reactToTouchedBlocks(creature, touched, dt) {
  const status = creature.st;
  for (const effect of touched) {
    if (REPEATING_EFFECTS.includes(effect)) {
      applyEffect(creature, effect);
    }
    if (effect === 'tickle') {
      applyEffect(creature, 'tickle');
    }
    if (effect === 'shrink' && !(status.sh > 0)) {
      applyEffect(creature, effect);
      status.sh = 1;
    }
    if (effect === 'hurt' && !(status.hb > 0)) {
      status.hb = 0.7;
      hurtCreature(creature, 2);
    }
    if (effect === 'boom') {
      triggerBombUnder(creature);
    }
    if (effect === 'tele' && !(status.tp > 0)) {
      status.tp = 2;
      const [x, z] = onLand(creature.p.x + rnd(-40, 40), creature.p.z + rnd(-40, 40), 4);
      creature.p.set(x, groundY(x, z) + 1, z);
    }
    if (effect === 'heal') {
      creature.hp = Math.min(creature.t.hp, creature.hp + dt * 3);
    }
  }
}

const packFlags = (status, ivy) =>
  (status.tickle > 0 ? 1 : 0) |
  (status.spin > 0 ? 2 : 0) |
  (status.freeze > 0 ? 4 : 0) |
  (status.dance > 0 ? 8 : 0) |
  (status.pie > 0 ? 16 : 0) |
  (status.work > 0 ? 64 : 0) |
  (status.rise > 0 ? 128 : 0) |
  (status.core > 0 ? 256 : 0) |
  (status.core > 0 && ivy ? 512 : 0) |
  (status.rot > 0 ? 2048 : 0) |
  (status.wrap > 0 ? 4096 : 0) |
  (status.infect > 0 ? 8192 : 0) |
  (status.snare > 0 ? 16384 : 0);

const INFECT_DAMAGE = 1.5;
const INFECT_REACH = 2.5;

/** Once a second: the infection hurts, and jumps to one hostile creature close by. */
function sicken(creature) {
  const { hitBy } = creature;
  if (!creature.caughtIt && creature.t.hos && !creature.owner) {
    const next = nearest(
      creature.p,
      E.mobs,
      (other) => other !== creature && other.t.hos && !other.owner && !(other.st.infect > 0),
    );
    if (next && next.p.distanceTo(creature.p) < INFECT_REACH) {
      applyEffect(next, 'infect');
      next.caughtIt = 1;
      next.hitBy = hitBy;
    }
  }
  burst(creature.p, ['#7f8f35', '#ffb84a'], 5, 2);
  hurtCreature(creature, INFECT_DAMAGE);
}

/** Gold stands where it is, or falls down. Its other states wait until it is free. */
function stepStatue(creature, dt) {
  creature.st.chip = Math.max(0, (creature.st.chip || 0) - dt);
  creature.v.x = 0;
  creature.v.z = 0;
  creature.v.y -= 24 * gravityScale(creature.p) * dt;
  const size = creature.t.s * creature.s;
  moveAndSlide(creature, dt, Math.min(0.45, 0.32 * size), Math.min(2.6, 1.2 * size), [], null);
  if (creature.p.y < WORLD_BOTTOM - 6) {
    creature.p.y = WORLD_Y - 2;
  }
  creature.flags = GOLD_FLAG | 4;
}

/** players is the list from everyone() in net/link.js, worked out once per frame by the caller. */
export function stepCreature(creature, dt, players) {
  const status = creature.st;
  const type = creature.t;
  const hovers = type.look === 'fly' || type.look === 'float';

  if (creature.gold > 0) {
    stepStatue(creature, dt);
    return;
  }
  for (const name in status) {
    if (status[name] > 0) {
      status[name] -= dt;
    }
  }
  if (creature.life && (creature.life -= dt) <= 0) {
    removeCreature(creature, true);
    return;
  }
  if (status.grip > 0) {
    // player/gear-moves.js puts it where it is held.
    creature.v.set(0, 0, 0);
    creature.flags = packFlags(status, creature.ivy) | 4;
    return;
  }
  if (status.infect > 0 && !(status.sick > 0)) {
    status.sick = 1;
    sicken(creature);
    if (creature.gone) {
      return;
    }
  }
  creature.cd -= dt;
  creature.wt -= dt;
  if (status.wrap > 0 || status.snare > 0) {
    // Nor can it throw anything.
    creature.cd = Math.max(creature.cd, 0.3);
  }
  if (creature.mad > 0) {
    creature.mad -= dt;
  }

  if (creature.was && !(status.morph > 0)) {
    changeKind(creature, creature.was);
    creature.was = null;
    burst(creature.p, ['#c08ae0', '#ffffff'], 14, 3);
    return;
  }
  if (creature.order?.left && (creature.order.left -= dt) <= 0) {
    creature.order = null;
  }

  if (status.core > 0 && stepCore(creature, dt)) {
    return;
  }

  if (creature.trap) {
    // Held by moss: it stands still, like a frozen creature, until its trap is opened.
    creature.pin = creature.pin || creature.p.clone();
    creature.p.copy(creature.pin);
    creature.v.set(0, 0, 0);
    creature.trapBy = creature.trapBy || trapOwner(creature.trap);
    creature.flags = packFlags(status, creature.ivy) | 4;
    rot(creature, creature.trapBy, dt);
    return;
  }

  const plan = { goal: null, speed: type.sp * (creature.fast || 1), stop: 0.6 };
  const order = creature.order;
  if (order) {
    followOrder(creature, order, players, plan);
  } else if (creature.owner) {
    stepGuardian(creature, dt, players, plan);
    if (creature.gone) {
      return;
    }
  } else if (creature.k === 'tickler') {
    ticklerRoam(creature, plan);
  } else if (hasTask(creature)) {
    // A friendly creature of a private dimension that was told to do something.
    stepHelper(creature, dt, players, plan);
    if (creature.gone) {
      return;
    }
  } else if (creature.t.native && creature.t.hos) {
    if (G.set.mobsBite) {
      chaseAsNative(creature, players, plan);
    }
  } else if (isAngry(creature) && G.set.mobsBite) {
    chasePlayers(creature, players, plan);
  }
  if (!plan.goal && plan.speed && !order && !creature.owner && !hasTask(creature)) {
    // Wander: every few seconds pick a nearby point, or decide to stand still.
    if (creature.wt < 0) {
      creature.wt = rnd(2, 6);
      creature.gp =
        Math.random() < 0.6 ? creature.p.clone().add(new THREE.Vector3(rnd(-7, 7), 0, rnd(-7, 7))) : null;
      if (creature.home && creature.p.distanceTo(creature.home) > 14) {
        creature.gp = creature.home.clone();
      }
    }
    plan.goal = creature.gp;
    plan.speed *= 0.6;
  }
  let speed =
    plan.speed *
    (status.core > 0 ? CORE_SLOW : 1) *
    (status.slow > 0 ? NATIVE_SLOW : 1) *
    (status.realm > 0 ? REALM_SLOW : 1);
  const goal = plan.goal;
  if (
    [status.freeze, status.tickle, status.dance, status.spin, status.wrap, status.snare].some(
      (left) => left > 0,
    )
  ) {
    speed = 0;
  }

  let moveX = 0;
  let moveZ = 0;
  if (goal && speed) {
    const dx = goal.x - creature.p.x;
    const dz = goal.z - creature.p.z;
    const distance = Math.hypot(dx, dz);
    if (distance > plan.stop) {
      moveX = dx / distance;
      moveZ = dz / distance;
      const wantedYaw = Math.atan2(moveX, moveZ);
      const turn = Math.atan2(Math.sin(wantedYaw - creature.yaw), Math.cos(wantedYaw - creature.yaw));
      creature.yaw += turn * Math.min(1, dt * 8);
    } else if (creature.gp === goal) {
      creature.gp = null;
    }
  }

  const touched = touchedEffects(creature.p);
  const steering = Math.min(1, dt * (creature.ground || hovers ? 8 : 2));
  reactToTouchedBlocks(creature, touched, dt);
  if (creature.gone) {
    return;
  }
  if (status.fire > 0) {
    if (!(status.fb > 0)) {
      status.fb = 0.6;
      hurtCreature(creature, 1.5);
      burst(creature.p, ['#ff6a1f', '#ffd83d'], 4, 2);
    }
    speed *= 1.6;
  }
  if (creature.gone) {
    return;
  }
  if (touched.has('goo')) {
    speed *= 0.12;
    creature.v.y *= 0.7;
  }
  if (touched.has('speed')) {
    speed *= 2.4;
  }

  creature.v.x += (moveX * speed - creature.v.x) * steering;
  creature.v.z += (moveZ * speed - creature.v.z) * steering;
  const inLiquid = BLOCKS[blockAt(creature.p, 0.3)]?.liquid;
  if (hovers) {
    const hoverHeight = type.native
      ? hoverInCave(creature)
      : groundY(creature.p.x, creature.p.z) + (type.look === 'fly' ? 2.5 : 0.6);
    creature.v.y += ((hoverHeight - creature.p.y) * 1.5 - creature.v.y) * Math.min(1, dt * 2);
  } else {
    // Creatures float upwards in liquid instead of sinking.
    creature.v.y -= (inLiquid ? -6 : 24) * gravityScale(creature.p) * dt;
  }
  if (inLiquid && !hovers) {
    creature.v.y = clamp(creature.v.y, -2, 2.5);
  }
  const hops = status.dance > 0 || (creature.k === 'slime' && (moveX || moveZ));
  if (hops && creature.ground) {
    creature.v.y = 5;
  }
  const halfWidth = Math.min(0.45, 0.32 * type.s * creature.s);
  const upright = type.look === 'biped' || type.look === 'tickler';
  const height = Math.min(2.6, (upright ? 1.6 : 0.9) * type.s * creature.s);
  const shapes = shapesFor(creature);
  const box = shapes.length ? creatureBox(creature) : null;
  if (box) {
    pushAway(creature, box, shapes);
  }
  moveAndSlide(creature, dt, halfWidth, height, shapes, box);
  // Jump over a one-block step when walking into it.
  if (creature.wall && creature.ground && (moveX || moveZ)) {
    creature.v.y = 8.4 * Math.sqrt(gravityScale(creature.p));
  }
  if (creature.p.y < WORLD_BOTTOM - 6) {
    creature.p.set(creature.p.x, WORLD_Y - 2, creature.p.z);
  }
  creature.walk += Math.hypot(creature.v.x, creature.v.z) * dt * 5;
  creature.flags = packFlags(status, creature.ivy);
}
