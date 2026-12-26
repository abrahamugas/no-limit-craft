/*
 * What blocks do to the player who touches them.
 *
 * What: launch pads, bouncy clouds, fans, spinners, slime, freeze plates, healing tiles, hurtful blocks,
 *   tickle machines, disco floors, confetti bombs, teleporters and spawner blocks.
 * How: applyBlockEffects() gets the set of effect names under and around the player (from
 *   touchedEffects in physics.js) and applies each. Effects that should not repeat every frame use a
 *   guard timer in P.fx (fr freeze, tk tickle, tp teleport, sw spawn).
 * Exports: applyBlockEffects.
 * Careful: effects that only change speed (speed, goo, slip) are applied in movement.js because they
 *   feed the velocity calculation. Spectators touch nothing. An Ember-style suit (`fire`) or a fireproof potion makes lava
 *   harmless but not other hurtful blocks.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { clamp, rnd, pick } from '../core/utils.js';
import { P, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, LAVA } from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { netSend } from '../net/link.js';
import { voxelIndex, getBlock, groundY } from '../world/voxels.js';
import { setBlocks } from '../world/edits.js';
import { blockAt } from '../entities/physics.js';
import { spawnCreature } from '../entities/creatures.js';
import { explode } from '../entities/projectiles.js';
import { say } from '../ui/log.js';
import { heal } from './body.js';
import { hasEffect } from './effects.js';
import { hurtPlayer } from './status.js';

function triggerBombsUnderPlayer() {
  const x = Math.floor(P.p.x);
  const z = Math.floor(P.p.z);
  for (const dy of [-0.08, 0.1]) {
    const y = Math.floor(P.p.y + dy);
    if (BLOCKS[getBlock(x, y, z)]?.fx.includes('boom')) {
      setBlocks([[voxelIndex(x, y, z), 0]]);
      explode(P.p.clone(), 4, 5);
    }
  }
}

function spawnRandomCreatureBeside() {
  const key = pick(Object.keys(CREATURES).filter((key) => key !== 'tickler' && !CREATURES[key].owned));
  if (NET.client) {
    netSend({ k: 'egg', m: key, p: [P.p.x + 2, P.p.y + 1, P.p.z] });
  } else {
    spawnCreature(key, P.p.x + 2, P.p.y + 1, P.p.z);
  }
}

export function applyBlockEffects(touched, suit, dt) {
  const timers = P.fx;
  if (touched.has('launch')) {
    P.v.y = 19;
    tone(300, 0.25, 'triangle', 900);
  } else if (touched.has('bounce') && P.ground) {
    P.v.y = 11;
  }
  if (touched.has('fan')) {
    P.v.y = Math.max(P.v.y, 7);
  }
  if (touched.has('spin')) {
    P.yaw += dt * 7;
  }
  if (touched.has('goo')) {
    P.v.y *= 0.8;
  }
  if (touched.has('freeze') && !(timers.fr > 0)) {
    timers.freeze = 1.5;
    timers.fr = 4;
    say('Brrr! Frozen.');
  }
  if (touched.has('heal')) {
    heal(dt * 4);
  }
  if (
    touched.has('hurt') &&
    !((suit.fire || P.form?.fire || hasEffect('fireproof')) && blockAt(P.p, 0.1) === LAVA)
  ) {
    hurtPlayer(3, 'something hot or prickly');
  }
  if (touched.has('tickle') && !(timers.tk > 0)) {
    timers.tk = 2;
    say('Hee hee! That tickles!');
    P.yaw += rnd(-0.6, 0.6);
  }
  if (touched.has('dance') && P.ground) {
    P.v.y = 4;
  }
  if (touched.has('boom')) {
    triggerBombsUnderPlayer();
  }
  if (touched.has('tele') && !(timers.tp > 0)) {
    timers.tp = 2;
    const x = Math.floor(clamp(P.p.x + rnd(-43, 43), 4, WORLD_X - 5));
    const z = Math.floor(clamp(P.p.z + rnd(-43, 43), 4, WORLD_Z - 5));
    P.p.set(x + 0.5, Math.max(8, groundY(x, z) + 0.1), z + 0.5);
    say('Whoosh!');
  }
  if (touched.has('spawn') && !(timers.sw > 0)) {
    timers.sw = 4;
    spawnRandomCreatureBeside();
  }
}
