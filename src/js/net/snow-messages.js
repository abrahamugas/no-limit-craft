/*
 * The messages of the Snowcrown power.
 *
 * What: what a friend's game may ask the host for, and what the host answers.
 * How: from a client to the host:
 *     core { i creature id } or { p peer id } or { l creature ids }   freeze from the inside out
 *     realm {}                            open or close my Frost Realm
 *     heart {}                            I used the heart of the realm I am in
 *     ice { a action, l creature ids, p peer ids }   the ice of my realm, the moss of my Gloom Domain or my garden does this, also in my own dimension (player/ice-actions.js)
 *     space { a action, ... }             my private space in my own domain (player/private-space.js)
 *     steal { p peer id, t what }         the ice steals from this player (net/steal-messages.js)
 *     chill { i creature id } or { p peer id }   this one hit me while I am made of ice (player/domain-powers.js)
 *   from the host:
 *     chilled { to, n name }              the player you hit is made of ice, so you freeze for a second
 *     cored { to, n name, s seconds }     somebody froze you
 *     iced { to, n name, a action, p, m 1 for moss, 2 for a garden }   the ice, moss or garden of somebody's realm did something to you
 *     realms { r rows, b spaces, c, s doors, i immune }   the open realms, the private spaces, living cairns and portals in them, and who is immune, see world/frost-realm.js
 *   core, realm and cored with `v: 1` are poison ivy and the domain of the plant power (player/plants.js).
 *   from anyone: crownfall { p, s reach }, only the look of it.
 * Exports: SNOW_REQUESTS, mayOrderIn, handleSnowRequest, handleSnowAnswer, showFriendsCrownfall.
 * Careful: a request only counts from somebody whose active power is Snowcrown, or the plant power for `v: 1` (seen in their presence), when
 *   nobody else in the world has claimed it (player/claims.js), who is not spectating, near enough, and not faster than the power allows. messages.js has already checked that
 *   the sender is at least a member, and that answers come from the host.
 */
import { clamp } from '../core/utils.js';
import { E, NET, G } from '../core/state.js';
import { MAX_LEVEL } from '../data/powers.js';
import { showCrownfall } from '../entities/crownfall.js';
import { CORE_SECONDS } from '../entities/core-frost.js';
import { applyRealmRows, endRealmByHeart, realmAt, realmOf, toggleRealm } from '../world/frost-realm.js';
import { beFrozen, freezeForPlayer, freezeFriend, freezeManyForPlayer } from '../player/snowcrown.js';
import { beChilled, chillForPlayer, isIceOf } from '../player/domain-powers.js';
import { ICE_ACTIONS, KIND_CODES, beIced, iceActs } from '../player/ice-actions.js';
import { SPACE_ACTIONS, spaceForPlayer } from '../player/private-space.js';
import { holderFor, ownsPower, powerNames } from '../player/claims.js';
import { orderPlaceOf } from '../world/order-place.js';
import { netSend } from './link.js';
import { startSteal } from './steal-messages.js';

export const SNOW_REQUESTS = ['core', 'realm', 'heart', 'ice', 'steal', 'space', 'chill'];
const FAR = 75;
/** Shortest time between two requests of one friend, in milliseconds. */
const PAUSE = {
  core: 1000,
  many: 20000,
  realm: 1500,
  gloom: 100,
  ice: 700,
  steal: 700,
  space: 100,
  chill: 300,
};

const isNumberList = (value) => Array.isArray(value) && value.every(Number.isFinite);

/** Remembered on the friend's entry, so that it goes when they leave. */
function tooSoon(sender, what) {
  const now = performance.now();
  sender.asked = sender.asked || {};
  if (now - (sender.asked[what] ?? -1e9) < PAUSE[what]) {
    return true;
  }
  sender.asked[what] = now;
  return false;
}

const creaturesOf = (ids) => {
  const wanted = new Set(isNumberList(ids) ? ids.slice(0, 40) : []);
  return E.mobs.filter((creature) => wanted.has(creature.id));
};

const mayUseMoss = (sender) =>
  (G.world.gloom || []).includes(sender.uid) &&
  sender.mode !== 'spectator' &&
  !holderFor(sender.uid, powerNames({ key: 'gloomroot' }));

/** The box opens whichever of your powers is active, so this asks who has the power. */
const mayOrder = {
  frost: (sender) => ownsPower(sender, 'snowcrown'),
  garden: (sender) => ownsPower(sender, 'plant'),
  gloom: mayUseMoss,
};

/** May this friend tell a place of this kind what to do? */
export const mayOrderIn = (kind, sender) => mayOrder[kind](sender);

/** Their surroundings do something or steal. */
function handleRealmOrder(from, sender, who, message) {
  // Without a place nothing below does anything, but a thief is told why.
  const kind = orderPlaceOf(who.uid, who.p)?.kind || 'frost';
  if (sender.mode === 'spectator' || !mayOrder[kind](sender)) {
    return;
  }
  if (message.k === 'ice' && ICE_ACTIONS.includes(message.a) && !tooSoon(sender, 'ice')) {
    const peers = Array.isArray(message.p) ? message.p.slice(0, 20).filter((id) => id !== from) : [];
    iceActs(who, sender.name, message.a, creaturesOf(message.l), peers);
  }
  if (
    message.k === 'steal' &&
    kind !== 'garden' &&
    typeof message.t === 'string' &&
    !tooSoon(sender, 'steal')
  ) {
    const problem = startSteal(who, sender.name, message.p, message.t.slice(0, 60));
    if (problem) {
      netSend({ k: 'tell', to: from, t: problem });
    }
  }
}

export function handleSnowRequest(from, message) {
  const sender = NET.others.get(from);
  if (!sender?.uid) {
    return;
  }
  // Anybody who is caught may use the heart.
  if (message.k === 'heart') {
    const realm = realmAt(sender.p);
    if (realm) {
      endRealmByHeart(sender.p);
    }
    return;
  }
  if (message.k === 'chill') {
    if (isIceOf(sender) && sender.mode !== 'spectator' && !tooSoon(sender, 'chill')) {
      const near = ({ p }) => p.distanceTo(sender.p) < FAR;
      const [creature] = creaturesOf([message.i]).filter(near);
      chillForPlayer({ id: from, uid: sender.uid }, sender.name, creature, message.p);
    }
    return;
  }
  // Whoever has a domain rules the private space in it, whichever power is active now.
  if (message.k === 'space') {
    // Letting several players in goes as fast as somebody can tap, and none of it may get lost.
    if (SPACE_ACTIONS.includes(message.a) && (message.a === 'let' || !tooSoon(sender, 'space'))) {
      const answer = spaceForPlayer({ uid: sender.uid }, message);
      if (answer) {
        netSend({ k: 'tell', to: from, t: answer });
      }
    }
    return;
  }
  // `v` 1 asks for the plant power's version of the freeze or the realm, and 2 for Gloomroot's domain.
  const plants = message.v === 1;
  const gloom = message.k === 'realm' && message.v === 2;
  const mayUse =
    (plants ? sender.plants : sender.crown) > 0 &&
    sender.mode !== 'spectator' &&
    !holderFor(sender.uid, powerNames({ key: plants ? 'plant' : 'snowcrown' }));
  const who = { id: from, uid: sender.uid, p: sender.p.clone(), yaw: sender.yaw };
  const tell = (text) => netSend({ k: 'tell', to: from, t: text });
  if (gloom) {
    const mayOpen = mayUseMoss(sender);
    if (realmOf(who.uid) || (mayOpen && !tooSoon(sender, 'gloom'))) {
      tell(toggleRealm(who, 'gloom'));
    }
    return;
  }
  if (message.k === 'realm') {
    // Closing always works, also after changing to another power or being knocked out.
    const mayOpen = mayUse && (!plants || sender.plants >= MAX_LEVEL);
    if (realmOf(who.uid) || (mayOpen && !tooSoon(sender, 'realm'))) {
      tell(toggleRealm(who, plants ? 'garden' : 'frost'));
    }
    return;
  }
  if (message.k === 'ice' || message.k === 'steal') {
    handleRealmOrder(from, sender, who, message);
    return;
  }
  if (!mayUse) {
    return;
  }
  const near = (thing) => thing.p.distanceTo(who.p) < FAR;
  if (message.k === 'core' && message.l && !plants) {
    if (!tooSoon(sender, 'many')) {
      freezeManyForPlayer(who, creaturesOf(message.l).filter(near));
    }
  } else if (message.k === 'core' && !tooSoon(sender, 'core')) {
    const [creature] = creaturesOf([message.i]);
    if (creature && near(creature)) {
      freezeForPlayer(who, creature, plants);
    } else if (message.p === NET.me || (NET.others.has(message.p) && message.p !== from)) {
      freezeFriend(who, message.p, sender.name, plants);
    }
  }
}

export function handleSnowAnswer(message) {
  if (message.k === 'realms') {
    applyRealmRows(message.r, message.b, message.c, message.s, message.i);
  }
  if (message.to !== NET.me) {
    return;
  }
  const name = String(message.n || 'Somebody').slice(0, 16);
  if (message.k === 'cored' && Number.isFinite(message.s)) {
    beFrozen(name, clamp(message.s, 1, CORE_SECONDS), !!message.v);
  }
  if (message.k === 'chilled') {
    beChilled(name);
  }
  if (message.k === 'iced' && ICE_ACTIONS.includes(message.a)) {
    const spot = isNumberList(message.p) && message.p.length === 3 ? new THREE.Vector3(...message.p) : null;
    beIced(name, message.a, spot, KIND_CODES[message.m] || 'frost');
  }
}

export function showFriendsCrownfall({ p, s }) {
  if (isNumberList(p) && p.length === 3 && Number.isFinite(s)) {
    showCrownfall(new THREE.Vector3(...p), clamp(s, 2, 14));
  }
}
