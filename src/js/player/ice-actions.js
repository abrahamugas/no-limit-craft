/*
 * What the ice of a Frost Realm does to those who are caught in it.
 *
 * What: Snowcrown's owner can type orders inside their own realm. This is the part of an order that happens
 *   to creatures and players: grab, crush, throw, bring, push, free, dance, spin, shrink, grow and fight.
 * How: askIce() is called in the owner's game. The host or single player acts at once through iceActs();
 *   a friend's game sends an "ice" message (net/snow-messages.js). A player who is hit gets an "iced" message
 *   and their own game does it to them, in beIced().
 *   Freezing somebody by order is the same as X, see freezeMany() in player/snowcrown.js.
 * Exports: ICE_ACTIONS, askIce, iceActs, beIced.
 * Careful: iceActs() is the check: it only reaches what stands inside the realm of `who`, never their own
 *   guardians, and at most MOST at once.
 */
import { G, P, NET, playerIsTarget } from '../core/state.js';
import { tone } from '../core/audio.js';
import { netSend, actor, nickname } from '../net/link.js';
import { applyEffect, hurtCreature } from '../entities/creatures.js';
import { burst } from '../entities/particles.js';
import { raiseBlocks } from '../world/temp-blocks.js';
import { realmOf } from '../world/frost-realm.js';
import { say } from '../ui/log.js';
import { seeComing } from './eye.js';
import { hurtPlayer } from './status.js';

const MOST = 30;
const HOLD_SECONDS = 8;
const CRUSH_CREATURE = 14;
const CRUSH_PLAYER = 4;
const FLAKES = ['#ffffff', '#cfe6e0', '#a9cfc9'];

/** What each action does to a creature. `who` is the owner of the realm. */
const TO_CREATURE = {
  grab(creature) {
    creature.st.freeze = HOLD_SECONDS;
    const { x, y, z } = creature.p;
    // Four claws of ice around it; they melt when the grip ends.
    const claws = [-1, 1].flatMap((dx) =>
      [-1, 1].flatMap((dz) => [0, 1].map((dy) => [x + dx, y + dy + 0.1, z + dz])),
    );
    raiseBlocks(claws, 'ice', HOLD_SECONDS);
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
};

export const ICE_ACTIONS = Object.keys(TO_CREATURE);

/** A place in front of the realm's owner, a little to the side for every next one. */
function besides(who, turn) {
  const angle = who.yaw + (((turn + 1) >> 1) * (turn % 2 ? 1 : -1)) / 2.5;
  return new THREE.Vector3(who.p.x + Math.sin(angle) * 3.5, who.p.y + 0.6, who.p.z + Math.cos(angle) * 3.5);
}

/** Host: `who` { id, uid, p, yaw } gave this order. Returns how many it reached. */
export function iceActs(who, name, action, creatures, peers) {
  const realm = realmOf(who.uid);
  if (!realm || realm.p.distanceTo(who.p) > realm.r) {
    return 0;
  }
  const inside = (thing) => thing.p.distanceTo(realm.p) < realm.r;
  let count = 0;
  for (const creature of creatures) {
    const untouchable = creature.owner === who.uid || (creature.k === 'tickler' && G.set.tickSafe);
    if (count < MOST && !creature.gone && !untouchable && inside(creature)) {
      burst(creature.p, FLAKES, 10, 2);
      TO_CREATURE[action](creature, who, count++);
    }
  }
  for (const id of peers) {
    const friend = id === NET.me ? { p: P.p } : NET.others.get(id);
    if (!friend || id === who.id || !inside(friend)) {
      continue;
    }
    const spot = action === 'bring' ? besides(who, count) : who.p;
    if (id === NET.me) {
      beIced(name, action, spot);
    } else {
      netSend({ k: 'iced', to: id, n: name, a: action, p: spot.toArray().map((value) => +value.toFixed(1)) });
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

function iceMe(name, action, spot) {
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
  };
  if (action === 'grab') {
    P.fx.freeze = HOLD_SECONDS / 2;
  } else if (action === 'crush') {
    if (playerIsTarget()) {
      hurtPlayer(CRUSH_PLAYER, `${name}\u2019s ice`);
    }
  } else if (action === 'throw') {
    P.v.y = 17;
  } else if (action === 'push') {
    P.v.addScaledVector(away, 20);
    P.v.y = 5;
  } else if (action === 'bring' && spot) {
    P.p.copy(spot);
    P.v.set(0, 0, 0);
  } else if (action === 'free') {
    P.fx.freeze = 0;
    P.fx.core = 0;
  }
  burst(P.p, FLAKES, 14, 3);
  if (lines[action]) {
    say(`${name}\u2019s ice ${lines[action]}.`);
  }
}

/** The ice of somebody's realm comes for you. The energy eye gives you a moment to get away, unless it helps. */
export function beIced(name, action, spot) {
  if (action === 'free') {
    iceMe(name, action, spot);
  } else {
    seeComing(name, () => iceMe(name, action, spot));
  }
}
