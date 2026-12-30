/*
 * The energy eye.
 *
 * What: warns of danger in slow motion, and points the way to anything you ask it to find.
 * How: no attack may hurt the owner of the "eye" boost before it had slow motion of its own. Whatever is about to
 *   hurt the local player asks here first, in the game of the one who is hit:
 *     foresee(key, news)      something that touches them, a shot or a creature. Returns whether it may hit now. The
 *                             first time it may not: slow motion starts, and it hits after that if it still touches.
 *     seeComing(by, land, area)   something that would hit at once, like another player's move or an explosion. It
 *                             lands shortly after slow motion, unless the player got away.
 *   Both ask sidestep() first, with or without the eye: with Singularity's Future Sight a hit misses. seeComing() is also
 *   where a hit of a Demon brings its curse (player/demon.js), just before it lands.
 *   stepEye() runs every frame, at normal speed. It collects those, and also what it can see early: shots and rockets
 *   half a second away and a teacher getting ready to attack (duelDanger in player/duel.js). Anything new starts
 *   SLOW_SECONDS of slow motion: player/slow-time.js slows down everything but the player, also for friends.
 *   `marked` are the attacks that this slow motion is for. When it ends they are `ready` and may hit, until the player
 *   gets out of their way: then they need slow motion again. An attack first seen in the last moments gets its own.
 *   S.danger points at the danger. An angry creature close by only gets this marker; its bite gets slow motion.
 *   J calls toggleSlowTime(): time is slow from then on, danger or not, until J is pressed again. Attacks noticed
 *   meanwhile are `marked` as well, so they had their slow motion when J ends it. Only one first seen in the last
 *   TOO_LATE seconds gets 10 seconds of its own after that.
 *   findTarget() reads what the player typed in the finder (ui/finder.js) and looks through places,
 *   players, chests, creatures and blocks. The result is S.target, which ui/markers.js draws until isFound().
 * Exports: stepEye, isSlowByHand, toggleSlowTime, foresee, seeComing, sidestep, isComing, clearDanger, slowText,
 *   findTarget, isFound.
 * Careful: anything new that can hurt a player must go through foresee() or seeComing() in the game of the one who
 *   is hit, or the eye can't see it. Searching blocks looks at the whole loaded world, so do it once per
 *   question only.
 */
import { cellOf, getBlock, isSolid } from '../world/voxels.js';
import { eachFarPiece } from '../world/far-land.js';
import { eachSection } from '../world/tall-land.js';
import { G, P, W, E, S, playerIsTarget } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, CHEST, PORTAL, SHRINE } from '../data/blocks.js';
import { ROCKETS } from '../data/rockets.js';
import { CREATURES } from '../data/creatures.js';
import { otherPlayers } from '../net/link.js';
import { nearest, isAngry } from '../entities/creatures.js';
import { nearestSite, siteEdge } from '../world/sites.js';
import { findBlock, findCreatureKey } from '../commands/parse.js';
import { floatWord } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { hasPower, hasWorkingPower } from './abilities.js';
import { beCursed, isDemonNamed } from './demon.js';
import { duelDanger } from './duel.js';
import { dodgeHit } from './future-sight.js';
import { setOwnSlow } from './slow-time.js';

/** How long everything else stays slow, counted from when danger is seen. */
const SLOW_SECONDS = 10;
/** Angry creatures this close get a marker. */
const CLOSE = 5.5;
/** The marker stays this long after the last sign of an attack. */
const LINGER = 0.3;
/** Shots are seen this many seconds before they arrive, if they pass this close. */
const AHEAD_SECONDS = 0.5;
const NEAR_MISS = 1.3;
/** Shots that explode only have to come this close (explode in entities/projectiles.js). */
const BLAST_REACH = 5.5;
/** An explosion this close to a shot that had its slow motion belongs to it. It may be told a moment later. */
const SAME_BLAST = 6;
const BLAST_FRAMES = 60;
/** Danger first seen with less slow motion left than this gets slow motion of its own afterwards. */
const TOO_LATE = 3;
/** An attack that would hit at once comes this long after slow motion, and misses if you are this far from where you stood. */
const COMING_SECONDS = 0.3;
const DODGE_DISTANCE = 2.5;
/** What the player looked for is found this many blocks from their eyes, if nothing solid is in between. */
const FOUND_DISTANCE = 3.5;

let slowLeft = 0;
let markerLeft = 0;
/** J was pressed: time stays slow until it is pressed again. */
let byHand = false;
/** Seconds played, to know how long ago an attack was marked (danger.seenAt). */
let clock = 0;
/** This slow motion is only in the player's own game. */
let alone = false;
/** Attacks that this slow motion is for, and those that had theirs: key -> danger (see findDangers). */
let marked = new Map();
let ready = new Map();
/** What wanted to hit since the last frame, as dangers. */
let contacts = [];
/** Attacks on their way: { left, p, name, land, isHit, key } */
let coming = [];
/** Shots that were seen from afar once. After that only touching counts. */
let seenShots = new WeakSet();

/** Forget all danger, when leaving a place. */
export function clearDanger() {
  byHand = false;
  slowLeft = 0;
  markerLeft = 0;
  marked = new Map();
  ready = new Map();
  contacts = [];
  coming = [];
  seenShots = new WeakSet();
  S.danger = null;
  setOwnSlow(false);
}

const canSee = () => hasWorkingPower('eye') && G.on && G.mode !== 'spectator';

const isSlowNow = () => byHand || slowLeft > 0;

/** Did the local player slow down time with J? */
export const isSlowByHand = () => byHand;

/**
 * Something touches the local player and is about to hurt them. May it do so now?
 * `key` is the shot or creature. news: { p its place, n its name, alone if it is only in the player's own game,
 * stays() whether it is still about to hit }.
 */
export function foresee(key, news) {
  if (sidestep(key, news.n, news)) {
    return false;
  }
  if (!canSee()) {
    return true;
  }
  if (ready.has(key)) {
    ready.delete(key);
    return true;
  }
  contacts.push({ key, ...news });
  return false;
}

/**
 * An attack that would hit the local player at once. `by` is the name of the player, or what it is.
 * Without the eye it lands now. With it, time slows down and the attack lands after that, if it still hits.
 * area (optional): p where it is, isHit() whether the player is still in it, and key, a rocket or an id that may
 * have had its slow motion already. Without isHit it misses anybody who left the place where they stood.
 */
export function seeComing(by, hit, { p, isHit, key } = {}) {
  // Wearing somebody down inside a realm is no hit.
  const isRealm = typeof key === 'string' && key.startsWith('realm');
  if (!isRealm && (!isHit || isHit()) && sidestep(key, by, { p })) {
    return;
  }
  const land = () => {
    if (isDemonNamed(by)) {
      beCursed(by);
    }
    hit();
  };
  key ??= p && [...ready.keys()].find((shot) => shot.blast && shot.p.distanceTo(p) < SAME_BLAST);
  if (!canSee() || (key && ready.has(key))) {
    ready.delete(key);
    land();
    return;
  }
  const attacker = otherPlayers().find((friend) => friend.name === by);
  const start = P.p.clone();
  coming.push({
    left: COMING_SECONDS,
    p: p || attacker?.p || start,
    name: by,
    land,
    isHit: isHit || (() => P.p.distanceTo(start) < DODGE_DISTANCE),
    key,
  });
}

/**
 * Future Sight (player/future-sight.js): makes a hit miss and puts the player behind whoever it came from. The energy
 * eye acts in the same moment: its slow motion starts now instead of before the hit.
 */
export function sidestep(key, by, news = {}) {
  const from = dodgeHit(key, by);
  if (!from) {
    return false;
  }
  if (from.p && canSee()) {
    ready.delete(key);
    contacts.push({ key: {}, p: from.p, n: `${from.n || by}`, alone: news.alone, stays: () => false });
  }
  return true;
}

/** Is the attack with this key still on its way? */
export const isComing = (key) => coming.some((attack) => attack.key === key);

function stepComing(dt) {
  // They wait for the end of slow motion, like everything else.
  if (isSlowNow()) {
    return;
  }
  const due = [];
  coming = coming.filter((attack) => {
    // One that is new has to wait for its slow motion first.
    attack.left -= ready.has(attack) ? dt : 0;
    if (attack.left <= 0) {
      due.push(attack);
    }
    return attack.left > 0;
  });
  for (const attack of due) {
    if (attack.isHit()) {
      attack.land();
    } else {
      floatWord(P.p, 'dodged!');
    }
  }
}

/** How close a shot will pass to the player, and in how many seconds. A rocket only has to explode near them. */
function courseOf(shot) {
  const gap = P.p.clone().sub(shot.p);
  gap.y += 1;
  const speed = shot.v.length() || 1;
  const along = Math.max(0, gap.dot(shot.v) / speed);
  return {
    miss: Math.sqrt(Math.max(0, gap.lengthSq() - along * along)),
    seconds: along / speed,
    near: ROCKETS[shot.type]?.reach ?? (shot.blast ? BLAST_REACH : NEAR_MISS),
  };
}

/** Shots and rockets that are about to arrive. */
function incomingShots() {
  const shots = E.shots.filter((shot) => shot.onPlayer || ((shot.mob || shot.threat) && playerIsTarget()));
  const rockets = playerIsTarget() ? E.rockets.filter((rocket) => rocket.threat) : [];
  return [...shots, ...rockets].filter((shot) => {
    const { miss, seconds, near } = courseOf(shot);
    return !seenShots.has(shot) && seconds > 0 && seconds < AHEAD_SECONDS && miss < near;
  });
}

const shotDanger = (shot) => ({
  key: shot,
  p: shot.p,
  n: 'Incoming!',
  alone: !!shot.onPlayer,
  stays: () => {
    const { miss, near } = courseOf(shot);
    if (E.shots.includes(shot) || E.rockets.includes(shot)) {
      return miss < near + 0.2;
    }
    shot.gone = (shot.gone || 0) + 1;
    return !!shot.blast && shot.gone < BLAST_FRAMES;
  },
});

/**
 * Everything that is about to hit, most important first, as { key, p, n, alone: only in the player's own game,
 * stays() whether it is still about to hit }.
 */
function findDangers() {
  const dangers = coming.map((attack) => ({
    key: attack,
    p: attack.p,
    n: `${attack.name}!`,
    stays: () => coming.includes(attack),
  }));
  dangers.push(...contacts);
  contacts = [];
  // With Future Sight there is no warning. Slow motion starts when a hit is dodged.
  const isSafe = P.fx.foresight > 0;
  dangers.push(...(isSafe ? [] : incomingShots().map(shotDanger)));
  const attack = isSafe ? null : duelDanger();
  if (attack) {
    dangers.push({
      key: attack.key,
      p: E.duel.foe.p,
      n: `${attack.name}!`,
      alone: true,
      stays: () => duelDanger()?.key === attack.key,
    });
  }
  return dangers;
}

/** The closest angry creature nearby, as something for the marker. */
function angryNeighbour() {
  if (!playerIsTarget() || !G.set.mobsBite) {
    return null;
  }
  const closest = nearest(
    P.p,
    E.mobs.filter((creature) => creature.p.distanceTo(P.p) < CLOSE && canBite(creature)),
  );
  return closest && { p: closest.p, n: closest.t.n };
}

/** Is this creature in the mood and able to bite players? */
export function canBite(creature) {
  const obeying = creature.order && creature.order.do !== 'fight';
  const helpless = creature.flags & (13 | 4096 | 16384); // tickled, frozen, dancing, wrapped in vines or in Gloomroot
  return isAngry(creature) && G.set.mobsBite && !obeying && !helpless;
}

export function stepEye(dt) {
  if (!canSee()) {
    if (isSlowNow() || S.danger || coming.length || ready.size) {
      // The eye is gone: what was held back lands now.
      const late = coming;
      clearDanger();
      if (G.on && G.mode !== 'spectator') {
        late.filter((attack) => attack.isHit()).forEach((attack) => attack.land());
      }
    }
    setOwnSlow(false);
    return;
  }
  if (byHand && isCanceled()) {
    // Only the eye's own warning is left in somebody else's domain, so that they can still get out.
    endSlowTime();
  }
  clock += dt;
  if (slowLeft > 0) {
    slowLeft = Math.max(0, slowLeft - dt);
    if (!slowLeft) {
      marked.forEach((danger, key) => ready.set(key, danger));
      marked = new Map();
    }
  }
  if (!isSlowNow()) {
    ready.forEach((danger, key) => danger.stays() || ready.delete(key));
  }
  stepComing(dt);
  const dangers = findDangers();
  const fresh = dangers.filter(({ key }) => !marked.has(key) && !ready.has(key));
  const isShared = fresh.some((danger) => !danger.alone);
  // Danger for everybody also takes over from slow motion that was only the player's own.
  if (fresh.length && !byHand && (!slowLeft || (alone && isShared))) {
    slowLeft = SLOW_SECONDS;
    alone = !isShared;
    tone(700, 0.5, 'sine', 220);
  }
  if (byHand || slowLeft > TOO_LATE) {
    fresh.forEach((danger) => {
      danger.seenAt = clock;
      marked.set(danger.key, danger);
      if (danger.key.v) {
        seenShots.add(danger.key);
      }
    });
  }
  markerLeft -= dt;
  const shown = dangers[0] || [...marked.values()].find((danger) => danger.stays()) || angryNeighbour();
  if (shown) {
    markerLeft = LINGER;
    S.danger = { p: shown.p, n: shown.n };
  } else if (markerLeft <= 0) {
    S.danger = null;
  }
  // In a battle with a teacher slow motion is always the player's own.
  setOwnSlow(isSlowNow(), byHand ? !!E.duel : alone);
}

/** Time goes on. What was marked long enough ago may hit now; the rest is noticed again and gets its own slow motion. */
function endSlowTime() {
  byHand = false;
  marked.forEach((danger, key) => {
    if (clock - danger.seenAt > TOO_LATE) {
      ready.set(key, danger);
    } else {
      seenShots.delete(key);
    }
  });
  marked = new Map();
}

/** J: slows down time at once, and ends that when pressed again. During the eye's own slow motion it makes that last. */
export function toggleSlowTime() {
  if (!byHand && isCanceled() && hasPower('eye')) {
    say(CANCELED);
    return;
  }
  if (!canSee()) {
    return;
  }
  if (byHand) {
    endSlowTime();
  } else {
    byHand = true;
    slowLeft = 0;
  }
  tone(byHand ? 700 : 300, 0.5, 'sine', byHand ? 220 : 800);
  say(
    byHand
      ? 'You slow down time. It stays slow until you press J again.'
      : 'Time goes on. Your energy eye still catches attacks by itself.',
  );
}

/** A line for the power panel, or an empty text. */
export function slowText() {
  if (byHand) {
    return 'Time is slow';
  }
  return slowLeft > 0 ? `Slow motion: ${Math.ceil(slowLeft)} s` : '';
}

const PLACES = [
  [/\bschool\b/, 'school'],
  [/\bcastle\b/, 'castle'],
  [/\bcamp(site)?\b/, 'camp'],
  [/\bislands?\b/, 'island'],
  [/\b(spawn|home|start)\b/, 'spawn'],
];

/** How far around you the energy eye looks through rock below the land. */
const DEEP_LOOK = 12;

/** The nearest one in the middle of the world, or in the land around the players. */
function nearestBlock(id) {
  let best = null;
  let bestDistance = Infinity;
  const consider = (x, y, z) => {
    const distance = (x + 0.5 - P.p.x) ** 2 + (y + 0.5 - P.p.y) ** 2 + (z + 0.5 - P.p.z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = [x, y, z];
    }
  };
  for (let index = W.vox.indexOf(id); index >= 0; index = W.vox.indexOf(id, index + 1)) {
    consider(...cellOf(index));
  }
  eachFarPiece((data, x, z) => {
    for (let place = data.indexOf(id); place >= 0; place = data.indexOf(id, place + 1)) {
      consider(x + (place & 15), place >> 8, z + ((place >> 4) & 15));
    }
  });
  eachSection((data, x, y, z) => {
    for (let place = data.indexOf(id); place >= 0; place = data.indexOf(id, place + 1)) {
      consider(x + (place & 15), y + (place >> 8), z + ((place >> 4) & 15));
    }
  });
  // Rock in the deep that nobody opened is not in memory, so look around the player.
  if (P.p.y < DEEP_LOOK) {
    const [px, py, pz] = P.p.toArray().map(Math.floor);
    for (let x = px - DEEP_LOOK; x <= px + DEEP_LOOK; x++) {
      for (let z = pz - DEEP_LOOK; z <= pz + DEEP_LOOK; z++) {
        for (let y = py - DEEP_LOOK; y <= Math.min(-1, py + DEEP_LOOK); y++) {
          if (getBlock(x, y, z) === id) {
            consider(x, y, z);
          }
        }
      }
    }
  }
  return best && new THREE.Vector3(...best.map((value) => value + 0.5));
}

const blockTarget = (id, name) => {
  const p = nearestBlock(id);
  return p && { n: name, p, block: id };
};

/**
 * Returns { n name, p position, moving creature or player } or null when this world has none. With it comes what
 * isFound() needs: `block` its number, `site` the place, `creature`, or `body` for a player.
 */
export function findTarget(wish) {
  const text = wish.toLowerCase();
  const player = otherPlayers().find((other) => text.includes(other.name.toLowerCase()));
  if (player) {
    return { n: player.name, p: player.p, body: true };
  }
  for (const [words, type] of PLACES) {
    const site = words.test(text) && nearestSite(type, P.p.x, P.p.z);
    if (site) {
      return { n: site.n, p: new THREE.Vector3(site.x, site.y + 2, site.z), site };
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
  const kind = findCreatureKey(text);
  if (kind || /\b(mobs?|creatures?|monsters?|animals?)\b/.test(text)) {
    const creature = nearest(P.p, E.mobs, (candidate) => !kind || candidate.k === kind);
    return creature && { n: CREATURES[creature.k].n, p: creature.p, creature };
  }
  const block = findBlock(text);
  return block ? blockTarget(block, BLOCKS[block].n) : null;
}

/** No solid block between the player's eyes and a spot. The block that the spot itself is in doesn't count. */
function isInSight(eyes, spot) {
  const goal = spot.clone().floor();
  const steps = Math.ceil(eyes.distanceTo(spot) * 8);
  for (let i = 1; i < steps; i++) {
    const cell = eyes
      .clone()
      .lerp(spot, i / steps)
      .floor();
    if (!cell.equals(goal) && isSolid(cell.x, cell.y, cell.z)) {
      return false;
    }
  }
  return true;
}

/** Is the search for this target over? It was mined or is gone, or the player has reached it. */
export function isFound({ p, block, site, creature, body }) {
  if (site) {
    return siteEdge(site, P.p.x, P.p.z) <= 0;
  }
  if (creature?.gone || (block && getBlock(...p.clone().floor().toArray()) !== block)) {
    return true;
  }
  const size = creature ? creature.t.s * creature.s : 1;
  const spot = p.clone();
  // Creatures and players stand on their position, a block is around it.
  spot.y += creature || body ? 0.75 * size : 0;
  const eyes = P.p.clone().setY(P.p.y + 1.6);
  const reach = FOUND_DISTANCE + (creature ? size / 2 : 0);
  return eyes.distanceTo(spot) < reach && isInSight(eyes, spot);
}
