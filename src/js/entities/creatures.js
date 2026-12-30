/*
 * Creatures: creating, removing, hurting and applying effects.
 *
 * What: the list of live creatures (E.mobs) and everything that changes one from the outside.
 * How: a creature record is
 *     { id, k type key, t type record, p position, v velocity, yaw, hp, s size multiplier, g model,
 *       cd attack cooldown, wt wander timer, st status timers, order, walk animation phase,
 *       mad seconds it stays angry, fast speed multiplier, gp wander goal, flags animation bits,
 *       to network target position (clients only) }.
 *   st holds countdowns in seconds: tickle, spin, freeze, dance, fire, pie, hit, plus short guard
 *   timers (sh, hb, fb, tp, rest) that stop an effect repeating every frame.
 *   st.core and coreRate: frozen from the inside, see entities/core-frost.js. st.realm: held in a Frost
 *   Realm, whose id is in caught, see world/frost-realm.js.
 *   st.work and st.rise only drive a guardian's animation.
 *   trap is the number of the moss trap holding it (0 for none) and pin where it is held. owner is the
 *   player id of whoever raised a guardian (0 for others), see entities/guardians.js. born is 1 when it
 *   climbed out of the moss by itself. domain is the id of the Gloom Domain it belongs to, if any.
 *   order is null or { do: come|follow|away|stay|dance|fight, who, by, kind } set by commands. Powers set
 *   { do, left seconds, from point to flee } (scare and charm).
 *   There is no limit on how many creatures a world can have. Most of them have no model of their own
 *   (g is null): entities/crowd.js gives full models to the nearest ones and draws the rest cheaply.
 *   gone is set when a creature is removed, home is a point it keeps close to, wild marks creatures that
 *   appeared by themselves and may vanish again when nobody is near, life is seconds until a training
 *   dummy or a shadow hand vanishes (0 for ever).
 *   rot is how many seconds moss has worked on it, soul the name of the player inside a moss body, see
 *   entities/servants.js. An owner makes it a servant, unless it is a Cairnroot or a shadow hand.
 *   Shadow hands (entities/shadow-hands.js) and Snaplings are the only owned creatures that ordinary hits hurt.
 *   gold is the hits that a gold statue still takes, 0 for a living creature (entities/gold.js).
 *   was is the type a creature had before Bunny burst made it a rabbit (st.morph counts down).
 *   A teacher you are battling has the same fields and `foe` set, but is never in E.mobs. targets() is every
 *   creature plus that teacher: use it for whatever the local player aims at or hits.
 *   st.wrap, st.snare and st.infect: what the gear of player/native-gear.js does. caughtIt is 1 for an infection that
 *   came from another creature and spreads no further. st.grip: held by player/gear-moves.js, home0 is where.
 *   hitBy is the peer id of the player who hit it last. chief, home and lair are used by entities/natives.js.
 * Exports: targets, spawnCreature, removeCreature, clearCreatures, applyEffect, changeKind, hurtCreature,
 *   hitCreature, hitCreatures, nearest, isAngry.
 * Careful: E.mobs is replaced (not mutated) on removal, so never keep a reference to the array across a
 *   call that might remove a creature; read E.mobs again or iterate over a copy. Only the host
 *   simulates creatures: clients must go through hitCreature(), which sends the hit to the host.
 */
import { rnd, pick } from '../core/utils.js';
import { G, P, E, NET, isNight } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { CREATURES } from '../data/creatures.js';
import { netSend } from '../net/link.js';
import { removeModel } from './models.js';
import { burst, floatWord, CONFETTI } from './particles.js';
import { countHit } from '../player/challenges.js';
import { say } from '../ui/log.js';
import { snowDamage } from '../player/snowcrown.js';
import { hitFactor } from '../player/effects.js';
import { curseCreature, isActingDemon } from '../player/demon.js';
import { BEATS_ALL } from '../data/weapons.js';
import { DREAD_SECONDS } from '../player/dread.js';
import { hitFoe } from '../player/duel.js';
import { GOLD_FLAG, chipGold } from './gold.js';
import { isSteady, nativeFell } from './natives.js';
import { shieldFactor } from './boss-moves.js';

/** This many hits with the Sparkstone pickaxe break a Cairnroot. Nothing else can. */
const SPARK_HITS = 5;
/** Too heavy, or too much stone, for these. */
const NOT_ON_GUARDIANS = ['launch', 'shove', 'fan', 'bounce', 'shrink', 'fire', 'dread'];
/** The only owned creatures that any hit hurts. */
const isFrail = (creature) => creature.k === 'shadowhand' || creature.k === 'snapling';
const CHARM_SECONDS = 15;
const MORPH_SECONDS = 12;
/** Wrapped in vines (wrap) or trapped in Gloomroot (snare) by armor, and infected by the Gloomroot sword. */
const HOLD_SECONDS = 3;
const INFECT_SECONDS = 6;

/** What the local player can hit: the creatures, and the teacher they are battling. */
export const targets = () => (E.duel ? [...E.mobs, E.duel.foe] : E.mobs);

/** Returns the new creature, or null when the type is unknown. */
export function spawnCreature(key, x, y, z, options = {}) {
  if (!CREATURES[key]) {
    return null;
  }
  const type = CREATURES[key];
  const creature = {
    id: options.id || E.nextMobId++,
    k: key,
    t: type,
    p: new THREE.Vector3(x, y, z),
    v: new THREE.Vector3(),
    yaw: rnd(0, 6),
    hp: options.hp || type.hp,
    s: options.s || 1,
    g: null,
    cd: 0,
    wt: 0,
    st: {},
    order: null,
    walk: 0,
    wild: options.wild ? 1 : 0,
    home: options.home || null,
    life: options.life || 0,
    trap: options.trap || 0,
    owner: options.owner || 0,
    born: options.born || 0,
    gold: options.gold || 0,
  };
  E.mobs.push(creature);
  return creature;
}

export function removeCreature(creature, withConfetti) {
  if (withConfetti) {
    burst(creature.p, CONFETTI, 18);
  }
  creature.gone = true;
  if (creature.g) {
    removeModel(creature.g);
    creature.g = null;
  }
  E.mobs = E.mobs.filter((other) => other !== creature);
}

export function clearCreatures() {
  removeCreatures(E.mobs);
}

/** Remove many at once. Much faster than one by one when there are thousands. */
export function removeCreatures(list, withConfetti) {
  list.forEach((creature, i) => {
    creature.gone = true;
    if (creature.g) {
      removeModel(creature.g);
      creature.g = null;
    }
    if (withConfetti && i < 30) {
      burst(creature.p, CONFETTI, 9);
    }
  });
  E.mobs = E.mobs.filter((creature) => !creature.gone);
}

/** Give a creature another body. Its model is built again by entities/crowd.js. */
export function changeKind(creature, key) {
  creature.k = key;
  creature.t = CREATURES[key];
  if (creature.g) {
    removeModel(creature.g);
    creature.g = null;
  }
}

/** Mimic's Bunny burst. creature-ai.js calls changeKind() again when st.morph runs out. */
function turnIntoRabbit(creature) {
  if (creature.owner || creature.trap || creature.k === 'dummy' || creature.k === 'tickler') {
    return;
  }
  if (!creature.was) {
    creature.was = creature.k;
    changeKind(creature, 'rabbit');
  }
  creature.order = null;
  creature.mad = 0;
  creature.st.morph = MORPH_SECONDS;
}

/** Apply a named effect (from a block, weapon or command). `direction` is used by launch and shove. */
export function applyEffect(creature, effect, direction) {
  if (
    creature.gold > 0 ||
    (creature.owner && NOT_ON_GUARDIANS.includes(effect)) ||
    isSteady(creature, effect)
  ) {
    return;
  }
  const status = creature.st;
  if (effect === 'tickle') {
    if (!(status.tickle > 0)) {
      floatWord(creature.p, pick(['ha ha!', 'hee hee!', 'stop it!', 'hoo hoo!']));
    }
    status.tickle = 1.2;
  }
  if (effect === 'launch') {
    creature.v.y = 15;
    if (direction) {
      creature.v.x += direction.x * 7;
      creature.v.z += direction.z * 7;
    }
    floatWord(creature.p, 'wheee!');
  }
  if (effect === 'shove' && direction) {
    creature.v.x += direction.x * 16;
    creature.v.z += direction.z * 16;
    creature.v.y = Math.max(creature.v.y, 7);
  }
  if (effect === 'fan') {
    creature.v.y = Math.max(creature.v.y, 6);
  }
  if (effect === 'bounce') {
    creature.v.y = 9;
  }
  if (effect === 'spin') {
    status.spin = 2;
  }
  if (effect === 'freeze') {
    if (!(status.freeze > 0)) {
      floatWord(creature.p, 'brrr!');
    }
    status.freeze = 3;
  }
  if (effect === 'slow') {
    if (!(status.slow > 0)) {
      floatWord(creature.p, 'so slow...');
    }
    status.slow = 4;
  }
  if (effect === 'wrap' || effect === 'snare') {
    if (!(status[effect] > 0)) {
      floatWord(creature.p, effect === 'wrap' ? 'tangled!' : 'stuck!');
    }
    status[effect] = HOLD_SECONDS;
  }
  if (effect === 'infect') {
    if (!(status.infect > 0)) {
      floatWord(creature.p, 'infected!');
    }
    status.infect = INFECT_SECONDS;
    status.slow = Math.max(status.slow || 0, INFECT_SECONDS);
    creature.caughtIt = 0;
  }
  if (effect === 'dread') {
    status.freeze = Math.max(status.freeze || 0, DREAD_SECONDS);
    floatWord(creature.p, 'eek!');
  }
  if (effect === 'shrink') {
    creature.s = Math.max(0.35, creature.s * 0.7);
  }
  if (effect === 'grow') {
    creature.s = Math.min(4, creature.s * 1.35);
  }
  if (effect === 'dance') {
    status.dance = 2;
  }
  if (effect === 'fire') {
    status.fire = 2.5;
    floatWord(creature.p, 'hot hot!');
  }
  if (effect === 'pie') {
    status.pie = 1.5;
    floatWord(creature.p, 'splat!');
  }
  if (effect === 'scare' && !creature.owner) {
    // Run from the side the scare came from.
    const from = creature.p.clone().addScaledVector(direction || new THREE.Vector3(1, 0, 0), -4);
    creature.order = { do: 'away', from, left: 5 };
    floatWord(creature.p, 'eek!');
  }
  if (effect === 'charm' && !creature.owner && creature.k !== 'dummy') {
    creature.order = { do: 'fight', kind: null, left: CHARM_SECONDS };
    creature.mad = 0;
    floatWord(creature.p, 'at your service!');
  }
  if (effect === 'morph') {
    turnIntoRabbit(creature);
  }
}

/**
 * Damage a creature on the machine that simulates it. `direction` knocks it back, `byPlayer` makes
 * hostile and neutral creatures angry for a while. A Cairnroot only feels the Sparkstone pickaxe
 * (effect "spark"): for that, any damage counts as one hit. Everything else, also a safe Tickler, is beaten
 * by one hit with Sparkstone. Removes the creature when its health runs out.
 */
export function hurtCreature(creature, damage, effect, direction, byPlayer) {
  if (!creature) {
    return;
  }
  if (creature.gold > 0) {
    if (byPlayer) {
      chipGold(creature);
    }
    return;
  }
  if (creature.owner && !isFrail(creature)) {
    direction = null;
    if (effect === 'spark') {
      damage = creature.t.hp / SPARK_HITS + 0.01;
      floatWord(creature.p, 'crack!');
    } else {
      if (damage > 0 && !(creature.st.clonk > 0)) {
        creature.st.clonk = 1;
        floatWord(creature.p, 'clonk');
      }
      damage = 0;
    }
  } else if (BEATS_ALL.includes(effect)) {
    damage = Math.max(damage, creature.hp + 1);
    burst(creature.p, ['#9df3ff', '#ffffff', '#ffb35c'], 24, 6);
  }
  if (creature.k === 'tickler' && G.set.tickSafe && !BEATS_ALL.includes(effect)) {
    if (effect !== 'tickle' && damage > 0) {
      floatWord(creature.p, 'can\u2019t hurt me!');
    }
  } else {
    damage *= shieldFactor(creature, direction);
    creature.hp -= damage;
    if (damage > 0) {
      creature.st.hit = 0.2;
    }
  }
  if (direction && damage > 0 && !isSteady(creature, 'shove')) {
    creature.v.x += direction.x * 5;
    creature.v.z += direction.z * 5;
    creature.v.y = Math.max(creature.v.y, 4);
  }
  if (effect && effect !== 'boom') {
    applyEffect(creature, effect, direction);
  }
  if (creature.t.hos && byPlayer && !creature.order) {
    creature.mad = 8;
  }
  if (creature.hp <= 0) {
    if (!creature.gone) {
      nativeFell(creature);
    }
    removeCreature(creature, true);
  }
}

/** The local player hits a creature (never their own guardian): applied here when we simulate, sent to the host when we do not. byPower: true for a move, 'form' for a Mimic shape, which matters in a battle with a teacher. */
export function hitCreature(creature, damage, effect, direction, byPower = false) {
  const isStatue = !!(creature.flags & GOLD_FLAG);
  if (creature.owner === playerId() && !isStatue) {
    return;
  }
  countHit(creature);
  if (creature.owner && !isFrail(creature) && !isStatue && effect !== 'spark' && !(P.fx.golemNote > 0)) {
    P.fx.golemNote = 8;
    say(
      `That does nothing to a ${creature.k === 'cairnroot' ? 'Cairnroot' : 'servant of the moss'}. Only the Sparkstone pickaxe breaks it, and only the headmaster\u2019s golems know where to dig up Sparkstone.`,
    );
  }
  damage *= snowDamage() * hitFactor();
  if (creature.foe) {
    hitFoe(damage, effect, direction, byPower);
    return;
  }
  if (NET.client) {
    netSend({
      k: 'hit',
      i: creature.id,
      d: +damage.toFixed(1),
      f: effect || 0,
      v: direction ? [+direction.x.toFixed(2), +direction.z.toFixed(2)] : 0,
    });
    burst(creature.p, CONFETTI, 3, 2);
  } else {
    creature.hitBy = NET.me;
    hurtCreature(creature, damage, effect, direction, 1);
    curseIfDemon(playerId(), creature);
  }
  tone(180, 0.07, 'square', 90);
}

/** Host: whatever a Demon hits is cursed. uid is the player id of whoever hit it. */
export function curseIfDemon(uid, creature) {
  if (isActingDemon(uid)) {
    curseCreature(creature);
  }
}

/**
 * The local player's power hits several creatures at once. `directionFor(creature)` says which way each one
 * is pushed. Friends send the host one message for all of them.
 */
export function hitCreatures(list, damage, effect, directionFor) {
  const hits = list.filter((creature) => creature.owner !== playerId() && !creature.gone);
  if (!hits.length) {
    return;
  }
  damage *= snowDamage() * hitFactor();
  const rows = [];
  for (const creature of hits) {
    const direction = directionFor(creature);
    countHit(creature);
    if (creature.foe) {
      hitFoe(damage, effect, direction, true);
    } else if (NET.client) {
      rows.push([creature.id, +direction.x.toFixed(2), +direction.z.toFixed(2)]);
    } else {
      creature.hitBy = NET.me;
      hurtCreature(creature, damage, effect, direction, 1);
      curseIfDemon(playerId(), creature);
    }
  }
  if (rows.length) {
    netSend({ k: 'hits', d: +damage.toFixed(1), f: effect || 0, l: rows });
    hits.slice(0, 6).forEach((creature) => burst(creature.p, CONFETTI, 3, 2));
  }
  tone(180, 0.07, 'square', 90);
}

/** The item of `list` (anything with a position p) closest to `position` that passes `filter`. */
export function nearest(position, list, filter) {
  let best = null;
  let bestDistance = 1e9;
  for (const item of list) {
    if (filter && !filter(item)) {
      continue;
    }
    const distance = item.p.distanceTo(position);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = item;
    }
  }
  return best;
}

/** Hostile creatures are angry at night (Glorbs and those of the private dimensions always); neutral ones only after being hit. */
export const isAngry = (creature) =>
  creature.t.hos &&
  (creature.mad > 0 ||
    (creature.t.hos !== 3 && (isNight() || creature.k === 'slime' || !!creature.t.native)));
