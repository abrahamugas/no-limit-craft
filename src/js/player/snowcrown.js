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
 *     P.fx.breath  seconds in which a Gloom Domain doesn't drain you, after it knocked you out
 *     P.freed      the realm that knocked you out; it can't hold you a second time
 *     P.fx['rest:frost']   seconds until you can open the next Frost Realm. The kind garden has its own, and
 *                          a Gloom Domain never rests
 *   The plant power shares X and C with other looks: `ivy` is poison ivy instead of cold (P.coreIvy), and a realm
 *   of the kind "garden" is its domain, which neither slows nor drains (player/plants.js).
 *   Whoever has the power heals 1 health every two seconds, everywhere.
 *   Inside your own realm you hit twice as hard, your moves are ready twice as fast and X works twice as fast.
 * Exports: coreFrost, frostRealm, crownfall, useRealmHeart, freezeForPlayer, freezeFriend, freezeManyForPlayer,
 *   freezeMany, freezePlayer, ownRealm, beFrozen, caughtKind, stepSnowcrown, clearSnowcrown, frostSlow, realmPower, snowDamage, snowcrownLevel, CROWNFALL_LIMIT.
 * Careful: creative and spectating players lose no health. A healing tile gives back more than the freeze
 *   takes. Being knocked out frees you from both.
 */
import { E, G, P, W, NET, playerIsTarget } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { netSend, actor, nickname, otherPlayers } from '../net/link.js';
import { burst } from '../entities/particles.js';
import { CORE_SECONDS, CORE_SLOW, freezeCore } from '../entities/core-frost.js';
import { showCrownfall } from '../entities/crownfall.js';
import {
  REALM_KINDS,
  REALM_SLOW,
  realmAt,
  realmOf,
  toggleRealm,
  endRealm,
  endRealmByHeart,
} from '../world/frost-realm.js';
import { isSheltered } from '../world/private-space.js';
import { isSpared } from '../world/immunity.js';
import { say } from '../ui/log.js';
import { targets } from '../entities/creatures.js';
import { activePower, gainXp, hasWorkingPower } from './abilities.js';
import { hitFoe } from './duel.js';
import { isComing, seeComing } from './eye.js';
import { addRush, frostRush, stepRush } from './frost-rush.js';
import { heal } from './body.js';
import { drainPlayer, unstickPlayer } from './status.js';
import { aimCreature, aimPlayer, raycastBlock } from './tools.js';

const REACH = 26;
/** Seconds until the next realm of a kind can be opened. The owner wants none for the Gloom Domain. */
const REALM_REST = { frost: 60, garden: 60, gloom: 0 };
/** Health per second that a Gloom Domain gives its maker for everybody in it, and how many count. */
const GLOOM_HEAL = 0.25;
const GLOOM_MOST = 8;
/** Health per second that the cairn of a Gloom Domain gives its maker while it stands: 1 every two seconds. */
const CAIRN_HEAL = 0.5;
/** Seconds without draining after a knock-out in a domain that nobody gets out of. */
const BREATH_SECONDS = 15;
/** Health per second that Snowcrown gives its owner, everywhere: 1 every two seconds. */
const HEAL = 0.5;
/** Health a player loses per second inside somebody else's realm. */
const REALM_DRAIN = 0.5;
/** At most this many creatures are frozen by one Crownfall. */
export const CROWNFALL_LIMIT = 20;
const FLAKES = ['#ffffff', '#cfe6e0', '#e9c6cf'];
const IVY = ['#2f5a24', '#47762c', '#7a3226'];

/** The level of your active Snowcrown, 0 without it. Friends see it as the crown on your head. */
export const snowcrownLevel = () => {
  const owned = activePower();
  return owned?.key === 'snowcrown' ? owned.level : 0;
};

/** Your own realm of this kind while you stand in it, otherwise null. */
export function ownRealm(kind = 'frost') {
  const own = W.realms.length ? realmOf(playerId()) : null;
  return own?.kind === kind && own.p.distanceTo(P.p) < own.r ? own : null;
}

/** 2 inside your own Frost Realm, otherwise 1. */
export const realmPower = () => (ownRealm() ? 2 : 1);

/** What every hit of the player is multiplied by. */
export const snowDamage = () => frostRush().damage * realmPower();

/** The kind of realm that holds you. */
export const caughtKind = () => W.realms.find(({ id }) => id === P.caught)?.kind || 'frost';

/** Share of your speed that is left while frozen from inside or caught. */
export const frostSlow = () =>
  (P.fx.core > 0 ? CORE_SLOW : 1) *
  (P.caught && REALM_KINDS[caughtKind()].drains && !isSheltered(P.p) ? REALM_SLOW : 1);

// ---- X: freezing from the inside out ----

const secondsFor = (uid, position) => {
  const realm = realmOf(uid);
  return realm?.kind === 'frost' && realm.p.distanceTo(position) < realm.r ? CORE_SECONDS / 2 : CORE_SECONDS;
};

/** Host: `who` { uid, p } freezes a creature, or winds poison ivy around it. */
export const freezeForPlayer = (who, creature, ivy = false) =>
  creature.owner !== who.uid && freezeCore(creature, secondsFor(who.uid, creature.p), ivy);

/** Host: Crownfall of `who` landed on these. Returns how many were frozen. */
export const freezeManyForPlayer = (who, creatures) =>
  creatures.slice(0, CROWNFALL_LIMIT).filter((creature) => freezeForPlayer(who, creature)).length;

/** Host: freeze the player with this peer id. */
export function freezeFriend(who, peerId, name, ivy = false) {
  if (peerId === NET.me) {
    beFrozen(name, secondsFor(who.uid, P.p), ivy);
    return;
  }
  const friend = NET.others.get(peerId);
  if (friend) {
    netSend({ k: 'cored', to: peerId, n: name, s: secondsFor(who.uid, friend.p), v: ivy ? 1 : 0 });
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

/** Freeze a friend, by their entry in NET.others. Only cold gives a boost, poison ivy doesn't. */
export function freezePlayer(friend, ivy = false) {
  if (NET.client) {
    netSend({ k: 'core', p: friend.id, v: ivy ? 1 : 0 });
  } else {
    freezeFriend(actor(), friend.id, nickname(), ivy);
  }
  if (!ivy) {
    addRush();
  }
}

function freezeMe(name, seconds, ivy) {
  if (G.mode === 'spectator' || P.fx.core > 0) {
    return;
  }
  P.fx.core = seconds;
  P.coreTime = seconds;
  P.coreBy = name;
  P.coreIvy = ivy;
  P.coreRate = (P.form ? P.form.hp : P.hp) / (seconds - 0.4);
  tone(900, 0.7, 'sine', 120);
  burst(P.p, ivy ? IVY : FLAKES, 20, 2);
  const what = ivy ? 'wound poison ivy around you' : 'froze you from the inside';
  say(
    playerIsTarget()
      ? `${name} ${what}! A healing tile can save you.`
      : `${name} ${what}! You are slow for ${seconds} seconds.`,
  );
}

/** Somebody freezes you, or winds poison ivy around you. The energy eye gives you a moment to get away. */
export function beFrozen(name, seconds, ivy = false) {
  seeComing(name, () => freezeMe(name, seconds, ivy));
}

function frozenOne(owned, position, ivy) {
  gainXp(owned, 3);
  tone(1100, 0.5, 'sine', 240);
  burst(position, ivy ? IVY : FLAKES, 18, 2);
}

/** Returns a message when there was nobody to freeze. */
export function coreFrost({ owned }, ivy = false) {
  const reach = REACH + owned.level;
  const wall = raycastBlock(reach);
  const near = (aimed) => (aimed && (!wall || aimed.t < wall.t + 0.3) ? aimed : null);
  const creature = near(aimCreature(reach));
  const friend = near(aimPlayer(reach));
  if (friend && (!creature || friend.t < creature.t)) {
    if (friend.m.frost > 0) {
      return friend.m.ivy ? 'They are already poisoned.' : 'They are already frozen.';
    }
    freezePlayer(friend.m, ivy);
    frozenOne(owned, friend.m.p, ivy);
    return undefined;
  }
  if (!creature) {
    return `Look at a creature or a player to ${ivy ? 'poison' : 'freeze'} them.`;
  }
  const { m } = creature;
  const refusal = `That one can\u2019t be ${ivy ? 'poisoned' : 'frozen'} now.`;
  if (m.owner === playerId()) {
    return 'That is your own guardian.';
  }
  if (m.foe) {
    // Nobody freezes a teacher for good, but it hurts.
    hitFoe(9 * (0.6 + owned.level * 0.14), ivy ? 'spin' : 'freeze', null, true);
  } else if (NET.client) {
    if (m.flags & 256 || (m.k === 'tickler' && G.set.tickSafe)) {
      return refusal;
    }
    netSend({ k: 'core', i: m.id, v: ivy ? 1 : 0 });
  } else if (!freezeForPlayer(actor(), m, ivy)) {
    return refusal;
  }
  if (!ivy) {
    addRush();
  }
  frozenOne(owned, m.p, ivy);
  return undefined;
}

// ---- C: Frost Realm ----

/** Opens or closes your realm of this kind. The plant power uses it too (player/plants.js). */
export function frostRealm(kind = 'frost') {
  const open = realmOf(playerId());
  const rest = P.fx['rest:' + kind];
  if (!open && rest > 0) {
    return `Your next ${REALM_KINDS[kind].n} is ready in ${Math.ceil(rest)} seconds.`;
  }
  tone(open ? 500 : 110, 1.2, 'triangle', open ? 90 : 520);
  if (NET.client) {
    netSend({ k: 'realm', v: ['frost', 'garden', 'gloom'].indexOf(kind) });
  } else {
    say(toggleRealm(actor(), kind));
  }
  return undefined;
}

/** Right click on the heart of a realm: it ends for everybody. */
export function useRealmHeart() {
  const { n } = REALM_KINDS[realmAt(P.p)?.kind || 'frost'];
  say(`The heart goes out, and the ${n} with it.`);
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

function beCaught(realm, kind) {
  P.caught = realm.id;
  const steps = Math.round(realm.p.distanceTo(P.p));
  if (kind.sealed) {
    say(`You are caught in a ${kind.n}! ${kind.warning} There is no way out until its maker closes it.`);
    tone(80, 1.6, 'triangle', 240);
    return;
  }
  say(
    `You are caught in a ${kind.n}! ${kind.warning} Right-click the glowing heart in the ${kind.home} to break it. The ${kind.home} is ${steps} blocks away.`,
  );
  tone(110, 1.2, 'triangle', 520);
}

/** Somebody else's realm: you can't walk out, and it wears you down. */
function stepCaught(dt) {
  if (P.turned) {
    return;
  }
  const mine = playerId();
  const realm = W.realms.find((candidate) => {
    const held = REALM_KINDS[candidate.kind].sealed ? Infinity : candidate.r + 25;
    const limit = candidate.id === P.caught ? held : candidate.r;
    return (
      candidate.uid !== mine &&
      candidate.id !== P.freed &&
      !isSpared(candidate, mine) &&
      candidate.p.distanceTo(P.p) < limit
    );
  });
  if (!realm || G.mode === 'spectator') {
    if (P.caught) {
      const wasSpared = W.realms.some((other) => other.id === P.caught && isSpared(other, mine));
      P.caught = 0;
      if (!wasSpared) {
        say('You are out.');
      }
    }
    return;
  }
  const kind = REALM_KINDS[realm.kind];
  if (P.caught !== realm.id && kind.sealed) {
    // Nobody gets out of that one, so there is nothing to warn about either.
    beCaught(realm, kind);
  }
  if (P.caught !== realm.id) {
    // Being caught goes on until the realm ends, so the energy eye has to warn before it begins.
    const key = `realm ${realm.id}`;
    if (!isComing(key)) {
      const isHit = () =>
        W.realms.some((other) => other.id === realm.id && !isSpared(other, mine)) &&
        realm.p.distanceTo(P.p) < realm.r;
      seeComing(kind.n, () => beCaught(realm, kind), { p: realm.p, isHit, key });
    }
  }
  if (P.caught !== realm.id) {
    return;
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
    if (distance > realm.r + 25) {
      // They were teleported out, and may be back inside a hill.
      unstickPlayer();
    }
  }
  if (kind.drains && !(P.fx.breath > 0) && !(P.fx.knock > 0) && !isSheltered(P.p)) {
    drainPlayer(REALM_DRAIN * dt, `a ${kind.n}`);
  }
}

/** How many creatures and players are in your domain, and so feed you. Looked at twice a second. */
let feeding = 0;
let nextLook = 0;
function caughtBy(realm) {
  if (Math.abs(performance.now() - nextLook) > 500) {
    nextLook = performance.now();
    const inside = ({ p }) => p.distanceTo(realm.p) < realm.r;
    feeding =
      E.mobs.filter((creature) => !creature.owner && inside(creature)).length +
      otherPlayers().filter(
        (friend) => friend.mode !== 'spectator' && inside(friend) && !isSpared(realm, friend.uid),
      ).length;
  }
  return feeding;
}

/** The kind of your own realm in the last frame, or nothing. */
let hadKind;

export function stepSnowcrown(dt) {
  stepRush(dt);
  if (hasWorkingPower('snowcrown') && G.mode !== 'spectator') {
    heal(HEAL * dt);
  }
  const gloom = ownRealm('gloom');
  if (gloom) {
    heal((GLOOM_HEAL * Math.min(GLOOM_MOST, caughtBy(gloom)) + (gloom.heals ? CAIRN_HEAL : 0)) * dt);
  }
  if (P.fx.core > 0) {
    drainPlayer(P.coreRate * dt, `${P.coreBy}\u2019s ${P.coreIvy ? 'poison ivy' : 'cold'}`);
  }
  stepCaught(dt);
  const kind = realmOf(playerId())?.kind;
  if (hadKind && hadKind !== kind) {
    P.fx['rest:' + hadKind] = REALM_REST[hadKind];
  }
  hadKind = kind;
}

/**
 * After being knocked out: a realm doesn't hold you any more, and your own ends. Gloomroot's moss and domain do, and
 * its seconds go on (player/corruption.js), or its golems would save everybody by knocking them out.
 */
export function clearSnowcrown() {
  P.fx.core = 0;
  if (P.caught && REALM_KINDS[caughtKind()].sealed) {
    // There is no way out of that one, but it leaves you alone for a moment.
    P.fx.breath = BREATH_SECONDS;
  } else {
    P.freed = P.caught || P.freed;
    P.caught = 0;
  }
  const own = realmOf(playerId());
  if (own && !REALM_KINDS[own.kind].sealed) {
    if (NET.client) {
      netSend({ k: 'realm' });
    } else {
      endRealm(own);
    }
  }
}
