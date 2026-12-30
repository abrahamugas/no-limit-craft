/*
 * Hitting other players: the golem burst and what it does to your fists, and Sparkstone.
 *
 * What: hold X for BURST_HOLD seconds and all of your Cairnroots burst. Each one hurts the other players
 *   close to it, and for THORN_SECONDS your own hits on players hurt as well, more for every golem that burst.
 *   Sparkstone knocks out a player in one hit. Somebody frightened by your Shock and fear feels your
 *   ordinary hits (player/dread.js). Any other hit on a friend does nothing, as it always was.
 * How: the host (or single player) decides. burstForPlayer() adds up how many golems stood near each player,
 *   removes the golems, remembers the stronger hits in `thorns` and tells everybody with a "rootburst" message.
 *   strikePlayer() is a hit by the local player. strikeForPlayer() checks it on the host, whose own list of
 *   thorns counts and not what a friend's game claims, and the one who was hit takes the damage in
 *   their own game (hurtPlayer), so armour works and nobody is hurt in creative mode.
 * Exports: BURST_HOLD, strike, burstForPlayer, beThorny, showRootbursts, strikePlayer, strikeForPlayer, beStruck,
 *   stepGolemBurst, golemBurstText.
 * Careful: P.fx.thorns and P.thorns are only for the text on the screen and for knowing whether to ask.
 */
import { playerId } from '../core/identity.js';
import { clamp } from '../core/utils.js';
import { P, NET } from '../core/state.js';
import { BEATS_ALL } from '../data/weapons.js';
import { netSend, everyone, nickname } from '../net/link.js';
import { removeCreatures } from '../entities/creatures.js';
import { tellPlayer } from '../entities/guardians.js';
import { golemsOf } from '../entities/servants.js';
import { setCount, showRootburst } from '../entities/rootburst.js';
import { burst, floatWord } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { isShaken } from './dread.js';
import { hurtPlayer } from './status.js';
import { inOthersDomain } from '../world/domain-rule.js';
import { cutsOff, mayReach } from '../world/private-space.js';
import { isActingDemon } from './demon.js';
import { hitFactor } from './effects.js';
import { seeComing } from './eye.js';

export const BURST_HOLD = 2;
const BURST_REACH = 7;
/** For each golem. Gloomroot is hard on players, see player/smite.js. */
const BURST_DAMAGE = 30;
const THORN_SECONDS = 30;
/** Extra damage of a hit: this much, and more for each golem, up to a player's full health. */
const THORN_START = 2;
const THORN_EACH = 0.2;
const MOST_DAMAGE = 20;
/** No armour is enough for this. */
const ONE_HIT = 1000;
const STRIKE_REACH = 14;
const STRIKE_PAUSE = 200;
const THORN_COLORS = ['#ffb84a', '#5a3524', '#7f8f35'];

/** Host: player id -> { left seconds, extra damage }. */
const thorns = new Map();
const lastStrike = new Map();

// ---- the burst ----

/** Do it for any player. */
export function burstForPlayer(who) {
  const own = golemsOf(who.uid);
  if (!own.length) {
    tellPlayer(who.id, 'You have no Cairnroots to burst.');
    return;
  }
  let hurt = 0;
  for (const player of everyone()) {
    const near = own.filter(
      (golem) => golem.p.distanceTo(player.p) < BURST_REACH && !cutsOff(golem.p, player.p),
    ).length;
    if (player.id !== who.id && player.target && near) {
      hurt++;
      strike(player.id, near * BURST_DAMAGE, 'bursting Cairnroots');
    }
  }
  // Those near the owner are the ones that people see.
  const spots = own
    .map((golem) => golem.p)
    .sort((a, b) => a.distanceToSquared(who.p) - b.distanceToSquared(who.p))
    .slice(0, setCount)
    .map((p) => p.toArray().map((value) => +value.toFixed(1)));
  removeCreatures(own);
  showRootbursts(spots);
  netSend({ k: 'rootburst', l: spots });
  const extra = Math.min(MOST_DAMAGE, THORN_START + own.length * THORN_EACH);
  thorns.set(who.uid, { left: THORN_SECONDS, extra });
  if (who.id === NET.me) {
    beThorny(extra);
  } else {
    netSend({ k: 'thorns', to: who.id, x: extra });
  }
  const reached = hurt ? ` ${hurt} ${hurt > 1 ? 'players were' : 'player was'} caught in it.` : '';
  tellPlayer(
    who.id,
    `${own.length} Cairnroots burst!${reached} For ${THORN_SECONDS} seconds your hits on players do ${Math.round(extra)} extra damage.`,
  );
}

/** The local player's hits on players hurt from now on. */
export function beThorny(extra) {
  P.fx.thorns = THORN_SECONDS;
  P.thorns = clamp(extra, 0, MOST_DAMAGE);
}

export function showRootbursts(spots) {
  spots.forEach((spot, i) => showRootburst(new THREE.Vector3(...spot), i === 0));
}

export function stepGolemBurst(dt) {
  for (const [uid, boost] of thorns) {
    boost.left -= dt;
    if (boost.left <= 0) {
      thorns.delete(uid);
    }
  }
}

/** A line for the power panel, or an empty text. held: how long X has been down. */
export function golemBurstText(held) {
  if (held > 0.3 && held < BURST_HOLD) {
    return `Keep holding X and all your golems burst in ${(BURST_HOLD - held).toFixed(1)} s. Let go to keep them.`;
  }
  return P.fx.thorns > 0
    ? `Hits on players: +${Math.round(P.thorns)} damage, ${Math.ceil(P.fx.thorns)} s`
    : '';
}

// ---- hits on players ----

/** Host: hurt a player, who can be anywhere. `cause` finishes "You were bonked by ...". */
export function strike(peerId, damage, cause) {
  if (peerId === NET.me) {
    beStruck(damage, cause);
  } else {
    netSend({ k: 'struck', to: peerId, d: damage, c: cause });
  }
}

export function beStruck(damage, cause) {
  if (P.fx.knock > 0) {
    // They wait at the portal of a domain to be let in (player/pockets.js).
    return;
  }
  seeComing(cause, () => {
    burst(P.p, THORN_COLORS, 14, 4);
    hurtPlayer(damage, cause, 'player');
  });
}

/** Host: who is { id, uid, p, name }. damage is that of their weapon. */
export function strikeForPlayer(who, peerId, damage, effect) {
  const target = everyone().find((player) => player.id === peerId);
  const now = performance.now();
  if (!target?.target || peerId === who.id || target.p.distanceTo(who.p) > STRIKE_REACH) {
    return;
  }
  if (!mayReach(who.uid, target.p)) {
    return;
  }
  const extra = inOthersDomain(who.uid, who.p) ? 0 : thorns.get(who.uid)?.extra || 0;
  const oneHit = BEATS_ALL.includes(effect);
  const helpless = isShaken(who.uid, peerId);
  if (
    (!extra && !oneHit && !helpless && !isActingDemon(who.uid)) ||
    now - (lastStrike.get(who.uid) ?? -1e9) < STRIKE_PAUSE
  ) {
    return;
  }
  lastStrike.set(who.uid, now);
  strike(peerId, oneHit ? ONE_HIT : clamp(damage, 0, MOST_DAMAGE) + extra, who.name);
}

/** The local player hits a friend (an entry of NET.others). False when a hit does nothing now. */
export function strikePlayer(friend, damage, effect) {
  const helpless = isShaken(playerId(), friend.id);
  if (!(P.fx.thorns > 0) && !BEATS_ALL.includes(effect) && !helpless && !isActingDemon(playerId())) {
    return false;
  }
  if (friend.mode === 'creative' || friend.mode === 'spectator') {
    if (!(P.fx.strikeNote > 0)) {
      P.fx.strikeNote = 6;
      say(`${friend.name} is in ${friend.mode} mode and can\u2019t be hurt.`);
    }
    return true;
  }
  damage *= hitFactor();
  floatWord(friend.p, P.fx.thorns > 0 ? 'thorns!' : 'ouch!');
  burst(friend.p, THORN_COLORS, 12, 3);
  if (NET.client) {
    netSend({ k: 'strike', p: friend.id, d: damage, f: effect || 0 });
  } else {
    strikeForPlayer({ ...everyone()[0], name: nickname() }, friend.id, damage, effect);
  }
  return true;
}
