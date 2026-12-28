/*
 * Who is a Demon.
 *
 * What: Singularity's huge move makes any player a Demon: every good effect at once, and whoever they hit gets every
 *   bad one. It lasts ten minutes, or until they are knocked out, and there can be any number of them.
 * How: the host keeps the list in G.world.demons as [[player id, name, seconds left], ...], so it is saved with the
 *   world and a Demon who leaves is still one when they come back in time. stepDemons() counts the seconds down while
 *   the world is played, in every game for the screen, and the host ends it. Friends get it in a "demons" message and keep it in NET.demons.
 *   isDemon() says who is one, isActingDemon() whether it does anything where they are. player/effects.js gives a Demon the good effects.
 *     isDemonNamed()   the attacker of a hit, for player/eye.js: whoever a Demon hits is cursed there, in their own game
 *     curseCreature()  the same for creatures, on the host
 *     endOwnDemon()    after being knocked out, or by "stop being a demon"
 *   runDemonCommand() understands "stop being a demon", "end sam's demon" and "end all demons".
 * Exports: isDemon, isActingDemon, isDemonNamed, demonList, setDemon, sendDemons, readDemons, beDemon, endOwnDemon, beCursed,
 *   curseCreature, isDemonCommand, runDemonCommand, endDemon,
 *   stepDemons, demonTime.
 * Careful: only the host changes the list, and only the headmaster, whoever has Singularity, or the Demon itself may
 *   end one. In creative mode nobody is knocked out, so the command is the only way out there.
 */
import { G, NET, P } from '../core/state.js';
import { cleanDemons } from '../core/world-parts.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { BAD, DEMON_SECONDS } from '../data/effects.js';
import { netSend, nickname, otherPlayers } from '../net/link.js';
import { burst, floatWord } from '../entities/particles.js';
import { freezeCore } from '../entities/core-frost.js';
import { inOthersDomain } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { heal } from './body.js';
import { findPower } from './abilities.js';
import { giveEffects } from './effects.js';

const CURSE_SECONDS = 25;
const CREATURE_CURSE_SECONDS = 12;
const MOST_DEMONS = 200;
const SMOKE = ['#1a1016', '#5a1420', '#ff6a2a'];

export const demonList = () => (NET.client ? NET.demons : G.world?.demons) || [];
export const isDemon = (uid) => !!uid && demonList().some(([id]) => id === uid);
/** Is this friend in the world, by name, a Demon? */
export const isDemonNamed = (name) =>
  otherPlayers().some((friend) => friend.name === name && isActingDemon(friend.uid));

/** A Demon who isn't in somebody else's domain. In there it has no effects and curses nobody, but the time goes on. */
export function isActingDemon(uid) {
  if (!isDemon(uid)) {
    return false;
  }
  // Not everyone() of net/link.js: that asks for effects, which ask this.
  const place = uid === playerId() ? P.p : otherPlayers().find((friend) => friend.uid === uid)?.p;
  return !!place && !inOthersDomain(uid, place);
}

// ---- the list ----

/** Host: to one friend, or to everybody without an id. */
export const sendDemons = (peerId) => netSend({ k: 'demons', to: peerId, l: demonList() });

export function readDemons(rows) {
  NET.demons = cleanDemons(rows);
}

/** Host: `by` is the name of who did it, `tell` whether the Demon hears about it. Returns whether anything changed. */
export function setDemon(uid, name, on, by = '', tell = true) {
  if (!uid || isDemon(uid) === on) {
    return false;
  }
  const others = demonList().filter(([id]) => id !== uid);
  G.world.demons = on ? [...others, [uid, name, DEMON_SECONDS]].slice(-MOST_DEMONS) : others;
  sendDemons();
  if (!tell) {
    return true;
  }
  if (uid === playerId()) {
    beDemon(by, on);
  } else {
    const friend = otherPlayers().find((other) => other.uid === uid);
    if (friend) {
      netSend({ k: 'demon', to: friend.id, n: by, v: on ? 1 : 0 });
    }
  }
  return true;
}

let lastStep = 0;

/** Every frame while the world is played. A frame counts for at most 0.05 seconds, so slow computers use the clock. */
export function stepDemons(dt) {
  const now = performance.now();
  const passed = Math.max(dt, Math.min(2, (now - lastStep) / 1000));
  lastStep = now;
  const list = demonList();
  for (const row of list) {
    row[2] = Math.max(0, (row[2] ?? DEMON_SECONDS) - passed);
  }
  if (!NET.client) {
    list.filter(([, , left]) => !left).forEach(([uid]) => setDemon(uid, '', false));
  }
}

/** The time that you have left as a Demon, like "9:41", or an empty text. */
export function demonTime() {
  const row = demonList().find(([uid]) => uid === playerId());
  const left = Math.ceil(row?.[2] ?? DEMON_SECONDS);
  return row ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';
}

// ---- being one ----

export function beDemon(by, on) {
  if (!on) {
    say('You are not a Demon any more.');
    return;
  }
  heal(1000);
  BAD.forEach((key) => delete P.effects[key]);
  burst(P.p, SMOKE, 60, 7);
  tone(60, 1.6, 'sawtooth', 140);
  say(
    `${by && by !== nickname() ? `${by} made you a Demon!` : 'You are a Demon!'} You have every good effect for ten minutes, or until you are knocked out, and whoever you hit gets every bad one.`,
  );
}

/** The local player is no Demon from now on. Returns whether they were one. */
export function endOwnDemon() {
  if (!isDemon(playerId())) {
    return false;
  }
  if (NET.client) {
    // Until the host's next list arrives.
    NET.demons = NET.demons.filter(([uid]) => uid !== playerId());
    netSend({ k: 'undemon' });
    beDemon('', false);
  } else {
    setDemon(playerId(), '', false);
  }
  return true;
}

// ---- their hits ----

/** A Demon called `by` hit the local player. */
export function beCursed(by) {
  if (G.mode === 'spectator') {
    return;
  }
  if (!(P.effects.poison > 0)) {
    say(`${by} is a Demon! Every bad effect is on you now.`);
  }
  giveEffects(BAD, CURSE_SECONDS, `${by}, the Demon`);
}

/** Host: a Demon hit this creature. It is slow and loses its health bit by bit. */
export function curseCreature(creature) {
  if (!creature.gone && !creature.foe && freezeCore(creature, CREATURE_CURSE_SECONDS, true)) {
    creature.st.spin = 2;
    burst(creature.p, SMOKE, 16, 3);
    floatWord(creature.p, 'cursed!');
  }
}

// ---- in words ----

export const isDemonCommand = (text) =>
  /\bdemons?\b/.test(text) && /^(stop|end|remove|undo|clear)\b/.test(text);

/** "stop being a demon" for yourself, "end sam's demon" and "end all demons". Returns the message to show. */
export function runDemonCommand(text) {
  if (!/\b(all|every|everyone|everybody)\b/.test(text) && !namedIn(text).length) {
    if (endOwnDemon()) {
      return '';
    }
    const [first] = demonList();
    return first
      ? `Say whose Demon to end, like: end ${(first[1] || 'sam').toLowerCase()}\u2019s demon`
      : 'Nobody is a Demon here.';
  }
  const chosen = namedIn(text).length ? namedIn(text) : [...demonList()];
  if (!chosen.length) {
    return 'Nobody is a Demon here.';
  }
  if (G.role !== 'headmaster' && !findPower({ key: 'singularity' })) {
    return 'Only the headmaster and whoever has Singularity can end somebody else\u2019s Demon.';
  }
  chosen.forEach(([uid]) => endDemon(uid));
  return `Done. No longer a Demon: ${chosen.map(([, name]) => name || 'somebody').join(', ')}.`;
}

const namedIn = (text) => demonList().filter(([, name]) => name && text.includes(name.toLowerCase()));

/** End anybody's, from any game. The host checks whether this player may. */
export function endDemon(uid) {
  if (uid === playerId()) {
    endOwnDemon();
  } else if (NET.client) {
    netSend({ k: 'demon', t: uid, v: 0 });
  } else {
    setDemon(uid, '', false, nickname());
  }
}
