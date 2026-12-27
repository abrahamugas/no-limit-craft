/*
 * Battling a teacher.
 *
 * What: a friendly battle in the classroom, only when you ask for one. Winning gives a level to the power that you
 *   used the most.
 * How: startDuel(teacher) turns the teacher's record into E.duel.foe, which has the same fields as a creature, so that
 *   moves, arrows and punches find it through targets() in entities/creatures.js. Hits on it come to hitFoe().
 *   Both sides have battle health of their own: yours is E.duel.hp, 0 to 20, whatever the game mode, so nobody is
 *   ever knocked out by a teacher. Health bars are in ui/duel-hud.js, attacks in player/duel-attacks.js.
 *     toughness   health is 30, plus 14 for each level of your power and 12 for each battle you won against
 *                 this teacher (counted up to 20). Hits and speed grow with the same two numbers.
 *     powers      only moves do full damage. Weapons, punches and suits do a quarter, because this is a power class.
 *                 Sparkstone is the exception: one hit wins.
 *     effects     freeze, spin and the like stop the teacher for a moment, but not twice in a row.
 *     winning     the power used most gains a level. At level 10, and for powers from fruit or a copied player,
 *                 the win only counts for the teacher, who is tougher next time.
 *     losing      costs nothing. You get some points for your power and can ask again at once.
 *   It ends without a winner when you leave the classroom or after four minutes.
 * Exports: startDuel, stopDuel, stepDuel, duelDanger, hitFoe, noteUse, winsAgainst, foeHealth, cleanWins.
 * Careful: everything here happens in the player's own game, also for friends of a host; nothing is sent except the
 *   looks. P.wins is saved with the world like P.powers. stopDuel() must run when the player leaves the world.
 */
import { clamp, pick, rnd } from '../core/utils.js';
import { G, P, E } from '../core/state.js';
import { tone } from '../core/audio.js';
import { netSend } from '../net/link.js';
import { CLASSES, classColors } from '../data/classes.js';
import { MAX_LEVEL, powerInfo } from '../data/powers.js';
import { BEATS_ALL } from '../data/weapons.js';
import { moveAndSlide } from '../entities/physics.js';
import { burst, floatWord, CONFETTI } from '../entities/particles.js';
import { showLook } from '../entities/power-looks.js';
import { say } from '../ui/log.js';
import { activePower, findPower, gainXp, hasPower, levelUp } from './abilities.js';
import { isCloaked, wornSuit } from './body.js';
import { stopCasting } from './casting.js';
import { stopChallenge } from './challenges.js';
import { ATTACKS } from './duel-attacks.js';
import { shadowFactor, woundFactor } from './effects.js';
import { sidestep } from './eye.js';

/** Styles of player/duel-attacks.js that don't hurt. */
const HARMLESS = ['heal', 'shield'];
const HEALTH = 20;
const TIME = 240;
const COUNTDOWN = 3;
const MOST_WINS = 20;
const LOSING_POINTS = 10;
const WITHOUT_POWER = 0.25;
const STUNS = ['freeze', 'spin', 'dance', 'tickle', 'launch', 'bounce', 'scare', 'charm', 'shrink', 'morph'];
const WIN_WORDS = [
  'Well fought! I felt that one.',
  'Excellent. I will have to practise tonight.',
  'That was no luck. That was you.',
];
const LOSE_WORDS = [
  'Good try! Watch for the marked floor, and keep moving.',
  'Nearly. Use a move, step aside, then use the next one.',
  'Brave! Catch your breath and ask me again.',
];

export const winsAgainst = (entry) => P.wins[entry.key] || 0;
const counted = (entry) => Math.min(MOST_WINS, winsAgainst(entry));
export const foeHealth = (entry, level) => 30 + 14 * level + 12 * counted(entry);

/** Check saved wins: { class key: how many }. */
export const cleanWins = (saved) =>
  Object.fromEntries(
    CLASSES.map(({ key }) => [key, clamp(Math.floor(+saved?.[key]) || 0, 0, 9999)]).filter(
      ([, count]) => count,
    ),
  );

const inRoom = ({ box, y }, p, margin = 0) =>
  p.x > box[0] - margin &&
  p.x < box[2] + margin &&
  p.z > box[1] - margin &&
  p.z < box[3] + margin &&
  Math.abs(p.y - y) < 8;

/** Returns the message to show. */
export function startDuel(teacher) {
  const { entry, spot } = teacher;
  const owned = activePower();
  if (G.role === 'visitor' || G.mode === 'spectator') {
    return G.role === 'visitor' ? 'Visitors can only open doors.' : 'Ghosts can\u2019t battle.';
  }
  if (!owned) {
    return `${entry.who}: You need a power for that. Choose one at the front desk, or eat a power fruit.`;
  }
  stopDuel();
  stopChallenge();
  // Ends moves that are still going, and forgets the places that Rewind could go back to.
  stopCasting();
  const { level } = owned;
  const max = foeHealth(entry, level);
  const foe = Object.assign(teacher, {
    foe: true,
    id: -1 - teacher.index,
    k: 'teacher',
    t: { n: entry.who, s: 1.1, hos: 0 },
    s: 1,
    st: {},
    owner: 0,
    flags: 0,
    gone: false,
    hp: max,
    max,
    floor: spot.y,
  });
  P.p.set(spot.x, spot.y + 0.1, spot.z - 9 * spot.way);
  P.v.set(0, 0, 0);
  P.yaw = spot.way > 0 ? 0 : Math.PI;
  P.pitch = 0;
  const duel = {
    foe,
    entry,
    spot,
    hp: HEALTH,
    left: TIME,
    countdown: COUNTDOWN,
    wait: 0.4,
    uses: new Map(),
    going: [],
    attack: null,
    side: 1,
    damage: 2.2 + level * 0.22 + counted(entry) * 0.2,
    pause: Math.max(1, 2.5 - level * 0.08 - counted(entry) * 0.05),
    speed: 3.6 + level * 0.12,
  };
  duel.fight = makeFight(duel);
  E.duel = duel;
  return `${entry.who}: ${pick(['Ready when you are.', 'Show me what you have learned.', 'No holding back!'])}`;
}

/** Back to the desk, without a winner. */
export function stopDuel() {
  const { duel } = E;
  if (!duel) {
    return;
  }
  E.duel = null;
  const { foe } = duel;
  foe.gone = true;
  foe.foe = false;
  foe.st = {};
  foe.v.set(0, 0, 0);
  foe.p.set(foe.spot.teacher.x, foe.spot.teacher.y, foe.spot.teacher.z);
  E.shots.filter((shot) => shot.onPlayer).forEach((shot) => (shot.l = 0));
}

/** The power `owned` was used in this battle. */
export function noteUse(owned) {
  E.duel?.uses.set(owned, (E.duel.uses.get(owned) || 0) + 1);
}

/** The power that gets the level: used most, still owned, and one that can grow. */
function bestPower({ uses }) {
  const mine = [...uses].filter(([owned]) => P.powers.includes(owned));
  mine.sort((a, b) => b[1] - a[1]);
  return (mine.find(([owned]) => !owned.left && owned.from !== 'mimic') || mine[0])?.[0] || null;
}

function finish(won) {
  const { duel } = E;
  const { entry, foe } = duel;
  const owned = bestPower(duel);
  burst(foe.p, won ? CONFETTI : [classColors(entry)[0], '#ffffff'], won ? 60 : 20, 7);
  stopDuel();
  say(`${entry.who}: ${pick(won ? WIN_WORDS : LOSE_WORDS)}`);
  if (!won) {
    if (owned) {
      gainXp(owned, LOSING_POINTS);
    }
    tone(300, 0.6, 'triangle', 140);
    return;
  }
  P.wins[entry.key] = winsAgainst(entry) + 1;
  tone(520, 0.6, 'triangle', 1040);
  if (!owned) {
    say('You won without using a power, so none of them grew. Use Z, X and C next time.');
  } else if (owned.left || owned.from === 'mimic') {
    say('You won! Borrowed powers don\u2019t grow, so nothing got a level.');
  } else if (owned.level >= MAX_LEVEL) {
    say(`You won! ${powerInfo(owned).n} is already at full strength.`);
  } else {
    levelUp(owned);
  }
}

/** Something the player did hit the teacher. `byPower`: true for a move, 'form' for a shape taken with Mimic. */
export function hitFoe(damage, effect, direction, byPower) {
  const { duel } = E;
  if (!duel || duel.countdown > 0) {
    return;
  }
  const { foe } = duel;
  const mimic = byPower === 'form' && findPower({ key: 'mimic' });
  if (mimic) {
    noteUse(mimic);
  }
  const share = (byPower ? 1 : WITHOUT_POWER) * (foe.st.shield > 0 ? 0.25 : 1);
  foe.hp = BEATS_ALL.includes(effect) ? 0 : foe.hp - damage * share;
  if (direction) {
    const push = effect === 'shove' ? 10 : damage > 0 ? 3 : 0;
    foe.v.x += direction.x * push;
    foe.v.z += direction.z * push;
  }
  if (effect === 'fire' && byPower) {
    foe.st.fire = 2;
  }
  if (STUNS.includes(effect) && byPower && !(foe.st.steady > 0)) {
    foe.st.stun = 1.3;
    foe.st.steady = 5;
    duel.attack = null;
    floatWord(foe.p, 'whoa!');
  }
  if (effect === 'launch' || effect === 'bounce') {
    foe.v.y = Math.max(foe.v.y, 8);
  }
  if (damage > 0) {
    burst(foe.p.clone().setY(foe.p.y + 1), CONFETTI, 4, 2.5);
  }
  if (foe.hp <= 0) {
    finish(true);
  }
}

/**
 * An attack of the teacher that the energy eye should show, as { name, key }, or null. The key stays the same during
 * one attack. An attack that marks its place or its way first is shown then, a wave when it rolls. Thrown shots are
 * seen by the eye itself.
 */
export function duelDanger() {
  const { duel } = E;
  if (!duel || duel.countdown > 0) {
    return null;
  }
  const { attack, going } = duel;
  if (attack && ATTACKS[attack.style].warn && !HARMLESS.includes(attack.style)) {
    duel.shown = { name: attack.name, key: attack };
    return duel.shown;
  }
  if (attack) {
    duel.shown = { name: attack.name, key: null };
  }
  return going.length && duel.shown ? { name: duel.shown.name, key: duel.shown.key || going[0] } : null;
}

function hurt(amount) {
  const { duel } = E;
  if (!duel || P.fx.safe > 0 || sidestep({ foe: true }, duel.entry.who, { alone: true })) {
    return;
  }
  duel.hp -=
    amount *
    (1 - (wornSuit()?.def || 0)) *
    (hasPower('tough') ? 0.5 : 1) *
    woundFactor() *
    (duel.entry.key === 'shadow' ? shadowFactor() : 1);
  P.fx.safe = 0.5;
  P.fx.red = 0.35;
  tone(160, 0.2, 'sawtooth', 70);
}

function makeFight(duel) {
  const colors = classColors(duel.entry);
  const rounded = (vector, digits) =>
    (Array.isArray(vector) ? vector : vector.toArray()).map((value) => +value.toFixed(digits));
  return {
    foe: duel.foe,
    damage: duel.damage,
    hurt,
    colors,
    look(t, p, { v = [0, 0, 1], s = 3, d = 0.6, follow } = {}) {
      const look = { t, p: rounded(p, 1), v: rounded(v, 2), s, d, c: colors };
      showLook(look, follow, true);
      netSend({ k: 'look', ...look });
    },
    every: (seconds, step) => duel.going.push({ left: seconds, age: 0, step }),
  };
}

function stepAttack(duel, dt) {
  const { foe, entry, fight } = duel;
  duel.going = duel.going.filter((effect) => {
    effect.left -= dt;
    effect.age += dt;
    return !effect.step(dt, effect.age) && effect.left > 0;
  });
  if (foe.st.stun > 0) {
    return;
  }
  if (duel.attack) {
    duel.attack.left -= dt;
    foe.gesture = 0.2;
    if (duel.attack.left <= 0) {
      const { style, memory } = duel.attack;
      duel.attack = null;
      duel.wait = duel.pause * rnd(0.8, 1.2);
      ATTACKS[style].go(fight, memory);
    }
    return;
  }
  duel.wait -= dt;
  // A shadow cloak or a well-chosen shape hides you from teachers too.
  if (duel.wait > 0 || isCloaked()) {
    return;
  }
  // Healing only makes sense when hurt.
  const choices = entry.fight.filter(([, style]) => style !== 'heal' || foe.hp < foe.max * 0.6);
  const [name, style] = pick(choices);
  duel.attack = { style, name, left: ATTACKS[style].ready, memory: ATTACKS[style].warn?.(fight) };
  floatWord(foe.p.clone().setY(foe.p.y + 0.6), name);
}

/** Keep some distance, walk sideways, and stay in the room. */
function moveFoe(duel, dt) {
  const { foe, spot, speed } = duel;
  const to = P.p.clone().sub(foe.p).setY(0);
  const distance = to.length() || 1;
  to.divideScalar(distance);
  if (Math.random() < dt * 0.5) {
    duel.side *= -1;
  }
  const still = foe.st.stun > 0 || duel.attack || duel.countdown > 0;
  const towards = distance > 11 ? 1 : distance < 5 ? -1 : 0;
  const wantX = still ? 0 : (to.x * towards + to.z * duel.side * 0.8) * speed;
  const wantZ = still ? 0 : (to.z * towards - to.x * duel.side * 0.8) * speed;
  const grip = Math.min(1, dt * 5);
  foe.v.x += (wantX - foe.v.x) * grip;
  foe.v.z += (wantZ - foe.v.z) * grip;
  foe.v.y -= 26 * dt;
  moveAndSlide(foe, dt, 0.3, 1.8);
  if (foe.wall) {
    duel.side *= -1;
  }
  const [x0, z0, x1, z1] = spot.box;
  foe.p.x = clamp(foe.p.x, x0 + 1, x1 - 1);
  foe.p.z = clamp(foe.p.z, z0 + 1, z1 - 1);
  if (foe.p.y < spot.y - 1) {
    foe.p.y = spot.y;
  }
}

export function stepDuel(dt) {
  const { duel } = E;
  if (!duel) {
    return;
  }
  const { foe, entry, spot } = duel;
  for (const name in foe.st) {
    foe.st[name] -= dt;
  }
  duel.left -= dt;
  if (duel.countdown > 0) {
    const before = Math.ceil(duel.countdown);
    duel.countdown -= dt;
    const now = Math.ceil(duel.countdown);
    if (now < before) {
      floatWord(foe.p, now > 0 ? String(now) : 'Go!');
      tone(now > 0 ? 440 : 880, 0.2, 'triangle');
    }
    moveFoe(duel, dt);
    return;
  }
  if (foe.st.fire > 0) {
    foe.hp -= dt * 1.5;
  }
  stepAttack(duel, dt);
  if (!E.duel) {
    return;
  }
  moveFoe(duel, dt);
  if (duel.hp <= 0) {
    finish(false);
  } else if (foe.hp <= 0) {
    finish(true);
  } else if (!inRoom(spot, P.p, 4) || G.mode === 'spectator') {
    stopDuel();
    say(`${entry.who}: We stop here, since you left the classroom. Come back when you like.`);
  } else if (duel.left <= 0) {
    stopDuel();
    say(`${entry.who}: Time! Let us call that a draw.`);
  }
}
