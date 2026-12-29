/*
 * Future Sight, Singularity's move on C.
 *
 * What: for a minute no hit reaches you. Whoever tries finds you right behind them, already looking at them, and
 *   can't move for a moment, so that you can start clicking.
 * How: every hit asks player/eye.js first, with or without the energy eye. Its sidestep() asks dodgeHit() here, which
 *   works out who it was: a creature, whoever shot something, a teacher in a battle, or a friend by name. Then it
 *   looks for a free place behind them, puts you there and holds them. A hit from nobody in particular (an
 *   explosion) just misses, and in a domain every hit does, because Singularity can't teleport there. Several at once make you move once.
 *   A friend is held by the host ("foresaw", net/singularity-messages.js), whose list also makes your ordinary hits
 *   hurt them meanwhile (player/dread.js).
 * Exports: futureSight, dodgeHit, holdPlayer, holdForPlayer, sightText, HOLD_SECONDS.
 * Careful: things that aren't hits, such as a tornado, poison or a realm that closes around you, are not dodged, and neither is Gloomroot's moss.
 */
import { E, G, NET, P } from '../core/state.js';
import { clamp } from '../core/utils.js';
import { tone } from '../core/audio.js';
import { playerId } from '../core/identity.js';
import { netSend, nickname, otherPlayers } from '../net/link.js';
import { applyEffect } from '../entities/creatures.js';
import { collides } from '../entities/physics.js';
import { burst, floatWord } from '../entities/particles.js';
import { inDomain, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { bodyHalf, bodyHeight, eyeHeight } from './body.js';
import { shake } from './dread.js';
import { hitFoe } from './duel.js';

const SECONDS = 60;
export const HOLD_SECONDS = 3;
/** Hits within this time after a jump behind somebody only miss. */
const PAUSE = 0.4;
const GAP = 1.5;
const COLORS = ['#e9dcff', '#8a6bff', '#1b1030'];
/** Where to stand, as turns away from straight behind them. */
const WAYS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4];

export function futureSight({ look }) {
  P.fx.foresight = SECONDS;
  look('orbit', P.p, { s: 1.6, d: 2, follow: true });
  tone(500, 0.9, 'sine', 1300);
  say(`For ${SECONDS} seconds nothing can hit you. Whoever tries has you behind them.`);
}

export const sightText = () => (P.fx.foresight > 0 ? `Future Sight: ${Math.ceil(P.fx.foresight)} s` : '');

/** Who hit: { p, yaw, size, height, creature or friend }, or null. `key` and `by` are those of player/eye.js. */
function findAttacker(key, by) {
  const creature = key?.onPlayer || key?.foe ? E.duel?.foe : key?.t && key.st ? key : key?.from;
  if (creature && !creature.gone) {
    const size = creature.t.s * creature.s;
    return { creature, p: creature.p, yaw: creature.yaw, size, height: 0.9 * size };
  }
  const friend = otherPlayers().find((other) => other.name === by);
  // Nobody can stand behind a cloud or a ghost.
  return friend && friend.riding !== 2 && friend.mode !== 'spectator'
    ? { friend, p: friend.p, yaw: friend.yaw, size: 1, height: 1.2 }
    : null;
}

/** A free place next to them, as far behind as possible, or null. */
function placeBehind({ p, yaw, size }) {
  const away = GAP * Math.max(1, size * 0.8);
  for (const up of [0.05, 1.05]) {
    for (const turn of WAYS) {
      const angle = yaw + Math.PI + turn;
      const spot = new THREE.Vector3(p.x + Math.sin(angle) * away, p.y + up, p.z + Math.cos(angle) * away);
      // Not on the other side of a wall.
      const between = spot.clone().lerp(p, 0.5).setY(spot.y);
      if (!collides(spot, bodyHalf(), bodyHeight()) && !collides(between, 0.1, 1)) {
        return spot;
      }
    }
  }
  return null;
}

function face({ p, height }) {
  const [dx, dz] = [p.x - P.p.x, p.z - P.p.z];
  P.yaw = Math.atan2(dx, dz);
  P.pitch = clamp(Math.atan2(p.y + height - (P.p.y + eyeHeight()), Math.hypot(dx, dz)), -1.3, 1.3);
}

/** They can't move for a moment. */
function hold({ creature, friend }) {
  if (creature?.foe) {
    hitFoe(0, 'freeze', null, true);
  } else if (creature && NET.client) {
    netSend({ k: 'hit', i: creature.id, d: 0, f: 'freeze', v: 0 });
  } else if (creature) {
    applyEffect(creature, 'freeze');
  } else if (NET.client) {
    netSend({ k: 'foresaw', t: friend.id });
  } else {
    holdForPlayer({ id: NET.me, uid: playerId(), name: nickname() }, friend.id);
  }
}

/**
 * A hit is about to land on the local player. Returns null when it hits. Otherwise
 * Future Sight makes it miss: { p, n } of whoever is behind it now, or {} when it only misses.
 */
export function dodgeHit(key, by) {
  if (!(P.fx.foresight > 0) || !G.on || G.mode === 'spectator' || isCanceled()) {
    return null;
  }
  if (P.fx.dodged > 0) {
    return {};
  }
  P.fx.dodged = PAUSE;
  P.fx.safe = Math.max(P.fx.safe || 0, PAUSE);
  const attacker = findAttacker(key, by);
  // Singularity can't teleport in, into or out of a domain, not even in your own.
  const mayJump = attacker && !P.storm && !inDomain(P.p) && !inDomain(attacker.p);
  const spot = mayJump ? placeBehind(attacker) : null;
  if (!spot) {
    floatWord(P.p, 'missed!');
    return {};
  }
  burst(P.p.clone().setY(P.p.y + 1), COLORS, 24, 4);
  P.p.copy(spot);
  P.v.set(0, 0, 0);
  P.fx.freeze = 0;
  P.fx.dread = 0;
  P.cool = 0;
  face(attacker);
  hold(attacker);
  floatWord(attacker.p, 'behind you!');
  tone(900, 0.18, 'triangle', 300);
  return { p: attacker.p, n: attacker.creature?.t.n || attacker.friend?.name };
}

/** Somebody with Future Sight is behind the local player. */
export function holdPlayer(name) {
  if (G.mode === 'spectator') {
    return;
  }
  P.fx.freeze = Math.max(P.fx.freeze || 0, HOLD_SECONDS);
  P.v.set(0, 0, 0);
  say(`${name} saw that coming and is right behind you!`);
}

/** Host: `who` { id, uid, name } is behind this player now, who can't move and feels ordinary hits. */
export function holdForPlayer(who, peerId) {
  if (peerId === who.id || (peerId !== NET.me && !NET.others.has(peerId))) {
    return;
  }
  shake(who.uid, peerId, HOLD_SECONDS);
  if (peerId === NET.me) {
    holdPlayer(who.name);
  } else {
    netSend({ k: 'held', to: peerId, n: who.name });
  }
  if (who.id !== NET.me) {
    netSend({ k: 'shaken', to: who.id, l: [peerId] });
  }
}
