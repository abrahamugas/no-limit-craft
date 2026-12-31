/*
 * Things that somebody dropped with N, for anybody to pick up.
 *
 * What: where they lie, how they look and how they fall.
 * How: each is { id, key item key, n amount, p where it lies, from where it was let go, by peer id of who dropped it,
 *   age seconds, held true for whoever dropped it, left true once they were out of its reach, body }. It flies from `from` to its place while
 *   it falls. Every game lets them fall by itself, which ends the same everywhere because the blocks are the same: down
 *   when there is nothing below, up out of a block that was put on them.
 *   The host decides what lies where (net/chest-messages.js). player/dropping.js drops things and picks them up.
 * Exports: droppedItems, MOST_DROPPED, layDropped, removeDropped, clearDropped, stepDropped, packDropped.
 * Careful: saved with the world as rows [id, key, amount, x, y, z], so that shape must stay. Those far from every player
 *   stand still and have no model, because looking at blocks far away makes the land there.
 */
import { G, NET, S } from '../core/state.js';
import { WORLD_BOTTOM } from '../core/constants.js';
import { scene } from '../core/renderer.js';
import { BLOCKS } from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { SUITS } from '../data/suits.js';
import { WEAPONS } from '../data/weapons.js';
import { everyone } from '../net/link.js';
import { buildBlockMesh, disposeOwnMesh } from './block-model.js';
import { addPart, removeModel } from './models.js';
import { buildPersonModel } from './person-model.js';
import { collides } from './physics.js';
import { buildWeaponMesh } from './weapon-art.js';

export const MOST_DROPPED = 300;
const NEAR = 64;
const HALF = 0.12;
const HEIGHT = 0.25;
const FLIGHT_SECONDS = 0.35;
const FALL_SPEED = 9;
const RISE_SPEED = 4;
const STEP = 0.1;

/** id -> item */
export const droppedItems = new Map();

export function layDropped(id, key, n, place, from = place, by = '') {
  removeDropped(id);
  const p = new THREE.Vector3(...place);
  const held = !!by && by === NET.me;
  droppedItems.set(id, { id, key, n, p, from: new THREE.Vector3(...from), by, age: 0, held, body: null });
}

function putAway(item) {
  if (item.body) {
    removeModel(item.body);
    item.body = null;
  }
}

/** Returns the item that lay there, or undefined. */
export function removeDropped(id) {
  const item = droppedItems.get(id);
  if (item) {
    putAway(item);
    droppedItems.delete(id);
  }
  return item;
}

export const clearDropped = () => [...droppedItems.keys()].forEach(removeDropped);

/** A small model of any item, standing on the middle of its group. */
function buildBody(key) {
  const id = key.slice(2);
  if (key[0] === 'a') {
    const suit = SUITS[id];
    const person = buildPersonModel(suit.col, suit);
    person.scale.setScalar(0.3);
    return person;
  }
  const group = new THREE.Group();
  group.userData.legs = [];
  if (key[0] === 'm') {
    addPart(group, CREATURES[id].c, 0.24, 0.3, 0.24, 0, 0.15, 0);
  } else {
    const isBlock = key[0] === 'b';
    const mesh = isBlock ? buildBlockMesh(+id) : buildWeaponMesh(WEAPONS[id], S.gfx);
    mesh.scale.setScalar(isBlock ? 0.3 : 0.65);
    const box = isBlock && BLOCKS[+id].box;
    mesh.position.y = isBlock ? 0.15 * (box ? box[4] - box[1] : 1) : 0.32;
    mesh.castShadow = true;
    group.add(mesh);
    group.userData.dispose = () => disposeOwnMesh(mesh);
  }
  scene.add(group);
  return group;
}

/** Move it by up to `way` in small steps, as long as `goesOn` for the next place. */
function shift(item, way, goesOn) {
  const next = item.p.clone();
  for (let left = Math.abs(way); left > 0.001; left -= STEP) {
    next.y = item.p.y + Math.sign(way) * Math.min(left, STEP);
    if (!goesOn(next)) {
      return;
    }
    item.p.y = next.y;
  }
}

function settle(item, dt) {
  const isStuck = (place) => collides(place, HALF, HEIGHT);
  if (isStuck(item.p)) {
    // Only as far as it has to.
    let left = RISE_SPEED * dt;
    while (left > 0 && isStuck(item.p)) {
      item.p.y += Math.min(left, 0.05);
      left -= 0.05;
    }
    return;
  }
  shift(item, -FALL_SPEED * dt, (place) => place.y > WORLD_BOTTOM + 1 && !isStuck(place));
}

/** Every frame: fall and turn. */
export function stepDropped(dt, clock) {
  if (!droppedItems.size) {
    return;
  }
  const players = G.on ? everyone() : [];
  for (const item of droppedItems.values()) {
    item.age += dt;
    if (!players.some(({ p }) => p.distanceTo(item.p) < NEAR)) {
      putAway(item);
      continue;
    }
    settle(item, dt);
    if (item.body && item.gfx !== S.gfx) {
      putAway(item);
    }
    if (!item.body) {
      item.body = buildBody(item.key);
      item.gfx = S.gfx;
    }
    const part = Math.min(1, item.age / FLIGHT_SECONDS);
    item.body.position.lerpVectors(item.from, item.p, part);
    if (part === 1) {
      item.body.position.y += 0.06 + Math.sin(clock * 2 + item.p.x) * 0.05;
    }
    item.body.rotation.y = clock * 1.2;
  }
}

/** For saving. */
export const packDropped = () =>
  [...droppedItems.values()].map(({ id, key, n, p }) => [
    id,
    key,
    n,
    ...p.toArray().map((value) => +value.toFixed(2)),
  ]);
