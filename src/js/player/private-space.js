/*
 * Choosing and ruling your private space, and staying out of somebody else's.
 *
 * What: inside your own domain you choose a size, look where you want it and punch. Then you say who may come in.
 *   The rules of the space itself are in world/private-space.js, the box is ui/space-box.js, and the typed words are in
 *   commands/space-orders.js.
 * How: askSpace() carries a request out at once for the host or a single player, and sends a friend's as
 *   { k: 'space', a action, ... } (net/snow-messages.js). spaceForPlayer() does it on the host:
 *     make { p, r }   open the space here, or move it. Whoever was let in still may come in
 *     let { w, v }    w is a peer id, 'all' (every player here now), 'own' (golems and servants) or 'wild'; v 1 or 0
 *     end             take it away
 *   It goes away with its domain.
 * Exports: SPACE_ACTIONS, myDomain, askSpace, spaceForPlayer, startPlacing, stopPlacing, waitingSpace, placeSpace, putSpaceHere,
 *   stepPrivateSpace, spaceText.
 * Careful: the heart of a domain is the way out for everybody else, so a space can't cover it.
 */
import { G, NET, P, W } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { actor, netSend, nickname, otherPlayers } from '../net/link.js';
import { tellPlayer } from '../entities/guardians.js';
import { burst } from '../entities/particles.js';
import { REALM_KINDS, realmOf, sendRealms } from '../world/frost-realm.js';
import { middleOf } from '../world/voxels.js';
import { LET_OWN, LET_WILD, SPACE_SIZES, leaveSpace, mayEnter, spaceAt } from '../world/private-space.js';
import { say } from '../ui/log.js';
import { buttonsDown, keysDown } from './input.js';
import { unstickPlayer } from './status.js';
import { raycastBlock } from './tools.js';

export const SPACE_ACTIONS = ['make', 'let', 'end'];
const SPARKS = ['#ffe9b0', '#ffc861', '#ffffff'];
/** How far away you can put it. */
const AIM = 90;
/** Blocks between the space and the edge of the domain, or its heart. */
const EDGE_ROOM = 4;
const HEART_ROOM = 2;

/** Your own domain of any kind while you are in it, or null. */
export function myDomain() {
  const own = W.realms.length ? realmOf(playerId()) : null;
  return own && own.p.distanceTo(P.p) < own.r ? own : null;
}

const nameOf = (uid) =>
  uid === playerId() ? nickname() : otherPlayers().find((friend) => friend.uid === uid)?.name || 'Somebody';

// ---- the host ----

function make(realm, spot, r) {
  const { n } = REALM_KINDS[realm.kind];
  const size = SPACE_SIZES.find((one) => one.r === r);
  if (!size || !Array.isArray(spot) || spot.length !== 3 || !spot.every(Number.isFinite)) {
    return '';
  }
  const p = new THREE.Vector3(...spot);
  if (p.distanceTo(realm.p) + r > realm.r - EDGE_ROOM) {
    return `A private space has to be inside your ${n}. Go further in, or choose a smaller one.`;
  }
  if (realm.heart >= 0 && middleOf(realm.heart).distanceTo(p) < r + HEART_ROOM) {
    return 'That is too close to the glowing heart, which is the way out for the others. Go further away from it, or choose a smaller one.';
  }
  const old = realm.space;
  realm.space = { p, r, ok: old?.ok || [], lets: old?.lets || 0 };
  return old
    ? 'Your private space is here now.'
    : 'This is your private space. Nothing gets in except you. Press O to let somebody in.';
}

function letIn(realm, who, what, allow) {
  const { space } = realm;
  const bit = { own: LET_OWN, wild: LET_WILD }[what];
  const verb = allow ? 'may come into your private space' : 'have to stay out of your private space';
  if (bit) {
    space.lets = allow ? space.lets | bit : space.lets & ~bit;
    return `${bit === LET_OWN ? 'Your golems and servants' : 'Wild creatures'} ${verb}.`;
  }
  const players = [
    { id: NET.me, uid: playerId(), name: nickname() },
    ...otherPlayers().map(({ id, uid, name }) => ({ id, uid, name })),
  ].filter(({ id, uid }) => uid && uid !== realm.uid && (what === 'all' || id === what));
  if (!players.length) {
    return 'There is no other player to let in.';
  }
  for (const { id, uid } of players) {
    const had = space.ok.includes(uid);
    space.ok = space.ok.filter((one) => one !== uid);
    if (allow) {
      space.ok.push(uid);
    }
    if (had !== allow) {
      const owner = nameOf(who.uid);
      tellPlayer(
        id,
        allow
          ? `${owner} lets you into their private space.`
          : `You may not go into ${owner}\u2019s private space any more.`,
      );
    }
  }
  if (what === 'all') {
    return allow ? 'Every player here may come in.' : 'No other player may come in.';
  }
  return `${players[0].name} ${allow ? 'may come into' : 'has to stay out of'} your private space.`;
}

/** Host: `who` { uid } asks for something about the space in their own domain. Returns the message to show them. */
export function spaceForPlayer(who, { a, p, r, w, v }) {
  const realm = realmOf(who.uid);
  if (!realm) {
    return 'You need an open domain of your own for that.';
  }
  let answer;
  if (a === 'make') {
    answer = make(realm, p, r);
  } else if (!realm.space) {
    return 'You have no private space yet. Press O to make one.';
  } else if (a === 'let') {
    answer = letIn(realm, who, w, !!v);
  } else {
    realm.space = null;
    answer = 'Your private space is gone.';
  }
  sendRealms();
  return answer;
}

// ---- its maker ----

/** request: { a, ... }, see the top. */
export function askSpace(request) {
  if (NET.client) {
    netSend({ k: 'space', ...request });
    return;
  }
  const answer = spaceForPlayer(actor(), request);
  if (answer) {
    say(answer);
  }
}

/** The radius of the space that waits for a punch, or 0. */
let placing = 0;

export function startPlacing(r) {
  placing = r;
  say('Look where you want your private space, then punch to put it there.');
}

export const stopPlacing = () => {
  placing = 0;
};

function aimedSpot() {
  const target = raycastBlock(AIM);
  return target
    ? new THREE.Vector3(target.x + target.n[0] + 0.5, target.y + target.n[1], target.z + target.n[2] + 0.5)
    : P.p.clone();
}

/** What to draw while it waits: { p, r, fits }, or null. */
export function waitingSpace() {
  if (!placing) {
    return null;
  }
  const realm = G.on && !P.turned && G.mode !== 'spectator' ? myDomain() : null;
  if (!realm) {
    placing = 0;
    return null;
  }
  const p = aimedSpot();
  return { p, r: placing, fits: p.distanceTo(realm.p) + placing <= realm.r - EDGE_ROOM };
}

/** A punch or a right click. Returns true when a space was waiting, so that nothing else happens. */
export function placeSpace() {
  const waiting = waitingSpace();
  if (!waiting) {
    return false;
  }
  // Holding the button must not go on to break something.
  delete buttonsDown[0];
  delete buttonsDown[2];
  delete keysDown.KeyQ;
  putSpace(waiting.p, waiting.r);
  return true;
}

function putSpace(p, r) {
  placing = 0;
  tone(330, 0.6, 'triangle', 880);
  burst(p, SPARKS, 30, 5);
  askSpace({ a: 'make', p: p.toArray().map((value) => +value.toFixed(1)), r });
}

/** Around where you stand, without aiming. */
export const putSpaceHere = (r) => putSpace(P.p.clone(), r);

/** A line for the power panel, or an empty text. */
export function spaceText() {
  const space = myDomain()?.space;
  if (!space) {
    return '';
  }
  const others = [
    ...space.ok.map(nameOf),
    space.lets & LET_OWN ? 'your golems' : '',
    space.lets & LET_WILD ? 'creatures' : '',
  ].filter(Boolean);
  return `Private space: ${others.length ? 'you, ' + others.join(', ') : 'only you'}`;
}

// ---- everybody else ----

/** Every frame: the local player can't go into somebody else's private space. */
export function stepPrivateSpace() {
  const realm = W.realms.length && spaceAt(P.p);
  if (!realm || mayEnter(realm, playerId()) || G.mode === 'spectator' || P.turned || P.moss || P.wearer) {
    return;
  }
  if (leaveSpace(realm.space, P) > 1) {
    unstickPlayer();
  }
  if (!(P.fx.spaceNote > 0)) {
    P.fx.spaceNote = 5;
    const name = nameOf(realm.uid);
    say(`This is ${name}\u2019s private space. You can go in when ${name} lets you.`);
    tone(200, 0.2, 'triangle', 140);
  }
}
