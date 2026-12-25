/*
 * The energy eye.
 *
 * What: warns of danger in slow motion, and points the way to anything you ask it to find.
 * How: stepEye() runs every frame for players who own the "eye" boost. It looks for a creature's shot that is
 *   about to hit, or an angry creature closing in. When it finds one, the world runs at a third of its
 *   speed for a moment (worldSpeed() returns the factor) and a warning marker points at the danger. Then
 *   the eye rests for a few seconds.
 *   findTarget() reads what the player typed in the finder (ui/finder.js) and looks through places,
 *   players, chests, creatures and blocks. The result is S.target, which ui/markers.js draws.
 * Exports: stepEye, worldSpeed, findTarget.
 * Careful: with friends connected the world is not slowed down, because everybody shares it; the warning
 *   still shows. Searching blocks looks at the whole loaded world, so do it once per question only.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { G, P, W, E, S, NET, playerIsTarget } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, CHEST, PORTAL, SHRINE } from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { otherPlayers } from '../net/link.js';
import { nearest, isAngry } from '../entities/creatures.js';
import { nearestSite } from '../world/sites.js';
import { findBlock, findCreatureKey } from '../commands/parse.js';
import { hasPower } from './abilities.js';

const SLOW_FACTOR = 0.3;
const SLOW_SECONDS = 1.8;
const REST_SECONDS = 6;

let slowLeft = 0;
let restLeft = 0;

export const worldSpeed = () => (slowLeft > 0 && !NET.room ? SLOW_FACTOR : 1);

/** A creature's shot that will pass close to the player within a second. */
function incomingShot() {
  const chest = P.p.clone();
  chest.y += 1;
  return E.shots.find((shot) => {
    if (!shot.mob) {
      return false;
    }
    const gap = chest.clone().sub(shot.p);
    const speed = shot.v.length() || 1;
    const along = gap.dot(shot.v) / speed;
    const miss = Math.sqrt(Math.max(0, gap.lengthSq() - along * along));
    return along > 0 && along / speed < 1 && miss < 2;
  });
}

function closingCreature() {
  return nearest(P.p, E.mobs, (creature) => {
    const obeying = creature.order && creature.order.do !== 'fight';
    return creature.p.distanceTo(P.p) < 5.5 && isAngry(creature) && G.set.mobsBite && !obeying;
  });
}

export function stepEye(dt) {
  slowLeft = Math.max(0, slowLeft - dt);
  restLeft -= dt;
  if (!slowLeft) {
    S.danger = null;
  }
  if (restLeft > 0 || !playerIsTarget() || !hasPower('eye')) {
    return;
  }
  const shot = incomingShot();
  const danger = shot || closingCreature();
  if (danger) {
    slowLeft = SLOW_SECONDS;
    restLeft = REST_SECONDS;
    S.danger = { p: danger.p, n: shot ? 'Incoming!' : danger.t.n };
    tone(700, 0.5, 'sine', 220);
  }
}

const PLACES = [
  [/\bschool\b/, 'school'],
  [/\bcastle\b/, 'castle'],
  [/\bcamp(site)?\b/, 'camp'],
  [/\bislands?\b/, 'island'],
  [/\b(spawn|home|start)\b/, 'spawn'],
];

function nearestBlock(id) {
  let best = -1;
  let bestDistance = Infinity;
  for (let index = W.vox.indexOf(id); index >= 0; index = W.vox.indexOf(id, index + 1)) {
    const x = (index % WORLD_X) + 0.5 - P.p.x;
    const z = (Math.floor(index / WORLD_X) % WORLD_Z) + 0.5 - P.p.z;
    const y = Math.floor(index / WORLD_X / WORLD_Z) + 0.5 - P.p.y;
    const distance = x * x + y * y + z * z;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  if (best < 0) {
    return null;
  }
  return new THREE.Vector3(
    (best % WORLD_X) + 0.5,
    Math.floor(best / WORLD_X / WORLD_Z) + 0.5,
    (Math.floor(best / WORLD_X) % WORLD_Z) + 0.5,
  );
}

const blockTarget = (id, name) => {
  const p = nearestBlock(id);
  return p && { n: name, p };
};

/** Returns { n name, p position, moving creature or player } or null when this world has none. */
export function findTarget(wish) {
  const text = wish.toLowerCase();
  const player = otherPlayers().find((other) => text.includes(other.name.toLowerCase()));
  if (player) {
    return { n: player.name, p: player.p };
  }
  for (const [words, type] of PLACES) {
    const site = words.test(text) && nearestSite(type, P.p.x, P.p.z);
    if (site) {
      return { n: site.n, p: new THREE.Vector3(site.x, site.y + 2, site.z) };
    }
  }
  if (/\b(chest|treasure|loot)\b/.test(text)) {
    return blockTarget(CHEST, 'Chest');
  }
  if (/\b(portal|dimension)\b/.test(text)) {
    return blockTarget(PORTAL, 'Portal');
  }
  if (/\bshrine\b/.test(text)) {
    return blockTarget(SHRINE, 'Power shrine');
  }
  if (/\bfruits?\b/.test(text) && !findBlock(text)) {
    const found = BLOCKS.map((block, id) => (block?.fruit ? blockTarget(id, block.n) : null)).filter(Boolean);
    return nearest(P.p, found);
  }
  const kind = findCreatureKey(text);
  if (kind || /\b(mobs?|creatures?|monsters?|animals?)\b/.test(text)) {
    const creature = nearest(P.p, E.mobs, (candidate) => !kind || candidate.k === kind);
    return creature && { n: CREATURES[creature.k].n, p: creature.p, creature };
  }
  const block = findBlock(text);
  return block ? blockTarget(block, BLOCKS[block].n) : null;
}
