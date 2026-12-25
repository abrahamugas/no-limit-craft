/*
 * Spawning big groups.
 *
 * What: lets a command ask for any number of creatures without freezing the game.
 * How: queueSpawn() stores the request and stepSpawnQueue() makes a batch of them every frame. The batch
 *   shrinks to nothing while frames are slow, so the group keeps growing for as long as the device can
 *   take it. There is no fixed maximum.
 * Exports: queueSpawn, stepSpawnQueue, stopSpawning, waitingToSpawn.
 * Careful: only the host or single player calls these. The queue is emptied when the world changes.
 */
import { WORLD_X, WORLD_Y, WORLD_Z } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { isSolid, groundY } from '../world/voxels.js';
import { burst, CONFETTI } from './particles.js';
import { spawnCreature } from './creatures.js';

const BATCH = 60;
const SLOW_FRAME_SECONDS = 0.12;

/** { key, size, x, z, y, left, spread } */
let queue = [];
let smoothedFrame = 0.016;

function spawnOne(request) {
  const angle = Math.random() * Math.PI * 2;
  const reach = Math.sqrt(Math.random()) * request.spread;
  const x = clamp(request.x + Math.cos(angle) * reach, 2, WORLD_X - 3);
  const z = clamp(request.z + Math.sin(angle) * reach, 2, WORLD_Z - 3);
  let y = Math.floor(request.y);
  while (y < WORLD_Y && isSolid(Math.floor(x), y, Math.floor(z))) {
    y++;
  }
  if (groundY(x, z) < 1) {
    y = Math.floor(request.y) + 1;
  }
  return spawnCreature(request.key, x, y + 0.1, z, { s: request.size });
}

/** Spawn `count` creatures around (x, y, z). The first batch appears at once. */
export function queueSpawn(key, count, x, y, z, size) {
  // Bigger groups get more room: about one creature per block.
  const request = { key, size, x, y, z, left: count, spread: Math.max(3, Math.sqrt(count / 3)) };
  for (let i = Math.min(BATCH, count); i--; request.left--) {
    const creature = spawnOne(request);
    if (i < 12) {
      burst(creature.p, CONFETTI, 8);
    }
  }
  if (request.left > 0) {
    queue.push(request);
  }
}

export function stepSpawnQueue(realSeconds) {
  smoothedFrame += (Math.min(0.5, realSeconds) - smoothedFrame) * 0.1;
  const request = queue[0];
  if (!request || smoothedFrame > SLOW_FRAME_SECONDS) {
    return;
  }
  for (let i = Math.min(BATCH, request.left); i--; request.left--) {
    spawnOne(request);
  }
  if (request.left <= 0) {
    queue.shift();
  }
}

/** Forget everything that is still waiting. Returns how many that were. */
export function stopSpawning() {
  const waiting = waitingToSpawn();
  queue = [];
  return waiting;
}

export const waitingToSpawn = () => queue.reduce((total, request) => total + request.left, 0);
