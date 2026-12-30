/*
 * Using the Gloomroot power.
 *
 * What: C held down grows moss on whatever you look at and traps any creature or player in sight, X raises two more guardians, Z is Bloomburst.
 *   X held down for two seconds makes all of them burst (golem-burst.js).
 *   H opens the Gloom Domain. Also breaking your own moss, "clear my moss", and telling a guardian what to do.
 * How: stepGloomroot() runs every frame and, while C is held, looks along the crosshair a few times a
 *   second. A creature in the way is trapped (entities/moss-trap.js); anything else is covered
 *   (world/moss.js). A friend in the way is trapped too, and whoever stays trapped turns into a servant
 *   (entities/servants.js). The host or single player does it at once; a friend's game asks the host with a
 *   message. The functions with a `who` do the work for any player and are also called by
 *   net/messages.js: who is { id peer, uid, p, yaw, role, mayCommand }.
 * Exports: stepGloomroot, burstText, bloomburst, gloomDomain, raise, breakOwnMoss, mayBreakGloomroot, refuseGloomroot,
 *   clearOwnMoss, sendTask, isClearMoss, wantsToLetGo,
 *   taskForAll, namedTask, golemOrder, LETS_GO, giveGolemOrder, growForPlayer, raiseForPlayer, orderForPlayer, taskForPlayer, localWho.
 * Careful: only a headmaster can have this power or give it (player/abilities.js). The host checks a
 *   friend's right to it in net/messages.js. Adventure mode allows no building, so no moss either.
 */
import { clamp } from '../core/utils.js';
import { E, G, P, S, W, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { BLOCKS } from '../data/blocks.js';
import { xpForNextLevel } from '../data/powers.js';
import { netSend, everyone, actor } from '../net/link.js';
import { canBuild, canUseCommands } from '../ranks.js';
import { voxelIndex, isSolid, getBlock } from '../world/voxels.js';
import { MAX_MOSS, growPatch, breakMoss, clearMoss } from '../world/moss.js';
import { hitCreature, targets } from '../entities/creatures.js';
import { trapCreature } from '../entities/moss-trap.js';
import { isServant, letGo, snarePlayer } from '../entities/servants.js';
import {
  raiseGuardians,
  raiseGiant,
  callGuardians,
  dismissGuardians,
  guardiansOf,
  tellPlayer,
} from '../entities/guardians.js';
import { wantsSparkstone, wantsSparkTool } from '../world/sparkstone.js';
import { setMossGolems } from '../entities/moss-golems.js';
import { showBloom, BLOOM_HALF_ANGLE } from '../entities/bloom.js';
import { burst } from '../entities/particles.js';
import { realmOf } from '../world/frost-realm.js';
import { orderPlaceOf } from '../world/order-place.js';
import { assignTask } from '../commands/guardian-tasks.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { activePower, gainXp, hasWorkingPower } from './abilities.js';
import { hitFoe, noteUse } from './duel.js';
import { frostRealm } from './snowcrown.js';
import { BURST_HOLD, burstForPlayer, golemBurstText, stepGolemBurst } from './golem-burst.js';
import { friendsNear, smite } from './smite.js';
import { keysDown, isTyping } from './input.js';
import { TUNNEL_RADIUS, nextToTunnel } from './domain-powers.js';
import { raycastBlock, aimCreature, aimPlayer } from './tools.js';

const REACH = 48;
/** Traps reach as far as anybody can see. The fog hides everything beyond. */
export const TRAP_REACH = 128;
/** See aimCreature(). Somebody who flies far away is tiny and never keeps still. */
const LOOSE = 0.015;
/** See aimPlayer(). Somebody who runs is drawn a little behind where they are, and you look a little behind that. */
const LEAD = 1.5;
/** What you can see through: glass, but not ice or clouds. */
const CLEAR_ALPHA = 0.7;
const GROW_EVERY = 0.12;
const MOSS_COLORS = ['#a9b53c', '#7f8f35', '#ffb84a'];

let growTimer = 0;
let xpTimer = 0;
/** How long X has been down. The burst happens once; then the key has to be let go first. */
let held = 0;

export const localWho = () => ({ ...actor(), mayCommand: canUseCommands() });

// ---- C: moss ----

/** Do it for any player. target is { creature }, { player peer id } or { index, deep for a tunnel }. */
export function growForPlayer(who, target, radius) {
  const players = everyone();
  if (target.creature) {
    return trapCreature(target.creature, who.uid, players);
  }
  if (target.player) {
    return snarePlayer(who, target.player);
  }
  if (W.moss.size >= MAX_MOSS) {
    tellPlayer(who.id, 'This world can\u2019t hold more moss. Say: clear my moss');
    return false;
  }
  return growPatch(who.uid, target.index, radius, players, target.deep) > 0;
}

/** Made of Gloomroot and inside of it: what comes next turns into moss as well, also where nobody can see it. */
function growTunnel() {
  const next = nextToTunnel();
  if (!next) {
    return false;
  }
  const index = voxelIndex(...next);
  if (NET.client) {
    netSend({ k: 'grow', i: index, r: TUNNEL_RADIUS, d: 1 });
  } else {
    growForPlayer(localWho(), { index, deep: true }, TUNNEL_RADIUS);
  }
  burst(new THREE.Vector3(...next).addScalar(0.5), MOSS_COLORS, 3, 2);
  tone(110 + Math.random() * 40, 0.12, 'sine', 70);
  return true;
}

function isSeeThrough(cell) {
  const { alpha = 1, box, door, cut } = BLOCKS[getBlock(...cell)] || {};
  return !isSolid(...cell) || alpha <= CLEAR_ALPHA || !!cut || (!!box && !door);
}

/** Can you see the feet, the middle or the head of this friend? Plants, water and glass hide nobody. */
function canSee(friend) {
  const eye = camera.getWorldPosition(new THREE.Vector3());
  return [0.3, 0.9, 1.6].some((height) =>
    clearPath(eye, friend.p.clone().setY(friend.p.y + height), isSeeThrough),
  );
}

function growWhereLooking(owned) {
  if (growTunnel()) {
    return;
  }
  // Water is no cover: whoever is in it can be seen. But moss grows on top of it.
  const wall = raycastBlock(TRAP_REACH);
  const sight = wall ? wall.t + 0.3 : TRAP_REACH;
  const aimed = aimCreature(sight, LOOSE);
  const creature = aimed?.m;
  const mine = creature?.owner === playerId();
  // A player comes before any creature, or one in between that is trapped already would keep them safe.
  const friend = aimPlayer(TRAP_REACH, LOOSE, LEAD, (one, distance) => distance <= sight || canSee(one));
  if (friend) {
    if (NET.client) {
      netSend({ k: 'grow', p: friend.m.id });
    } else if (growForPlayer(localWho(), { player: friend.m.id })) {
      gainXp(owned, 3);
    }
    return;
  }
  if (creature?.foe) {
    // Moss doesn't stay on a teacher; it scratches and slows them down.
    if (!(P.fx.mossBite > 0)) {
      P.fx.mossBite = 0.6;
      hitCreature(creature, 2 * (0.6 + owned.level * 0.14), 'freeze', new THREE.Vector3(), true);
      noteUse(owned);
    }
    burst(creature.p, MOSS_COLORS, 3, 2);
    return;
  }
  if (creature && !mine) {
    // On a friend's screen a trapped creature is only known by the moss around it; the host ignores repeats.
    if (NET.client) {
      netSend({ k: 'grow', c: creature.id });
    } else if (growForPlayer(localWho(), { creature })) {
      gainXp(owned, 3);
    }
    return;
  }
  const block = raycastBlock(REACH, true);
  if (!block) {
    return;
  }
  const index = voxelIndex(block.x, block.y, block.z);
  const radius = 1.2 + owned.level * 0.15;
  if (NET.client) {
    netSend({ k: 'grow', i: index, r: +radius.toFixed(2) });
  } else if (!growForPlayer(localWho(), { index }, radius)) {
    return;
  }
  burst(new THREE.Vector3(block.x + 0.5, block.y + 0.6, block.z + 0.5), MOSS_COLORS, 3, 2);
  tone(190 + Math.random() * 60, 0.09, 'sine', 120);
}

/** The line about X for the power panel. */
export const burstText = () => golemBurstText(held);

function stepBurstKey(dt, owned) {
  const mayHold =
    keysDown.KeyX &&
    owned?.key === 'gloomroot' &&
    !isTyping() &&
    G.mode !== 'spectator' &&
    G.role !== 'visitor' &&
    !isCanceled() &&
    !(P.fx.freeze > 0);
  if (!mayHold) {
    held = keysDown.KeyX ? Infinity : 0;
    return;
  }
  const before = held;
  held += dt;
  if (before < BURST_HOLD && held >= BURST_HOLD) {
    giveGolemOrder('burst');
  } else if (held < BURST_HOLD && Math.floor(held * 4) > Math.floor(before * 4)) {
    tone(90 + held * 70, 0.12, 'triangle', 80 + held * 70);
  }
}

export function stepGloomroot(dt) {
  growTimer -= dt;
  stepGolemBurst(dt);
  const owned = activePower();
  stepBurstKey(dt, owned);
  if (!keysDown.KeyC || owned?.key !== 'gloomroot' || isTyping()) {
    return;
  }
  if (G.mode === 'spectator' || G.role === 'visitor' || P.fx.freeze > 0) {
    return;
  }
  if (isCanceled()) {
    if (!(P.fx.mossNote > 0)) {
      P.fx.mossNote = 3;
      say(CANCELED);
    }
    return;
  }
  if (!canBuild()) {
    if (!(P.fx.mossNote > 0)) {
      P.fx.mossNote = 3;
      say('Moss can\u2019t grow in adventure mode.');
    }
    return;
  }
  S.swing = Math.max(S.swing, 0.4);
  if (growTimer > 0) {
    return;
  }
  growTimer = GROW_EVERY;
  growWhereLooking(owned);
  xpTimer += GROW_EVERY;
  if (xpTimer > 1) {
    xpTimer = 0;
    gainXp(owned, 1);
  }
}

/**
 * Can the local player break Gloomroot that isn't their own? Not while they are caught in a trap, because nobody gets
 * out, and not in somebody else's domain, where powers don't work.
 */
export const mayBreakGloomroot = () => hasWorkingPower('gloomroot') && !P.moss;

export function refuseGloomroot() {
  if (!(P.fx.mossNote > 0)) {
    P.fx.mossNote = 2;
    say(
      P.moss
        ? 'You can\u2019t break Gloomroot while you are trapped.'
        : 'Only a player with the Gloomroot power can break this.',
    );
  }
}

/** The player tries to break moss at `target`. Returns true when it came off (or was asked for). */
export function breakOwnMoss(target) {
  const index = voxelIndex(target.x, target.y, target.z);
  if (W.moss.get(index).o !== playerId() && !mayBreakGloomroot()) {
    refuseGloomroot();
    return false;
  }
  if (NET.client) {
    netSend({ k: 'unmoss', i: index });
  } else {
    breakMoss(index, playerId(), mayBreakGloomroot());
  }
  return true;
}

export const isClearMoss = (text) =>
  /^(clear|remove|delete|undo|erase|take away|get rid of|clean)\b.*\b(moss|skulk|sculk|gloom ?root)$/.test(
    text,
  );

/** "clear my moss". Returns the message to show, or an empty text when the host will answer. */
export function clearOwnMoss(uid = playerId()) {
  if (NET.client) {
    netSend({ k: 'unmoss', all: 1 });
    return '';
  }
  const count = clearMoss(uid);
  return count ? `Your moss is gone. ${count} blocks are back as they were.` : 'You have no moss here.';
}

// ---- X: guardians ----

export function raiseForPlayer(who) {
  tellPlayer(who.id, raiseGuardians(who.uid, who.p, who.yaw));
}

const GOLEMS = '(?:all )?(?:of )?(?:my |the |these |those )?(?:golems?|guardians?|cairn ?roots?)';
const GROW = '(?:growing|making|spawning|raising|adding|grow|make|spawn|raise|coming|come)';
/** Orders for all of your guardians at once, in the words people use for them. */
const ORDERS = {
  call: [
    `(?:call|bring|get|gather) (?:back )?${GOLEMS}(?: back| here| to me)?`,
    `(?:come|get) (?:back|here|to me),? ${GOLEMS}`,
    `${GOLEMS},? (?:please )?(?:come|return|get back|get over)(?: back| here| to me| over here)*`,
  ],
  still: [
    `(?:stop|pause|don't|do not) ${GROW} (?:any )?(?:more |new )*${GOLEMS}`,
    `(?:stop|don't let|do not let) ${GOLEMS} (?:from )?${GROW}(?: out.*)?`,
    `no (?:more|new) ${GOLEMS}`,
    `${GOLEMS} stop ${GROW}(?: out.*)?`,
  ],
  grow: [
    `(?:start|keep|continue) ${GROW} (?:more |new )*${GOLEMS}(?: again)?`,
    `(?:let|make|start) ${GOLEMS} ${GROW}(?: again| out.*)*`,
    `grow (?:more |new )*${GOLEMS}(?: again)?`,
    `${GOLEMS} start ${GROW}(?: again| out.*)*`,
  ],
  leave: [
    `(?:send|make|tell) ${GOLEMS} (?:away|leave|go away|go|disappear|to leave|to go away)`,
    `(?:clear|remove|delete|dismiss|get rid of|despawn|kill|destroy) ${GOLEMS}`,
    `${GOLEMS},? (?:please )?(?:go away|leave|disappear|go)`,
    `go away,? ${GOLEMS}`,
  ],
};
ORDERS.burst = [
  `(?:burst|explode|blow up|pop|detonate) ${GOLEMS}`,
  `(?:make|let|have|tell) ${GOLEMS} (?:to )?(?:burst|explode|blow up|pop)`,
  `${GOLEMS},? (?:please )?(?:burst|explode|blow up|pop)`,
];
const ORDER_NAMES = Object.keys(ORDERS);
const ORDER_PATTERNS = ORDER_NAMES.map((name) => new RegExp(`^(?:${ORDERS[name].join('|')})$`));

/** "golems come back", "stop growing golems", "send my golems away": call, still, grow, leave, burst, or undefined. */
export function golemOrder(text) {
  const plain = text.replace(/[!.?]+$/, '');
  return ORDER_NAMES[ORDER_PATTERNS.findIndex((pattern) => pattern.test(plain))];
}

const LET_GO =
  /^(?:please )?(?:(?:let|set) (.+?) (?:go|free|loose)|(?:free|release|let go(?: of)?) (.+?))(?: now| again| please)*$/;

/** "let sam go", "free my servants": who, in words, or null. Only with servants of your own. */
export function wantsToLetGo(text) {
  const match = text.replace(/[!.?]+$/, '').match(LET_GO);
  const own = match && E.mobs.some((creature) => creature.owner === playerId() && isServant(creature));
  return own ? match[1] || match[2] : null;
}

const TO_ALL =
  /^\s*(?:please\s+)?(?:(?:tell|make|have|let|ask|order|get|i want|i need)\s+)?(?:all\s+)?(?:of\s+)?(?:(?:my|the|these|those)\s+)?(?:golems|guardians|cairn ?roots)\b\s*[,:]?\s*(?:(?:to|should|must|will|please|now|all|go and)\s+)*(\S.*)$/i;
const FETCH_OR_STOP =
  /\b(get|getting|bring|bringing|fetch|give|find|finding|dig|digging|mine|collect|gather|keep|need|want|more|stop)\b/;
/** Changing how they look is an ordinary command. */
const ABOUT_LOOKS = /^(?:big|small|tiny|giant|huge|fast|slow|normal|little)/i;

/** A task that names golems. Changing how they look is an ordinary command. */
export function namedTask(raw) {
  const task = raw.match(TO_ALL)?.[1];
  return task && !ABOUT_LOOKS.test(task) ? task : null;
}

/** "golems, get me 100 gold", "tell all my golems to dance", "get me spark stone": the task in it, or null. */
export function taskForAll(raw) {
  if (TO_ALL.test(raw)) {
    return namedTask(raw);
  }
  // Only golems can get Sparkstone, so there is no need to name them.
  const text = raw.toLowerCase();
  const fetches = wantsSparkstone(text) && !wantsSparkTool(text) && FETCH_OR_STOP.test(text);
  return fetches && guardiansOf(playerId()).length ? raw : null;
}

/** Do it for any player. */
export function orderForPlayer(who, order, words = '') {
  if (order === 'call') {
    tellPlayer(who.id, callGuardians(who.uid, who.p));
  } else if (order === 'still' || order === 'grow') {
    tellPlayer(who.id, setMossGolems(who.uid, order === 'grow'));
  } else if (order === 'burst') {
    burstForPlayer(who);
  } else if (order === 'giant') {
    if (orderPlaceOf(who.uid, who.p)?.kind === 'gloom') {
      tellPlayer(who.id, raiseGiant(who.uid, who.p, who.yaw));
    }
  } else if (order === 'free') {
    tellPlayer(who.id, letGo(who.uid, words));
  } else if (order === 'leave') {
    // Otherwise the moss would go on making new ones right away.
    setMossGolems(who.uid, false);
    const count = dismissGuardians(who.uid);
    tellPlayer(
      who.id,
      `${count ? `${count} Cairnroots left` : 'You have no Cairnroots'}, and no more climb out of your moss. To let them again, say: start growing golems`,
    );
  }
}

/** Orders that only let go of something work in every domain. */
export const LETS_GO = ['free', 'leave'];

export function giveGolemOrder(order, words = '') {
  if (isCanceled() && !LETS_GO.includes(order)) {
    say(CANCELED);
    return;
  }
  if (NET.client) {
    netSend({ k: 'raise', c: order, t: words });
  } else {
    orderForPlayer(localWho(), order, words);
  }
}

export function raise() {
  if (NET.client) {
    netSend({ k: 'raise' });
  } else {
    raiseForPlayer(localWho());
  }
}

export function taskForPlayer(who, creatureId, text, both) {
  const own = guardiansOf(who.uid);
  const told = both ? own : own.filter((guardian) => guardian.id === creatureId);
  const answer = assignTask(told, text, who, both);
  if (answer) {
    tellPlayer(who.id, answer);
  }
}

/** What the task box sends. */
export function sendTask(creatureId, text, both) {
  if (isCanceled()) {
    say(CANCELED);
    return;
  }
  if (NET.client) {
    netSend({ k: 'task', i: creatureId, t: text.slice(0, 200), b: both ? 1 : 0 });
  } else {
    taskForPlayer(localWho(), creatureId, text, both);
  }
}

// ---- H: the Gloom Domain ----

/** Opens it, or closes it: a realm of the kind "gloom", see world/frost-realm.js and entities/gloom-golems.js. */
export function gloomDomain({ owned }) {
  const closing = !!realmOf(playerId());
  const problem = frostRealm('gloom');
  if (!closing && problem === undefined) {
    gainXp(owned, 5);
    if (E.duel) {
      // A teacher is not held by it, so the roots hit them once as it opens.
      hitFoe(26, 'freeze', null, true);
    }
  }
  // An empty answer: nothing more to say, and no waiting after closing it.
  return problem ?? (closing ? '' : undefined);
}

// ---- Z: Bloomburst ----

/** A blast goes through moss and around small things. */
const letsBlastThrough = (cell) =>
  !isSolid(...cell) || W.moss.has(voxelIndex(...cell)) || !!BLOCKS[getBlock(...cell)]?.box;

/** Nothing in the way between the two points. */
function clearPath(from, to, isOpen = letsBlastThrough) {
  const direction = to.clone().sub(from);
  const steps = Math.ceil(direction.length() / 0.3);
  direction.divideScalar(steps || 1);
  const point = from.clone();
  for (let i = 0; i < steps; i++) {
    const cell = point.toArray().map(Math.floor);
    if (!isOpen(cell)) {
      return false;
    }
    point.add(direction);
  }
  return true;
}

export function bloomburst({ move, power, owned, direction }) {
  const reach = move.reach + owned.level * 0.4;
  const eye = P.p.clone();
  eye.y += 1.4;
  for (const creature of [...targets()]) {
    const size = creature.t.s * creature.s;
    const middle = creature.p.clone();
    middle.y += 0.75 * size;
    const towards = middle.clone().sub(eye);
    const distance = towards.length();
    const inFan = towards.normalize().dot(direction) > Math.cos(BLOOM_HALF_ANGLE);
    const mine = creature.owner === playerId();
    if (mine || !inFan || distance > reach + size * 0.5 || !clearPath(eye, middle)) {
      continue;
    }
    const push = towards.setY(0).lengthSq() ? towards.normalize() : direction.clone().setY(0).normalize();
    hitCreature(creature, clamp(move.dmg * power, 1, 25), 'shove', push, true);
  }
  const caught = friendsNear(eye, reach).filter(({ p }) => {
    const middle = p.clone().setY(p.y + 0.9);
    const inFan = middle.clone().sub(eye).normalize().dot(direction) > Math.cos(BLOOM_HALF_ANGLE);
    return (inFan || middle.distanceTo(eye) < 1) && clearPath(eye, middle);
  });
  smite('gloomroot', caught, clamp(move.dmg * power, 1, 25));
  // Every blast fills half of the level bar, also when it hits nothing.
  gainXp(owned, Math.ceil(xpForNextLevel(owned.level) / 2));
  const mouth = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, S.third ? 4.6 : 0.8);
  showBloom(mouth, direction, reach);
  netSend({
    k: 'bloom',
    p: mouth.toArray().map((value) => +value.toFixed(1)),
    v: direction.toArray().map((value) => +value.toFixed(2)),
    s: +reach.toFixed(1),
  });
}
