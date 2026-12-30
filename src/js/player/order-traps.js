/*
 * Traps that somebody has typed: "make a trap that sucks them in, then explodes and burns them".
 *
 * What: a trap waits unseen on the ground of your own domain or private dimension. The first creature or player who steps
 *   on it sets it off, and then it does its steps one after the other (data/trap-steps.js).
 * How: the host keeps `traps` and looks every TICK seconds who stands on one. spring() then picks everybody close enough,
 *   further away when the trap sucks in, and starts the same schedule in two places:
 *     here                creatures, the pit, the claws and all looks (stepRuns)
 *     in a player's game  what happens to that player (beSprung, stepSprung), all of it from one message
 *   Only its maker sees where a trap is (entities/order-trap-look.js). A trap works once. It goes away with the domain,
 *   when its maker leaves the world or travels, and it is not saved.
 *   The messages are in net/trap-messages.js, the words in commands/trap-words.js.
 * Exports: askTrap, askClearTraps, trapForPlayer, clearTrapsOf, beSprung, stepOrderTraps, clearOrderTraps.
 * Careful: never on its maker, on their own guardians, on whoever is immune to the domain, or on a headmaster in creative
 *   mode. It breaks nothing: the pit fills up again (digBlocks in world/temp-blocks.js). It does little damage, because whoever is
 *   knocked out starts somewhere else and would miss the rest. A player who is suddenly far away, like after a
 *   knock-out, is out of the trap.
 */
import { E, G, NET, P, W, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { MOST_STEPS, PIT_DEEP, PIT_SECONDS, cleanSteps, scheduleOf, tellSteps } from '../data/trap-steps.js';
import { actor, everyone, netSend, nickname } from '../net/link.js';
import { applyEffect, hurtCreature } from '../entities/creatures.js';
import { tellPlayer } from '../entities/guardians.js';
import { isSteady } from '../entities/natives.js';
import { showOwnTraps } from '../entities/order-trap-look.js';
import { burst, floatWord } from '../entities/particles.js';
import { showLook } from '../entities/power-looks.js';
import { ROT_SECONDS, corruptCreature } from '../entities/servants.js';
import { isSafeHeadmaster } from '../ranks.js';
import { say } from '../ui/log.js';
import { orderPlaceOf } from '../world/order-place.js';
import { mayReach } from '../world/private-space.js';
import { digBlocks, raiseBlocks } from '../world/temp-blocks.js';
import { giveEffects } from './effects.js';
import { seeComing } from './eye.js';
import { KIND_CODES, matterOf } from './ice-actions.js';
import { hurtPlayer } from './status.js';
import { endRide } from './storm.js';

const MOST_TRAPS = 20;
const MOST_CAUGHT = 12;
/** How far from its maker a trap can be put. */
const FAR = 80;
/** Nobody sets it off before that, so that it doesn't close on whoever stands there already. */
const ARM_SECONDS = 1;
const TICK = 0.1;
const STEP_ON = 1.4;
const NEAR = 3;
const SUCK_REACH = 8;
const CREATURE_DAMAGE = { squeeze: 10, hurt: 10, explode: 12 };
const PLAYER_DAMAGE = { squeeze: 3, hurt: 4, explode: 5 };
const POISON = 1.5;
/** Somebody who is this much further on from one frame to the next was teleported. */
const JUMP = 10;

/** Host: { i, uid, name, kind, isPocket, place id of it, pocket, p, steps, wait } */
let traps = [];
/** Host: traps that have gone off, { trap, schedule, next, t, creatures, pitLeft, poisoned } */
let runs = [];
/** The trap the local player is in: { schedule, next, t, p, name, kind, isPocket, last, suck, pitLeft } or null. */
let caughtIn = null;
let lastNumber = 0;
let wait = 0;

const rounded = (vector) => vector.toArray().map((value) => +value.toFixed(2));

/** For everybody. Friends get it as a power move of the host. */
function lookForAll(look) {
  showLook(look);
  netSend({ k: 'look', v: [0, 0, 1], ...look });
}

// ---- putting them down ----

/** Host: tell the maker of these traps, and nobody else, where they are. */
function shareWith(uid) {
  const own = traps.filter((trap) => trap.uid === uid);
  if (uid === playerId()) {
    showOwnTraps(own.map(({ p }) => p));
    return;
  }
  const maker = everyone().find((player) => player.uid === uid);
  if (maker) {
    netSend({ k: 'mytraps', to: maker.id, l: own.map(({ p }) => rounded(p)) });
  }
}

/** Host: `who` { id, uid, p, name } puts a trap down at p. Returns what to tell them. */
export function trapForPlayer(who, p, list) {
  const place = orderPlaceOf(who.uid, who.p);
  const steps = cleanSteps(list);
  if (!place || !steps.length) {
    return 'A trap only works inside your own domain or your own dimension.';
  }
  if (!place.has(p) || p.distanceTo(who.p) > FAR || !mayReach(who.uid, p)) {
    return 'A trap can\u2019t go there. Look at the ground closer to you.';
  }
  const own = traps.filter(({ uid }) => uid === who.uid);
  const oldest = own.length >= MOST_TRAPS ? own[0] : null;
  const { id, kind, isPocket } = place;
  traps = traps.filter((trap) => trap !== oldest && !(trap.uid === who.uid && trap.p.distanceTo(p) < 1));
  traps.push({
    i: ++lastNumber,
    uid: who.uid,
    name: who.name,
    ...{ kind, isPocket, steps, place: id, p: p.clone(), wait: ARM_SECONDS },
    pocket: pocketAt(p)?.number,
  });
  shareWith(who.uid);
  return `Your ${matterOf(kind).word} trap is hidden. It will ${tellSteps(steps)}. Only you see where it is.${
    oldest ? ` You can have ${MOST_TRAPS}, so your oldest one is gone.` : ''
  }`;
}

/** Host. Returns what to tell them. */
export function clearTrapsOf(uid) {
  const before = traps.length;
  traps = traps.filter((trap) => trap.uid !== uid);
  shareWith(uid);
  const count = before - traps.length;
  return count
    ? `${count === 1 ? 'Your trap is' : `Your ${count} traps are`} gone.`
    : 'You have no traps here.';
}

/** The local player puts one down. */
export function askTrap(p, steps) {
  if (NET.client) {
    netSend({ k: 'settrap', p: rounded(p), l: steps.slice(0, MOST_STEPS) });
  } else {
    say(trapForPlayer({ ...actor(), name: nickname() }, p, steps));
  }
}

export function askClearTraps() {
  if (NET.client) {
    netSend({ k: 'settrap', a: 'clear' });
  } else {
    say(clearTrapsOf(playerId()));
  }
}

/** When another world or dimension is loaded. */
export function clearOrderTraps() {
  traps = [];
  runs = [];
  caughtIn = null;
  showOwnTraps([]);
}

// ---- going off ----

const realmOfTrap = (trap) => W.realms.find(({ id }) => id === trap.place);

/** Is the place it belongs to still there, and its maker still in the world? */
const isStanding = (trap, players) =>
  players.some(({ uid }) => uid === trap.uid) && (trap.isPocket || !!realmOfTrap(trap));

const inSamePlace = (trap, { p }) => pocketAt(p)?.number === trap.pocket;

const mayCatchCreature = (trap, creature) =>
  !creature.gone &&
  creature.owner !== trap.uid &&
  !creature.trap &&
  !(creature.gold > 0) &&
  !(creature.k === 'tickler' && G.set.tickSafe) &&
  inSamePlace(trap, creature);

function mayCatchPlayer(trap, { id, uid, p }) {
  const mode = id === NET.me ? G.mode : NET.others.get(id)?.mode;
  return (
    uid !== trap.uid &&
    mode !== 'spectator' &&
    !isSafeHeadmaster(id) &&
    !realmOfTrap(trap)?.immune?.includes(uid) &&
    mayReach(trap.uid, p) &&
    inSamePlace(trap, { p })
  );
}

const standsOn = (trap, { p }) =>
  Math.hypot(p.x - trap.p.x, p.z - trap.p.z) < STEP_ON && p.y > trap.p.y - 1 && p.y < trap.p.y + 1.5;

function spring(trap, players) {
  const reach = trap.steps.some(([key]) => key === 'suck') ? SUCK_REACH : NEAR;
  const nearest = (list) =>
    list
      .filter(({ p }) => p.distanceTo(trap.p) < reach)
      .sort((a, b) => a.p.distanceTo(trap.p) - b.p.distanceTo(trap.p))
      .slice(0, MOST_CAUGHT);
  const creatures = nearest(E.mobs.filter((creature) => mayCatchCreature(trap, creature)));
  const caught = nearest(players.filter((player) => mayCatchPlayer(trap, player)));
  runs.push({ trap, creatures, schedule: scheduleOf(trap.steps), next: 0, t: 0, pitLeft: 0, poisoned: 0 });
  const news = { name: trap.name, kind: trap.kind, isPocket: trap.isPocket, steps: trap.steps };
  for (const { id } of caught) {
    if (id === NET.me) {
      beSprung({ ...news, p: trap.p });
    } else {
      netSend({
        k: 'sprung',
        to: id,
        n: trap.name,
        m: KIND_CODES.indexOf(trap.kind),
        ...(trap.isPocket ? { o: 1 } : {}),
        p: rounded(trap.p),
        l: trap.steps,
      });
    }
  }
  const names = caught.map(({ id }) => (id === NET.me ? nickname() : NET.others.get(id)?.name || 'Somebody'));
  const others = creatures.length ? [`${creatures.length} creature${creatures.length > 1 ? 's' : ''}`] : [];
  const maker = players.find(({ uid }) => uid === trap.uid);
  tellPlayer(maker.id, `Your trap caught ${[...names, ...others].join(' and ')}!`);
}

/** Away from the middle of the trap. Whoever stands right on it flies off to any side. */
function outwards(from, p) {
  const away = p.clone().sub(from).setY(0);
  if (away.length() < 0.4) {
    const angle = Math.random() * Math.PI * 2;
    away.set(Math.sin(angle), 0, Math.cos(angle));
  }
  return away.normalize();
}

/** What a step does to a creature. `run` is the trap that went off. */
const TO_CREATURE = {
  hold: (creature, run, seconds) => (creature.st.freeze = seconds),
  freeze: (creature, run, seconds) => (creature.st.freeze = seconds),
  squeeze: (creature) => hurtCreature(creature, CREATURE_DAMAGE.squeeze, null, null, 1),
  hurt: (creature) => hurtCreature(creature, CREATURE_DAMAGE.hurt, null, null, 1),
  throw(creature) {
    creature.st.freeze = 0;
    applyEffect(creature, 'launch');
  },
  explode(creature, { trap }) {
    creature.st.freeze = 0;
    const direction = outwards(trap.p, creature.p);
    applyEffect(creature, 'shove', direction);
    hurtCreature(creature, CREATURE_DAMAGE.explode, 'boom', null, 1);
  },
  pit(creature, { trap }) {
    if (!isSteady(creature, 'shove')) {
      creature.st.freeze = 0;
      creature.p.copy(trap.p);
      creature.v.set(0, 0, 0);
    }
  },
  burn(creature, run, seconds) {
    applyEffect(creature, 'fire');
    if (creature.st.fire > 0) {
      creature.st.fire = seconds;
    }
  },
  poison: (creature, run, seconds) => (run.poisoned = seconds),
  infect(creature, { trap }) {
    if (trap.kind !== 'gloom' || !corruptCreature(creature, trap.uid)) {
      applyEffect(creature, 'infect');
    }
  },
  slow: (creature, run, seconds) => (creature.st.slow = seconds),
  dizzy: (creature) => applyEffect(creature, 'spin'),
  blind(creature) {
    // It loses sight of whoever it was after.
    creature.mad = 0;
    creature.enemy = null;
    creature.st.slow = Math.max(creature.st.slow || 0, 3);
    floatWord(creature.p, 'who is there?');
  },
};

/** What everybody sees of a step, and what it does to the ground. */
function showStep(run, { key, seconds }) {
  const { trap } = run;
  const { claws, flakes } = matterOf(trap.kind);
  const p = rounded(trap.p);
  const c = [flakes[0], flakes[flakes.length - 1]];
  const { x, y, z } = trap.p;
  if (key === 'suck') {
    lookForAll({ t: 'pull', p, s: SUCK_REACH, d: 1.3, c });
    tone(420, 1.1, 'sine', 70);
  } else if (key === 'hold' || key === 'freeze') {
    const corners = [-1, 1].flatMap((dx) => [-1, 1].map((dz) => [x + dx, z + dz]));
    const cells = corners.flatMap(([cx, cz]) => [0, 1, 2].map((dy) => [cx, y + dy + 0.1, cz]));
    raiseBlocks(cells, key === 'freeze' ? 'ice' : claws, seconds, trap.uid);
    tone(140, 0.4, 'triangle', 620);
  } else if (key === 'explode') {
    lookForAll({ t: 'ring', p, s: 7, d: 0.7, c: ['#ff9a3d', c[0]] });
    lookForAll({ t: 'fountain', p, s: 4, d: 1.3, c: ['#ffd83d', c[1]] });
    tone(90, 0.7, 'sawtooth', 28);
  } else if (key === 'burn') {
    lookForAll({ t: 'field', p, s: 3, d: Math.min(4, seconds), c: ['#ff6a1f', '#ffd83d'] });
  } else if (key === 'poison' || key === 'infect') {
    lookForAll({ t: 'field', p, s: 3, d: 2, c: ['#7fae3c', '#4c5f1e'] });
  } else if (key === 'pit') {
    const cells = [-1, 0, 1].flatMap((dx) =>
      [-1, 0, 1].flatMap((dz) => Array.from({ length: PIT_DEEP }, (_, i) => [x + dx, y - 0.5 - i, z + dz])),
    );
    digBlocks(cells, PIT_SECONDS, trap.uid);
    run.pitLeft = PIT_SECONDS - 0.4;
    tone(110, 0.6, 'triangle', 40);
  } else {
    lookForAll({ t: key === 'throw' ? 'fountain' : 'spikes', p, s: 2.5, d: 1.2, c });
    tone(200, 0.3, 'square', 90);
  }
}

function stepRun(run, dt) {
  const { trap, schedule } = run;
  run.creatures = run.creatures.filter((creature) => !creature.gone && inSamePlace(trap, creature));
  for (; run.next < schedule.length && schedule[run.next].at <= run.t; run.next++) {
    const step = schedule[run.next];
    showStep(run, step);
    run.suck = step.key === 'suck';
    for (const creature of run.creatures) {
      if (!creature.gone) {
        TO_CREATURE[step.key]?.(creature, run, step.seconds);
      }
    }
  }
  for (const creature of run.suck ? run.creatures : []) {
    if (!isSteady(creature, 'shove')) {
      creature.p.lerp(trap.p, 1 - Math.exp(-5 * dt));
      creature.v.set(0, 0, 0);
      creature.st.freeze = Math.max(creature.st.freeze || 0, 0.15);
    }
  }
  if (run.poisoned > 0) {
    run.poisoned -= dt;
    run.dose = (run.dose || 0) + dt;
    if (run.dose > 0.6) {
      run.creatures.forEach((creature) => {
        burst(creature.p, ['#7fae3c'], 4, 2);
        hurtCreature(creature, POISON * run.dose, null, null, 1);
      });
      run.dose = 0;
    }
  }
  if (run.pitLeft > 0) {
    run.pitLeft -= dt;
    if (run.pitLeft <= 0) {
      run.creatures
        .filter((creature) => isInPit(trap.p, creature.p))
        .forEach((creature) => leavePit(trap.p, creature));
    }
  }
  run.t += dt;
  // The last sucking in needs its time too.
  const end = schedule[schedule.length - 1].at + 1.3;
  return run.t < end || run.poisoned > 0 || run.pitLeft > 0;
}

const isInPit = (top, p) =>
  Math.abs(p.x - top.x) < 2 && Math.abs(p.z - top.z) < 2 && p.y < top.y - 0.4 && p.y > top.y - PIT_DEEP - 2;

/** Out at the edge, because the middle is still open for a moment. */
function leavePit(top, body) {
  body.p.set(top.x + 2.2, top.y + 0.6, top.z);
  body.v.set(0, 3, 0);
}

function stepHost(dt) {
  wait -= dt;
  if (traps.length && wait <= 0) {
    wait = TICK;
    const players = everyone();
    const lost = traps.filter((trap) => !isStanding(trap, players));
    traps = traps.filter((trap) => !lost.includes(trap));
    const sprung = [];
    for (const trap of traps) {
      trap.wait -= TICK;
      const isOn = (thing) => standsOn(trap, thing);
      if (
        trap.wait <= 0 &&
        (players.some((player) => isOn(player) && mayCatchPlayer(trap, player)) ||
          E.mobs.some((creature) => isOn(creature) && mayCatchCreature(trap, creature)))
      ) {
        sprung.push(trap);
      }
    }
    traps = traps.filter((trap) => !sprung.includes(trap));
    sprung.forEach((trap) => spring(trap, players));
    new Set([...lost, ...sprung].map(({ uid }) => uid)).forEach(shareWith);
  }
  runs = runs.filter((run) => stepRun(run, dt));
}

// ---- in the game of the player who is caught ----

/** What a step does to the local player. `trap` is caughtIn. */
const TO_ME = {
  hold: (trap, seconds) => (P.fx.freeze = Math.max(P.fx.freeze || 0, seconds)),
  freeze: (trap, seconds) => (P.fx.freeze = Math.max(P.fx.freeze || 0, seconds)),
  squeeze: (trap) => hurtPlayer(PLAYER_DAMAGE.squeeze, trap.cause, 'player'),
  hurt: (trap) => hurtPlayer(PLAYER_DAMAGE.hurt, trap.cause, 'player'),
  throw() {
    P.v.y = 17;
  },
  explode(trap) {
    P.v.copy(outwards(trap.p, P.p).multiplyScalar(22)).setY(9);
    hurtPlayer(PLAYER_DAMAGE.explode, trap.cause, 'player');
  },
  pit(trap) {
    P.p.copy(trap.p);
    P.v.set(0, 0, 0);
    trap.last.copy(P.p);
    trap.pitLeft = PIT_SECONDS - 0.4;
  },
  burn: (trap, seconds) => giveEffects(['burn'], seconds, trap.cause),
  poison: (trap, seconds) => giveEffects(['poison'], seconds, trap.cause),
  infect(trap) {
    if (trap.kind === 'gloom' && !trap.isPocket) {
      // The rest is the same as after ten seconds in the moss, see player/corruption.js.
      P.rot = ROT_SECONDS;
    } else {
      giveEffects(['poison', 'slow'], 5, trap.cause);
    }
  },
  slow: (trap, seconds) => giveEffects(['slow'], seconds, trap.cause),
  dizzy: (trap, seconds) => giveEffects(['dizzy'], seconds, trap.cause),
  blind: (trap, seconds) => giveEffects(['blind'], seconds, trap.cause),
};
const MOVES_ME = ['suck', 'throw', 'explode', 'pit'];

/** Nothing moves a servant, a gold statue or a ghost. */
const isOutOfReach = () => G.mode === 'spectator' || !!(P.turned || P.gold || P.sunk || P.wearer);

/** The local player has set off a trap. The energy eye gives you a moment to get away from it. */
export function beSprung({ name, kind, isPocket, p, steps }) {
  if (isSafeHeadmaster(NET.me) || isOutOfReach()) {
    return;
  }
  seeComing(name, () => {
    if (isOutOfReach()) {
      return;
    }
    say(`You stepped into ${name}\u2019s trap!`);
    const cause = `${name}\u2019s trap`;
    const spot = p.clone();
    caughtIn = {
      schedule: scheduleOf(steps),
      next: 0,
      t: 0,
      p: spot,
      cause,
      kind,
      isPocket,
      last: P.p.clone(),
      pitLeft: 0,
    };
  });
}

function stepSprung(dt) {
  const trap = caughtIn;
  if (!trap) {
    return;
  }
  if (isOutOfReach() || P.p.distanceTo(trap.last) > JUMP) {
    caughtIn = null;
    return;
  }
  for (; trap.next < trap.schedule.length && trap.schedule[trap.next].at <= trap.t; trap.next++) {
    const { key, seconds } = trap.schedule[trap.next];
    trap.suck = key === 'suck';
    if (MOVES_ME.includes(key)) {
      endRide();
      P.fly = false;
      P.fx.freeze = 0;
    }
    TO_ME[key]?.(trap, seconds);
    burst(P.p, matterOf(trap.kind).flakes, 12, 3);
    if (P.p.distanceTo(trap.last) > JUMP) {
      caughtIn = null;
      return;
    }
  }
  if (trap.suck && !P.moss) {
    P.p.lerp(trap.p, 1 - Math.exp(-5 * dt));
    P.v.set(0, 0, 0);
    P.fx.freeze = Math.max(P.fx.freeze || 0, 0.15);
  }
  if (trap.pitLeft > 0) {
    trap.pitLeft -= dt;
    if (trap.pitLeft <= 0 && isInPit(trap.p, P.p)) {
      leavePit(trap.p, P);
    }
  }
  trap.last.copy(P.p);
  trap.t += dt;
  if (trap.t > trap.schedule[trap.schedule.length - 1].at + 1.3 && !(trap.pitLeft > 0)) {
    caughtIn = null;
  }
}

export function stepOrderTraps(dt) {
  if (!NET.client) {
    stepHost(dt);
  }
  stepSprung(dt);
}
