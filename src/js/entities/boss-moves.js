/*
 * How the three bosses of the private dimensions fight.
 *
 * What: every boss has moves of its own, and something that changes when it is half beaten.
 *     Glacier Gorilla   jumps at you and makes a shock wave where it lands (jump over it), and throws boulders of ice.
 *                       Half beaten it beats its chest and gets faster.
 *     Gloom Knight      hides behind its shield, so hit it from behind or right after it struck. It runs at you, swings its
 *                       sword in a wide circle in front, and makes roots break out of the ground in a line.
 *                       Half beaten its shield breaks, and it gets faster.
 *     Thornmaw          hardly walks. Its vines come out of the ground under you, pull you to its mouth, or it spits seeds.
 *                       Half beaten it grows three helpers.
 * How: stepBoss() runs on the host. A boss winds up first (st.work, flag 64: arms or jaws go up), and the move comes after
 *   that, so there is time to get away. announce() then plays the move here and in every friend's game ("bossmove"), and
 *   each game decides by itself whether its own player is hit, like with shots. PLAY[move] is that part. later() waits
 *   for the part of a move that comes after a warning.
 * Exports: stepBoss, playBossMove, stepBossMoves, clearBossMoves, shieldFactor.
 * Careful: a move that hurts goes through hurtBy(), or the energy eye wouldn't see it coming. Messages are from the host but
 *   the numbers in them are checked in net/native-messages.js.
 */
import { clamp, rnd } from '../core/utils.js';
import { P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { NATIVES } from '../data/natives.js';
import { netSend } from '../net/link.js';
import { seeComing } from '../player/eye.js';
import { hurtPlayer } from '../player/status.js';
import { cutsOff } from '../world/private-space.js';
import { burst, floatWord } from './particles.js';
import { showLook } from './power-looks.js';
import { shoot } from './projectiles.js';

const ICE = ['#e9fbff', '#8fdcf5'];
const ROOT = ['#8a9a35', '#5a3f2c', '#ffb84a'];
const VINE = ['#5c9a35', '#3f6826', '#d63a68'];

const WAVE_REACH = 7;
const WAVE_HIGH = 0.9;
const SWING_REACH = 6.5;
const RIFT_LONG = 18;
const VINE_REACH = 1.9;
const VINE_WARNING = 0.9;
const PULL_REACH = 24;
const DRAG_SECONDS = 1;
const DRAG_SPEED = 15;
/** Seconds that the shield stays down after a strike. */
const OPEN_SECONDS = 2;
const FROM_THE_FRONT = 0.15;
const GRAVITY = 24;

/** Parts of moves that are still to come: { left seconds, run }. */
let waiting = [];
/** The vine that has hold of the local player: { boss, left seconds }, or null. */
let drag = null;
const later = (left, run) => waiting.push({ left, run });

/** Every frame, in every game. */
export function stepBossMoves(dt) {
  if (drag) {
    drag.left -= dt;
    if (drag.left <= 0 || drag.boss.gone || P.hp <= 0 || flatDistance(P.p, drag.boss.p) < 3.5) {
      drag = null;
    } else {
      const { y } = P.v;
      P.v.copy(towards(P.p, drag.boss.p).multiplyScalar(DRAG_SPEED)).setY(y);
    }
  }
  if (!waiting.length) {
    return;
  }
  const due = [];
  waiting = waiting.filter((entry) => {
    entry.left -= dt;
    if (entry.left <= 0) {
      due.push(entry);
    }
    return entry.left > 0;
  });
  due.forEach(({ run }) => run());
}

export function clearBossMoves() {
  waiting = [];
  drag = null;
}

// ---- what a move does in each game ----

const isHalfBeaten = (boss) => boss.hp < boss.t.hp / 2;
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Hurt the local player if isHit(), and then do something else to them. */
function hurtBy(boss, damage, p, isHit, then) {
  const hits = () => !boss.gone && !cutsOff(p, P.p) && isHit();
  if (!hits()) {
    return;
  }
  seeComing(
    boss.t.n,
    () => {
      hurtPlayer(damage, 'the ' + boss.t.n, 'hit', boss);
      then?.();
    },
    { p: p.clone(), isHit: hits },
  );
}

/** Each gets the boss, where the move is, which way, and a list of places. */
const PLAY = {
  /** The gorilla lands. The wave stays low, so whoever jumps in time is not hurt. */
  slam(boss, p) {
    showLook({ t: 'ring', p: p.toArray(), s: WAVE_REACH, d: 0.7, c: ICE });
    showLook({ t: 'fountain', p: p.toArray(), s: 2.5, d: 0.6, c: ICE });
    tone(60, 0.5, 'sawtooth', 30);
    hurtBy(
      boss,
      7,
      p,
      () => flatDistance(P.p, p) < WAVE_REACH && Math.abs(P.p.y - p.y) < 3 && P.p.y - p.y < WAVE_HIGH,
      () => {
        P.v.y = 9;
      },
    );
  },
  boulder(boss, p, v) {
    const from = p.clone();
    from.y += 3.6;
    shoot(from, v, 19, { dmg: 8, col: '#bdf1ff', mob: 1, by: 'the ' + boss.t.n, from: boss, size: 6 });
    tone(120, 0.3, 'triangle', 60);
  },
  roar(boss, p) {
    showLook({ t: 'swell', p: [p.x, p.y + 2, p.z], s: 5, d: 0.7, c: ICE });
    tone(90, 0.9, 'sawtooth', 45);
    floatWord(p, 'ROAR!');
  },
  swing(boss, p, v) {
    showLook({ t: 'wave', p: [p.x, p.y + 0.6, p.z], v: v.toArray(), s: SWING_REACH, d: 0.35, c: ROOT });
    tone(300, 0.25, 'sawtooth', 90);
    const isInFront = () => {
      const to = P.p.clone().sub(p).setY(0);
      return (
        to.length() < SWING_REACH &&
        Math.abs(P.p.y - p.y) < 4 &&
        (to.length() < 1.5 || to.normalize().dot(v) > 0.2)
      );
    };
    hurtBy(boss, 8, p, isInFront, () => P.v.add(v.clone().multiplyScalar(9)).setY(6));
  },
  /** Roots break out of the ground along a line that runs away from the knight. */
  rift(boss, p, v) {
    showLook({ t: 'spikes', p: p.toArray(), v: v.toArray(), s: RIFT_LONG, d: 0.9, c: ROOT });
    tone(80, 0.5, 'square', 40);
    later(0.35, () =>
      hurtBy(
        boss,
        6,
        p,
        () => {
          const to = P.p.clone().sub(p).setY(0);
          const along = to.dot(v);
          return (
            along > 0 &&
            along < RIFT_LONG &&
            to.addScaledVector(v, -along).length() < 1.4 &&
            Math.abs(P.p.y - p.y) < 2.5
          );
        },
        () => {
          P.v.y = 8;
        },
      ),
    );
  },
  crack(boss, p) {
    burst(p.clone().setY(p.y + 2), ROOT, 40, 8);
    tone(700, 0.4, 'square', 120);
    floatWord(p, 'My shield!');
  },
  /** The ground stirs first. Whoever is still there after that is caught. */
  vines(boss, p, v, spots) {
    for (const spot of spots) {
      showLook({ t: 'field', p: spot.toArray(), s: VINE_REACH, d: VINE_WARNING, c: VINE });
      later(VINE_WARNING, () => {
        showLook({ t: 'fountain', p: spot.toArray(), s: VINE_REACH * 1.4, d: 0.8, c: VINE });
        hurtBy(
          boss,
          6,
          spot,
          () => flatDistance(P.p, spot) < VINE_REACH && Math.abs(P.p.y - spot.y) < 3,
          () => {
            P.fx.slowed = Math.max(P.fx.slowed || 0, 1.5);
          },
        );
      });
    }
    tone(140, 0.4, 'triangle', 70);
  },
  /** A vine for everybody in reach who can be seen, towards its mouth. */
  pull(boss, p, v, spots) {
    for (const spot of spots) {
      const to = spot.clone().sub(p);
      showLook({
        t: 'beam',
        p: [p.x, p.y + 1.2, p.z],
        v: to.clone().normalize().toArray(),
        s: to.length(),
        d: 0.5,
        c: VINE,
      });
    }
    tone(200, 0.4, 'sawtooth', 420);
    const isCaught = () => spots.some((spot) => spot.distanceTo(P.p) < 2.2);
    hurtBy(boss, 2, p, isCaught, () => {
      P.v.y = 6;
      drag = { boss, left: DRAG_SECONDS };
    });
  },
  seeds(boss, p, v) {
    const from = p.clone();
    from.y += 3.4;
    for (let i = -2; i <= 2; i++) {
      shoot(from, v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.2), 16, {
        dmg: 5,
        col: NATIVES.garden.spit,
        mob: 1,
        by: 'the ' + boss.t.n,
        from: boss,
        size: 2,
      });
    }
    tone(260, 0.2, 'triangle', 130);
  },
};

/** Play one move of a boss in this game. p, v and spots are vectors. */
export function playBossMove(boss, move, p, v, spots) {
  if (Object.hasOwn(PLAY, move)) {
    PLAY[move](boss, p, v, spots);
  }
}

const rounded = (vector) => vector.toArray().map((value) => +value.toFixed(2));

/** Host: play it here and tell every friend. */
function announce(boss, move, v = new THREE.Vector3(0, 0, 1), spots = []) {
  const p = boss.p.clone();
  playBossMove(boss, move, p, v, spots);
  netSend({ k: 'bossmove', i: boss.id, m: move, p: rounded(p), v: rounded(v), l: spots.map(rounded) });
}

// ---- what the host decides ----

const towards = (from, to) => {
  const way = to.clone().sub(from).setY(0);
  return way.lengthSq() ? way.normalize() : new THREE.Vector3(0, 0, 1);
};

/** From a bit above its shoulders to the chest of the prey, a little up because shots fall. */
function aimAt(boss, prey, high) {
  const from = boss.p.clone();
  from.y += high;
  const way = prey.p.clone();
  way.y += 1.1 + from.distanceTo(prey.p) * 0.11;
  return way.sub(from).normalize();
}

const near = (boss, players, reach) =>
  players.filter(({ target, p }) => target && p.distanceTo(boss.p) < reach && Math.abs(p.y - boss.p.y) < 10);

/**
 * What each boss does when its wind-up is over. `next` picks the move by how far away the prey is, `do` are the moves:
 * [seconds of wind-up, what happens then].
 */
const FIGHTS = {
  frosttyrant: {
    pause: 1.8,
    next: (boss, far) => (far > 16 || boss.turn % 3 === 2 ? 'boulder' : 'jump'),
    do: {
      jump: [
        0.6,
        (boss, prey) => {
          const seconds = 1.05;
          // It lands right in front of you, not on top.
          const way = towards(boss.p, prey.p);
          const speed = clamp((flatDistance(boss.p, prey.p) - 3) / seconds, 0, 15);
          boss.v
            .copy(way)
            .multiplyScalar(speed)
            .setY((GRAVITY * seconds) / 2);
          boss.jump = { goal: prey.p.clone().addScaledVector(way, -3), speed, air: 0 };
        },
      ],
      boulder: [0.8, (boss, prey) => announce(boss, 'boulder', aimAt(boss, prey, 3.6))],
    },
    half: (boss) => {
      boss.fast = 1.5;
      announce(boss, 'roar');
    },
  },
  gloomtyrant: {
    pause: 1.6,
    next: (boss, far) => (far < 5.5 ? 'swing' : boss.last === 'charge' ? 'rift' : 'charge'),
    do: {
      swing: [0.55, (boss, prey) => strike(boss, prey)],
      charge: [
        0.45,
        (boss) => {
          boss.st.rush = 1.5;
        },
      ],
      rift: [
        0.8,
        (boss, prey) => {
          announce(boss, 'rift', towards(boss.p, prey.p));
          boss.st.rise = OPEN_SECONDS;
        },
      ],
    },
    half: (boss) => {
      boss.fast = 1.6;
      announce(boss, 'crack');
    },
  },
  thorntyrant: {
    pause: 1.7,
    next: (boss, far) => (boss.turn % 3 === 0 ? 'vines' : far > 6 && boss.turn % 3 === 1 ? 'pull' : 'seeds'),
    do: {
      vines: [
        0.5,
        (boss, prey, players) => {
          const spots = near(boss, players, PULL_REACH + 6).map(({ p }) => p.clone());
          const [first = prey.p] = spots;
          for (let i = 0; i < 3; i++) {
            spots.push(first.clone().add(new THREE.Vector3(rnd(-5, 5), 0, rnd(-5, 5))));
          }
          announce(boss, 'vines', undefined, spots.slice(0, 8));
        },
      ],
      pull: [
        0.7,
        (boss, prey, players) =>
          announce(
            boss,
            'pull',
            undefined,
            near(boss, players, PULL_REACH)
              .slice(0, 8)
              .map(({ p }) => p.clone()),
          ),
      ],
      seeds: [0.6, (boss, prey) => announce(boss, 'seeds', aimAt(boss, prey, 3.4))],
    },
    half: (boss, callForHelp) => callForHelp(boss),
  },
};

function strike(boss, prey) {
  announce(boss, 'swing', towards(boss.p, prey.p));
  boss.st.rise = OPEN_SECONDS;
}

/** Host, every frame while a boss has somebody in sight. Fills in plan.goal, plan.speed and plan.stop. */
export function stepBoss(boss, prey, players, plan, callForHelp) {
  const fight = FIGHTS[boss.k];
  const status = boss.st;
  plan.goal = prey.p;
  plan.stop = 1.6;
  if (!boss.called && isHalfBeaten(boss)) {
    boss.called = true;
    fight.half(boss, callForHelp);
  }
  if (boss.jump) {
    plan.goal = boss.jump.goal;
    plan.speed = boss.jump.speed;
    plan.stop = 0.3;
    boss.jump.air += 1;
    if (boss.ground && boss.jump.air > 3) {
      boss.jump = null;
      announce(boss, 'slam');
      boss.cd = fight.pause / (boss.fast || 1);
    }
    return;
  }
  if (status.rush > 0) {
    // The knight runs, and swings when it is there or out of breath.
    plan.speed *= 3.4;
    if (flatDistance(boss.p, prey.p) < 4 || status.rush < 0.1) {
      status.rush = 0;
      strike(boss, prey);
      boss.cd = fight.pause / (boss.fast || 1);
    }
    return;
  }
  if (boss.move) {
    // It turns towards you but stands still.
    plan.speed *= 0.05;
    if (!(status.work > 0)) {
      const [, run] = fight.do[boss.move];
      boss.move = '';
      boss.cd = fight.pause / (boss.fast || 1);
      run(boss, prey, players);
    }
    return;
  }
  if (boss.cd <= 0) {
    boss.turn = (boss.turn ?? -1) + 1;
    boss.move = fight.next(boss, flatDistance(boss.p, prey.p));
    if (boss.move !== 'swing') {
      boss.last = boss.move;
    }
    [status.work] = fight.do[boss.move];
  }
}

/**
 * Host: how much of a hit gets through. The knight's shield stops most of what comes from the front, until it just struck
 * or is half beaten. direction is the way the hit goes.
 */
export function shieldFactor(creature, direction) {
  if (creature.k !== 'gloomtyrant' || !direction || isHalfBeaten(creature)) {
    return 1;
  }
  const { rise, work, freeze } = creature.st;
  const facing = new THREE.Vector3(Math.sin(creature.yaw), 0, Math.cos(creature.yaw));
  if (rise > 0 || work > 0 || freeze > 0 || facing.dot(direction) > -0.2) {
    return 1;
  }
  if (!(creature.st.clonk > 0)) {
    creature.st.clonk = 1;
    floatWord(creature.p, 'clang!');
  }
  tone(900, 0.08, 'square', 500);
  return FROM_THE_FRONT;
}
