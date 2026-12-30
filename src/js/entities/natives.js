/*
 * The creatures of the private dimensions: friendly ones you can tell what to do, hostile ones in the caves, and a boss.
 *
 * What: who they are is in data/natives.js. The friendly ones walk around on the surface. The hostile ones wait deep down
 *   in the caves, and a boss at the bottom of each of them. What they drop goes straight into the bag of whoever beat them.
 * How: stepNatives() runs on the host. A few times a second it looks around every player who is in a private dimension:
 *     friends  on the surface, at most MOST_FRIENDS around somebody
 *     foes     in natural caves close to somebody who is deep down, at most MOST_FOES
 *     boss     in the nearest lair (pocketLairs in world/pocket-land.js). One that fell stays away for BOSS_AWAY
 *   Those that everybody has left behind go again.
 *   A friendly creature does the jobs of a golem (entities/guardians.js), for `chief`, the player id of whoever told it.
 *   It has no `owner`, so it never follows anybody by itself, and when its jobs are done it wanders again.
 *   creature.home and creature.lair { key, r } keep a boss in its hall.
 *   Shots of creatures only hit the local player, so friends get them with "spit" and shoot them in their own game.
 *   Each boss fights in its own way: entities/boss-moves.js. TRICKS in data/natives.js are done in tryTrick() and nativeFell().
 *   "bossbar" tells them how much health a boss has left (creature.share).
 * Exports: HELPER_STRIKE, NATIVE_SLOW, isHelper, hasTask, masterOf, tellHelpers, stepHelper, chaseAsNative, stepNatives, isSteady,
 *   nativeFell, spitAt, hoverInCave, bossOf, biteOf, biteReach, shareLeft.
 * Careful: only natural caves count: a cellar or a mine that somebody dug stays quiet. Never search a whole dimension here,
 *   and never make all the bosses at once, because there are hundreds of lairs.
 */
import { rnd, pick } from '../core/utils.js';
import { P, W, E, NET, pocketAt } from '../core/state.js';
import { NATIVES, TRICKS } from '../data/natives.js';
import { netSend, otherPlayers } from '../net/link.js';
import { assignTask } from '../commands/guardian-tasks.js';
import { receiveTreasure } from '../player/native-gear.js';
import { isSolid, voxelIndex } from '../world/voxels.js';
import { pocketLairs, pocketSurface } from '../world/pocket-land.js';
import { nearest, removeCreatures, spawnCreature } from './creatures.js';
import { stepBoss } from './boss-moves.js';
import { ENDLESS, stepGuardian, tellPlayer } from './guardians.js';
import { burst, floatWord } from './particles.js';
import { shoot } from './projectiles.js';

/** What a friendly creature does to a monster with one hit. */
export const HELPER_STRIKE = 8;
/** How fast somebody hit by Gloomroot still is. */
export const NATIVE_SLOW = 0.35;

const LOOK_EVERY = 0.5;
const MOST_FOES = 7;
const FOES_NEAR = 45;
const MOST_FRIENDS = 5;
const FRIENDS_NEAR = 60;
/** This far below the surface is deep. */
const DEEP = 6;
const FORGOTTEN = 90;
const TELL_REACH = 40;
/** "guard me" and "stay" have no end. After this many seconds they wander again. */
const LONGEST_JOB = 120;

const LAIR_NEAR = 70;
/** There is one cave in every square of this many blocks (world/pocket-land.js). */
const CAVE_APART = 160;
/** Milliseconds until a boss is back. */
const BOSS_AWAY = 600000;
const BOSS_SEES = 30;
const BOSS_LEASH = 14;
const BOSS_CALLS = 3;
/** One hostile creature out of this many drops something. */
const LUCK = 6;

// ---- who is who ----

export const isHelper = (creature) => creature.t.part === 'friend' && !creature.owner;
export const hasTask = (creature) => isHelper(creature) && !!creature.chief && !!creature.jobs?.length;
export const masterOf = (guardian) => guardian.owner || guardian.chief;

const TOO_BIG_FOR = [
  ...['freeze', 'launch', 'shove', 'shrink', 'dread', 'dance', 'spin', 'morph', 'scare', 'charm'],
  ...['fan', 'bounce', 'grow', 'tickle', 'pie', 'wrap', 'snare'],
];
/** A boss is too big for these effects. */
export const isSteady = (creature, effect) => creature.t.part === 'boss' && TOO_BIG_FOR.includes(effect);

/** What a bite of this creature does to a player, and how close it has to be. What bosses do hurts more: boss-moves.js. */
export const biteOf = ({ t: { part } }) => (part === 'friend' ? 3 : 4);
export const biteReach = ({ t: { part }, s }) => (part === 'boss' ? 2.6 : 1.25) * Math.max(1, s);

/** 0 to 1: how much health is left. The host tells friends. */
export const shareLeft = (creature) =>
  NET.client ? (creature.share ?? 1) : Math.max(0, creature.hp / creature.t.hp);

// ---- the friendly ones ----

/**
 * Host: a player tells this creature, or all friendly ones close by, what to do. who is { id, uid, p, yaw, role,
 * mayCommand, mayHere }. Only the player whose dimension it is may do that. Returns the answer.
 */
export function tellHelpers(who, creatureId, text, both) {
  const creature = E.mobs.find(({ id }) => id === creatureId);
  if (!creature || !isHelper(creature) || creature.p.distanceTo(who.p) > TELL_REACH) {
    return 'It is too far away to hear you.';
  }
  const pocket = pocketAt(creature.p);
  if (pocket && pocket.uid !== who.uid) {
    return `Only ${pocket.n || 'the player whose dimension this is'} can tell them what to do.`;
  }
  if (creature.trap || creature.gold > 0) {
    return `That ${creature.t.n} can\u2019t move now.`;
  }
  const others = E.mobs.filter(
    (other) =>
      both &&
      other !== creature &&
      isHelper(other) &&
      !other.trap &&
      !(other.gold > 0) &&
      pocketAt(other.p) === pocket &&
      other.p.distanceTo(who.p) < TELL_REACH,
  );
  const told = [creature, ...others];
  told.forEach((helper, slot) => {
    helper.chief = who.uid;
    helper.slot = slot;
    helper.jobs = [];
    // It doesn't vanish while it works.
    helper.wild = 0;
  });
  return assignTask(told, text, { ...who, mayHere: !!pocket });
}

function backToWandering(creature) {
  creature.jobs = [];
  creature.chief = 0;
  creature.tasked = false;
  creature.post = null;
  creature.progress = null;
  creature.wild = 1;
}

/** One frame of what a friendly creature was told to do. */
export function stepHelper(creature, dt, players, plan) {
  const chief = players.find(({ uid }) => uid === creature.chief);
  const [job] = creature.jobs;
  const isEndless = creature.jobs.length === 1 && ENDLESS.includes(job.do);
  job.since = (job.since || 0) + dt;
  if (!chief || pocketAt(chief.p) !== pocketAt(creature.p) || (isEndless && job.since > LONGEST_JOB)) {
    backToWandering(creature);
    return;
  }
  stepGuardian(creature, dt, players, plan);
  if (!creature.gone && !creature.jobs.length) {
    backToWandering(creature);
    floatWord(creature.p, 'done!');
  }
}

// ---- the hostile ones ----

/** Shoot what a creature throws, here and in every friend's game. */
export function spitAt(creature, directions) {
  const { native, n } = creature.t;
  const from = creature.p.clone();
  from.y += 1.4;
  for (const direction of directions) {
    shoot(from, direction, 15, {
      dmg: 3,
      col: NATIVES[native].spit,
      mob: 1,
      by: 'a ' + n,
      from: creature,
      size: 1.2,
    });
  }
}

function spit(creature, prey, count) {
  const from = creature.p.clone();
  from.y += 1.4;
  const aim = prey.p.clone();
  aim.y += 1.2;
  aim.sub(from).normalize();
  const directions = Array.from({ length: count }, (_, i) =>
    aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (count - 1) / 2) * 0.22),
  );
  spitAt(creature, directions);
  netSend({
    k: 'spit',
    i: creature.id,
    v: directions.map((direction) => direction.toArray().map((value) => +value.toFixed(2))),
  });
}

/** Half beaten, a snapping plant grows helpers out of the ground. */
function callForHelp(boss) {
  floatWord(boss.p, 'help me!');
  for (let i = 0; i < BOSS_CALLS; i++) {
    const spot = caveSpot(boss.p, 3, 9, 4) || boss.p;
    spawnCreature(pick(NATIVES[boss.t.native].foes), spot.x, spot.y, spot.z, { wild: 1 });
    burst(spot, [boss.t.c, boss.t.c2 || '#ffffff'], 16, 4);
  }
}

/** What some of them can do, see TRICKS in data/natives.js. */
function tryTrick(creature, prey, plan) {
  const trick = TRICKS[creature.k];
  const far = creature.p.distanceTo(prey.p);
  if (creature.st.rush > 0) {
    plan.speed *= 2.8;
  }
  if (creature.cd > 0 || !creature.ground) {
    return;
  }
  if (trick === 'leap' && far > 3 && far < 9) {
    creature.cd = rnd(2.4, 3.6);
    const way = prey.p.clone().sub(creature.p).setY(0).normalize();
    creature.v.copy(way.multiplyScalar(far * 1.9)).setY(7.5);
  }
  if (trick === 'charge' && far > 5 && far < 16) {
    creature.cd = rnd(4, 6);
    creature.st.rush = 1.8;
    floatWord(creature.p, '!');
  }
}

/** Where a creature that chases somebody goes, and what it throws. Biting is up to each player's own game (player/movement.js). */
export function chaseAsNative(creature, players, plan) {
  const isBoss = creature.t.part === 'boss';
  const throws = creature.t.hos === 2;
  const { home, lair } = creature;
  const reach = isBoss ? BOSS_SEES : 20;
  const prey = nearest(creature.p, players, ({ target, p }) => target && Math.abs(p.y - creature.p.y) < 12);
  const isFar = isBoss && home && lair && creature.p.distanceTo(home) > lair.r + BOSS_LEASH;
  if (isFar && !creature.jump) {
    plan.goal = home;
    return;
  }
  if (!prey || !(creature.p.distanceTo(prey.p) < reach)) {
    creature.jump = null;
    return;
  }
  const helpless = creature.st.freeze > 0 || creature.st.tickle > 0 || creature.st.dance > 0;
  if (isBoss) {
    if (!helpless) {
      stepBoss(creature, prey, players, plan, callForHelp);
    }
    return;
  }
  plan.goal = prey.p;
  plan.stop = throws ? 7 : 0.9;
  if (helpless) {
    return;
  }
  tryTrick(creature, prey, plan);
  if (throws && creature.cd <= 0 && creature.p.distanceTo(prey.p) < 14) {
    const isFan = TRICKS[creature.k] === 'fan';
    creature.cd = isFan ? 3 : 2.2;
    spit(creature, prey, isFan ? 3 : 1);
  }
}

/** How high one that flies in a cave is: a little above the ground under it. */
export function hoverInCave({ p, t }) {
  const [x, z] = [Math.floor(p.x), Math.floor(p.z)];
  let y = Math.floor(p.y);
  for (let down = 0; down < 12 && !isSolid(x, y - 1, z); down++) {
    y--;
  }
  return y + (t.hos === 2 ? 2 : 0.7);
}

// ---- where they appear ----

/** Nobody built or dug here. */
const isNatural = (x, y, z) => !W.edits.has(voxelIndex(x, y, z));

/** A place on natural ground in this column, with room to stand, from `high` down to `low`, or null. */
function floorIn(x, z, high, low) {
  for (let y = high; y >= low; y--) {
    const fits = isSolid(x, y - 1, z) && !isSolid(x, y, z) && !isSolid(x, y + 1, z);
    if (fits && isNatural(x, y - 1, z) && isNatural(x, y, z)) {
      return new THREE.Vector3(x + 0.5, y + 0.02, z + 0.5);
    }
  }
  return null;
}

const columnNear = (position, from, to) => {
  const angle = rnd(0, Math.PI * 2);
  const away = rnd(from, to);
  return [Math.floor(position.x + Math.cos(angle) * away), Math.floor(position.z + Math.sin(angle) * away)];
};

/** Somewhere in a natural cave around a place, or null when this try finds none. */
function caveSpot(position, from, to, height) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const [x, z] = columnNear(position, from, to);
    const pocket = pocketAt({ x, z });
    const surface = pocket && pocketSurface(pocket, x, z);
    if (!pocket || surface === null) {
      continue;
    }
    const y = Math.floor(position.y);
    const spot = floorIn(x, z, Math.min(y + height, surface - DEEP), y - height);
    if (spot) {
      return spot;
    }
  }
  return null;
}

const countNear = (part, position, reach) =>
  E.mobs.filter(({ t, p }) => t.part === part && p.distanceTo(position) < reach).length;

function addFoe(pocket, position) {
  if (countNear('foe', position, FOES_NEAR) >= MOST_FOES) {
    return;
  }
  const spot = caveSpot(position, 10, 26, 8);
  if (spot) {
    spawnCreature(pick(NATIVES[pocket.kind].foes), spot.x, spot.y, spot.z, { wild: 1 });
  }
}

function addFriend(pocket, position) {
  if (countNear('friend', position, FRIENDS_NEAR) >= MOST_FRIENDS) {
    return;
  }
  const [x, z] = columnNear(position, 12, 45);
  const surface = pocketAt({ x, z }) === pocket ? pocketSurface(pocket, x, z) : null;
  const spot = surface !== null && floorIn(x, z, surface + 1, surface + 1);
  if (spot && Math.abs(spot.y - position.y) < FRIENDS_NEAR) {
    spawnCreature(pick(NATIVES[pocket.kind].friends), spot.x, spot.y, spot.z, { wild: 1 });
  }
}

/** When a boss fell, by the key of its lair. Not saved: they are all back after loading. */
const fallen = new Map();

/** Which of its three bosses waits in this lair: always the same one, and a different one in the next cave. */
export function bossOf(pocket, lair) {
  const { bosses } = NATIVES[pocket.kind];
  const cave = Math.floor(lair.x / CAVE_APART) + Math.floor(lair.z / CAVE_APART);
  return bosses[((cave % bosses.length) + bosses.length) % bosses.length];
}

function addBoss(pocket, position) {
  const [lair] = pocketLairs(pocket, position.x, position.z);
  if (!lair) {
    return;
  }
  const middle = new THREE.Vector3(lair.x + 0.5, lair.y + 0.02, lair.z + 0.5);
  if (middle.distanceTo(position) > LAIR_NEAR) {
    return;
  }
  const key = [pocket.number, lair.x, lair.y, lair.z].join();
  const isThere = ({ t, p }) => t.part === 'boss' && p.distanceTo(middle) < lair.r + BOSS_LEASH * 2;
  let boss = E.mobs.find(isThere);
  if (!boss && performance.now() - (fallen.get(key) ?? -Infinity) > BOSS_AWAY) {
    boss = spawnCreature(bossOf(pocket, lair), middle.x, middle.y, middle.z, { wild: 1 });
  }
  if (boss && !boss.lair) {
    // Also after loading, which doesn't keep this.
    boss.home = middle;
    boss.lair = { key, r: lair.r };
  }
}

let untilLook = 0;
let untilShare = 0;

/** Tell friends about the health of a boss that changed. */
function sendShares() {
  for (const boss of E.mobs) {
    const share = boss.t.part === 'boss' && +shareLeft(boss).toFixed(2);
    if (
      share !== false &&
      NET.others.size &&
      (share !== boss.sent || performance.now() - boss.sentAt > 4000)
    ) {
      boss.sent = share;
      boss.sentAt = performance.now();
      netSend({ k: 'bossbar', i: boss.id, h: share });
    }
  }
}

/** Host and single player, every frame. */
export function stepNatives(dt, players) {
  untilShare -= dt;
  if (untilShare < 0) {
    untilShare = 0.4;
    sendShares();
  }
  untilLook -= dt;
  if (untilLook > 0) {
    return;
  }
  untilLook = LOOK_EVERY;
  const left = E.mobs.filter(
    ({ t, wild, p }) =>
      t.native && wild && pocketAt(p) && players.every((player) => player.p.distanceTo(p) > FORGOTTEN),
  );
  if (left.length) {
    removeCreatures(left);
  }
  for (const { p } of players) {
    const pocket = pocketAt(p);
    if (!pocket || !NATIVES[pocket.kind]) {
      continue;
    }
    const surface = pocketSurface(pocket, Math.floor(p.x), Math.floor(p.z));
    if (surface !== null && p.y < surface - DEEP) {
      addFoe(pocket, p);
      addBoss(pocket, p);
    } else {
      addFriend(pocket, p);
    }
  }
}

// ---- what they drop ----

/** Host: this creature was beaten. */
export function nativeFell(creature) {
  const { native, part } = creature.t;
  if (creature.lair) {
    fallen.set(creature.lair.key, performance.now());
  }
  if (TRICKS[creature.k] === 'split' && creature.s === 1) {
    for (const side of [-0.6, 0.6]) {
      const half = spawnCreature(creature.k, creature.p.x + side, creature.p.y + 0.3, creature.p.z, {
        wild: 1,
        s: 0.55,
        hp: 9,
      });
      half.v.set(side * 6, 6, rnd(-3, 3));
    }
  }
  if (part !== 'boss' && !(part === 'foe' && creature.s > 0.6 && Math.random() * LUCK < 1)) {
    return;
  }
  const here = [{ id: NET.me, p: P.p }, ...otherPlayers()].filter(
    ({ p }) => pocketAt(p) === pocketAt(creature.p),
  );
  const winner =
    here.find(({ id }) => id === creature.hitBy) ||
    nearest(creature.p, here, ({ p }) => p.distanceTo(creature.p) < 40);
  if (!winner) {
    return;
  }
  if (part === 'boss') {
    here
      .filter((player) => player !== winner)
      .forEach(({ id }) => tellPlayer(id, `The ${creature.t.n} is beaten!`));
  }
  if (winner.id === NET.me) {
    receiveTreasure(creature.k);
  } else {
    netSend({ k: 'treasure', to: winner.id, m: creature.k });
  }
}
