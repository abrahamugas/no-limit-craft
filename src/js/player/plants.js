/*
 * Using the plant power.
 *
 * What: Z winds poison ivy around the creature or player you look at, C winds medicinal herbs around your
 *   friends and heals them, and the huge move opens the plant domain. X, building out of plants, is in
 *   player/snow-building.js. Also what these do to you when somebody else uses them.
 * How: the poison works like Snowcrown's freeze from inside and shares its code (player/snowcrown.js,
 *   entities/core-frost.js), with `ivy` set: ten seconds of losing health, until you are knocked out. The domain is
 *   a realm of the kind "garden" (world/frost-realm.js), and its fighting plants are in entities/garden-plants.js.
 *     P.fx.herbs   seconds the medicine still works, P.herbRate the health it gives per second
 *   A friend's game asks the host with "core", "realm" and "herbs" messages (net/snow-messages.js and
 *   net/plant-messages.js).
 * Exports: plantLevel, poisonIvy, medicine, healForPlayer, beHealed, beBitten, growForGarden, askSnaplings, plantDomain, stepPlants, clearPlants.
 * Careful: the medicine ends poison and cold at once. Whoever was healed counts as an ally, so the plants of
 *   the domain leave them alone for two minutes.
 */
import { clamp } from '../core/utils.js';
import { E, G, P, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { netSend, actor, nickname } from '../net/link.js';
import { markAlly } from '../entities/garden-plants.js';
import { burst } from '../entities/particles.js';
import { MOST_SNAPLINGS, growSnaplings } from '../entities/snaplings.js';
import { tellPlayer } from '../entities/guardians.js';
import { realmOf } from '../world/frost-realm.js';
import { orderPlaceOf } from '../world/order-place.js';
import { say } from '../ui/log.js';
import { activePower, gainXp } from './abilities.js';
import { heal } from './body.js';
import { hitFoe } from './duel.js';
import { seeComing } from './eye.js';
import { coreFrost, frostRealm } from './snowcrown.js';
import { hurtPlayer } from './status.js';
import { aimPlayer, raycastBlock } from './tools.js';

const AIM_REACH = 26;
/** Without looking at anybody, every friend this near is healed. */
const AROUND = 14;
const HERB_SECONDS = 5;
const BITE = 4;
const HOLD_SECONDS = 1.5;
const HERBS = ['#9cc47c', '#f3efff', '#a78bd0'];

/** The level of your active plant power, 0 without it. */
export const plantLevel = () => {
  const owned = activePower();
  return owned?.key === 'plant' ? owned.level : 0;
};

export const poisonIvy = (cast) => coreFrost(cast, true);

// ---- C: medicine ----

/** Host: `who` { uid, name } heals the players with these peer ids. */
export function healForPlayer(who, peerIds, amount) {
  for (const id of peerIds) {
    if (id === NET.me) {
      markAlly(who.uid, playerId());
      beHealed(who.name, amount);
    } else if (NET.others.has(id)) {
      markAlly(who.uid, NET.others.get(id).uid);
      netSend({ k: 'herbed', to: id, n: who.name, h: amount });
    }
  }
}

/** Somebody's herbs, or your own, are around you. */
export function beHealed(name, amount) {
  P.fx.core = 0;
  P.fx.herbs = HERB_SECONDS;
  P.herbRate = amount / HERB_SECONDS;
  tone(520, 0.6, 'sine', 880);
  burst(P.p, HERBS, 20, 2);
  if (name) {
    say(`${name} wrapped you in healing herbs.`);
  }
}

export function medicine({ owned }) {
  const reach = AIM_REACH + owned.level;
  const wall = raycastBlock(reach);
  const aimed = aimPlayer(reach);
  const seen = aimed && (!wall || aimed.t < wall.t + 0.3) ? aimed.m : null;
  const friends = seen
    ? [seen]
    : [...NET.others.values()].filter(
        (friend) => friend.mode !== 'spectator' && friend.p.distanceTo(P.p) < AROUND,
      );
  const amount = 8 + owned.level;
  if (friends.length) {
    const ids = friends.map((friend) => friend.id);
    if (NET.client) {
      netSend({ k: 'herbs', l: ids });
    } else {
      healForPlayer({ uid: actor().uid, name: nickname() }, ids, amount);
    }
    friends.forEach((friend) => burst(friend.p, HERBS, 20, 2));
    gainXp(owned, 3 * Math.min(5, friends.length));
  }
  beHealed('', amount);
  const names = friends.map((friend) => friend.name).join(', ');
  say(names ? `Healing herbs for you and ${names}.` : 'No friend is near, so the herbs heal you.');
  return undefined;
}

// ---- H: the plant domain ----

export function plantDomain() {
  const closing = !!realmOf(playerId());
  const problem = frostRealm('garden');
  if (!closing && problem === undefined && E.duel) {
    // A teacher is no creature that the plants can find, so the garden hits them once as it opens.
    hitFoe(24, 'spin', null, true);
  }
  // An empty answer: nothing more to say, and no waiting after closing it.
  return problem ?? (closing ? '' : undefined);
}

/** A giant plant of somebody's domain bites. The energy eye gives you a moment to get away. */
export function beBitten(name) {
  seeComing(name, () => biteMe(name));
}

function biteMe(name) {
  if (G.mode === 'spectator') {
    return;
  }
  P.fx.freeze = Math.max(P.fx.freeze || 0, HOLD_SECONDS);
  P.v.set(0, 0, 0);
  burst(P.p, ['#47762c', '#7fae3c', '#d985a8'], 16, 3);
  hurtPlayer(BITE, `${name}\u2019s giant plants`, 'player');
}

// ---- by order in the domain or the Plant Dimension ----

/** Host: `who` { id, uid, p, yaw } told their garden to grow fighters. */
export function growForGarden(who, wanted) {
  if (orderPlaceOf(who.uid, who.p)?.kind === 'garden') {
    const count = clamp(Math.round(+wanted) || 1, 1, MOST_SNAPLINGS);
    tellPlayer(who.id, growSnaplings(who.uid, who.p, who.yaw, count));
  }
}

export function askSnaplings(wanted) {
  if (NET.client) {
    netSend({ k: 'snapling', n: wanted });
  } else {
    growForGarden(actor(), wanted);
  }
}

export function stepPlants(dt) {
  if (P.fx.herbs > 0) {
    heal(P.herbRate * dt);
  }
}

export function clearPlants() {
  P.fx.herbs = 0;
}
