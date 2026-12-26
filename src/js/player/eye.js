/*
 * The energy eye.
 *
 * What: warns of danger in slow motion, and points the way to anything you ask it to find.
 * How: stepEye() runs every frame, at normal speed. For players who own the "eye" boost it looks for danger:
 *     an attack by another player, which seeComing() holds back for a moment,
 *     a shot that is about to hit, by a creature, by a teacher, or by a friend if it is marked `threat`,
 *     a teacher getting ready to attack (duelDanger in player/duel.js),
 *     an angry creature closing in. The same creature counts again after a few seconds.
 *   As long as there is any, player/slow-time.js slows down everything but the player, also for friends, and
 *   S.danger points at it.
 *   findTarget() reads what the player typed in the finder (ui/finder.js) and looks through places,
 *   players, chests, creatures and blocks. The result is S.target, which ui/markers.js draws.
 * Exports: stepEye, seeComing, clearDanger, findTarget.
 * Careful: anything new that lets a player hurt another at once must go through seeComing() in the game of the one
 *   who is hit, or the eye can't see it. Searching blocks looks at the whole loaded world, so do it once per
 *   question only.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { G, P, W, E, S, playerIsTarget } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, CHEST, PORTAL, SHRINE } from '../data/blocks.js';
import { ROCKETS } from '../data/rockets.js';
import { CREATURES } from '../data/creatures.js';
import { otherPlayers } from '../net/link.js';
import { nearest, isAngry } from '../entities/creatures.js';
import { nearestSite } from '../world/sites.js';
import { findBlock, findCreatureKey } from '../commands/parse.js';
import { floatWord } from '../entities/particles.js';
import { hasPower } from './abilities.js';
import { duelDanger } from './duel.js';
import { setOwnSlow } from './slow-time.js';

/** Slow motion for a creature that comes close, and how long that creature then doesn't count. */
const SLOW_SECONDS = 1.8;
const REST_SECONDS = 4;
const CLOSE = 5.5;
/** Slow motion goes on this long after the last sign of danger. */
const LINGER = 0.3;
/** An attack that would hit at once takes this long, and misses if you are this far from where you stood. */
const COMING_SECONDS = 1.2;
const DODGE_DISTANCE = 2.5;

let slowLeft = 0;
/** Seconds of play, to compare with when a creature was last noticed. */
let clock = 0;
let noticed = new WeakMap();
/** Attacks on their way: { left, start, p, name, land } */
let coming = [];

/** Forget all danger, when leaving a place. */
export function clearDanger() {
  slowLeft = 0;
  noticed = new WeakMap();
  coming = [];
  S.danger = null;
  setOwnSlow(false);
}

/**
 * An attack by another player that would hit the local player at once. `by` is their name, or what it is.
 * Without the eye it lands now. With it, time slows down and the attack only lands if you stay where you are.
 */
export function seeComing(by, land) {
  if (!hasPower('eye') || !G.on || G.mode === 'spectator') {
    land();
    return;
  }
  const attacker = otherPlayers().find((friend) => friend.name === by);
  if (!coming.length) {
    tone(700, 0.5, 'sine', 220);
  }
  coming.push({ left: COMING_SECONDS, start: P.p.clone(), p: attacker?.p || P.p.clone(), name: by, land });
}

function stepComing(dt) {
  const due = [];
  coming = coming.filter((attack) => {
    attack.left -= dt;
    if (attack.left <= 0) {
      due.push(attack);
    }
    return attack.left > 0;
  });
  for (const attack of due) {
    if (P.p.distanceTo(attack.start) >= DODGE_DISTANCE) {
      floatWord(P.p, 'dodged!');
    } else {
      attack.land();
    }
  }
}

/** A shot or rocket that will pass close to the player within a second. A rocket only has to explode near them. */
function incomingShot() {
  const chest = P.p.clone();
  chest.y += 1;
  const rockets = playerIsTarget() ? E.rockets : [];
  return [...E.shots, ...rockets].find((shot) => {
    if (!(shot.threat || shot.onPlayer || shot.mob) || (shot.mob && !playerIsTarget())) {
      return false;
    }
    const gap = chest.clone().sub(shot.p);
    const speed = shot.v.length() || 1;
    const along = gap.dot(shot.v) / speed;
    const miss = Math.sqrt(Math.max(0, gap.lengthSq() - along * along));
    return along > 0 && along / speed < 1 && miss < (ROCKETS[shot.type]?.reach ?? 2);
  });
}

/** Angry creatures close by that were not noticed lately. */
function closingCreatures() {
  if (!playerIsTarget() || !G.set.mobsBite) {
    return [];
  }
  return E.mobs.filter((creature) => {
    const obeying = creature.order && creature.order.do !== 'fight';
    const rested = clock - (noticed.get(creature) ?? -Infinity) > SLOW_SECONDS + REST_SECONDS;
    return creature.p.distanceTo(P.p) < CLOSE && rested && isAngry(creature) && !obeying;
  });
}

/** What is about to hit, as { p, n, seconds of slow motion, alone: only in the player's own game }, or null. */
function findDanger() {
  if (coming.length) {
    const [{ p, name }] = coming;
    return { p, n: `${name}!`, seconds: LINGER };
  }
  const shot = incomingShot();
  if (shot) {
    return { p: shot.p, n: 'Incoming!', seconds: LINGER, alone: !!shot.onPlayer };
  }
  const attack = duelDanger();
  if (attack) {
    return { p: E.duel.foe.p, n: `${attack}!`, seconds: LINGER, alone: true };
  }
  const creatures = closingCreatures();
  if (creatures.length) {
    creatures.forEach((creature) => noticed.set(creature, clock));
    const closest = nearest(P.p, creatures);
    return { p: closest.p, n: closest.t.n, seconds: SLOW_SECONDS };
  }
  return null;
}

let alone = false;

export function stepEye(dt) {
  clock += dt;
  stepComing(dt);
  const danger = hasPower('eye') && G.mode !== 'spectator' ? findDanger() : null;
  if (danger) {
    if (!slowLeft) {
      tone(700, 0.5, 'sine', 220);
    }
    alone = !!danger.alone && (alone || !slowLeft);
    slowLeft = Math.max(slowLeft, danger.seconds);
    S.danger = { p: danger.p, n: danger.n };
  } else {
    slowLeft = hasPower('eye') ? Math.max(0, slowLeft - dt) : 0;
    if (!slowLeft) {
      S.danger = null;
    }
  }
  setOwnSlow(slowLeft > 0, alone);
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
