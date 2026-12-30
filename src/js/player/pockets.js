/*
 * Going through the portal in a domain, to the private dimension of its maker, and letting a friend in.
 *
 * What: whoever has the power of a domain goes through its portal to their own private dimension, and the headmaster to
 *   that of the domain's maker. Everybody else has to right-click the portal. Then its maker looks at them and presses K,
 *   which lets them in for one visit. The dimensions themselves are in world/pockets.js.
 * How: a friend's game asks the host, and the host or a single player does it at once:
 *     pocket { i realm id }   I walk into this portal, or right-click it
 *     letin { p peer id }     I let in this player, who has knocked
 *   and the host answers:
 *     pocketgo { to, n number, i realm id }   go there
 *     knock { to, p peer id }                 to the maker: this player has knocked
 *   Only one player moves, because private dimensions are on the same map. P.back remembers where they came from:
 *   { p place, realm id, freed P.freed from before, guest }. The portal at the arrival leads back, and so do the words
 *   "go home" (leavePocket).
 *   A friend's pass (pocket.guests) goes away when they have left again, see stepPasses().
 *   Whoever knocks gets KNOCK_SHELTER seconds, once in each domain, in which it does not wear them down.
 * Exports: POWER_OF, ownPocket, mayRuleHere, isLeaving, leavePocket, usePortal, isAnybodyAsking, isAsking, letInLooked, handlePocketRequest, handlePocketAnswer,
 *   stepPockets.
 * Careful: the host decides who goes in. Everybody's own game also throws them out of a dimension that they may not be in.
 */
import { MOST_POCKETS, RANK, WORLD_BOTTOM } from '../core/constants.js';
import { G, NET, P, W, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { actor, everyone, netSend, nickname, otherPlayers } from '../net/link.js';
import { tellPlayer } from '../entities/guardians.js';
import { burst } from '../entities/particles.js';
import { REALM_KINDS } from '../world/frost-realm.js';
import { pocketDoor, pocketMiddle } from '../world/pocket-land.js';
import { POCKET_NAMES, mayBeIn, mayRule, openPocket, sendPockets } from '../world/pockets.js';
import { doorAhead, doorMiddle, isInDoor } from '../world/portal-ring.js';
import { say } from '../ui/log.js';
import { hasPower } from './abilities.js';
import { ownsPower } from './claims.js';
import { isControlled } from './living-suit.js';
import { goToSpawn, unstickPlayer } from './status.js';
import { aimPlayer, raycastBlock } from './tools.js';

/** The power that opens each kind of domain. */
export const POWER_OF = { frost: 'snowcrown', garden: 'plant', gloom: 'gloomroot' };
/** From how far you can right-click a portal, or let somebody in. */
const PORTAL_REACH = 8;
const LET_IN_REACH = 16;
/** Host: friends are seen a little late, so this is more than their own game allows. */
const NEAR_PORTAL = 20;
const KNOCK_SECONDS = 90;
const KNOCK_SHELTER = 25;
/** Somebody who was let in and never arrives loses the pass. */
const ARRIVE_SECONDS = 15;
/** Whoever digs through the lowest rock is back in the middle. */
const FALLEN = WORLD_BOTTOM - 4;
const ASK_PAUSE = 1.5;
const COLORS = {
  frost: ['#ffffff', '#cfe6e0', '#9fd8e8'],
  garden: ['#cf6f93', '#e0ab35', '#6f8f4c'],
  gloom: ['#a9b53c', '#7f8f35', '#ffb84a'],
};

const isHeadmaster = () => G.role === 'headmaster';
const now = () => performance.now() / 1000;

// ---- where the local player is ----

/** The private dimension around the local player if they rule it, or null. */
export function ownPocket() {
  const pocket = pocketAt(P.p);
  return pocket && mayRule(pocket, playerId(), isHeadmaster()) ? pocket : null;
}

/** Host: may this player { id, uid, p, role } type anything here? */
export function mayRuleHere({ uid, p, role }) {
  const pocket = pocketAt(p);
  return !!pocket && mayRule(pocket, uid, role === 'headmaster');
}

const flash = (kind) => {
  burst(P.p.clone().setY(P.p.y + 1), COLORS[kind], 40, 6);
  tone(220, 0.9, 'sine', 880);
};

/** Stand somewhere, looking along [x, z]. */
function standAt(x, y, z, [lookX, lookZ]) {
  P.p.set(x, y, z);
  P.v.set(0, 0, 0);
  P.yaw = Math.atan2(lookX, lookZ);
  P.pitch = 0;
  if (G.mode !== 'spectator') {
    unstickPlayer();
  }
}

function standInMiddle(pocket) {
  const [x, y, z] = pocketMiddle(pocket);
  standAt(x + 0.5, y + 0.05, z + 0.5, [0, 1]);
}

const isTied = () => !!(P.turned || P.sunk || P.moss || P.wearer || P.gold || P.fx.freeze > 0);

/** The host says that the local player may go in. */
function goInto(number, realmId) {
  const pocket = W.pockets[number];
  if (!pocket || isTied()) {
    return;
  }
  const isMine = pocket.uid === playerId();
  const isGuest = !isMine && !isHeadmaster();
  P.back = { p: P.p.clone(), realm: realmId, freed: P.freed, isGuest };
  if (!isMine || W.realms.some(({ id, uid }) => id === realmId && uid !== playerId())) {
    // The domain that they leave this way doesn't pull them back.
    P.freed = realmId;
    P.caught = 0;
  }
  P.rot = 0;
  P.fx.knock = 0;
  standInMiddle(pocket);
  P.fx.portal = ASK_PAUSE;
  flash(pocket.kind);
  const place = POCKET_NAMES[pocket.kind];
  say(
    isMine
      ? `This is your own ${place}. Type anything, and it happens: night, a giant castle, ten cows. The portal behind you leads back.`
      : isGuest
        ? `Welcome to ${pocket.n}\u2019s ${place}. You are let in this one time. The portal behind you leads back.`
        : `This is ${pocket.n}\u2019s ${place}. The portal behind you leads back.`,
  );
}

/** Back to where the local player came in, or to the start. */
export function leavePocket() {
  const pocket = pocketAt(P.p);
  const back = P.back;
  if (!pocket || isTied()) {
    return;
  }
  const realm = back && W.realms.find(({ id, door }) => id === back.realm && door);
  if (back?.isGuest || !back) {
    // Not back into the domain that had caught them.
    goToSpawn();
  } else if (realm) {
    const { x, y, z, axis } = realm.door;
    const way = Math.sign(realm.p[axis] - (realm.door[axis] + 0.5)) || 1;
    const [dx, dz] = axis === 'x' ? [way, 0] : [0, way];
    standAt(x + 0.5 + dx * 2.5, y + 0.05, z + 0.5 + dz * 2.5, [dx, dz]);
  } else {
    const { x, y, z } = back.p;
    standAt(x, y, z, [Math.sin(P.yaw), Math.cos(P.yaw)]);
  }
  if (back && !back.isGuest) {
    P.freed = back.freed;
  }
  P.back = null;
  P.fx.portal = ASK_PAUSE;
  flash(pocket.kind);
  say(back?.isGuest ? 'You are back. To visit again, you have to be let in again.' : 'You are back.');
}

/** "go home", "leave", "exit" while in a private dimension. */
export const isLeaving = (text) =>
  !!pocketAt(P.p) &&
  /^(?:(?:please )?(?:leave|exit)(?: (?:the |my |this )?(?:private |own )?\w* ?(?:dimension|here|portal))?|(?:go|take me|bring me|get me|let me|teleport|tp)(?: me)? (?:back|home|out)(?: home| of here)?|get out(?: of here)?)$/.test(
    text,
  );

// ---- the host ----

/** Host: who knocked: their lasting id -> { realm id, until }. */
const knocks = new Map();
/** Host: passes: lasting id of the guest + number of the dimension -> { since, wasIn }. */
const passes = new Map();

const isNear = (p, door, reach) => doorMiddle(door).distanceTo(p) < reach;

const peerOf = (uid) => everyone().find((player) => player.uid === uid)?.id;

function admit(who, pocket, realm) {
  sendPockets();
  if (who.id === NET.me) {
    goInto(pocket.number, realm.id);
  } else {
    netSend({ k: 'pocketgo', to: who.id, n: pocket.number, i: realm.id });
  }
}

const FULL = 'This world has as many private dimensions as it can hold.';

/** Host: who { id, uid, p, role, name, has(power) } walks into the portal of a realm or right-clicks it. Returns a message. */
function visit(who, realmId) {
  const realm = W.realms.find(({ id }) => id === realmId);
  if (!realm?.door || !isNear(who.p, realm.door, NEAR_PORTAL)) {
    return '';
  }
  const maker = everyone().find(({ uid }) => uid === realm.uid);
  const makerName = nameOf(realm.uid);
  const isBoss = who.role === 'headmaster';
  if (isBoss || who.uid === realm.uid || (RANK[who.role] > 0 && who.has(POWER_OF[realm.kind]))) {
    const uid = isBoss ? realm.uid : who.uid;
    const pocket = openPocket(uid, realm.kind, uid === who.uid ? who.name : makerName);
    if (!pocket) {
      return FULL;
    }
    admit(who, pocket, realm);
    return '';
  }
  if (!maker) {
    return '';
  }
  const last = knocks.get(who.uid);
  knocks.set(who.uid, { realm: realm.id, until: now() + KNOCK_SECONDS });
  if (last?.realm === realm.id && last.until - KNOCK_SECONDS > now() - 3) {
    return '';
  }
  tellPlayer(
    maker.id,
    `${who.name} wants to visit your ${POCKET_NAMES[realm.kind]}. Look at them and press K.`,
  );
  if (maker.id === NET.me) {
    knocking.set(who.id, now() + KNOCK_SECONDS);
  } else {
    netSend({ k: 'knock', to: maker.id, p: who.id });
  }
  return `You asked to go in. ${makerName} has to look at you and press K.`;
}

/** Host: the maker { id, uid, p } lets in the player with this peer id. Returns a message. */
function letIn(maker, peerId) {
  const guest = everyone().find(({ id }) => id === peerId);
  const knock = guest && knocks.get(guest.uid);
  const realm = knock && knock.until > now() && W.realms.find(({ id }) => id === knock.realm);
  if (!realm || realm.uid !== maker.uid || guest.p.distanceTo(maker.p) > LET_IN_REACH + 8) {
    return 'They have to right-click the portal first.';
  }
  const pocket = openPocket(realm.uid, realm.kind, nameOf(realm.uid));
  if (!pocket) {
    return FULL;
  }
  knocks.delete(guest.uid);
  if (!pocket.guests.includes(guest.uid)) {
    pocket.guests.push(guest.uid);
  }
  passes.set(`${guest.uid}/${pocket.number}`, { since: now(), wasIn: false });
  admit(guest, pocket, realm);
  return `${nameOf(guest.uid)} may go in, this one time.`;
}

const nameOf = (uid) =>
  uid === playerId() ? nickname() : otherPlayers().find((friend) => friend.uid === uid)?.name || 'Somebody';

/** Host: a pass is for one visit. */
function stepPasses() {
  let changed = false;
  for (const pocket of W.pockets) {
    for (const uid of pocket?.guests || []) {
      const key = `${uid}/${pocket.number}`;
      const pass = passes.get(key);
      const guest = everyone().find((player) => player.uid === uid);
      const isIn = !!guest && pocketAt(guest.p) === pocket;
      if (pass && isIn) {
        pass.wasIn = true;
      } else if (!pass || !guest || pass.wasIn || now() - pass.since > ARRIVE_SECONDS) {
        pocket.guests = pocket.guests.filter((one) => one !== uid);
        passes.delete(key);
        changed = true;
      }
    }
  }
  if (changed) {
    sendPockets();
  }
}

/** Host: { k 'pocket' or 'letin' } from a friend. */
export function handlePocketRequest(from, message, role) {
  const sender = NET.others.get(from);
  if (!sender?.uid || sender.mode === 'spectator') {
    return;
  }
  const who = {
    ...{ id: from, uid: sender.uid, p: sender.p, name: sender.name, role },
    has: (key) => ownsPower(sender, key),
  };
  const answer = message.k === 'pocket' ? visit(who, message.i) : letIn(who, message.p);
  if (answer) {
    tellPlayer(from, answer);
  }
}

// ---- asking ----

/** The maker's own game: who has knocked: peer id -> until. */
const knocking = new Map();

export function handlePocketAnswer(message) {
  if (message.k === 'knock' && NET.others.has(message.p)) {
    knocking.set(message.p, now() + KNOCK_SECONDS);
  }
  if (message.k === 'pocketgo' && Number.isInteger(message.n) && message.n >= 0 && message.n < MOST_POCKETS) {
    goInto(message.n, message.i);
  }
}

function ask(realm) {
  if (P.fx.portal > 0) {
    return;
  }
  P.fx.portal = ASK_PAUSE;
  if (NET.client) {
    netSend({ k: 'pocket', i: realm.id });
    return;
  }
  const answer = visit({ ...actor(), name: nickname(), has: hasPower }, realm.id);
  if (answer) {
    say(answer);
  }
}

const mayPassAlone = (realm) =>
  isHeadmaster() || realm.uid === playerId() || (G.role !== 'visitor' && hasPower(POWER_OF[realm.kind]));

/** Is a friend waiting for the local player to let them in? */
export function isAnybodyAsking() {
  for (const [peer, until] of knocking) {
    if (until < now() || !NET.others.has(peer)) {
      knocking.delete(peer);
    }
  }
  return knocking.size > 0;
}

/** Has the friend with this peer id asked the local player to be let in? */
export const isAsking = (peerId) => isAnybodyAsking() && knocking.has(peerId);

/** K: let in the friend under the crosshair, if they have knocked. Returns true when that happened. */
export function letInLooked() {
  if (!isAnybodyAsking() || isControlled() || P.turned || G.mode === 'spectator') {
    return false;
  }
  const aimed = aimPlayer(LET_IN_REACH, 0.05);
  if (!aimed || !knocking.has(aimed.m.id)) {
    return false;
  }
  knocking.delete(aimed.m.id);
  tone(520, 0.3, 'sine', 1040);
  if (NET.client) {
    netSend({ k: 'letin', p: aimed.m.id });
  } else {
    say(letIn(actor(), aimed.m.id));
  }
  return true;
}

/** Right click on a portal: go through, or ask to be let in. Returns true when there was one under the crosshair. */
export function usePortal() {
  const pocket = pocketAt(P.p);
  if (!pocket && !W.realms.length) {
    return false;
  }
  const from = camera.getWorldPosition(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const wall = raycastBlock(PORTAL_REACH)?.t ?? Infinity;
  // The ring around the opening counts too.
  const isAimed = (door) => {
    const distance = doorAhead(door, from, direction);
    return distance < PORTAL_REACH && distance < wall + 1;
  };
  if (pocket) {
    if (!isAimed(pocketDoor(pocket))) {
      return false;
    }
    leavePocket();
    return true;
  }
  const realm = W.realms.find(({ door }) => door && isAimed(door));
  if (!realm || isTied() || G.mode === 'spectator') {
    return false;
  }
  if (!mayPassAlone(realm) && P.sheltered !== realm.id) {
    P.sheltered = realm.id;
    P.fx.knock = KNOCK_SHELTER;
  }
  ask(realm);
  return true;
}

// ---- every frame ----

/** The portal that the local player stands in, so that they have to step out before it works again. */
let standingIn = null;

/** What happens when somebody walks into a portal. */
function stepDoors(pocket) {
  const door = pocket
    ? { key: `out ${pocket.number}`, at: pocketDoor(pocket) }
    : W.realms
        .map((realm) => ({ key: `in ${realm.id}`, at: realm.door, realm }))
        .find(({ at }) => at && isInDoor(at, P.p));
  if (!door || !isInDoor(door.at, P.p)) {
    standingIn = null;
    return;
  }
  if (standingIn === door.key || P.fx.portal > 0) {
    return;
  }
  standingIn = door.key;
  if (pocket) {
    leavePocket();
  } else if (mayPassAlone(door.realm)) {
    ask(door.realm);
  } else {
    const { n } = REALM_KINDS[door.realm.kind];
    say(
      `Only somebody with the power of this ${n} can go through. Right-click the portal to ask ${nameOf(door.realm.uid)} to let you in.`,
    );
  }
}

export function stepPockets() {
  if (!NET.client && W.pockets.length) {
    stepPasses();
  }
  const pocket = pocketAt(P.p);
  if (P.turned || P.wearer) {
    return;
  }
  if (!pocket) {
    // Knocked out or teleported away.
    if (P.back) {
      P.freed = P.back.isGuest ? P.freed : P.back.freed;
      P.back = null;
    }
  } else if (!mayBeIn(pocket, playerId(), isHeadmaster())) {
    P.back = null;
    goToSpawn();
    say(`This is ${pocket.n}\u2019s own dimension. You can go in when ${pocket.n} lets you.`);
    return;
  } else if (P.p.y < FALLEN) {
    standInMiddle(pocket);
    say('You fell out of the bottom, so here you are again.');
  }
  if (G.mode !== 'spectator' && (pocket || W.realms.length) && !isTied()) {
    stepDoors(pocket);
  }
}
