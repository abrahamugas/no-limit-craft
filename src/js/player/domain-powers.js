/*
 * What you can do while you are made of your own domain (player/domain-body.js).
 *
 * What: every kind walks through its own blocks, and looks like one of them after STILL seconds without moving.
 *     gloom    half damage while touching Gloomroot. Holding Shift for a moment sinks into the ground. There the player moves
 *              around and sees what is above, with a trail that only they see, until they press Shift again
 *     frost    slides much faster than anybody runs, and whoever hits you is frozen for a second
 *     garden   heals on grass and leaves. Shift next to a flower goes into it, and letting go comes out of the one you look at
 * How: stepDomainPowers() runs every frame.
 *     P.passes   says which blocks don't stop the player (entities/physics.js). Those under their feet still carry them.
 *     P.falls    while a tunnel goes down, those under their feet don't carry them either.
 *     P.blend    the form key (data/forms.js) of the block they look like, or an empty text. Friends get it in presence
 *                field f, like a shape of Mimic, and creatures don't notice them (isCloaked in player/body.js).
 *     P.sunk     { down seconds below, up seconds until they are out, spot, let whether Shift was let go } while they are in the
 *                ground. Nobody sees or hurts them then, and they can't fight, only mine
 *                (player/tools.js). When they mine what is below them, they go down with it: sinkAfter(). P.p stays on top of the ground, where they would
 *                come out: crawl() follows the surface that is nearest in height. From a flower they come out by
 *                themselves after MOST_BELOW seconds.
 *   C of Gloomroot only turns what can be seen into moss, one block deep. From inside of it, growTunnel() in
 *   player/gloomroot.js takes what nextToTunnel() finds the way they look, and what is hidden around that.
 *   Whoever hurts the ice is frozen by the host: a friend's game asks with "chill" (net/snow-messages.js). A punch that
 *   does no damage freezes in the game of the one who punched (punchIce).
 * Exports: POWERS_TEXT, passesFor, startDomainPowers, endDomainPowers, stepDomainPowers, domainGuard, chillBack, chillForPlayer,
 *   punchIce, beChilled, isIceOf, CHILL_SECONDS, slideSpeed, SLIDE_GRIP, isDiving, blockBelow, sinkText,
 *   nextToTunnel, TUNNEL_REACH, TUNNEL_RADIUS, TUNNEL_FALL, leaveBlocks.
 * Careful: Shift on the ground is also for sprinting, so it does that for ice, for plants without a flower near, and while flying it means down.
 */
import { G, NET, P, W, pocketAt } from '../core/state.js';
import { WORLD_BOTTOM } from '../core/constants.js';
import { playerId } from '../core/identity.js';
import { camera } from '../core/renderer.js';
import { tone } from '../core/audio.js';
import {
  BERRYSNOW,
  BLOCKS,
  DEEPICE,
  GLOWBUD,
  ICE,
  LIVEHEDGE,
  GLOOMROOT,
  PACKEDSNOW,
  PETALS,
  REALMICE,
  SNOW,
  SNOWBRICK,
  SNOWGLASS,
  SUNPETALS,
  isGloomroot,
} from '../data/blocks.js';
import { actor, netSend, nickname, otherPlayers } from '../net/link.js';
import { collides } from '../entities/physics.js';
import { drawRootTrail } from '../entities/root-trail.js';
import { burst } from '../entities/particles.js';
import { REALM_KINDS, realmOf } from '../world/frost-realm.js';
import { getBlock, isSolid } from '../world/voxels.js';
import { say } from '../ui/log.js';
import { activePower } from './abilities.js';
import { bodyHalf, bodyHeight, heal } from './body.js';
import { isTyping, keysDown } from './input.js';
import { runSpeed } from './movement.js';
import { drawBox } from './selecting.js';
import { raycastBlock } from './tools.js';

/** Seconds without moving until you look like a block. */
const STILL = 2;
const SLIDE = 2.2;
export const SLIDE_GRIP = 3.5;
/** Health per second on grass or leaves: 1 every two seconds. */
const GRASS_HEAL = 0.5;
export const CHILL_SECONDS = 1;
const DIVE_REACH = 140;
const MOST_BELOW = 6;
/** Shift has to be down this long, so that a tap doesn't sink. */
const SINK_HOLD = 0.25;
/** Times as fast as you run. */
const CRAWL_FAST = 3;
/** The ground may be this much higher or lower one step on. */
const CRAWL_CLIMB = 30;
/** Friends see everybody a little late. This hides the way between the two places from them. */
const RISE = 0.35;
const FLOWER_NEAR = 3;

const FROZEN = new Set([SNOW, ICE, PACKEDSNOW, SNOWBRICK, BERRYSNOW, SNOWGLASS, REALMICE, DEEPICE]);
const FLOWERS = new Set([PETALS, SUNPETALS, GLOWBUD]);
const isLeafy = (id) => FLOWERS.has(id) || /leaf$/.test(BLOCKS[id]?.pat || '');
const isGrassy = (id) => BLOCKS[id]?.pat === 'turf' || isLeafy(id);

const PASSES = { gloom: isGloomroot, frost: (id) => FROZEN.has(id), garden: isLeafy };
const BLENDS = { gloom: `b:${GLOOMROOT}`, frost: `b:${ICE}`, garden: `b:${LIVEHEDGE}` };

/** For the message when somebody turns. */
export const POWERS_TEXT = {
  gloom:
    'You can walk through Gloomroot, and it halves what hurts you. Hold Shift to sink into the ground and move around in it, and press Shift again to come out. You can mine down there and inside of blocks.',
  frost: 'You slide very fast, walk through ice and snow, and whoever hits you freezes.',
  garden:
    'You can walk through leaves and flowers, and grass heals you. Next to a flower hold Shift, look at another flower and let go to come out there.',
};

export const passesFor = (kind) => PASSES[kind] || null;

export function startDomainPowers(kind) {
  P.passes = passesFor(kind);
  P.still = 0;
}

export function endDomainPowers() {
  P.passes = null;
  P.falls = false;
  P.blend = '';
  P.sunk = null;
  P.still = 0;
  drawBox('sink', null);
}

/** Any block around the player, this far from their body, that fits? */
function touches(test, gap) {
  const [half, height] = [bodyHalf() + gap, bodyHeight() + gap];
  for (let x = Math.floor(P.p.x - half); x <= Math.floor(P.p.x + half); x++) {
    for (let y = Math.floor(P.p.y - gap); y <= Math.floor(P.p.y + height); y++) {
      for (let z = Math.floor(P.p.z - half); z <= Math.floor(P.p.z + half); z++) {
        if (test(getBlock(x, y, z))) {
          return true;
        }
      }
    }
  }
  return false;
}

// ---- looking like a block ----

/** Only moving gives you away. Hits, powers and being hurt don't. */
function stepBlend(dt) {
  if (Math.hypot(P.v.x, P.v.z) > 0.15 || !P.ground || P.fly || P.sunk) {
    P.still = 0;
    P.blend = '';
    return;
  }
  P.still += dt;
  if (P.still > STILL && !P.blend) {
    P.blend = BLENDS[P.domainBody];
    tone(180, 0.15, 'sine', 120);
  }
}

// ---- going through the ground ----

export const isDiving = () => !!P.sunk;

const shiftDown = () => !isTyping() && !!(keysDown.ShiftLeft || keysDown.ShiftRight);

const isStuck = () =>
  P.fx.freeze > 0 || P.fx.rooted > 0 || P.fx.dread > 0 || !!(P.moss || P.gold || P.storm || P.turned);

/** Is this place in the domain or dimension that the player is in? */
function isHome(position) {
  const pocket = pocketAt(P.p);
  if (pocket) {
    return pocketAt(position) === pocket;
  }
  const realm = realmOf(playerId());
  return !!realm && realm.p.distanceTo(position) < realm.r - 1;
}

/** The place to stand on the flower under the crosshair, or null. */
function wantedSpot() {
  const seen = raycastBlock(DIVE_REACH);
  if (!seen || !FLOWERS.has(seen.b)) {
    return null;
  }
  const { x, y, z } = seen;
  for (let up = 1; up < 12; up++) {
    const spot = new THREE.Vector3(x + 0.5, y + up + 0.02, z + 0.5);
    if (isSolid(x, y + up - 1, z) && !collides(spot, bodyHalf(), bodyHeight())) {
      return isHome(spot) ? spot : null;
    }
  }
  return null;
}

/** The height to stand at in this column that is nearest to y, or null. */
function surfaceNear(x, y, z) {
  const [cx, cy, cz] = [x, y + 0.1, z].map(Math.floor);
  const isTop = (at) => isSolid(cx, at - 1, cz) && !isSolid(cx, at, cz) && !isSolid(cx, at + 1, cz);
  for (let far = 0; far <= CRAWL_CLIMB; far++) {
    for (const at of [cy + far, cy - far]) {
      if (isTop(at)) {
        return at + 0.02;
      }
    }
  }
  return null;
}

/** Move below the ground with the walking keys, one axis at a time, so that an edge can be followed. */
function crawl(dt) {
  if (isTyping()) {
    return;
  }
  const held = (...codes) => (codes.some((code) => keysDown[code]) ? 1 : 0);
  const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
  const strafe = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
  const way = (CRAWL_FAST * runSpeed() * dt) / (Math.hypot(forward, strafe) || 1);
  const [sin, cos] = [Math.sin(P.yaw), Math.cos(P.yaw)];
  for (const [axis, delta] of [
    ['x', (sin * forward - cos * strafe) * way],
    ['z', (cos * forward + sin * strafe) * way],
  ]) {
    const next = P.p.clone();
    next[axis] += delta;
    const y = delta ? surfaceNear(next.x, next.y, next.z) : null;
    if (y !== null && isHome(next.setY(y))) {
      P.p.copy(next);
    }
  }
}

/** The middle of the block that somebody in the ground is in. */
export const blockBelow = () => new THREE.Vector3(...underFeet()).addScalar(0.5);

/**
 * The block they were in is mined. Looking down they go down to the next one, if there is one near. Otherwise they stay,
 * so that they can go on mining sideways or up.
 */
function sinkAfter(sunk) {
  const [x, y, z] = underFeet();
  const carried = isSolid(x, y, z);
  sunk.open = !carried && (sunk.open || sunk.carried);
  sunk.carried = carried;
  if (!sunk.open || P.pitch > -Math.PI / 4) {
    return;
  }
  for (let at = y - 1; at > Math.max(WORLD_BOTTOM, y - CRAWL_CLIMB); at--) {
    if (isSolid(x, at, z)) {
      const spot = P.p.clone().setY(at + 1.02);
      if (isHome(spot)) {
        P.p.copy(spot);
        Object.assign(sunk, { open: false, carried: true });
      }
      return;
    }
  }
}

/** Stand where the player comes out of the ground. */
function comeOut() {
  if (collides(P.p, bodyHalf(), bodyHeight(), P.passes)) {
    // Too close to a wall.
    P.p.x = Math.floor(P.p.x) + 0.5;
    P.p.z = Math.floor(P.p.z) + 0.5;
  }
}

/** Can the player go in where they are? */
const mayDive = () =>
  !P.fly &&
  P.ground &&
  !isStuck() &&
  (P.domainBody === 'gloom' || (P.domainBody === 'garden' && touches((id) => FLOWERS.has(id), FLOWER_NEAR)));

/** What Shift does here, for the button on touch screens, or an empty text. */
export const sinkText = () =>
  P.sunk ? (P.domainBody === 'gloom' ? 'Come out' : 'Sink') : P.domainBody && mayDive() ? 'Sink' : '';

const puff = () => {
  burst(P.p, REALM_KINDS[P.domainBody].flakes, 40, 4);
  tone(P.sunk ? 160 : 90, 0.35, 'sine', P.sunk ? 420 : 60);
};

/** Seconds that Shift has been down. */
let held = 0;

function stepDive(dt) {
  const down = shiftDown();
  const before = held;
  held = down ? held + dt : 0;
  const { sunk } = P;
  if (!sunk) {
    if (before < SINK_HOLD && held >= SINK_HOLD && mayDive()) {
      puff();
      P.sunk = { down: 0, up: 0, spot: null, let: false };
      P.v.set(0, 0, 0);
    }
    return;
  }
  if (sunk.up > 0) {
    sunk.up -= dt;
    if (sunk.up <= 0) {
      puff();
      P.sunk = null;
    }
    return;
  }
  sunk.down += dt;
  sinkAfter(sunk);
  if (P.domainBody === 'gloom') {
    const from = P.p.clone();
    crawl(dt);
    if (!from.equals(P.p)) {
      Object.assign(sunk, { open: false, carried: isSolid(...underFeet()) });
    }
    if (!down) {
      sunk.let = true;
    } else if (sunk.let) {
      comeOut();
      sunk.up = RISE;
      // Keeping it down must not sink again.
      held = SINK_HOLD;
    }
    return;
  }
  sunk.spot = wantedSpot();
  const cell = sunk.spot?.toArray().map(Math.floor);
  drawBox('sink', cell ? { from: cell, to: [cell[0], cell[1] + 1, cell[2]] } : null, '#ffcf70');
  if (down && sunk.down < MOST_BELOW) {
    return;
  }
  drawBox('sink', null);
  if (sunk.spot) {
    P.p.copy(sunk.spot);
  } else {
    say('Look at a flower to come out of it.');
  }
  sunk.up = RISE;
}

// ---- tunnels through what C turned into moss ----

/** From the eyes to the next block that isn't Gloomroot. */
export const TUNNEL_REACH = 5;
/** Enough around that block for head and feet. */
export const TUNNEL_RADIUS = 2.3;
/** Blocks a second on the way down. */
export const TUNNEL_FALL = 4;
/** Looking down more steeply than this digs down. */
const LOOKS_DOWN = -1.1;

const eyes = () => P.p.clone().setY(P.p.y + bodyHeight() * 0.85);

/** Made of Gloomroot and inside of it: the next cell [x, y, z] in the way they look that is something else, or null. */
export function nextToTunnel() {
  if (P.domainBody !== 'gloom' || P.sunk || !touches(isGloomroot, -0.05)) {
    return null;
  }
  const way = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  const point = eyes();
  for (let far = 0; far < TUNNEL_REACH; far += 0.1) {
    const cell = point.toArray().map(Math.floor);
    if (isSolid(...cell) && !isGloomroot(getBlock(...cell))) {
      return cell;
    }
    point.addScaledVector(way, 0.1);
  }
  return null;
}

/** Digging down: C held, looking down, with moss under the feet, but never out of the bottom of the world. */
const goesDown = () =>
  P.domainBody === 'gloom' &&
  !P.sunk &&
  !P.fly &&
  !isTyping() &&
  !!keysDown.KeyC &&
  activePower()?.key === 'gloomroot' &&
  P.pitch < LOOKS_DOWN &&
  P.p.y > WORLD_BOTTOM + 3 &&
  isGloomroot(getBlock(...underFeet()));

/** The furthest open spot to look for when somebody turns back inside a block. */
const OPEN_REACH = 24;

/** Turned back inside a block: go to the nearest open spot. Returns false when there is none near. */
export function leaveBlocks() {
  const fits = (spot) => !collides(spot, bodyHalf(), bodyHeight());
  if (fits(P.p)) {
    return true;
  }
  const [x, y, z] = P.p.toArray().map(Math.floor);
  let best = null;
  let nearest = Infinity;
  for (let reach = 1; reach <= OPEN_REACH && reach <= nearest; reach++) {
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        const isFace = Math.abs(dx) === reach || Math.abs(dy) === reach;
        for (let dz = -reach; dz <= reach; dz += isFace ? 1 : 2 * reach) {
          const far = Math.hypot(dx, dy, dz);
          if (far >= nearest || y + dy <= WORLD_BOTTOM) {
            continue;
          }
          const spot = new THREE.Vector3(x + dx + 0.5, y + dy + 0.02, z + dz + 0.5);
          if (fits(spot)) {
            best = spot;
            nearest = far;
          }
        }
      }
    }
  }
  if (best) {
    P.p.copy(best);
    P.v.set(0, 0, 0);
  }
  return !!best;
}

// ---- hits ----

/** The share of a blow that is left. */
export const domainGuard = () => (P.domainBody === 'gloom' && touches(isGloomroot, 0.3) ? 0.5 : 1);

/** Host: somebody made of ice was hit by a creature, or by the player with this peer id. */
export function chillForPlayer(who, name, creature, peerId) {
  if (creature && creature.owner !== who.uid) {
    creature.st.freeze = Math.max(creature.st.freeze || 0, CHILL_SECONDS);
    burst(creature.p, REALM_KINDS.frost.flakes, 12, 2);
  } else if (peerId === NET.me && who.id !== NET.me) {
    beChilled(name);
  } else if (NET.others.has(peerId) && peerId !== who.id) {
    netSend({ k: 'chilled', to: peerId, n: name });
  }
}

/** You punched this friend, an entry of NET.others. A plain punch hurts nobody, so their own game doesn't hear of it. */
export function punchIce(friend) {
  if (isIceOf(friend) && (friend.domain === 'frost' || friend.look === BLENDS.frost)) {
    beChilled(friend.name);
  }
}

/** You hit somebody who is made of ice. */
export function beChilled(name) {
  if (G.mode === 'spectator' || P.fx.freeze > CHILL_SECONDS / 2) {
    return;
  }
  P.fx.freeze = Math.max(P.fx.freeze || 0, CHILL_SECONDS);
  burst(P.p, REALM_KINDS.frost.flakes, 12, 2);
  tone(1100, 0.3, 'sine', 300);
  say(`${name} is made of ice. Hitting them froze you.`);
}

/** Something hurt the player: `creature`, or a player, whose name `cause` begins with. */
export function chillBack(creature, cause) {
  if (P.domainBody !== 'frost') {
    return;
  }
  const friend = creature ? null : otherPlayers().find(({ name }) => cause.startsWith(`${name}\u2019s `));
  if (!creature && !friend) {
    return;
  }
  if (NET.client) {
    netSend({ k: 'chill', ...(creature ? { i: creature.id } : { p: friend.id }) });
  } else {
    chillForPlayer(actor(), nickname(), creature, friend?.id);
  }
}

// ---- every frame ----

/** How much faster the ice slides on the ground. */
export const slideSpeed = () => (P.domainBody === 'frost' && !P.fly ? SLIDE : 1);

export function stepDomainPowers(dt) {
  drawRootTrail(P.domainBody === 'gloom' && P.sunk && !P.sunk.up ? P.p : null, dt);
  P.falls = goesDown();
  if (!P.domainBody) {
    held = shiftDown() ? held + dt : 0;
    return;
  }
  stepDive(dt);
  stepBlend(dt);
  if (P.domainBody === 'garden' && P.ground && isGrassy(getBlock(...underFeet()))) {
    heal(GRASS_HEAL * dt);
  }
}

const underFeet = () => [Math.floor(P.p.x), Math.floor(P.p.y - 0.1), Math.floor(P.p.z)];

/** Host: is this friend, an entry of NET.others, where they can be made of ice? */
export function isIceOf(friend) {
  const place = pocketAt(friend.p) || W.realms.find((realm) => realm.p.distanceTo(friend.p) < realm.r + 5);
  return place?.uid === friend.uid && place.kind === 'frost';
}
