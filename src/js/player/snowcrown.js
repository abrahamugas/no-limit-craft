/*
 * Using the Snowcrown power.
 *
 * What: X freezes the creature or player you look at from the inside out, C opens and closes your Frost Realm,
 *   and the huge move is Crownfall. Z, building in snow, is in player/snow-building.js.
 *   Also what these do to you when somebody else uses them.
 * How: the host or single player acts at once; a friend's game asks the host with a "core" or "realm" message
 *   (net/messages.js), and the host tells a frozen player with "cored". Every player's own game takes away
 *   its own health, in stepSnowcrown().
 *     P.fx.core    seconds until the freeze from inside is over, P.coreRate the health it takes per second
 *     P.caught     id of somebody else's Frost Realm you can't leave, or 0
 *     P.freed      the realm that knocked you out; it can't hold you a second time
 *     P.fx.realmRest   seconds until you can open the next realm
 *   Whoever has the power heals 1 health every two seconds, everywhere.
 *   Inside your own realm you hit twice as hard, your moves are ready twice as fast and X works twice as fast.
 * Exports: coreFrost, frostRealm, crownfall, useRealmHeart, freezeForPlayer, freezeFriend, freezeManyForPlayer,
 *   freezeMany, freezePlayer, ownRealm, beFrozen, stepSnowcrown, clearSnowcrown, frostSlow, realmPower, snowDamage, snowcrownLevel, CROWNFALL_LIMIT.
 * Careful: creative and spectating players lose no health. A healing tile gives back more than the freeze
 *   takes. Being knocked out frees you from both.
 */
import { G, P, W, NET, playerIsTarget } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { netSend, actor, nickname } from '../net/link.js';
import { burst } from '../entities/particles.js';
import { CORE_SECONDS, CORE_SLOW, freezeCore } from '../entities/core-frost.js';
import { showCrownfall } from '../entities/crownfall.js';
import { REALM_SLOW, realmOf, toggleRealm, endRealm, endRealmByHeart } from '../world/frost-realm.js';
import { say } from '../ui/log.js';
import { targets } from '../entities/creatures.js';
import { activePower, gainXp, hasPower } from './abilities.js';
import { hitFoe } from './duel.js';
import { seeComing } from './eye.js';
import { addRush, frostRush, stepRush } from './frost-rush.js';
import { heal } from './body.js';
import { drainPlayer } from './status.js';
import { aimCreature, aimPlayer, raycastBlock } from './tools.js';

const REACH = 26;
const REALM_REST = 60;
/** Health per second that Snowcrown gives its owner, everywhere: 1 every two seconds. */
const HEAL = 0.5;
/** Health a player loses per second inside somebody else's realm. */
const REALM_DRAIN = 0.5;
/** At most this many creatures are frozen by one Crownfall. */
export const CROWNFALL_LIMIT = 20;
const FLAKES = ['#ffffff', '#cfe6e0', '#e9c6cf'];

/** The level of your active Snowcrown, 0 without it. Friends see it as the crown on your head. */
export const snowcrownLevel = () => {
  const owned = activePower();
  return owned?.key === 'snowcrown' ? owned.level : 0;
};

/** Your own Frost Realm while you stand in it, otherwise null. */
export function ownRealm() {
  const own = W.realms.length ? realmOf(playerId()) : null;
  return own && own.p.distanceTo(P.p) < own.r ? own : null;
}

/** 2 inside your own Frost Realm, otherwise 1. */
export const realmPower = () => (ownRealm() ? 2 : 1);

/** What every hit of the player is multiplied by. */
export const snowDamage = () => frostRush().damage * realmPower();

/** Share of your speed that is left while frozen from inside or caught. */
export const frostSlow = () => (P.fx.core > 0 ? CORE_SLOW : 1) * (P.caught ? REALM_SLOW : 1);

// ---- X: freezing from the inside out ----

const secondsFor = (uid, position) => {
  const realm = realmOf(uid);
  return realm && realm.p.distanceTo(position) < realm.r ? CORE_SECONDS / 2 : CORE_SECONDS;
};

/** Host: `who` { uid, p } freezes a creature. */
export const freezeForPlayer = (who, creature) =>
  creature.owner !== who.uid && freezeCore(creature, secondsFor(who.uid, creature.p));

/** Host: Crownfall of `who` landed on these. Returns how many were frozen. */
export const freezeManyForPlayer = (who, creatures) =>
  creatures.slice(0, CROWNFALL_LIMIT).filter((creature) => freezeForPlayer(who, creature)).length;

/** Host: freeze the player with this peer id. */
export function freezeFriend(who, peerId, name) {
  if (peerId === NET.me) {
    beFrozen(name, secondsFor(who.uid, P.p));
    return;
  }
  const friend = NET.others.get(peerId);
  if (friend) {
    netSend({ k: 'cored', to: peerId, n: name, s: secondsFor(who.uid, friend.p) });
  }
}

/** Freeze several creatures at once and get the boosts for them. Returns how many were frozen. */
export function freezeMany(creatures) {
  const alive = creatures.filter((creature) => !creature.gone && !creature.foe).slice(0, CROWNFALL_LIMIT);
  let frozen;
  if (NET.client) {
    const fresh = alive.filter((creature) => !(creature.flags & 256));
    frozen = fresh.length;
    if (frozen) {
      netSend({ k: 'core', l: fresh.map((creature) => creature.id) });
    }
  } else {
    frozen = freezeManyForPlayer(actor(), alive);
  }
  for (let i = 0; i < frozen; i++) {
    addRush();
  }
  return frozen;
}

/** Freeze a friend, by their entry in NET.others. */
export function freezePlayer(friend) {
  if (NET.client) {
    netSend({ k: 'core', p: friend.id });
  } else {
    freezeFriend(actor(), friend.id, nickname());
  }
  addRush();
}

function freezeMe(name, seconds) {
  if (G.mode === 'spectator' || P.fx.core > 0) {
    return;
  }
  P.fx.core = seconds;
  P.coreTime = seconds;
  P.coreBy = name;
  P.coreRate = (P.form ? P.form.hp : P.hp) / (seconds - 0.4);
  tone(900, 0.7, 'sine', 120);
  burst(P.p, FLAKES, 20, 2);
  say(
    playerIsTarget()
      ? `${name} froze you from the inside! A healing tile can save you.`
      : `${name} froze you from the inside! You are slow for ${seconds} seconds.`,
  );
}

/** Somebody freezes you. The energy eye gives you a moment to get away. */
export function beFrozen(name, seconds) {
  seeComing(name, () => freezeMe(name, seconds));
}

function frozenOne(owned, position) {
  gainXp(owned, 3);
  tone(1100, 0.5, 'sine', 240);
  burst(position, FLAKES, 18, 2);
}

/** Returns a message when there was nobody to freeze. */
export function coreFrost({ owned }) {
  const reach = REACH + owned.level;
  const wall = raycastBlock(reach);
  const near = (aimed) => (aimed && (!wall || aimed.t < wall.t + 0.3) ? aimed : null);
  const creature = near(aimCreature(reach));
  const friend = near(aimPlayer(reach));
  if (friend && (!creature || friend.t < creature.t)) {
    if (friend.m.frost > 0) {
      return 'They are already frozen.';
    }
    freezePlayer(friend.m);
    frozenOne(owned, friend.m.p);
    return undefined;
  }
  if (!creature) {
    return 'Look at a creature or a player to freeze them.';
  }
  const { m } = creature;
  if (m.owner === playerId()) {
    return 'That is your own guardian.';
  }
  if (m.foe) {
    // Nobody freezes a teacher for good, but it hurts.
    hitFoe(9 * (0.6 + owned.level * 0.14), 'freeze', null, true);
  } else if (NET.client) {
    if (m.flags & 256 || (m.k === 'tickler' && G.set.tickSafe)) {
      return 'That one can\u2019t be frozen now.';
    }
    netSend({ k: 'core', i: m.id });
  } else if (!freezeForPlayer(actor(), m)) {
    return 'That one can\u2019t be frozen now.';
  }
  addRush();
  frozenOne(owned, m.p);
  return undefined;
}

// ---- C: Frost Realm ----

export function frostRealm() {
  const open = realmOf(playerId());
  if (!open && P.fx.realmRest > 0) {
    return `Your next Frost Realm is ready in ${Math.ceil(P.fx.realmRest)} seconds.`;
  }
  tone(open ? 500 : 110, 1.2, 'triangle', open ? 90 : 520);
  if (NET.client) {
    netSend({ k: 'realm' });
  } else {
    say(toggleRealm(actor()));
  }
  return undefined;
}

/** Right click on the heart of a realm: it ends for everybody. */
export function useRealmHeart() {
  say('The heart goes out, and the Frost Realm with it.');
  if (NET.client) {
    netSend({ k: 'heart' });
  } else {
    endRealmByHeart(P.p);
  }
}

// ---- the huge move: Crownfall ----

export function crownfall({ owned, flat, reach, hit }) {
  const target = raycastBlock(60);
  const p = target
    ? new THREE.Vector3(target.x + 0.5, target.y + 1, target.z + 0.5)
    : P.p.clone().addScaledVector(flat, 14);
  showCrownfall(p, reach, () => {
    const near = targets()
      .filter((creature) => creature.owner !== playerId() && creature.p.distanceTo(p) < reach)
      .sort((a, b) => a.p.distanceTo(p) - b.p.distanceTo(p));
    hit(near, { from: p });
    freezeMany(near);
  });
  netSend({ k: 'crownfall', p: p.toArray().map((value) => +value.toFixed(1)), s: +reach.toFixed(1) });
}

// ---- every frame ----

/** Somebody else's realm: you can't walk out, and it wears you down. */
function stepCaught(dt) {
  const mine = playerId();
  const realm = W.realms.find((candidate) => {
    const limit = candidate.id === P.caught ? candidate.r + 25 : candidate.r;
    return candidate.uid !== mine && candidate.id !== P.freed && candidate.p.distanceTo(P.p) < limit;
  });
  if (!realm || G.mode === 'spectator') {
    if (P.caught) {
      P.caught = 0;
      say('You are out of the Frost Realm.');
    }
    return;
  }
  if (P.caught !== realm.id) {
    P.caught = realm.id;
    const steps = Math.round(realm.p.distanceTo(P.p));
    say(
      `You are caught in a Frost Realm! Right-click the glowing heart in the ice castle to break it. The castle is ${steps} blocks away.`,
    );
    tone(110, 1.2, 'triangle', 520);
  }
  const away = P.p.clone().sub(realm.p);
  const distance = away.length();
  if (distance > realm.r - 0.6) {
    away.normalize();
    P.p.addScaledVector(away, realm.r - 0.6 - distance);
    const outward = P.v.dot(away);
    if (outward > 0) {
      P.v.addScaledVector(away, -outward);
    }
  }
  drainPlayer(REALM_DRAIN * dt, 'a Frost Realm');
}

let hadRealm = false;

export function stepSnowcrown(dt) {
  stepRush(dt);
  if (hasPower('snowcrown') && G.mode !== 'spectator') {
    heal(HEAL * dt);
  }
  if (P.fx.core > 0) {
    drainPlayer(P.coreRate * dt, `${P.coreBy}\u2019s cold`);
  }
  stepCaught(dt);
  const hasRealm = !!realmOf(playerId());
  if (hadRealm && !hasRealm) {
    P.fx.realmRest = REALM_REST;
  }
  hadRealm = hasRealm;
}

/** After being knocked out, or in another world: nothing holds you any more, and your own realm ends. */
export function clearSnowcrown() {
  P.fx.core = 0;
  P.freed = P.caught || P.freed;
  P.caught = 0;
  const own = realmOf(playerId());
  if (own) {
    if (NET.client) {
      netSend({ k: 'realm' });
    } else {
      endRealm(own);
    }
  }
}
