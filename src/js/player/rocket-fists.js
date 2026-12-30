/*
 * Using the Rocket Fists power.
 *
 * What: Z, X and C raise your fists with one of three kinds of rocket, the hit button shoots it, and the huge
 *   move is one giant rocket.
 * How: P.fists is { slot loaded kind, sel hotbar slot } while the fists are up, or null. loadRocket() raises
 *   them, and picking another hotbar slot, the same key again, another power or another shape puts them down.
 *   rocketSlot() is the one question everything else asks: which kind is loaded, or -1.
 *   hit() in player/tools.js calls shootRocket() instead of hitting while it is not -1.
 *   entities/rockets.js flies the rocket and calls back when it explodes. In your own game that hurts creatures, like
 *   any other move, and digs a hole where you may build.
 *   Friends get a "rocket" message { t kind, p, v direction } and fly their own copy. If that explodes next to
 *   them, their own game hurts and throws them, as strongly as the level of the shooter says.
 * Exports: loadRocket, shootRocket, giantRocket, rocketSlot, rocketLevel, rocketText, rocketReload, stepRocketFists,
 *   friendsRocket.
 * Careful: your own explosions never hurt or move you. A "rocket" message only counts from somebody who is seen
 *   with the power, near where they stand, and not more often than the power allows.
 */
import { P, G, NET, playerIsTarget } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { MAX_LEVEL, powerInfo } from '../data/powers.js';
import { ROCKETS, ROCKET_TYPES, ROCKETS_HURT_PLAYERS } from '../data/rockets.js';
import { canBuild } from '../ranks.js';
import { netSend } from '../net/link.js';
import { launchRocket } from '../entities/rockets.js';
import { digCrater } from '../world/craters.js';
import { drawHud } from '../ui/hud.js';
import { drawPowerHud } from '../ui/power-hud.js';
import { say } from '../ui/log.js';
import { inOthersDomain, isCanceled } from '../world/domain-rule.js';
import { myDomain } from './private-space.js';
import { activePower, gainXp } from './abilities.js';
import { eyeHeight } from './body.js';
import { creaturesNear, makeCast } from './casting.js';
import { countMove } from './challenges.js';
import { noteUse } from './duel.js';
import { seeComing } from './eye.js';
import { hurtPlayer } from './status.js';
import { holderFor, powerNames } from './claims.js';
import { aimCreature, raycastBlock } from './tools.js';

const KEY = 'rocketfists';
const FAR = 45;
/** A friend's rocket starts at most this far from where we see them, because they may be flying fast. */
const FROM_FISTS = 12;
const strength = (level) => 0.6 + level * 0.14;
const rounded = (vector, digits) => vector.toArray().map((value) => +value.toFixed(digits));

let side = 1;
let shown = -1;

const ownFists = () => {
  const owned = activePower();
  return owned?.key === KEY && !P.form ? owned : null;
};

/** The level of your active Rocket Fists, 0 without them. Friends see it as the gauntlets on your arms. */
export const rocketLevel = () => ownFists()?.level || 0;

/** Which kind is loaded, 0 to 2, or -1 while the fists are down. */
export const rocketSlot = () =>
  P.fists && P.fists.sel === P.sel && !isCanceled() && ownFists() ? P.fists.slot : -1;

/** Z, X and C. Returns an empty message, so that loading costs no time and earns nothing. */
export function loadRocket({ move }) {
  if (P.form) {
    return 'You need your own fists for that. Change back first.';
  }
  if (rocketSlot() === move.load) {
    P.fists = null;
    return 'Fists down.';
  }
  P.fists = { slot: move.load, sel: P.sel };
  // In your own domain Q does something else (player/domain-body.js).
  return `${move.n} loaded. Left click${myDomain() ? '' : ' or Q'} shoots it.`;
}

/** Where rockets leave the fists: just in front of the player, left and right in turn. */
function muzzle(direction, sideways) {
  const right = new THREE.Vector3(-direction.z, 0, direction.x);
  if (right.lengthSq() > 0.001) {
    right.normalize();
  }
  const from = P.p.clone();
  from.y += eyeHeight() - 0.25;
  return from.addScaledVector(direction, 0.7).addScaledVector(right, sideways);
}

/** From the fists to what is under the crosshair, which is not quite where the camera looks. */
function aimFrom(from, direction) {
  const distance = Math.min(aimCreature(FAR)?.t ?? FAR, raycastBlock(FAR)?.t ?? FAR);
  const way = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, distance).sub(from);
  return way.length() > 2.5 && way.dot(direction) > 0 ? way.normalize() : direction;
}

/** Launch one of your own rockets and show it to friends. cast.hit() does the damage. */
function launch(type, from, direction, cast) {
  launchRocket({
    type,
    p: from,
    v: direction,
    onBlast(kind, p) {
      const { reach, dmg, crater } = ROCKETS[kind];
      cast.hit(creaturesNear(p, reach), { dmg, fx: 'launch', from: p });
      if (canBuild()) {
        digCrater(p, crater);
      }
    },
  });
  netSend({ k: 'rocket', t: type, p: rounded(from, 1), v: rounded(direction, 3) });
}

/** The hit button, while a rocket is loaded. */
export function shootRocket() {
  const slot = rocketSlot();
  if (G.mode === 'spectator' || P.fx.freeze > 0) {
    return;
  }
  const owned = ownFists();
  const type = ROCKET_TYPES[slot];
  const direction = camera.getWorldDirection(new THREE.Vector3());
  side = -side;
  const from = muzzle(direction, side * 0.38);
  const info = powerInfo(owned);
  const cast = makeCast({ move: info.moves[slot], info, owned, power: strength(owned.level) });
  launch(type, from, aimFrom(from, direction), cast);
  P.cool = reloadTime(slot, owned.level);
  countMove(slot);
  noteUse(owned);
  gainXp(owned, 1);
}

const reloadTime = (slot, level) => ROCKETS[ROCKET_TYPES[slot]].reload * (1.1 - level * 0.05);

/** The huge move. */
export function giantRocket(cast) {
  if (P.form) {
    return 'You need your own fists for that. Change back first.';
  }
  const from = muzzle(cast.direction, 0);
  launch('giant', from, aimFrom(from, cast.direction), cast);
  P.v.addScaledVector(cast.flat, -7);
  return undefined;
}

// ---- players ----

/** Somebody else's rocket exploded in this game. The energy eye leaves time to get out of its reach. */
function hurtMe(shooter, power, rocket, p) {
  const { reach, hurt } = ROCKETS[rocket.type];
  const middle = () => P.p.clone().setY(P.p.y + 0.85);
  const isHit = () => playerIsTarget() && middle().distanceTo(p) <= reach + 0.4;
  if (!isHit()) {
    return;
  }
  const land = () => {
    const away = middle().sub(p).setY(0).normalize();
    P.v.addScaledVector(away, 5 + reach * 0.6);
    P.v.y = Math.max(P.v.y, 5 + reach * 0.4);
    hurtPlayer(hurt * power, `${shooter}\u2019s rocket`, 'player');
  };
  seeComing(shooter, land, { p, isHit, key: rocket });
}

/** Does this friend (an entry of NET.others) have the power, and is the last rocket of this kind long enough ago? */
function mayShoot(friend, type) {
  const level = friend.rockets;
  if (!level || (type === 'giant' && level < MAX_LEVEL) || friend.mode === 'spectator') {
    return false;
  }
  if (inOthersDomain(friend.uid, friend.p)) {
    return false;
  }
  // The headmaster can have a power that somebody else has too.
  if (friend.id !== NET.hostId && holderFor(friend.uid, powerNames({ key: KEY }))) {
    return false;
  }
  const now = performance.now();
  friend.shots = friend.shots || {};
  if (now - (friend.shots[type] ?? -1e9) < ROCKETS[type].pause * 1000) {
    return false;
  }
  friend.shots[type] = now;
  return true;
}

/** A friend shot a rocket. */
export function friendsRocket(from, { t, p, v }) {
  const isPoint = (list) => Array.isArray(list) && list.length === 3 && list.every(Number.isFinite);
  const friend = NET.others.get(from);
  if (!friend || !(t === 'giant' || ROCKET_TYPES.includes(t)) || !isPoint(p) || !isPoint(v)) {
    return;
  }
  const start = new THREE.Vector3(...p);
  const direction = new THREE.Vector3(...v);
  if (direction.lengthSq() < 0.01 || start.distanceTo(friend.p) > FROM_FISTS || !mayShoot(friend, t)) {
    return;
  }
  const { name } = friend;
  const power = ROCKETS_HURT_PLAYERS ? strength(friend.rockets) : 0;
  launchRocket({
    type: t,
    p: start,
    v: direction,
    by: from,
    threat: power > 0,
    onBlast: (type, spot, rocket) => power && hurtMe(name, power, rocket, spot.clone()),
  });
}

// ---- every frame ----

/** A line for the power panel, or an empty text. */
export function rocketText() {
  const slot = rocketSlot();
  if (slot < 0) {
    return ownFists() ? 'Z, X or C loads a rocket' : '';
  }
  return `${ROCKETS[ROCKET_TYPES[slot]].n} loaded: hit to shoot. Pick a slot to lower your fists.`;
}

/** 0 to 1: how much of the reload is left. */
export const rocketReload = () => {
  const slot = rocketSlot();
  return slot < 0 ? 0 : Math.max(0, Math.min(1, P.cool / reloadTime(slot, rocketLevel())));
};

export function stepRocketFists() {
  const slot = rocketSlot();
  if (slot < 0) {
    P.fists = null;
  }
  if (slot !== shown) {
    shown = slot;
    drawHud();
    drawPowerHud();
  }
}
