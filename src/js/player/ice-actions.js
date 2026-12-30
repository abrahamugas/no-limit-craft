/*
 * What the ice of a Frost Realm, the moss of a Gloom Domain or the garden of a plant domain does to those who are caught in it.
 *
 * What: Snowcrown's owner can type orders inside their own realm. This is the part of an order that happens
 *   to creatures and players: grab, crush, throw, bring, push, free, dance, spin, shrink, grow and fight.
 * How: askIce() is called in the owner's game. The host or single player acts at once through iceActs();
 *   a friend's game sends an "ice" message (net/snow-messages.js). A player who is hit gets an "iced" message
 *   and their own game does it to them, in beIced().
 *   Freezing somebody by order is the same as X, see freezeMany() in player/snowcrown.js.
 *   The moss of a Gloom Domain takes the same orders and a few more (MOSS_ONLY). A garden only holds and lets go
 *   (GARDEN_ACTIONS). These two never touch a headmaster in creative mode.
 *   All of it works in the owner's own private dimension too (world/order-place.js).
 *   What is said comes from WORDS, by the kind of realm.
 * Exports: ICE_ACTIONS, MOSS_ONLY, GARDEN_ACTIONS, KIND_CODES, matterOf, askIce, iceActs, beIced.
 * Careful: iceActs() is the check: it only reaches what stands inside the realm of `who`, never their own
 *   guardians, and at most MOST at once.
 */
import { G, P, NET, playerIsTarget } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { netSend, actor, nickname } from '../net/link.js';
import { applyEffect, hurtCreature } from '../entities/creatures.js';
import { burst } from '../entities/particles.js';
import { raiseBlocks } from '../world/temp-blocks.js';
import { orderPlaceOf } from '../world/order-place.js';
import { onLand, topY } from '../world/voxels.js';
import { ROT_SECONDS, corruptCreature } from '../entities/servants.js';
import { isSafeHeadmaster } from '../ranks.js';
import { say } from '../ui/log.js';
import { seeComing } from './eye.js';
import { hurtPlayer } from './status.js';

const MOST = 30;
const HOLD_SECONDS = 8;
const CRUSH_CREATURE = 14;
const CRUSH_PLAYER = 4;
/** Moss is ten times as hard on players as on creatures (player/smite.js). Ice is not. */
const MOSS_CRUSH = CRUSH_CREATURE * 10;
const DRAIN_SHARE = 0.4;
/** Only moss drains: ten times the share of a player's full health. */
const DRAIN_PLAYER = 20 * DRAIN_SHARE * 10;
/** How far from the middle of the domain somebody comes out after being swallowed. */
const SPIT_NEAR = 40;
const SPIT_FAR = 150;

/** By the kind of realm: what does it, the blocks that grab, and the specks that fly around. */
const MATTERS = {
  frost: { word: 'ice', claws: 'ice', flakes: ['#ffffff', '#cfe6e0', '#a9cfc9'] },
  gloom: { word: 'moss', claws: 'moss', flakes: ['#7f8f35', '#a9b53c', '#ffb84a'] },
  garden: { word: 'garden', claws: 'vines', flakes: ['#47762c', '#7fae3c', '#d985a8'] },
};
/** How a message to a friend names the kind (net/snow-messages.js). */
export const KIND_CODES = ['frost', 'gloom', 'garden'];
export const matterOf = (kind) => MATTERS[kind] || MATTERS.frost;

/** Somewhere else in the realm, on the ground, far from its middle and from where they were. */
function elsewhere(realm, from) {
  let spot = from.clone();
  for (let attempt = 0; attempt < 12; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const away = SPIT_NEAR + Math.random() * (Math.min(SPIT_FAR, realm.r - 10) - SPIT_NEAR);
    const [x, z] = onLand(realm.p.x + Math.sin(angle) * away, realm.p.z + Math.cos(angle) * away, 3);
    const y = topY(x, z);
    if (y > 0) {
      const found = new THREE.Vector3(x, y + 1.05, z);
      if (
        realm.has(found) &&
        found.distanceTo(realm.p) < realm.r - 2 &&
        Math.hypot(x - from.x, z - from.z) > spot.distanceTo(from)
      ) {
        spot = found;
      }
    }
  }
  return spot;
}

/** What each action does to a creature. `who` is the owner of the realm. */
const TO_CREATURE = {
  grab(creature, who, turn, realm) {
    creature.st.freeze = HOLD_SECONDS;
    const { x, y, z } = creature.p;
    // Four claws of ice around it; they melt when the grip ends.
    const claws = [-1, 1].flatMap((dx) =>
      [-1, 1].flatMap((dz) => [0, 1].map((dy) => [x + dx, y + dy + 0.1, z + dz])),
    );
    raiseBlocks(claws, matterOf(realm.kind).claws, HOLD_SECONDS);
  },
  crush: (creature) => hurtCreature(creature, CRUSH_CREATURE, null, new THREE.Vector3(), 1),
  throw: (creature) => applyEffect(creature, 'launch'),
  push(creature, who) {
    applyEffect(creature, 'shove', creature.p.clone().sub(who.p).setY(0).normalize());
  },
  bring(creature, who, turn) {
    creature.p.copy(besides(who, turn));
    creature.v.set(0, 0, 0);
  },
  free(creature) {
    creature.st.freeze = 0;
    creature.st.core = 0;
    creature.order = null;
  },
  dance(creature) {
    creature.order = { do: 'dance', left: 20 };
  },
  spin: (creature) => applyEffect(creature, 'spin'),
  shrink: (creature) => applyEffect(creature, 'shrink'),
  grow: (creature) => applyEffect(creature, 'grow'),
  fight(creature) {
    creature.order = { do: 'fight', kind: null, left: 20 };
  },
  corrupt: (creature, who) => corruptCreature(creature, who.uid),
  drain(creature) {
    hurtCreature(creature, creature.t.hp * DRAIN_SHARE, null, null, 1);
  },
  swallow(creature, who, turn, realm) {
    creature.p.copy(elsewhere(realm, creature.p));
    creature.v.set(0, 0, 0);
    creature.gp = null;
    creature.st.rise = 0.8;
  },
};

export const ICE_ACTIONS = Object.keys(TO_CREATURE);
/** Only the moss can do these. */
export const MOSS_ONLY = ['corrupt', 'drain', 'swallow'];
/** All that a garden does to somebody. */
export const GARDEN_ACTIONS = ['grab', 'free'];

function obeys(place, action) {
  if (place.kind === 'garden') {
    return GARDEN_ACTIONS.includes(action);
  }
  return place.kind === 'gloom' || !MOSS_ONLY.includes(action);
}

/** A place in front of the realm's owner, a little to the side for every next one. */
function besides(who, turn) {
  const angle = who.yaw + (((turn + 1) >> 1) * (turn % 2 ? 1 : -1)) / 2.5;
  return new THREE.Vector3(who.p.x + Math.sin(angle) * 3.5, who.p.y + 0.6, who.p.z + Math.cos(angle) * 3.5);
}

/** Host: `who` { id, uid, p, yaw } gave this order. Returns how many it reached. */
export function iceActs(who, name, action, creatures, peers) {
  const realm = orderPlaceOf(who.uid, who.p);
  if (!realm || !obeys(realm, action)) {
    return 0;
  }
  const code = KIND_CODES.indexOf(realm.kind);
  const inside = (thing) => realm.has(thing.p);
  // Only a Gloom Domain turns players, so in a private dimension nothing would come of it.
  const isInVain = action === 'corrupt' && realm.isPocket;
  let count = 0;
  for (const creature of creatures) {
    const untouchable = creature.owner === who.uid || (creature.k === 'tickler' && G.set.tickSafe);
    if (count < MOST && !creature.gone && !untouchable && inside(creature)) {
      burst(creature.p, matterOf(realm.kind).flakes, 10, 2);
      if (TO_CREATURE[action](creature, who, count, realm) !== false) {
        count++;
      }
    }
  }
  for (const id of isInVain ? [] : peers) {
    const friend = id === NET.me ? { p: P.p, uid: playerId() } : NET.others.get(id);
    if (
      !friend ||
      id === who.id ||
      !inside(friend) ||
      realm.spares(friend.uid) ||
      (code && isSafeHeadmaster(id))
    ) {
      continue;
    }
    let spot = action === 'bring' ? besides(who, count) : who.p;
    if (action === 'swallow') {
      spot = elsewhere(realm, friend.p);
    }
    if (id === NET.me) {
      beIced(name, action, spot, realm.kind);
    } else {
      netSend({
        k: 'iced',
        to: id,
        n: name,
        a: action,
        ...(code ? { m: code } : {}),
        p: spot.toArray().map((value) => +value.toFixed(1)),
      });
    }
    count++;
  }
  if (count) {
    tone(140, 0.5, 'triangle', 620);
  }
  return count;
}

/** The local player gives the order to creatures and friends (entries of NET.others). */
export function askIce(action, creatures, friends) {
  const peers = friends.map((friend) => friend.id);
  if (!NET.client) {
    return iceActs(actor(), nickname(), action, creatures, peers);
  }
  netSend({ k: 'ice', a: action, l: creatures.slice(0, MOST).map((creature) => creature.id), p: peers });
  tone(140, 0.5, 'triangle', 620);
  return Math.min(MOST, creatures.length) + peers.length;
}

function iceMe(name, action, spot, kind) {
  if (G.mode === 'spectator') {
    return;
  }
  const away = spot ? P.p.clone().sub(spot).setY(0) : new THREE.Vector3();
  if (away.lengthSq() > 0) {
    away.normalize();
  }
  const lines = {
    grab: 'grabbed you',
    crush: 'hit you',
    throw: 'threw you',
    push: 'pushed you',
    bring: 'pulled you over',
    free: 'let you go',
    corrupt: 'is taking you over',
    drain: 'drained you',
    swallow: 'swallowed you and spat you out',
  };
  const { word, flakes } = matterOf(kind);
  if (action === 'drain' && !playerIsTarget()) {
    return;
  }
  if (action === 'grab') {
    P.fx.freeze = HOLD_SECONDS / 2;
  } else if (action === 'crush') {
    if (playerIsTarget()) {
      hurtPlayer(kind === 'gloom' ? MOSS_CRUSH : CRUSH_PLAYER, `${name}\u2019s ${word}`, 'player');
    }
  } else if (action === 'drain') {
    hurtPlayer(DRAIN_PLAYER, `${name}\u2019s ${word}`, 'player');
  } else if (action === 'corrupt') {
    // The rest is the same as after ten seconds in the moss, see player/corruption.js.
    P.rot = ROT_SECONDS;
  } else if (action === 'throw') {
    P.v.y = 17;
  } else if (action === 'push') {
    P.v.addScaledVector(away, 20);
    P.v.y = 5;
  } else if ((action === 'bring' || action === 'swallow') && spot) {
    P.p.copy(spot);
    P.v.set(0, 0, 0);
  } else if (action === 'free') {
    P.fx.freeze = 0;
    P.fx.core = 0;
  }
  burst(P.p, flakes, 14, 3);
  if (lines[action]) {
    say(`${name}\u2019s ${word} ${lines[action]}.`);
  }
}

/** The ice of somebody's realm comes for you. The energy eye gives you a moment to get away, unless it helps. */
export function beIced(name, action, spot, kind = 'frost') {
  if (kind !== 'frost' && isSafeHeadmaster(NET.me)) {
    return;
  }
  if (action === 'free') {
    iceMe(name, action, spot, kind);
  } else {
    seeComing(name, () => iceMe(name, action, spot, kind));
  }
}
