/*
 * Using the storm power.
 *
 * What: Z throws a tornado, X calls a serpent of lightning to ride, C frightens everybody around so that they
 *   can't move, and the huge move turns you into a cloud that sends down lightning and tornadoes.
 *   Also what all of these do to you when somebody else uses them.
 * How: P.storm is null, or what you are riding: { kind RIDE.serpent or RIDE.cloud, left seconds, slot, rest,
 *   hit, power, third, bite, y }. player/movement.js asks rideVelocity() how to move, and player/tools.js sends the
 *   hit and use buttons to rideHit() and rideUse(). Pressing the same key again ends it (endRide).
 *   The host or single player acts at once; a friend's game asks the host (net/storm-messages.js). Creatures are
 *   hurt by the game of whoever has the power, like with every other move. Every player's own game takes away
 *   its own health and moves its own player:
 *     P.fx.dread    seconds of being too scared to move
 *     P.fx.rooted   above 0 while the energy eye holds you down with roots
 *   The serpent feels heat (data/heat.js), so it does not find somebody who looks like a cold thing.
 *   Mimic and the energy eye make you immune to the fear. A tornado can't lift a player who is a solid block, nor
 *   one with the energy eye, who sees it coming and holds on. Lightning goes through seeComing() (player/eye.js),
 *   so whoever has the eye can dodge it.
 * Exports: RIDE, STORM_STATES, BOLT_DAMAGE, stormtwist, serpent, dread, stormeye, endRide, rideVelocity, rideHit,
 *   rideUse, rideText, stepStorm, clearStorm, stormLevel, stormState, twistForPlayer, zapForPlayer, dreadForPlayer,
 *   beZapped, beScared, cantBeLifted, isFullCloud, DREAD_REACH.
 * Careful: creative and spectating players lose no health. Tornadoes and lightning never change a block.
 */
import { WORLD_Y } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, P, S, W, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { MAX_LEVEL } from '../data/powers.js';
import { BLOCKS } from '../data/blocks.js';
import { readForm } from '../data/forms.js';
import { isWarmForm, isWarmKind } from '../data/heat.js';
import { netSend, everyone, actor, nickname } from '../net/link.js';
import { groundY, isSolid } from '../world/voxels.js';
import { insideOf, reachesOut, startTornado, stepTornadoes, windAt } from '../world/tornadoes.js';
import { targets } from '../entities/creatures.js';
import { burst, floatWord } from '../entities/particles.js';
import { showBolt } from '../entities/storm-look.js';
import { say } from '../ui/log.js';
import { inOthersDomain } from '../world/domain-rule.js';
import { activePower, gainXp, hasPower, hasWorkingPower, startWait } from './abilities.js';
import { creaturesNear, spotAhead } from './casting.js';
import { DREAD_SECONDS, shake } from './dread.js';
import { seeComing } from './eye.js';
import { isHeld, sharedSpeedAt, speedAt } from './slow-time.js';
import { drainPlayer, hurtPlayer, unstickPlayer } from './status.js';
import { raycastBlock } from './tools.js';

export const RIDE = { serpent: 1, cloud: 2 };
/** What friends see somebody do: riding, holding on with roots, or scared. */
export const STORM_STATES = { ...RIDE, rooted: 3, scared: 4 };
export const BOLT_DAMAGE = 5;
/** Health per second that a tornado takes from a player inside it. */
const TWIST_DRAIN = 1.5;
const TWIST_HIT = { small: 3, big: 5 };
const SERPENT_SECONDS = 25;
const SERPENT_SPEED = 14;
const BITE_REACH = 2.4;
const BITE_DAMAGE = 7;
const STRIKE_REACH = 32;
const STRIKE_DAMAGE = 9;
/** Half the width of what the serpent notices, as a cosine: about 35 degrees. */
const STRIKE_CONE = 0.82;
const CLOUD_SECONDS = 45;
const CLOUD_SPEED = 13;
const CLOUD_HEIGHT = 30;
const CLOUD_BOLT_REACH = 3;
const CLOUD_BOLT_DAMAGE = 14;
const BOLT_WAIT = 0.7;
const TWIST_WAIT = 3;
export const DREAD_REACH = 14;
/** The energy eye notices a tornado this many blocks before its pull begins. */
const EYE_MARGIN = 9;
const SPARKS = ['#ffffff', '#9fd4ff', '#6f7dff'];

/** What the last Z and the cloud use to hurt creatures inside their tornadoes. */
let twistHit = null;
let cloudHit = null;
let seen = new Set();
let wasInside = false;

export const stormLevel = () => {
  const owned = P.storm?.owned || activePower();
  return owned?.key === 'storm' ? owned.level : 0;
};

export function stormState() {
  if (P.storm) {
    return P.storm.kind;
  }
  if (P.fx.dread > 0) {
    return STORM_STATES.scared;
  }
  return P.fx.rooted > 0 ? STORM_STATES.rooted : 0;
}

const isCanceledFriend = ({ id, uid }) => NET.others.has(id) && inOthersDomain(uid, NET.others.get(id).p);

/** Host: does this player have a power that works now? Friends by the list of who owns what (player/claims.js). */
const owns = (player, key) =>
  player.id === NET.me
    ? hasWorkingPower(key)
    : !!player.uid && G.world.claims?.[key]?.u === player.uid && !isCanceledFriend(player);

const isSolidBlock = (formKey) => {
  const form = readForm(formKey);
  return form?.kind === 'b' && !BLOCKS[form.id].soft && !BLOCKS[form.id].liquid;
};

const lookOf = (player) => (player.id === NET.me ? P.form?.key : NET.others.get(player.id)?.look) || '';

const isAway = (player) =>
  player.id === NET.me
    ? G.mode === 'spectator' || P.storm?.kind === RIDE.cloud
    : NET.others.get(player.id)?.mode === 'spectator' || NET.others.get(player.id)?.riding === RIDE.cloud;

/** Host: players whom a tornado can't carry off. */
export const cantBeLifted = (player) => isAway(player) || owns(player, 'eye') || isSolidBlock(lookOf(player));

const rounded = (vector) => vector.toArray().map((value) => +value.toFixed(2));

// ---- Z: a tornado ----

/** Host: `who` { uid } sends a tornado off. */
export const twistForPlayer = (who, p, v, big) => startTornado(who.uid, p, v, big);

function sendTwist(p, v, big) {
  if (NET.client) {
    netSend({ k: 'twist', p: rounded(p), v: [+v.x.toFixed(2), +v.z.toFixed(2)], b: big ? 1 : 0 });
    return true;
  }
  return twistForPlayer(actor(), p, v, big);
}

export function stormtwist({ flat, hit }) {
  if (!sendTwist(P.p.clone().addScaledVector(flat, 3), flat, false)) {
    return 'Wait until one of your tornadoes is over.';
  }
  twistHit = hit;
  tone(90, 1.4, 'sawtooth', 210);
  return undefined;
}

/** Creatures inside your tornadoes lose health, and you learn from it. */
function hurtInTornadoes(dt, speedOf) {
  for (const tornado of W.tornadoes) {
    const hit = tornado.big ? cloudHit : twistHit;
    if (tornado.uid !== playerId() || !hit) {
      continue;
    }
    tornado.bite = (tornado.bite || 0) - dt * speedOf(tornado.p);
    if (tornado.bite <= 0) {
      tornado.bite = 0.6;
      const inside = creaturesNear(tornado.p, tornado.r * 3).filter((creature) =>
        insideOf(tornado, creature.p),
      );
      if (inside.length) {
        hit(inside, { dmg: tornado.big ? TWIST_HIT.big : TWIST_HIT.small, fx: null, from: tornado.p });
      }
    }
  }
}

// ---- riding ----

function startRide(kind, seconds, slot, { hit, owned, move }) {
  P.storm = {
    kind,
    left: seconds,
    slot,
    rest: move.wait * (1.1 - owned.level * 0.05),
    owned,
    hit,
    third: S.third,
    bite: 0,
    twist: 0,
    y: P.p.y,
  };
  P.cool = 0.3;
  P.fly = true;
}

/** Stop riding. With a slot: only when that is the key it started with. Returns whether it ended. */
export function endRide(slot) {
  const ride = P.storm;
  if (!ride || (slot !== undefined && ride.slot !== slot)) {
    return false;
  }
  P.storm = null;
  P.fly = G.mode === 'spectator';
  S.third = ride.third;
  startWait(ride.owned, ride.slot, ride.rest);
  P.fx.glide = 30;
  if (ride.kind === RIDE.cloud) {
    P.fx.safe = 1;
    if (G.on && G.mode !== 'spectator') {
      unstickPlayer();
    }
  }
  burst(P.p, SPARKS, 40, 6);
  tone(500, 0.6, 'triangle', 110);
  return true;
}

export function serpent(cast) {
  if (P.form) {
    return 'Change back to yourself first. The serpent only carries its caller.';
  }
  endRide();
  startRide(RIDE.serpent, SERPENT_SECONDS, 1, cast);
  P.v.y = 5;
  S.third = true;
  burst(P.p, SPARKS, 50, 7);
  tone(1500, 0.5, 'sawtooth', 90);
  say(
    'You ride the lightning serpent. W flies where you look, left click strikes, X lets it go. It only finds what is warm.',
  );
  return undefined;
}

export function stormeye(cast) {
  if (P.form) {
    return 'Change back to yourself first.';
  }
  endRide();
  startRide(RIDE.cloud, CLOUD_SECONDS, 3, cast);
  cloudHit = cast.hit;
  S.third = false;
  tone(60, 2, 'sawtooth', 34);
  say(
    'You are the eye of the storm. Look down: left click strikes lightning, right click sends a tornado, H brings you back.',
  );
  return undefined;
}

/** How the ride moves with these keys (forward and strafe are -1, 0 or 1), or null when you ride nothing. */
export function rideVelocity(forward, strafe) {
  const ride = P.storm;
  if (!ride) {
    return null;
  }
  const look = new THREE.Vector3(
    Math.sin(P.yaw) * Math.cos(P.pitch),
    Math.sin(P.pitch),
    Math.cos(P.yaw) * Math.cos(P.pitch),
  );
  if (ride.kind === RIDE.serpent) {
    return look.multiplyScalar(forward > 0 ? SERPENT_SPEED : forward < 0 ? 0 : 3);
  }
  const wanted = new THREE.Vector3(
    Math.sin(P.yaw) * forward - Math.cos(P.yaw) * strafe,
    0,
    Math.cos(P.yaw) * forward + Math.sin(P.yaw) * strafe,
  );
  if (wanted.lengthSq()) {
    wanted.normalize().multiplyScalar(CLOUD_SPEED);
  }
  const height = Math.min(WORLD_Y + 14, Math.max(0, groundY(P.p.x, P.p.z)) + CLOUD_HEIGHT);
  // Slowly, so that the cloud doesn't jump over every tree.
  ride.y += (height - ride.y) * 0.02;
  wanted.y = clamp((ride.y - P.p.y) * 2, -10, 14);
  return wanted;
}

function clearWay(from, to) {
  const way = to.clone().sub(from);
  const length = way.length();
  way.normalize();
  for (let at = 1; at < length - 0.8; at += 0.5) {
    const spot = from.clone().addScaledVector(way, at);
    if (isSolid(Math.floor(spot.x), Math.floor(spot.y), Math.floor(spot.z))) {
      return false;
    }
  }
  return true;
}

/** The warm creature or player closest to where you look: { creature } or { friend }, with p. */
function feelHeat() {
  const from = P.p.clone().setY(P.p.y + 0.6);
  const ahead = camera.getWorldDirection(new THREE.Vector3());
  let best = null;
  const consider = (found, height) => {
    const p = (found.creature || found.friend).p.clone();
    p.y += height;
    const way = p.clone().sub(from);
    const length = way.length();
    const aim = way.dot(ahead) / (length || 1);
    if (length < STRIKE_REACH && aim > Math.max(STRIKE_CONE, best?.aim ?? 0) && clearWay(from, p)) {
      best = { ...found, p, aim };
    }
  };
  for (const creature of targets()) {
    if (creature.owner !== playerId() && (creature.foe || isWarmKind(creature.k))) {
      consider({ creature }, creature.t.s * creature.s * 0.6);
    }
  }
  for (const friend of NET.others.values()) {
    if (friend.mode !== 'spectator' && friend.riding !== RIDE.cloud && isWarmForm(friend.look)) {
      consider({ friend }, 0.9);
    }
  }
  return best;
}

function drawBolt(from, to) {
  showBolt(from, to);
  netSend({ k: 'bolt', f: rounded(from), p: rounded(to) });
}

/** Host: lightning of `who` hits one player, or everybody close to a point. */
export function zapForPlayer(who, name, { peerId, p }) {
  for (const player of everyone()) {
    const meant = peerId ? player.id === peerId : player.p.distanceTo(p) < CLOUD_BOLT_REACH;
    // The serpent aims by heat, so the host checks that as well.
    if (!meant || player.id === who.id || isAway(player) || (peerId && !isWarmForm(lookOf(player)))) {
      continue;
    }
    if (player.id === NET.me) {
      beZapped(name);
    } else {
      netSend({ k: 'zapped', to: player.id, n: name });
    }
  }
}

function sendZap(target) {
  if (NET.client) {
    netSend({ k: 'zap', ...(target.peerId ? { t: target.peerId } : { p: rounded(target.p) }) });
  } else {
    zapForPlayer(actor(), nickname(), target);
  }
}

/** The hit button while riding. Returns false when you ride nothing. */
export function rideHit() {
  const ride = P.storm;
  if (!ride) {
    return false;
  }
  if (P.cool > 0) {
    return true;
  }
  if (ride.kind === RIDE.serpent) {
    const found = feelHeat();
    if (!found) {
      P.cool = 0.4;
      if (!(P.fx.coldNote > 0)) {
        P.fx.coldNote = 4;
        say('The serpent feels no heat there.');
      }
      return true;
    }
    P.cool = BOLT_WAIT;
    drawBolt(P.p.clone().setY(P.p.y - 0.4), found.p);
    if (found.friend) {
      sendZap({ peerId: found.friend.id });
      gainXp(ride.owned, 3);
    } else {
      ride.hit([found.creature], { dmg: STRIKE_DAMAGE, fx: null });
    }
    return true;
  }
  P.cool = BOLT_WAIT;
  const block = raycastBlock(110);
  const spot = block
    ? new THREE.Vector3(block.x + 0.5, block.y + 1, block.z + 0.5)
    : spotAhead(60).setY(Math.max(0, groundY(P.p.x, P.p.z)));
  // Out of the cloud around you, not out of your own eyes.
  const side = Math.random() < 0.5 ? 7 : -7;
  const from = new THREE.Vector3(P.p.x - Math.cos(P.yaw) * side, P.p.y + 2, P.p.z + Math.sin(P.yaw) * side);
  drawBolt(from, spot);
  const near = creaturesNear(spot, CLOUD_BOLT_REACH);
  if (near.length) {
    ride.hit(near, { dmg: CLOUD_BOLT_DAMAGE, fx: null, from: spot });
  }
  sendZap({ p: spot });
  return true;
}

/** The use button while riding: the cloud sends a tornado, the serpent strikes. */
export function rideUse() {
  const ride = P.storm;
  if (!ride) {
    return false;
  }
  if (ride.kind === RIDE.serpent) {
    return rideHit();
  }
  if (ride.twist > 0) {
    return true;
  }
  const flat = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  const block = raycastBlock(110);
  const spot = block ? new THREE.Vector3(block.x + 0.5, block.y + 1, block.z + 0.5) : P.p.clone();
  if (!block) {
    spot.y = Math.max(0, groundY(spot.x, spot.z));
  }
  // It starts a little in front of the spot and sweeps over it.
  if (sendTwist(spot.addScaledVector(flat, -12), flat, true)) {
    ride.twist = TWIST_WAIT;
    tone(80, 1.6, 'sawtooth', 180);
  }
  return true;
}

function bite() {
  const ride = P.storm;
  const mouth = P.p.clone();
  mouth.y -= 0.4;
  mouth.addScaledVector(P.v.lengthSq() > 1 ? P.v.clone().normalize() : new THREE.Vector3(), 1.4);
  const near = creaturesNear(mouth, BITE_REACH).filter((creature) => creature.foe || isWarmKind(creature.k));
  if (near.length) {
    ride.hit(near, { dmg: BITE_DAMAGE, fx: 'shove', from: P.p });
    near.slice(0, 3).forEach((creature) => burst(creature.p, SPARKS, 8, 4));
  }
  for (const friend of NET.others.values()) {
    if (friend.p.distanceTo(mouth) < BITE_REACH && friend.mode !== 'spectator' && isWarmForm(friend.look)) {
      sendZap({ peerId: friend.id });
    }
  }
}

/** A line for the power panel, or an empty text. */
export function rideText() {
  const ride = P.storm;
  if (!ride) {
    return '';
  }
  const left = Math.ceil(ride.left);
  return ride.kind === RIDE.serpent
    ? `Lightning serpent: ${left} s. X lets it go`
    : `Eye of the storm: ${left} s. H brings you back${ride.twist > 0 ? '' : '. Tornado ready'}`;
}

function stepRide(dt) {
  const ride = P.storm;
  if (!ride) {
    return;
  }
  ride.left -= dt;
  ride.twist -= dt;
  ride.bite -= dt;
  if (ride.left <= 0 || G.mode === 'spectator' || P.form || !P.powers.includes(ride.owned)) {
    endRide();
    return;
  }
  if (ride.kind === RIDE.cloud) {
    P.fx.safe = Math.max(P.fx.safe || 0, 0.5);
  } else if (ride.bite <= 0) {
    ride.bite = 0.5;
    bite();
  }
}

// ---- C: shock and fear ----

/** Host: `who` { id, uid, p } frightens the players around. Returns the peer ids of those it worked on. */
export function dreadForPlayer(who, name) {
  const scared = [];
  for (const player of everyone()) {
    if (player.id === who.id || isAway(player) || player.p.distanceTo(who.p) > DREAD_REACH) {
      continue;
    }
    const immune = owns(player, 'mimic') || owns(player, 'eye');
    if (player.id === NET.me) {
      beScared(name, immune);
    } else {
      netSend({ k: 'scared', to: player.id, n: name, x: immune ? 1 : 0 });
    }
    if (!immune) {
      scared.push(player.id);
      shake(who.uid, player.id, DREAD_SECONDS);
    }
  }
  return scared;
}

export function dread({ hit, look }) {
  look('ring', P.p, { s: DREAD_REACH, d: 0.7 });
  look('dome', P.p, { s: DREAD_REACH * 0.8, d: 0.8 });
  const sky = P.p.clone();
  sky.y += 22;
  drawBolt(sky, P.p.clone().setY(P.p.y + 2));
  tone(55, 1.3, 'sawtooth', 28);
  const near = creaturesNear(P.p, DREAD_REACH);
  hit(
    near.filter((creature) => !creature.foe),
    { dmg: 0, fx: 'dread' },
  );
  hit(
    near.filter((creature) => creature.foe),
    { dmg: 0, fx: 'freeze' },
  );
  if (NET.client) {
    netSend({ k: 'dread' });
  } else {
    dreadForPlayer(actor(), nickname());
  }
}

/** Somebody used Shock and fear near you. */
export function beScared(name, immune) {
  if (G.mode === 'spectator') {
    return;
  }
  if (immune) {
    floatWord(P.p, 'not scared!');
    say(
      `${name} tried to scare you, but ${hasPower('eye') ? 'the energy eye' : 'Mimic'} keeps your head clear.`,
    );
    return;
  }
  endRide();
  P.fx.dread = DREAD_SECONDS;
  P.fly = false;
  tone(200, 1.2, 'sine', 45);
  say(`${name} struck fear into you! You can\u2019t move for ${DREAD_SECONDS} seconds.`);
}

/** Somebody's lightning hit you. */
export function beZapped(name) {
  if (P.storm?.kind === RIDE.cloud) {
    return;
  }
  seeComing(name, () => {
    burst(P.p, SPARKS, 20, 5);
    hurtPlayer(BOLT_DAMAGE, `${name}\u2019s lightning`, 'player');
  });
}

// ---- tornadoes and you ----

/** With the energy eye you see a tornado coming, and roots hold you to the ground until it has passed. */
function holdOn(coming) {
  const [tornado] = coming;
  // Something that is about to hurt you matters more (player/eye.js).
  S.danger = S.danger || { p: tornado.p, n: 'Tornado!' };
  if (!seen.has(tornado.id)) {
    seen.add(tornado.id);
    if (!(P.fx.rooted > 0)) {
      say('Your energy eye sees a tornado coming. Roots hold you to the ground.');
      tone(700, 0.5, 'sine', 220);
      tone(140, 0.6, 'triangle', 70);
    }
  }
  P.fx.rooted = 0.4;
  P.fly = false;
  if (!P.ground) {
    // The roots reach up and pull you down.
    P.v.y = Math.min(P.v.y, -9);
  }
}

function stepWind(dt) {
  const others = W.tornadoes.filter((tornado) => tornado.uid !== playerId());
  let inside = false;
  if (others.length && G.mode !== 'spectator' && !P.storm) {
    if (hasWorkingPower('eye')) {
      const coming = others
        // One that hangs still in slow motion can wait: the eye's owner must be free to move.
        .filter((tornado) => reachesOut(tornado, P.p, EYE_MARGIN) && !isHeld(tornado.p))
        .sort((a, b) => a.p.distanceToSquared(P.p) - b.p.distanceToSquared(P.p));
      if (coming.length) {
        holdOn(coming);
      }
    } else if (!isSolidBlock(P.form?.key)) {
      for (const tornado of others) {
        inside = windAt(tornado, P, dt) || inside;
      }
    }
  }
  if (inside) {
    P.fly = false;
    if (!wasInside) {
      say('A tornado sucks you up!');
      tone(120, 1, 'sawtooth', 300);
    }
    drainPlayer(TWIST_DRAIN * dt, 'a tornado');
  } else if (wasInside) {
    P.v.y = Math.max(P.v.y, 6);
  }
  wasInside = inside;
  if (seen.size > 40) {
    seen = new Set();
  }
}

/** Every frame, before the player moves. `own` is the player's own time, slower near somebody else's energy eye. */
export function stepStorm(dt, own = dt) {
  // The host moves tornadoes for everybody, so its private slow motion doesn't count.
  const speedOf = NET.client ? speedAt : sharedSpeedAt;
  stepTornadoes(dt, cantBeLifted, speedOf);
  hurtInTornadoes(dt, speedOf);
  stepRide(own);
  stepWind(own);
}

/** After being knocked out, or in another place. */
export function clearStorm() {
  endRide();
  P.fx.glide = 0;
  P.fx.dread = 0;
  P.fx.rooted = 0;
  wasInside = false;
}

/** Host: may a friend with this presence send tornadoes out of a cloud? */
export const isFullCloud = (friend) => friend.riding === RIDE.cloud && friend.storm >= MAX_LEVEL;
