/*
 * The player's health, spawn point, game mode and flying.
 *
 * What: taking damage, going back to the start, switching mode, and the rules for flight.
 * How: health is 0 to 20. Damage is reduced by the suit's `def`, then the player is safe for a moment
 *   (P.fx.safe) and the screen flashes red (P.fx.red). At zero the player is healed and sent to spawn.
 *   The spawn point is the first dry, non-icy column found spiralling out from the world's start.
 *   Being knocked out ends every potion and curse, and being a Demon (player/effects.js, player/demon.js).
 *   drainPlayer() is for harm that goes on for a while (Snowcrown): no armour, no flash, no safe moment.
 * Exports: hurtPlayer, drainPlayer, goToSpawn, setMode, unstickPlayer, mayFly, toggleFly.
 *   After a change of shape with Mimic the shape takes the damage (player/form.js).
 * Careful: a gold statue (player/golden.js) can't be hurt and can't fly. Damage only applies in survival and adventure (playerIsTarget). Switching mode keeps the
 *   player flying only when going to spectator, or staying in creative while already flying.
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { G, P, W, playerIsTarget } from '../core/state.js';
import { tone } from '../core/audio.js';
import { WATER, LAVA, ICE } from '../data/blocks.js';
import { getBlock, topY, groundY, onLand } from '../world/voxels.js';
import { nearestSite, WORLD_MIDDLE } from '../world/sites.js';
import { collides } from '../entities/physics.js';
import { hasWorkingPower } from './abilities.js';
import { bodyHalf, bodyHeight, wornSuit } from './body.js';
import { chillBack, domainGuard } from './domain-powers.js';
import { endOwnDemon } from './demon.js';
import { clearEffects, woundFactor } from './effects.js';
import { breakForm } from './form.js';
import { biteBack } from './native-gear.js';
import { isBound, knockedOut, relay, suitTakes } from './living-suit.js';
import { clearSnowcrown } from './snowcrown.js';
import { clearStorm } from './storm.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { heldGuard } from './boss-prizes.js';

/** Lift the player straight up until they are no longer inside solid blocks. */
export function unstickPlayer() {
  let tries = 0;
  while (collides(P.p, bodyHalf(), bodyHeight(), P.passes) && tries++ < WORLD_TOP - WORLD_BOTTOM) {
    P.p.y += 1;
  }
}

/** [x, z, yaw] of the start: the place the player picked, or the world's own starting point. */
function startPoint() {
  const first = W.sites[0];
  if (!first) {
    return [52, 44, 0];
  }
  if (first.type === 'shrine') {
    return [first.x, first.z - 8, 0];
  }
  const chosen = P.start && nearestSite(P.start, WORLD_MIDDLE, WORLD_MIDDLE);
  if (chosen?.type === 'castle') {
    // In front of the gate, which faces the middle of the world.
    const side = chosen.x < WORLD_MIDDLE ? 1 : -1;
    return [chosen.x + side * 36, chosen.z, (-side * Math.PI) / 2];
  }
  if (chosen) {
    // The big school's position is its front door.
    const back = chosen.pads ? 7 : chosen.type === 'camp' ? 9 : 22;
    return [chosen.x, chosen.z - back, 0];
  }
  return [first.x, first.z, 0];
}

export function goToSpawn() {
  const [startX, startZ, startYaw] = startPoint();
  let spawnX = startX;
  let spawnZ = startZ;
  for (let radius = 0; radius < 44; radius++) {
    let found = false;
    for (let step = 0; step < 16; step++) {
      const [x, z] = onLand(
        Math.round(startX + Math.cos(step * 0.4) * radius),
        Math.round(startZ + Math.sin(step * 0.4) * radius),
        2,
      );
      const y = topY(x, z);
      const block = getBlock(x, y, z);
      if (y > 0 && block !== WATER && block !== LAVA && block !== ICE) {
        spawnX = x;
        spawnZ = z;
        found = true;
        break;
      }
    }
    if (found) {
      break;
    }
  }
  P.p.set(spawnX + 0.5, Math.max(1, groundY(spawnX, spawnZ)) + 0.1, spawnZ + 0.5);
  P.v.set(0, 0, 0);
  P.yaw = startYaw;
  P.pitch = 0.05;
}

function checkKnockOut(cause) {
  if (P.form?.hp <= 0) {
    // The shape takes the freeze with it.
    P.fx.core = 0;
    breakForm(cause);
  }
  if (P.hp <= 0) {
    say(`You were bonked by ${cause}. Back to the start!`);
    knockedOut();
    P.hp = 20;
    clearSnowcrown();
    clearStorm();
    clearEffects();
    endOwnDemon();
    goToSpawn();
  }
}

/**
 * `cause` finishes the sentence "You were bonked by ...". `from`: 'hit' by a creature or thing, 'player' for what another
 * player does, 'touch' for hot and prickly blocks. A living suit takes the first two (player/living-suit.js). `creature` is the one that did it, if any.
 */
export function hurtPlayer(damage, cause, from = 'hit', creature = null) {
  if (!playerIsTarget() || P.gold || P.sunk || P.wearer || suitTakes(from) || P.fx.safe > 0) {
    return;
  }
  const blocked = wornSuit()?.def || 0;
  const taken =
    damage *
    (1 - blocked) *
    (hasWorkingPower('tough') ? 0.5 : 1) *
    woundFactor() *
    domainGuard() *
    heldGuard();
  if (P.form) {
    P.form.hp -= taken;
  } else {
    P.hp -= taken;
  }
  P.fx.safe = 0.45;
  P.fx.red = 0.35;
  tone(160, 0.2, 'sawtooth', 70);
  chillBack(creature, cause);
  biteBack(creature);
  checkKnockOut(cause);
  drawHud();
}

/** Take away a little health every frame. */
export function drainPlayer(amount, cause) {
  if (!playerIsTarget() || P.gold || P.sunk || P.wearer) {
    return;
  }
  const body = P.form || P;
  body.hp -= amount;
  P.fx.drained = 0.5;
  checkKnockOut(cause);
}

/** Returns false when that is not possible now. */
export function setMode(mode) {
  if (mode === 'spectator' && isBound()) {
    // Being a ghost would be a way out of a living suit.
    say('Something has hold of you, so you can\u2019t be a spectator now.');
    return false;
  }
  G.mode = mode;
  P.fly = mode === 'spectator' || (mode === 'creative' && P.fly);
  P.canFly = false;
  if (mode !== 'spectator') {
    unstickPlayer();
  }
  drawHud();
  return true;
}

/** Creative mode, a "let me fly" command, a flying suit or a flying power. No potion does it, and being a Demon doesn't. */
export const mayFly = () =>
  !P.gold &&
  (G.mode === 'creative' ||
    P.canFly ||
    wornSuit()?.fly ||
    P.form?.fly ||
    P.fx.soar > 0 ||
    !!P.storm ||
    hasWorkingPower('fly'));

export function toggleFly() {
  if (relay('fly') || G.mode === 'spectator') {
    return;
  }
  if (mayFly()) {
    P.fly = !P.fly;
    P.v.y = 0;
  }
}
