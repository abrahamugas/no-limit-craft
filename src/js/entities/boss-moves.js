/*
 * How the nine bosses of the private dimensions fight.
 *
 * What: every dimension has a gorilla, a knight and a snapping plant, and each of the nine has powers of its own.
 *     gorillas   jump at you. What happens where they land is different. Half beaten they roar and get faster
 *       Glacier Gorilla   a shock wave (jump over it), and boulders of ice
 *       Rotback Gorilla   a cloud of spores that stays and makes you slow, and spore bombs that leave more of them
 *       Bramble Gorilla   thorns in six lines, and punches that send lines of thorns at you
 *     knights    run at you and hide behind a shield, so hit them from behind or right after they struck. Half beaten the
 *                shield breaks, and they get faster
 *       Rime Knight       a blow that freezes you, and icicles from above. Its shield bursts into splinters that fly around
 *       Gloom Knight      a wide blow, and roots that break out of the ground in a line
 *       Rose Knight       a thrust with its long lance, and a whirl of petals all around it
 *     plants     hardly walk. Half beaten they grow three helpers
 *       Frostmaw          breathes cold that freezes you, makes crystals grow under you, and spits ice
 *       Gloommaw          dives into the ground and comes up right under you, spits spore bombs, and pulls you
 *       Thornmaw          vines come out of the ground under you, another pulls you to its mouth, and it spits seeds
 * How: stepBoss() runs on the host. A boss winds up first (st.work, flag 64: arms or jaws go up), and the move comes after
 *   that, so there is time to get away. announce() then plays the move here and in every friend's game ("bossmove"), and
 *   each game decides by itself whether its own player is hit, like with shots. PLAY[move] is that part. later() waits
 *   for the part of a move that comes after a warning.
 * Exports: later, stepBoss, playBossMove, stepBossMoves, clearBossMoves, shieldFactor.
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
const PAINT = { frost: ICE, gloom: ROOT, garden: VINE };
const paintOf = (boss) => PAINT[boss.t.native];
const KNIGHTS = ['frostknight', 'gloomtyrant', 'thornknight'];

const WAVE_REACH = 7;
const WAVE_HIGH = 0.9;
const SWING_REACH = 6.5;
const RIFT_LONG = 18;
const VINE_REACH = 1.9;
/** Seconds between the ground stirring and what comes out of it, or falls there. */
const WARNING = 0.9;
const CLOUD_REACH = 2.8;
const CLOUD_SECONDS = 5;
const THRUST_LONG = 11;
const WHIRL_REACH = 5.5;
const BREATH_LONG = 13;
const CHILL_SECONDS = 1.1;
/** Nobody is frozen by a boss again before this many seconds are over. */
const CHILL_SAFE = 5;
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
export const later = (left, run) => waiting.push({ left, run });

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

function chill() {
  if (!(P.fx.chillSafe > 0)) {
    P.fx.chillSafe = CHILL_SAFE;
    P.fx.freeze = Math.max(P.fx.freeze || 0, CHILL_SECONDS);
    tone(1100, 0.3, 'sine', 300);
  }
}

const slowDown = (seconds) => {
  P.fx.slowed = Math.max(P.fx.slowed || 0, seconds);
};

const isAt = (spot, reach, high = 3) => flatDistance(P.p, spot) < reach && Math.abs(P.p.y - spot.y) < high;

/** Is the local player on the line that starts at p and goes `long` blocks along v? */
function isOnLine(p, v, long, wide) {
  const to = P.p.clone().sub(p).setY(0);
  const along = to.dot(v);
  return (
    along > 0 && along < long && to.addScaledVector(v, -along).length() < wide && Math.abs(P.p.y - p.y) < 2.5
  );
}

/** Things break out of the ground along these lines from p. Only one of them can hurt. */
function lines(boss, p, ways, long, damage) {
  for (const v of ways) {
    showLook({ t: 'spikes', p: p.toArray(), v: v.toArray(), s: long, d: 0.9, c: paintOf(boss) });
  }
  tone(80, 0.5, 'square', 40);
  later(0.35, () =>
    hurtBy(
      boss,
      damage,
      p,
      () => ways.some((v) => isOnLine(p, v, long, 1.4)),
      () => {
        P.v.y = 8;
      },
    ),
  );
}

/** Spores that stay for a while. They hurt a little, again and again, and make slow. */
function cloud(boss, spot) {
  showLook({ t: 'field', p: spot.toArray(), s: CLOUD_REACH, d: CLOUD_SECONDS, c: ROOT });
  for (let after = 0.3; after < CLOUD_SECONDS; after += 0.7) {
    later(after, () =>
      hurtBy(
        boss,
        2,
        spot,
        () => isAt(spot, CLOUD_REACH),
        () => slowDown(1),
      ),
    );
  }
}

/** The ground stirs where something is about to happen, and then `land` runs for every place. */
function warn(boss, spots, reach, land) {
  for (const spot of spots) {
    showLook({ t: 'field', p: spot.toArray(), s: reach, d: WARNING, c: paintOf(boss) });
    later(WARNING, () => land(spot));
  }
}

const around = (count) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  });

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
    showLook({ t: 'swell', p: [p.x, p.y + 2, p.z], s: 5, d: 0.7, c: paintOf(boss) });
    tone(90, 0.9, 'sawtooth', 45);
    floatWord(p, 'ROAR!');
  },
  swing(boss, p, v) {
    showLook({
      t: 'wave',
      p: [p.x, p.y + 0.6, p.z],
      v: v.toArray(),
      s: SWING_REACH,
      d: 0.35,
      c: paintOf(boss),
    });
    tone(300, 0.25, 'sawtooth', 90);
    const isInFront = () => {
      const to = P.p.clone().sub(p).setY(0);
      return (
        to.length() < SWING_REACH &&
        Math.abs(P.p.y - p.y) < 4 &&
        (to.length() < 1.5 || to.normalize().dot(v) > 0.2)
      );
    };
    hurtBy(boss, 8, p, isInFront, () => {
      if (boss.t.native === 'frost') {
        chill();
      } else {
        P.v.add(v.clone().multiplyScalar(9)).setY(6);
      }
    });
  },
  /** Roots break out of the ground along a line that runs away from the knight. */
  rift: (boss, p, v) => lines(boss, p, [v], RIFT_LONG, 6),
  /** Thorns in six directions, from where the gorilla landed. */
  star(boss, p) {
    lines(boss, p, around(6), 11, 7);
    showLook({ t: 'fountain', p: p.toArray(), s: 2.5, d: 0.6, c: VINE });
  },
  punch: (boss, p, v) => lines(boss, p, [v], 14, 5),
  rot(boss, p) {
    showLook({ t: 'ring', p: p.toArray(), s: 4, d: 0.5, c: ROOT });
    tone(60, 0.5, 'sawtooth', 30);
    hurtBy(boss, 5, p, () => isAt(p, 4) && P.p.y - p.y < WAVE_HIGH);
    cloud(boss, p);
  },
  /** Bombs fall on these places, and each leaves a cloud. */
  spores(boss, p, v, spots) {
    warn(boss, spots, CLOUD_REACH, (spot) => {
      showLook({ t: 'fountain', p: spot.toArray(), s: 2, d: 0.6, c: ROOT });
      hurtBy(boss, 4, spot, () => isAt(spot, CLOUD_REACH));
      cloud(boss, spot);
    });
  },
  hail(boss, p, v, spots) {
    for (const spot of spots) {
      showLook({ t: 'rain', p: spot.toArray(), s: VINE_REACH, d: WARNING + 0.4, c: ICE });
    }
    warn(boss, spots, VINE_REACH, (spot) => hurtBy(boss, 6, spot, () => isAt(spot, VINE_REACH)));
    tone(1200, 0.5, 'sine', 500);
  },
  /** The ice shield breaks, and its splinters fly in all directions. */
  shatter(boss, p) {
    PLAY.crack(boss, p);
    const from = p.clone();
    from.y += 1.5;
    for (const way of around(14)) {
      shoot(from, way.setY(0.12).normalize(), 15, {
        dmg: 5,
        col: '#bdf1ff',
        mob: 1,
        by: 'the ' + boss.t.n,
        from: boss,
        size: 1.6,
      });
    }
  },
  thrust(boss, p, v) {
    showLook({ t: 'beam', p: [p.x, p.y + 1.6, p.z], v: v.toArray(), s: THRUST_LONG, d: 0.35, c: VINE });
    tone(500, 0.2, 'sawtooth', 120);
    hurtBy(
      boss,
      8,
      p,
      () => isOnLine(p, v, THRUST_LONG, 1.2),
      () => P.v.add(v.clone().multiplyScalar(14)).setY(5),
    );
  },
  whirl(boss, p) {
    showLook({ t: 'swirl', p: p.toArray(), s: WHIRL_REACH, d: 1.2, c: ['#d63a68', '#f7b3cd', '#ffd75e'] });
    tone(420, 0.8, 'triangle', 700);
    for (const after of [0.25, 0.75]) {
      later(after, () =>
        hurtBy(
          boss,
          4,
          boss.p,
          () => isAt(boss.p, WHIRL_REACH),
          () => P.v.copy(towards(boss.p, P.p).multiplyScalar(9)).setY(6),
        ),
      );
    }
  },
  breath(boss, p, v) {
    showLook({ t: 'cone', p: [p.x, p.y + 2.6, p.z], v: [v.x, -0.12, v.z], s: BREATH_LONG, d: 0.8, c: ICE });
    tone(700, 0.8, 'sine', 200);
    const isInIt = () => {
      const to = P.p.clone().sub(p);
      const far = Math.hypot(to.x, to.z);
      return far < BREATH_LONG && Math.abs(to.y) < 5 && (far < 2 || to.setY(0).normalize().dot(v) > 0.85);
    };
    later(0.25, () => hurtBy(boss, 4, p, isInIt, chill));
  },
  /** It is gone, and the ground stirs where it comes up. The host moves it there. */
  dive(boss, p, v, spots) {
    showLook({ t: 'fountain', p: p.toArray(), s: 3, d: 0.7, c: ROOT });
    tone(90, 0.8, 'square', 40);
    warn(boss, spots.slice(0, 1), 3, (spot) => {
      showLook({ t: 'fountain', p: spot.toArray(), s: 4, d: 0.8, c: ROOT });
      tone(60, 0.5, 'sawtooth', 160);
      hurtBy(
        boss,
        9,
        spot,
        () => isAt(spot, 3),
        () => {
          P.v.y = 14;
        },
      );
    });
  },
  crack(boss, p) {
    burst(p.clone().setY(p.y + 2), paintOf(boss), 40, 8);
    tone(700, 0.4, 'square', 120);
    floatWord(p, 'My shield!');
  },
  /** Whoever is still there after the warning is caught: by vines, or by crystals. */
  vines(boss, p, v, spots) {
    warn(boss, spots, VINE_REACH, (spot) => {
      showLook({ t: 'fountain', p: spot.toArray(), s: VINE_REACH * 1.4, d: 0.8, c: paintOf(boss) });
      hurtBy(
        boss,
        6,
        spot,
        () => isAt(spot, VINE_REACH),
        () => slowDown(1.5),
      );
    });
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
        c: paintOf(boss),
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
        col: NATIVES[boss.t.native].spit,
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

/** Where everybody in reach stands, and `more` places around the first of them. */
function spotsNear(boss, prey, players, more) {
  const spots = near(boss, players, PULL_REACH + 6).map(({ p }) => p.clone());
  const [first = prey.p] = spots;
  for (let i = 0; i < more; i++) {
    spots.push(first.clone().add(new THREE.Vector3(rnd(-5, 5), 0, rnd(-5, 5))));
  }
  return spots.slice(0, 8);
}

/** The moves that several of them have: [seconds of wind-up, what happens then]. */
const jump = (landing) => [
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
    boss.jump = { goal: prey.p.clone().addScaledVector(way, -3), speed, air: 0, landing };
  },
];
const throwAt = (move, high, windUp = 0.7) => [
  windUp,
  (boss, prey) => announce(boss, move, aimAt(boss, prey, high)),
];
const onSpots = (move, more, windUp = 0.6) => [
  windUp,
  (boss, prey, players) => announce(boss, move, undefined, spotsNear(boss, prey, players, more)),
];
const strike = (move) => [
  0.55,
  (boss, prey) => {
    announce(boss, move, towards(boss.p, prey.p));
    boss.st.rise = OPEN_SECONDS;
  },
];
/** The knight runs, and then does `blow` (see stepBoss). */
const charge = [
  0.45,
  (boss) => {
    boss.st.rush = 1.5;
  },
];
const pull = [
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
];

const getFaster = (move) => (boss) => {
  boss.fast = 1.5;
  announce(boss, move);
};
const growHelpers = (boss, callForHelp) => callForHelp(boss);
/** Close: `blow`. Far: run there, and every second time `far`. */
const knightPicks = (blow, far) => (boss, away) =>
  away < 5.5 ? blow : boss.last === 'charge' ? far : 'charge';

/**
 * What each boss does. `next` picks the move by how far away the prey is, `do` are the moves, and `half` happens once when
 * it is half beaten. `blow` is what a knight does at the end of its run.
 */
const FIGHTS = {
  frosttyrant: {
    pause: 1.8,
    next: (boss, far) => (far > 16 || boss.turn % 3 === 2 ? 'boulder' : 'jump'),
    do: { jump: jump('slam'), boulder: throwAt('boulder', 3.6, 0.8) },
    half: getFaster('roar'),
  },
  gloomape: {
    pause: 2,
    next: (boss, far) => (far > 16 || boss.turn % 2 ? 'spores' : 'jump'),
    do: { jump: jump('rot'), spores: onSpots('spores', 2) },
    half: getFaster('roar'),
  },
  thornape: {
    pause: 1.6,
    next: (boss, far) => (far > 14 || boss.turn % 3 ? 'punches' : 'jump'),
    do: {
      jump: jump('star'),
      punches: [
        0.6,
        (boss, prey) => {
          // Three in a row, and each is aimed again.
          for (const after of [0, 0.45, 0.9]) {
            later(after + 0.01, () => {
              if (!boss.gone) {
                announce(boss, 'punch', towards(boss.p, prey.p));
              }
            });
          }
        },
      ],
    },
    half: getFaster('roar'),
  },
  frostknight: {
    pause: 1.7,
    blow: 'swing',
    next: knightPicks('swing', 'hail'),
    do: { swing: strike('swing'), charge, hail: onSpots('hail', 4, 0.8) },
    half: getFaster('shatter'),
  },
  gloomtyrant: {
    pause: 1.6,
    blow: 'swing',
    next: knightPicks('swing', 'rift'),
    do: { swing: strike('swing'), charge, rift: strike('rift') },
    half: getFaster('crack'),
  },
  thornknight: {
    pause: 1.4,
    blow: 'whirl',
    next: (boss, far) => (far < 4.5 ? 'whirl' : far < 10 || boss.last === 'charge' ? 'thrust' : 'charge'),
    do: { whirl: strike('whirl'), charge, thrust: strike('thrust') },
    half: getFaster('crack'),
  },
  frostmaw: {
    pause: 1.6,
    next: (boss, far) =>
      far < 12 && boss.turn % 2 === 0 ? 'breath' : boss.turn % 4 === 1 ? 'vines' : 'seeds',
    do: {
      breath: [0.8, (boss, prey) => announce(boss, 'breath', towards(boss.p, prey.p))],
      vines: onSpots('vines', 4),
      seeds: throwAt('seeds', 3.4),
    },
    half: growHelpers,
  },
  gloommaw: {
    pause: 1.9,
    next: (boss, far) => (boss.turn % 3 === 0 ? 'dive' : far > 7 && boss.turn % 3 === 2 ? 'pull' : 'spores'),
    do: {
      dive: [
        0.5,
        (boss, prey) => {
          const { home, lair } = boss;
          // It never leaves its hall, and comes up on the floor.
          const isInside = !home || flatDistance(prey.p, home) < lair.r;
          const spot = (isInside ? prey.p : home).clone().setY(boss.p.y);
          announce(boss, 'dive', undefined, [spot]);
          later(WARNING, () => {
            if (!boss.gone) {
              boss.p.copy(spot);
              boss.st.rise = 0.6;
            }
          });
        },
      ],
      spores: onSpots('spores', 1),
      pull,
    },
    half: growHelpers,
  },
  thorntyrant: {
    pause: 1.7,
    next: (boss, far) => (boss.turn % 3 === 0 ? 'vines' : far > 6 && boss.turn % 3 === 1 ? 'pull' : 'seeds'),
    do: { vines: onSpots('vines', 3, 0.5), pull, seeds: throwAt('seeds', 3.4, 0.6) },
    half: growHelpers,
  },
};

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
      announce(boss, boss.jump.landing);
      boss.jump = null;
      boss.cd = fight.pause / (boss.fast || 1);
    }
    return;
  }
  if (status.rush > 0) {
    // The knight runs, and swings when it is there or out of breath.
    plan.speed *= 3.4;
    if (flatDistance(boss.p, prey.p) < 4 || status.rush < 0.1) {
      status.rush = 0;
      announce(boss, fight.blow, towards(boss.p, prey.p));
      status.rise = OPEN_SECONDS;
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
    if (boss.move !== fight.blow) {
      boss.last = boss.move;
    }
    [status.work] = fight.do[boss.move];
  }
}

/**
 * Host: how much of a hit gets through. A knight's shield stops most of what comes from the front, until it just struck
 * or is half beaten. direction is the way the hit goes.
 */
export function shieldFactor(creature, direction) {
  if (!KNIGHTS.includes(creature.k) || !direction || isHalfBeaten(creature)) {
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
