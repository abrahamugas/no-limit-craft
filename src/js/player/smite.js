/*
 * Attacks that are much stronger against players.
 *
 * What: every attack of Shadow, Energy and Gloomroot also hits other players, AGAINST_PLAYERS times as hard as it
 *   would hit a creature.
 * How: moves look for creatures. For these three powers makeCast() (player/casting.js) also gives them players, as
 *   stand-ins that look like a creature: { peer id, p, t: { s }, s, gone }. cast.hit() hands those to smite(). The
 *   host, or a friend's game with the message "smite" (net/shadow-messages.js), sends the damage on with strike()
 *   in player/golem-burst.js, so armour, the energy eye and Future Sight work.
 *   Golems, moss and the shadow hands multiply their own damage where they strike.
 * Exports: AGAINST_PLAYERS, strongKey, friendsNear, friendAhead, smite, smiteForPlayer.
 * Careful: the damage that is sent is that for a creature. Only the host multiplies it, after checking the sender's
 *   power and limiting the number. Players in creative mode, ghosts and statues feel nothing. During a battle with a
 *   teacher nobody else is hit.
 */
import { E, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { everyone, netSend, nickname, otherPlayers } from '../net/link.js';
import { powerNames } from './claims.js';
import { hitFactor } from './effects.js';
import { strike } from './golem-burst.js';
import { snowDamage } from './snowcrown.js';
import { aimPlayer, raycastBlock } from './tools.js';

export const AGAINST_PLAYERS = 10;
const STRONG = ['shadow', 'energy', 'gloomroot'];
/** Further than any of these attacks reaches. */
const FURTHEST = 64;
const MOST_DAMAGE = 1000;
const CLOUD = 2;

/** Which of the three an owned power is, or undefined. A typed word for the same moves counts too. */
export const strongKey = (owned) =>
  STRONG.find((key) => {
    const names = powerNames({ key });
    return powerNames(owned).some((name) => names.includes(name));
  });

const canBeHurt = (friend) =>
  (friend.mode === 'survival' || friend.mode === 'adventure') &&
  !(friend.gold > 0) &&
  friend.riding !== CLOUD;

/** One stand-in for each friend, so that a move can tell whom it has hit already. */
const standIns = new WeakMap();
function standInFor(friend) {
  if (!standIns.has(friend)) {
    standIns.set(friend, {
      id: `player ${friend.id}`,
      peer: friend.id,
      t: { s: 1 },
      s: 1,
      get p() {
        return friend.p;
      },
      get gone() {
        return !NET.others.has(friend.id) || !canBeHurt(friend);
      },
    });
  }
  return standIns.get(friend);
}

export const friendsNear = (point, reach) =>
  E.duel
    ? []
    : otherPlayers()
        .filter((friend) => canBeHurt(friend) && friend.p.distanceTo(point) < reach + 0.4)
        .map(standInFor);

/** The friend under the crosshair as { m stand-in, t distance }, or null. */
export function friendAhead(reach) {
  const block = raycastBlock(reach);
  const aimed = E.duel ? null : aimPlayer(block ? block.t + 0.3 : reach);
  return aimed && canBeHurt(aimed.m) ? { m: standInFor(aimed.m), t: aimed.t } : null;
}

/** The local player's power `key` hits these stand-ins. `damage` is what it does to a creature. */
export function smite(key, foes, damage) {
  const ids = foes.filter((foe) => !foe.gone).map((foe) => foe.peer);
  if (!ids.length || !(damage > 0)) {
    return;
  }
  damage *= hitFactor() * snowDamage();
  if (NET.client) {
    netSend({ k: 'smite', l: ids, d: +damage.toFixed(1), w: key });
  } else {
    smiteForPlayer({ ...everyone()[0], uid: playerId(), name: nickname() }, ids, damage, key);
  }
}

/** Host: who is { id, p, name }. */
export function smiteForPlayer(who, ids, damage, key) {
  for (const player of everyone()) {
    // `target` is false for somebody under a cloak, but moves find them like creatures nearby.
    const friend = NET.others.get(player.id);
    const reachable = friend ? canBeHurt(friend) : true;
    if (
      player.id !== who.id &&
      reachable &&
      ids.includes(player.id) &&
      player.p.distanceTo(who.p) < FURTHEST
    ) {
      strike(player.id, Math.min(MOST_DAMAGE, damage * AGAINST_PLAYERS), who.name, key === 'shadow');
    }
  }
}
