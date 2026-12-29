/*
 * Weapons and suits that lie in the world, for anybody to pick up.
 *
 * What: the copies that somebody leaves of themselves while Mimic makes them a weapon or a suit.
 * How: each is { id, key a form key (data/forms.js), p feet, yaw, body }. They are drawn with the very model of a
 *   player in that shape (entities/form-model.js) who stands still, and are as solid, so that nobody can tell which
 *   one is the player. The host decides what lies where (net/mimic-messages.js).
 * Exports: lyingItems, MOST_LYING, layItem, removeItem, clearItems, drawItems, aimItem.
 * Careful: they are not saved with the world, and leaving a place clears them.
 */
import { S } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { buildFormBody } from './form-model.js';
import { removeModel } from './models.js';

export const MOST_LYING = 60;

/** id -> item, the oldest first */
export const lyingItems = new Map();

export function layItem(id, key, position, yaw) {
  removeItem(id);
  lyingItems.set(id, { id, key, p: new THREE.Vector3(...position), yaw, body: null });
}

/** Returns the item that lay there, or undefined. */
export function removeItem(id) {
  const item = lyingItems.get(id);
  if (item?.body) {
    removeModel(item.body.g);
  }
  lyingItems.delete(id);
  return item;
}

export const clearItems = () => [...lyingItems.keys()].forEach(removeItem);

export function drawItems(dt, clock) {
  for (const item of lyingItems.values()) {
    if (item.body && item.body.gfx !== S.gfx) {
      removeModel(item.body.g);
      item.body = null;
    }
    item.body ||= buildFormBody(item.key);
    item.body.draw({ p: item.p, yaw: item.yaw, speed: 0, still: 99 }, dt, clock);
  }
}

/** The nearest one under the crosshair, as aimPlayer() in player/tools.js: { m item, t distance } or null. */
export function aimItem(maxDistance) {
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  let best = null;
  for (const item of lyingItems.values()) {
    const halfHeight = item.key[0] === 'w' ? 0.6 : 0.95;
    const centre = item.p.clone();
    centre.y += halfHeight;
    const along = centre.clone().sub(origin).dot(direction);
    if (along < 0 || along > (best?.t ?? maxDistance)) {
      continue;
    }
    const miss = origin.clone().addScaledVector(direction, along).sub(centre);
    if (Math.hypot(miss.x, miss.z) < 0.55 && Math.abs(miss.y) < halfHeight + 0.15) {
      best = { m: item, t: along };
    }
  }
  return best;
}
