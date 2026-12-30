/*
 * Tornadoes of the storm power.
 *
 * What: whirlwinds that travel over the land, suck up whatever is in their way and grow with everything they
 *   catch. They never change a block.
 * How: W.tornadoes lists them: { id, uid maker, p foot, v velocity, r radius, left seconds, big, age, turn }.
 *   The host starts them (startTornado), counts what they catch, moves creatures and tells friends with
 *   "twists" rows whenever one starts or has grown. Everybody moves their own copy the same way in between.
 *   windAt(tornado, body, dt) changes the speed of a body: a pull towards the tornado from twice its radius,
 *   and a ride around and up inside it. The host uses it for creatures, and every player's own game for that
 *   player (player/storm.js), who may be holding on.
 * Exports: TWIST_SECONDS, startTornado, stepTornadoes, windAt, reachesOut, insideOf, applyTwistRows, clearTornadoes.
 * Careful: guardians are too heavy and moss holds what it holds. entities/storm-look.js draws them.
 */
import { LAND_FROM, LAND_TO, WORLD_BOTTOM } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, W, E, NET } from '../core/state.js';
import { LEAF, LOG } from '../data/blocks.js';
import { netSend, everyone } from '../net/link.js';
import { floatWord } from '../entities/particles.js';
import { getBlock, isSolid, onLand } from './voxels.js';

/** Small ones are thrown (Z), big ones come out of the eye of the storm. */
const SMALL = { r: 1.8, most: 8, speed: 7, seconds: 9 };
const BIG = { r: 4.5, most: 10, speed: 8, seconds: 12 };
export const TWIST_SECONDS = BIG.seconds;
/** How much one more victim adds to the radius. */
const GROWTH = 0.55;
const MOST_FROM_ONE = 6;
const TELL_SECONDS = 0.4;
/** How far out the pull starts, in radii. */
const PULL = 2.1;
const LIFT = 9;

let nextId = 1;

const kindOf = (tornado) => (tornado.big ? BIG : SMALL);

/** The ground under a tornado. It passes under and through trees, and climbs steps of up to four blocks. */
function footing(x, y, z) {
  const cellX = onLand(Math.floor(x));
  const cellZ = onLand(Math.floor(z));
  for (let cell = Math.floor(y) + 4; cell >= WORLD_BOTTOM; cell--) {
    if (isSolid(cellX, cell, cellZ) && ![LEAF, LOG].includes(getBlock(cellX, cell, cellZ))) {
      return cell + 1;
    }
  }
  return Math.min(0, y);
}

const rowOf = (tornado) => [
  tornado.id,
  tornado.uid,
  ...[tornado.p.x, tornado.p.y, tornado.p.z, tornado.v.x, tornado.v.z, tornado.r, tornado.left].map(
    (value) => +value.toFixed(2),
  ),
  tornado.big ? 1 : 0,
];

const tell = (list) => netSend({ k: 'twists', l: list.map(rowOf) });

/** Host: `uid` sends a tornado off from p in the flat direction v. Returns false when there are too many. */
export function startTornado(uid, p, v, big) {
  if (W.tornadoes.filter((tornado) => tornado.uid === uid).length >= MOST_FROM_ONE) {
    return false;
  }
  const { r, speed, seconds } = big ? BIG : SMALL;
  const direction = new THREE.Vector3(v.x, 0, v.z);
  if (direction.lengthSq() < 0.0001) {
    direction.z = 1;
  }
  const tornado = {
    id: nextId++,
    uid,
    p: new THREE.Vector3(p.x, footing(p.x, p.y, p.z), p.z),
    v: direction.normalize().multiplyScalar(speed),
    r,
    left: seconds,
    big: !!big,
    age: 0,
    turn: 0,
    caught: new Set(),
    told: 0,
    news: false,
  };
  W.tornadoes.push(tornado);
  tell([tornado]);
  return true;
}

/** Client: rows from the host. */
export function applyTwistRows(rows) {
  if (!Array.isArray(rows)) {
    return;
  }
  for (const row of rows.slice(0, 40)) {
    if (!Array.isArray(row) || row.length !== 10 || !row.every(Number.isFinite)) {
      continue;
    }
    const [id, uid, x, y, z, vx, vz, r, left, big] = row;
    const known = W.tornadoes.find((tornado) => tornado.id === id);
    const news = { r: clamp(r, 1, BIG.most), left: clamp(left, 0, TWIST_SECONDS) };
    if (known) {
      Object.assign(known, news);
      known.p.lerp(new THREE.Vector3(x, y, z), 0.5);
    } else if (W.tornadoes.length < 60) {
      W.tornadoes.push({
        id,
        uid,
        p: new THREE.Vector3(x, y, z),
        v: new THREE.Vector3(clamp(vx, -9, 9), 0, clamp(vz, -9, 9)),
        ...news,
        big: big === 1,
        age: 0,
        turn: 0,
      });
    }
  }
}

const flatDistance = (tornado, p) => Math.hypot(p.x - tornado.p.x, p.z - tornado.p.z);
const isLevel = (tornado, p) => p.y > tornado.p.y - 4 && p.y < tornado.p.y + tornado.r * 2.6 + 5;

/** Is this place inside the funnel? */
export const insideOf = (tornado, p) => isLevel(tornado, p) && flatDistance(tornado, p) < tornado.r;
/** Can the wind be felt here, or `margin` blocks further out? */
export const reachesOut = (tornado, p, margin = 0) =>
  isLevel(tornado, p) && flatDistance(tornado, p) < tornado.r * PULL + margin;

/** Blow on a body { p, v } for one frame. Returns true when it is inside the funnel. */
export function windAt(tornado, body, dt) {
  if (!reachesOut(tornado, body.p)) {
    return false;
  }
  const dx = body.p.x - tornado.p.x;
  const dz = body.p.z - tornado.p.z;
  const distance = Math.hypot(dx, dz) || 0.01;
  const [outX, outZ] = [dx / distance, dz / distance];
  if (distance >= tornado.r) {
    // Stronger the closer you are. At the edge you can still run away.
    const pull = 55 * (1 - (distance - tornado.r) / (tornado.r * (PULL - 1)));
    body.v.x -= outX * pull * dt;
    body.v.z -= outZ * pull * dt;
    return false;
  }
  // Around and around, half way out, and up to a height that sways a little.
  const around = 5 + tornado.r;
  const inward = (distance - tornado.r * 0.55) * 3;
  const height = tornado.p.y + tornado.r * 1.4 + Math.sin(tornado.age * 2.2 + distance * 3) * 1.2;
  body.v.x = tornado.v.x - outX * inward - outZ * around;
  body.v.z = tornado.v.z - outZ * inward + outX * around;
  body.v.y = clamp((height - body.p.y) * 2.5, -LIFT, LIFT);
  return true;
}

function release(tornado) {
  for (const creature of E.mobs) {
    if (!creature.owner && !creature.trap && insideOf(tornado, creature.p)) {
      creature.v.y = 11;
    }
  }
}

function blowCreatures(tornado, dt) {
  for (const creature of E.mobs) {
    if (creature.owner || creature.trap || creature.gone || !reachesOut(tornado, creature.p)) {
      continue;
    }
    if (windAt(tornado, creature, dt)) {
      catchOne(tornado, 'c' + creature.id, creature.p);
    }
  }
}

/** Everything it catches makes it bigger, once each. */
function catchOne(tornado, name, p) {
  if (tornado.caught.has(name)) {
    return;
  }
  tornado.caught.add(name);
  tornado.r = Math.min(kindOf(tornado).most, tornado.r + GROWTH);
  tornado.news = true;
  floatWord(p, 'whoosh!');
}

/**
 * Every frame, for everybody. holdsOn(player) says who the wind can't carry off, and speedOf(point) how fast time
 * goes there, because an energy eye may slow it down.
 */
export function stepTornadoes(frame, holdsOn, speedOf) {
  if (!W.tornadoes.length) {
    return;
  }
  for (const tornado of W.tornadoes) {
    const dt = frame * speedOf(tornado.p);
    tornado.age += dt;
    tornado.left -= dt;
    tornado.turn += dt * (9 - tornado.r * 0.45);
    tornado.p.addScaledVector(tornado.v, dt);
    const ground = footing(tornado.p.x, tornado.p.y, tornado.p.z);
    tornado.p.y += (ground - tornado.p.y) * Math.min(1, dt * 6);
    const outside = [tornado.p.x, tornado.p.z].some((value) => value < LAND_FROM + 1 || value > LAND_TO - 1);
    if (outside) {
      tornado.left = Math.min(tornado.left, 0.3);
    }
    if (NET.client || !G.on) {
      continue;
    }
    blowCreatures(tornado, dt);
    for (const player of everyone()) {
      if (player.uid !== tornado.uid && insideOf(tornado, player.p) && !holdsOn(player)) {
        catchOne(tornado, 'p' + player.id, player.p);
      }
    }
    tornado.told -= dt;
    if (tornado.news && tornado.told <= 0) {
      tornado.told = TELL_SECONDS;
      tornado.news = false;
      tell([tornado]);
    }
    if (tornado.left <= 0) {
      release(tornado);
    }
  }
  W.tornadoes = W.tornadoes.filter((tornado) => tornado.left > 0);
}

export function clearTornadoes() {
  W.tornadoes = [];
}
