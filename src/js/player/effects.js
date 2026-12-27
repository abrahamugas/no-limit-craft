/*
 * The effects that the local player is under.
 *
 * What: potions, the curse of a Demon's hit, and everything good that a Demon has.
 * How: P.effects is { effect key: seconds left }, see data/effects.js. giveEffects() starts them and does the ones that
 *   happen in a moment. A Demon has every good effect without a time (hasEffect). Who is a Demon is in the host's
 *   list, see player/demon.js.
 *   Where each effect does its work:
 *     here                     regen, poison, burn, the swaying of dizzy, stuck (P.fx.freeze)
 *     player/movement.js       speed, slow, jump, heavy, dizzy keys
 *     player/status.js         guard and fragile (woundFactor), flight
 *     entities/creatures.js and player/golem-burst.js   strength and weak (hitFactor)
 *     player/golem-burst.js and player/duel.js   shadowed (shadowFactor)
 *     player/body.js hidden    player/block-effects.js fireproof    world/sky.js sight    ui/hud.js blind
 * Exports: POTION_SECONDS, hasEffect, speedFactor, jumpFactor, hitFactor, woundFactor, shadowFactor,
 *   giveEffects, clearEffects,
 *   stepEffects, shownEffects.
 * Careful: effects run in the game of whoever has them. Nobody loses health in creative mode. The harmful ones must
 *   be able to end: stuck is short and has a pause, so that hit after hit can't hold somebody for ever.
 */
import { S, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { playerId } from '../core/identity.js';
import { BLOCKS } from '../data/blocks.js';
import { BAD, EFFECTS } from '../data/effects.js';
import { blockAt } from '../entities/physics.js';
import { burst } from '../entities/particles.js';
import { heal } from './body.js';
import { isDemon } from './demon.js';
import { drainPlayer, goToSpawn } from './status.js';
import { endRide } from './storm.js';

export const POTION_SECONDS = 60;
const STUCK_SECONDS = 4;
/** After being stuck, nothing can hold you this long. */
const STUCK_PAUSE = 10;
const REGEN = 1.5;
const POISON = 1;
const BURN = 1;
const HARM = 10;
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;

/** Who did it: effect key -> the end of "You were bonked by ...". */
let causes = {};

export const hasEffect = (key) => P.effects[key] > 0 || (!!EFFECTS[key].good && isDemon(playerId()));

export const speedFactor = () => (hasEffect('speed') ? 1.7 : 1) * (hasEffect('slow') ? 0.5 : 1);
export const jumpFactor = () => (hasEffect('jump') ? 2.2 : 1);
/** What your own hits do. */
export const hitFactor = () => (hasEffect('strength') ? 1.8 : 1) * (hasEffect('weak') ? 0.5 : 1);
/** What hits do to you. */
export const woundFactor = () => (hasEffect('guard') ? 0.5 : 1) * (hasEffect('fragile') ? 1.6 : 1);
/** What shadow attacks do to you, on top of that. */
export const shadowFactor = () => (hasEffect('shadowed') ? 2 : 1);

const AT_ONCE = {
  heal: () => heal(1000),
  cure() {
    BAD.forEach((key) => delete P.effects[key]);
    P.fx.freeze = 0;
    P.fx.core = 0;
    P.fx.dread = 0;
  },
  harm: (cause) => drainPlayer(HARM, cause),
  launch() {
    P.fly = false;
    P.v.y = 22;
  },
  home() {
    endRide();
    goToSpawn();
  },
  stuck() {
    if (!(P.fx.held > 0)) {
      P.fx.held = STUCK_SECONDS + STUCK_PAUSE;
      P.fx.freeze = Math.max(P.fx.freeze || 0, STUCK_SECONDS);
    }
  },
};

/** `cause` finishes the sentence "You were bonked by ...". */
export function giveEffects(keys, seconds, cause) {
  for (const key of keys) {
    if (!EFFECTS[key].once) {
      P.effects[key] = Math.max(P.effects[key] || 0, seconds);
      causes[key] = cause;
    }
  }
  burst(P.p.clone().setY(P.p.y + 1), [...keys.map((key) => EFFECTS[key].c), '#ffffff'], 26, 4);
  tone(
    keys.some((key) => EFFECTS[key].good) ? 420 : 240,
    0.5,
    'triangle',
    keys.some((key) => EFFECTS[key].good) ? 900 : 90,
  );
  // Last, because harm can knock out, which ends all the others.
  keys.filter((key) => EFFECTS[key].once).forEach((key) => AT_ONCE[key](cause));
}

export function clearEffects() {
  P.effects = {};
  causes = {};
  P.fx.held = 0;
}

export function stepEffects(dt) {
  if (hasEffect('regen')) {
    heal(REGEN * dt);
  }
  if (P.effects.burn > 0 && (hasEffect('fireproof') || inWater())) {
    delete P.effects.burn;
  }
  if (P.effects.dizzy > 0 && !reducedMotion) {
    P.yaw += Math.sin(S.clock * 2.1) * 0.7 * dt;
  }
  if (P.effects.burn > 0) {
    if (Math.random() < dt * 6) {
      burst(P.p, ['#ff6a1f', '#ffd83d'], 3, 2);
    }
    drainPlayer(BURN * dt, causes.burn || 'fire');
  }
  if (P.effects.poison > 0) {
    drainPlayer(POISON * dt, causes.poison || 'poison');
  }
  S.sight = hasEffect('sight');
  for (const key in P.effects) {
    P.effects[key] -= dt;
    if (P.effects[key] <= 0) {
      delete P.effects[key];
    }
  }
}

const inWater = () => {
  const block = BLOCKS[blockAt(P.p, 0.5)];
  return !!block?.liquid && !block.fx.includes('hurt');
};

/** What the screen lists, as keys. A Demon has all the good ones anyway. */
export const shownEffects = () =>
  Object.keys(P.effects).filter((key) => !(EFFECTS[key].good && isDemon(playerId())));
