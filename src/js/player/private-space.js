/*
 * Choosing and ruling your private space, and staying out of somebody else's.
 *
 * What: inside your own domain you press O at one corner, go to the opposite one and press O again. Everything between
 *   them is your private space. Then you say who may come in.
 *   The rules of the space itself are in world/private-space.js, the box is ui/space-box.js, and the typed words are in
 *   commands/space-orders.js.
 * How: askSpace() carries a request out at once for the host or a single player, and sends a friend's as
 *   { k: 'space', a action, ... } (net/snow-messages.js). spaceForPlayer() does it on the host:
 *     make { f, t }   open the space between these two cells, or move it. Whoever was let in still may come in
 *     let { w, v }    w is a peer id, 'all' (every player here now), 'own' (golems and servants) or 'wild'; v 1 or 0
 *     end             take it away
 *   It goes away with its domain.
 * Exports: SPACE_ACTIONS, myDomain, askSpace, spaceForPlayer, markCorner, chooseCorners, isChoosing, stopChoosing, drawCorners,
 *   stepPrivateSpace, spaceText.
 * Careful: the heart of a domain is the way out for everybody else, so a space can't cover it.
 */
import { G, NET, P, W } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { actor, netSend, nickname, otherPlayers } from '../net/link.js';
import { tellPlayer } from '../entities/guardians.js';
import { burst } from '../entities/particles.js';
import { REALM_KINDS, clearBlocksIn, realmOf, sendRealms } from '../world/frost-realm.js';
import { middleOf } from '../world/voxels.js';
import { LET_OWN, LET_WILD, leaveSpace, mayEnter, spaceAt, spaceBox } from '../world/private-space.js';
import { say } from '../ui/log.js';
import { drawBox } from './selecting.js';
import { unstickPlayer } from './status.js';

export const SPACE_ACTIONS = ['make', 'let', 'end'];
const SPARKS = ['#ffe9b0', '#ffc861', '#ffffff'];
const FRAME = { fits: '#ffcf70', wrong: '#ff5a4a' };
/** Fewest blocks from one side to the other. */
const LEAST_WIDTH = 2;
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

const isCell = (cell) => Array.isArray(cell) && cell.length === 3 && cell.every(Number.isInteger);

/** What is wrong with a space there, or an empty text. Only the host knows where the heart is. */
function problemWith(realm, { from, to }) {
  const { n } = REALM_KINDS[realm.kind];
  if (to[0] - from[0] + 1 < LEAST_WIDTH || to[2] - from[2] + 1 < LEAST_WIDTH) {
    return 'That is too narrow. Go to the opposite corner, not straight ahead.';
  }
  const middle = realm.p.toArray();
  const furthest = Math.hypot(
    ...middle.map((m, i) => Math.max(Math.abs(from[i] - m), Math.abs(to[i] + 1 - m))),
  );
  if (furthest > realm.r - EDGE_ROOM) {
    return `That is too close to the edge of your ${n}. Go further in.`;
  }
  const heart = realm.heart >= 0 && middleOf(realm.heart).toArray();
  if (heart && heart.every((h, i) => h > from[i] - HEART_ROOM && h < to[i] + 1 + HEART_ROOM)) {
    return 'The glowing heart can\u2019t be in it, because that is the way out for the others. Choose a corner further away from it.';
  }
  return '';
}

function make(realm, first, second) {
  if (!isCell(first) || !isCell(second)) {
    return '';
  }
  const box = spaceBox(first, second);
  const problem = problemWith(realm, box);
  if (problem) {
    return problem;
  }
  clearBlocksIn(realm, box);
  const old = realm.space;
  realm.space = { ...box, ok: old?.ok || [], lets: old?.lets || 0 };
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
export function spaceForPlayer(who, { a, f, t, w, v }) {
  const realm = realmOf(who.uid);
  if (!realm) {
    return 'You need an open domain of your own for that.';
  }
  let answer;
  if (a === 'make') {
    answer = make(realm, f, t);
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

/** While you choose: { first: the cell of the first corner, or null }. */
let choosing = null;

export const isChoosing = () => !!choosing;

export function stopChoosing() {
  choosing = null;
  drawBox('space', null);
}

/** Choose both corners again. */
export function chooseCorners() {
  choosing = { first: null };
  say(
    'Go to one corner of your private space and press O. Then go to the opposite corner and press O again.',
  );
}

const cellHere = () => [Math.floor(P.p.x), Math.floor(P.p.y + 0.1), Math.floor(P.p.z)];

/** O: a corner is where you stand. */
export function markCorner() {
  const realm = myDomain();
  if (!realm) {
    return;
  }
  const here = cellHere();
  const first = choosing?.first;
  if (!first) {
    choosing = { first: here };
    tone(520, 0.1, 'sine', 700);
    say(
      'That is one corner. Now go to the opposite corner and press O again. To stop, press O without going anywhere.',
    );
    return;
  }
  if (first.join() === here.join()) {
    stopChoosing();
    say('Stopped. No corner is chosen.');
    return;
  }
  const problem = problemWith(realm, spaceBox(first, here));
  if (problem) {
    // The first corner stays, so that you can look for a better second one.
    say(problem);
    return;
  }
  stopChoosing();
  tone(330, 0.6, 'triangle', 880);
  burst(P.p, SPARKS, 30, 5);
  askSpace({ a: 'make', f: first, t: here });
}

/** Every frame: the frame from the first corner to where you are. */
export function drawCorners() {
  if (!choosing) {
    return;
  }
  const realm = G.on && !P.turned && G.mode !== 'spectator' ? myDomain() : null;
  if (!realm) {
    stopChoosing();
    return;
  }
  const { first } = choosing;
  const box = first && spaceBox(first, cellHere());
  drawBox('space', box, box && problemWith(realm, box) ? FRAME.wrong : FRAME.fits);
}

/** A line for the power panel, or an empty text. */
export function spaceText() {
  const space = myDomain()?.space;
  if (choosing) {
    return choosing.first
      ? 'Private space: go to the opposite corner, O again'
      : 'Private space: O at one corner';
  }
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
