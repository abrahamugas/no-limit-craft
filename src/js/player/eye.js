/*
 * The energy eye.
 *
 * What: warns of danger in slow motion, and points the way to anything you ask it to find.
 * How: stepEye() runs every frame, at normal speed. For players who own the "eye" boost it looks for danger:
 *     an attack by another player, which seeComing() holds back for a moment,
 *     a shot that is about to hit, by a creature, by a teacher, or by a friend if it is marked `threat`,
 *     a teacher getting ready to attack (duelDanger in player/duel.js),
 *     an angry creature closing in. The same creature counts again after a few seconds.
 *   Any of these starts SLOW_SECONDS of slow motion: player/slow-time.js slows down everything but the player,
 *   also for friends. Things hang nearly still, so an attack only hits or misses when the 10 seconds are over. One
 *   attack does this once; one that was first seen in the last moments, or is new, starts it again. S.danger points
 *   at the danger, and goes when the attack has hit or missed.
 *   findTarget() reads what the player typed in the finder (ui/finder.js) and looks through places,
 *   players, chests, creatures and blocks. The result is S.target, which ui/markers.js draws.
 * Exports: stepEye, seeComing, clearDanger, slowText, findTarget.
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

/** How long everything else stays slow, counted from when danger is seen. */
const SLOW_SECONDS = 10;
/** A creature that came close doesn't count again until this long after its slow motion. */
const REST_SECONDS = 4;
const CLOSE = 5.5;
/** The marker stays this long after the last sign of an attack, and for a creature that comes close. */
const LINGER = 0.3;
const CREATURE_LINGER = 1.8;
/** Danger first seen with less slow motion left than this gets slow motion of its own afterwards. */
const TOO_LATE = 3;
/** An attack that would hit at once comes this long after slow motion, and misses if you are this far from where you stood. */
const COMING_SECONDS = 0.3;
const DODGE_DISTANCE = 2.5;

let slowLeft = 0;
let markerLeft = 0;
/** This slow motion is only in the player's own game. */
let alone = false;
/** Seconds of play, to compare with when something was noticed. */
let clock = 0;
/** Attacks and creatures that had their slow motion -> when that began. */
let noticed = new WeakMap();
/** Attacks on their way: { left, start, p, name, land } */
let coming = [];

/** Forget all danger, when leaving a place. */
export function clearDanger() {
  slowLeft = 0;
  markerLeft = 0;
  noticed = new WeakMap();
  coming = [];
  S.danger = null;
  setOwnSlow(false);
}

/**
 * An attack by another player that would hit the local player at once. `by` is their name, or what it is.
 * Without the eye it lands now. With it, time slows down and the attack lands after that, if you are still where you were.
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
  // They wait for the end of slow motion, like everything else.
  if (slowLeft > 0) {
    return;
  }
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

/** Shots and rockets that will pass close to the player within a second. A rocket only has to explode near them. */
function incomingShots() {
  const chest = P.p.clone();
  chest.y += 1;
  const rockets = playerIsTarget() ? E.rockets : [];
  return [...E.shots, ...rockets].filter((shot) => {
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

/** Not noticed lately, or never. */
const isRested = (key) => clock - (noticed.get(key) ?? -Infinity) > SLOW_SECONDS + REST_SECONDS;

/** Angry creatures close by that were not noticed lately. */
function closingCreatures() {
  if (!playerIsTarget() || !G.set.mobsBite) {
    return [];
  }
  return E.mobs.filter((creature) => {
    const obeying = creature.order && creature.order.do !== 'fight';
    return creature.p.distanceTo(P.p) < CLOSE && isRested(creature) && isAngry(creature) && !obeying;
  });
}

/** What is about to hit, as { p, n, seconds the marker stays, alone: only in the player's own game, keys }, or null. */
function findDanger() {
  if (coming.length) {
    const [{ p, name }] = coming;
    return { p, n: `${name}!`, seconds: LINGER, keys: coming };
  }
  const shots = incomingShots();
  if (shots.length) {
    const alone = shots.every((shot) => shot.onPlayer);
    return { p: shots[0].p, n: 'Incoming!', seconds: LINGER, alone, keys: shots };
  }
  const attack = duelDanger();
  if (attack) {
    return { p: E.duel.foe.p, n: `${attack.name}!`, seconds: LINGER, alone: true, keys: [attack.key] };
  }
  const creatures = closingCreatures();
  if (creatures.length) {
    const closest = nearest(P.p, creatures);
    return { p: closest.p, n: closest.t.n, seconds: CREATURE_LINGER, keys: creatures };
  }
  return null;
}

export function stepEye(dt) {
  clock += dt;
  stepComing(dt);
  const sees = hasPower('eye') && G.mode !== 'spectator';
  slowLeft = sees ? Math.max(0, slowLeft - dt) : 0;
  markerLeft -= dt;
  const danger = sees ? findDanger() : null;
  if (danger) {
    const isNew = danger.keys.some(isRested);
    // Danger for everybody also takes over from slow motion that was only the player's own.
    if (isNew && (!slowLeft || (alone && !danger.alone))) {
      slowLeft = SLOW_SECONDS;
      alone = !!danger.alone;
      tone(700, 0.5, 'sine', 220);
    }
    if (slowLeft > TOO_LATE) {
      danger.keys.filter(isRested).forEach((key) => noticed.set(key, clock));
    }
    markerLeft = danger.seconds;
    S.danger = { p: danger.p, n: danger.n };
  } else if (markerLeft <= 0 || !sees) {
    S.danger = null;
  }
  setOwnSlow(slowLeft > 0, alone);
}

/** A line for the power panel, or an empty text. */
export const slowText = () => (slowLeft > 0 ? `Slow motion: ${Math.ceil(slowLeft)} s` : '');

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
