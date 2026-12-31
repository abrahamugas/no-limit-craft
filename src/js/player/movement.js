/*
 * Player movement, once per frame.
 *
 * What: turns held keys into velocity, applies gravity, flight, swimming, block effects and collisions,
 *   then runs the things that happen "while playing": creature bites, slow healing, mining and
 *   button auto-repeat.
 * How: stepPlayer() works in this order, which matters:
 *     1. count down P.fx timers and the hit cooldown,
 *     2. work out the wanted horizontal velocity from keys, speed boosts and slow-downs,
 *     3. ease the real velocity towards it (slowly in the air and on ice),
 *     4. vertical: flying follows Space (up) and Shift (down); otherwise gravity, swimming and jumping,
 *        Swimming up against an edge climbs out of the water (climbOutSpeed),
 *     5. block effects (player/block-effects.js),
 *     6. move: spectators pass through blocks, everyone else collides and slides,
 *        and stops at players who changed shape (entities/bumping.js),
 *     7. keep the player inside the world, respawn after falling out,
 *     8. bites and healing (survival and adventure), mining, held buttons.
 * Exports: stepPlayer.
 *   Potions and curses change speed, jump and which way the keys go (player/effects.js).
 *   Being made of your domain changes speed and grip, and what stops you (player/domain-powers.js).
 *   A shape from Mimic (P.form) changes speed, jump, size, flying and climbing.
 * Careful: P.ground used in steps 3 to 5 is the value from the previous frame's collision step.
 *   Slow healing only starts once the red damage flash timer has run well below zero (about four
 *   seconds after the last hit).
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { G, P, E, gravityScale, playerIsTarget } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { collides, moveAndSlide, blockAt, touchedEffects } from '../entities/physics.js';
import { biteOf, biteReach } from '../entities/natives.js';
import { myBox, obstaclesForMe, touchesMe } from '../entities/bumping.js';
import { keepInside } from '../world/voxels.js';
import { cutsOff } from '../world/private-space.js';
import { say } from '../ui/log.js';
import { keysDown, isTyping, isSprinting } from './input.js';
import { hasPower } from './abilities.js';
import { canBite, foresee } from './eye.js';
import { SLIDE_GRIP, TUNNEL_FALL, slideSpeed } from './domain-powers.js';
import { hasEffect, jumpFactor, speedFactor } from './effects.js';
import { asSuit, steering } from './living-suit.js';
import { isHeld } from './slow-time.js';
import { hurtPlayer, goToSpawn, mayFly } from './status.js';
import { bodyHalf, bodyHeight, heal, isHidden, wornSuit, wornSuitKey } from './body.js';
import { applyBlockEffects } from './block-effects.js';
import { frostRush } from './frost-rush.js';
import { frostSlow } from './snowcrown.js';
import { rideVelocity } from './storm.js';
import { stepMining, stepHeldButtons } from './tools.js';

const WALK_SPEED = 4.7;
const RUN_SPEED = 7.5;
const GRAVITY = 26;
/** What makes you faster or slower wherever you are: commands, potions and curses, powers and the suit. */
const ownBoost = () =>
  P.fast * speedFactor() * (hasPower('speed') || P.fx.surge > 0 ? 1.9 : 1) * (wornSuit()?.sp || 1);

/** Blocks a second when you run on plain ground. */
export const runSpeed = () => RUN_SPEED * ownBoost();

/** How far above the water a ledge can be to climb onto it from there, in blocks. */
const CLIMB_OUT = 1;

/**
 * The upward speed that gets a swimmer onto the ledge they push against, or 0 if there is none in reach.
 * A swimming stroke alone ends just below the edge, because it stops working once the feet are half out.
 */
function climbOutSpeed(wantedX, wantedZ) {
  const cell = Math.floor(P.p.y);
  const wanted = Math.hypot(wantedX, wantedZ);
  // Only at the surface: the feet are in the topmost layer of the liquid.
  if (!wanted || P.p.y - cell >= 0.5 || BLOCKS[blockAt(P.p, 1)]?.liquid) {
    return 0;
  }
  const fits = (x, y, z) => !collides({ x: P.p.x + x, y: P.p.y + y, z: P.p.z + z }, bodyHalf(), bodyHeight());
  const highest = cell + 1 + CLIMB_OUT - P.p.y;
  for (const [x, z] of [
    [wantedX / wanted, 0],
    [0, wantedZ / wanted],
  ]) {
    // Swimming along an edge is not pushing against it.
    if (Math.abs(x + z) < 0.3 || fits(Math.sign(x) * 0.3, 0, Math.sign(z) * 0.3)) {
      continue;
    }
    // Rise bit by bit until there is room ahead, or until something is overhead.
    for (let rise = 1 / 16; rise < highest + 1 / 16 && fits(0, rise, 0); rise += 1 / 16) {
      if (fits(Math.sign(x) * 0.3, rise, Math.sign(z) * 0.3)) {
        return Math.sqrt(2 * GRAVITY * gravityScale() * (rise + 0.1));
      }
    }
  }
  return 0;
}

/** Hostile creatures hurt on contact, unless they are busy with an order or a status effect. */
function takeBitesAndHeal(dt) {
  if (!playerIsTarget()) {
    return;
  }
  for (const creature of isHidden() ? [] : E.mobs) {
    const isClose = () => creature.p.distanceTo(P.p) < biteReach(creature) || touchesMe(creature);
    if (cutsOff(creature.p, P.p)) {
      continue;
    }
    if (!canBite(creature) || !isClose() || isHeld(creature.p) || P.fx.safe > 0) {
      continue;
    }
    // Every bite is one the energy eye sees coming.
    if (foresee(creature, { p: creature.p, n: creature.t.n, stays: () => !creature.gone && isClose() })) {
      hurtPlayer(creature.k === 'dragon' ? 5 : biteOf(creature), 'a ' + creature.t.n, 'hit', creature);
    }
  }
  // Snowcrown has its own healing (player/snowcrown.js), and nobody heals while cold takes their health.
  if ((P.hp < 20 || P.form) && !(P.fx.red > -4) && !(P.fx.drained > 0) && !hasPower('snowcrown')) {
    heal(dt * 0.5);
  }
}

export function stepPlayer(dt) {
  if (P.turned) {
    // A servant only watches: player/corruption.js moves them along with their body.
    return;
  }
  const spectating = G.mode === 'spectator';
  const suit = wornSuit() || {};
  const touched = spectating ? new Set() : touchedEffects(P.p);
  const timers = P.fx;
  for (const name in timers) {
    if (timers[name] > 0) {
      timers[name] -= dt;
    }
  }
  P.cool -= dt;
  if (P.fly && !spectating && !mayFly()) {
    P.fly = false;
  }
  if (timers.soar > 0 || P.storm) {
    P.fly = true;
  }
  if (P.sunk) {
    // player/domain-powers.js moves whoever is in the ground. They can mine there.
    stepMining(dt, isTyping());
    stepHeldButtons(dt, isTyping());
    return;
  }
  if (P.wearer) {
    // A living suit goes where its wearer goes (player/living-suit.js).
    return;
  }
  const flying = P.fly || spectating;
  /** What a living suit makes its wearer do. Their own keys count for nothing then. */
  const steer = steering();
  const typing = !steer && isTyping();

  let forward = 0;
  let strafe = 0;
  if (steer) {
    ({ forward, strafe } = steer);
  } else if (!typing) {
    forward = (keysDown.KeyW || keysDown.ArrowUp ? 1 : 0) - (keysDown.KeyS || keysDown.ArrowDown ? 1 : 0);
    strafe = (keysDown.KeyD || keysDown.ArrowRight ? 1 : 0) - (keysDown.KeyA || keysDown.ArrowLeft ? 1 : 0);
  }
  if (hasEffect('dizzy')) {
    forward = -forward;
    strafe = -strafe;
  }
  let speed =
    ((steer ? steer.run && !(flying && steer.down) : !typing && isSprinting(flying))
      ? RUN_SPEED
      : WALK_SPEED) *
    (flying ? 2 : 1) *
    (P.form?.speed || 1) *
    frostRush().speed *
    slideSpeed() *
    frostSlow() *
    ownBoost() *
    (touched.has('speed') ? 2.3 : 1);
  if (touched.has('goo')) {
    speed *= 0.25;
  }
  // Roots leave a little room to walk (the energy eye in a tornado).
  if (timers.slowed > 0) {
    speed *= 0.4;
  }
  if (timers.rooted > 0) {
    speed *= 0.3;
  }
  if (P.gold || timers.freeze > 0 || timers.dread > 0) {
    speed = 0;
  }
  const inputLength = Math.hypot(forward, strafe) || 1;
  const sinYaw = Math.sin(P.yaw);
  const cosYaw = Math.cos(P.yaw);
  const wantedX = ((sinYaw * forward - cosYaw * strafe) / inputLength) * speed;
  const wantedZ = ((cosYaw * forward + sinYaw * strafe) / inputLength) * speed;

  // Ice gives very little grip, except in the Frost suit.
  const slipping = touched.has('slip') && wornSuitKey() !== 'frost';
  const firm = slideSpeed() > 1 ? SLIDE_GRIP : 12;
  const grip = Math.min(1, dt * (slipping && firm === 12 ? 1.2 : P.ground || flying ? firm : 3.5));
  P.v.x += (wantedX - P.v.x) * grip;
  P.v.z += (wantedZ - P.v.z) * grip;

  const inLiquid = BLOCKS[blockAt(P.p, 0.5)]?.liquid;
  const goUp =
    (steer ? steer.up : !typing && keysDown.Space) && !(P.gold || timers.dread > 0 || timers.rooted > 0);
  const goDown = steer ? steer.down : !typing && (keysDown.ShiftLeft || keysDown.ShiftRight);
  if (flying) {
    const wantedY = ((goUp ? 1 : 0) - (goDown ? 1 : 0)) * 9;
    P.v.y += (wantedY - P.v.y) * Math.min(1, dt * 10);
  } else {
    P.v.y -= (inLiquid ? 6 : GRAVITY) * gravityScale() * dt;
    if (P.falls) {
      P.v.y = Math.max(P.v.y, -TUNNEL_FALL);
    }
    if (inLiquid) {
      P.v.y = Math.max(P.v.y, -3);
      if (goUp) {
        P.v.y = Math.max(4.2, climbOutSpeed(wantedX, wantedZ));
      }
    } else if (timers.glide > 0 && P.v.y < 0) {
      // Updraft: float down, and stop floating on the ground.
      P.v.y = Math.max(P.v.y, -3.2);
      if (P.ground) {
        timers.glide = 0;
      }
    } else if (goUp && P.ground && !(timers.freeze > 0) && !hasEffect('heavy')) {
      P.v.y =
        (P.form?.jump || 1) *
        8.6 *
        Math.sqrt(
          P.jump *
            frostRush().jump *
            jumpFactor() *
            (hasPower('jump') ? 2.2 : 1) *
            (suit.jump ? suit.jump * 1.4 : 1),
        );
    }
  }

  const ride = rideVelocity(forward, strafe);
  if (ride) {
    P.v.lerp(ride, Math.min(1, dt * 7));
  } else if (!spectating) {
    applyBlockEffects(touched, suit, dt);
  }

  // The eye of the storm rises through roofs and hills.
  if (spectating || P.storm?.kind === 2) {
    P.p.addScaledVector(P.v, dt);
  } else {
    moveAndSlide(P, dt, bodyHalf(), bodyHeight(), obstaclesForMe(), myBox());
    if (P.form?.climb && P.wall && !flying && (forward || strafe)) {
      P.v.y = 4;
    }
  }
  keepInside(P.p, 0.4);
  P.p.y = Math.min(P.p.y, WORLD_TOP + 25);
  if (P.p.y < WORLD_BOTTOM - 8) {
    if (spectating) {
      P.p.y = WORLD_BOTTOM - 8;
    } else {
      goToSpawn();
      say('You fell off the world, so here you are again.');
    }
  }

  takeBitesAndHeal(dt);
  const press = () => {
    stepMining(dt, typing);
    stepHeldButtons(dt, typing);
  };
  if (steer) {
    asSuit(press);
  } else {
    press();
  }
}
