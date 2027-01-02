/*
 * The energy ball, Z of the Energy power.
 *
 * What: a ball of energy in your hand for two minutes. Every hit with it hurts one creature or player a lot. It can be
 *   thrown once, which uses it up.
 * How: makeEnergyBall() starts the timer P.fx.ball and remembers in P.ball which hotbar slot it is in. In any other
 *   slot you have your usual things, and back in that one the ball is there again. ballInHand() is the one question
 *   everything else asks. hit() in player/tools.js calls strikeWithBall() instead of hitting while it is true.
 *   use() there calls throwBall() in the same way, and entities/flying-balls.js flies it. Friends get a "shot" message
 *   with e: 1 and only see it.
 *   The waiting time starts together with the ball and is 30 seconds longer (data/move-kinds.js). A throw
 *   sets it to those 30 seconds.
 * Exports: makeEnergyBall, ballInHand, strikeWithBall, throwBall, ballText, stepEnergyBall.
 * Careful: hurt others only through cast.hit(), which also reaches players (player/smite.js) and the host.
 */
import { G, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { powerInfo } from '../data/powers.js';
import { drawHud } from '../ui/hud.js';
import { say } from '../ui/log.js';
import { launchBall } from '../entities/flying-balls.js';
import { creatureHitBy } from '../entities/projectiles.js';
import { netSend } from '../net/link.js';
import { findPower, startWait } from './abilities.js';
import { makeCast } from './casting.js';
import { noteUse } from './duel.js';
import { aimFrom, muzzle, rocketSlot } from './rocket-fists.js';

const KEY = 'energy';
const SLOT = 0;
const HIT_PAUSE = 0.5;
/** The camera is this much further away when you see yourself. */
const BEHIND = 4;
/** How far to the right of you a throw starts. */
const HAND = 0.3;
/** How close to a player it has to come. */
const TOUCH = 1;
/** Among those this near it looks for who it touches. The biggest creatures are wide. */
const WIDEST = 12;
const strength = (level) => 0.6 + level * 0.14;

let glowing = false;
let shown = false;

const hasBall = () => P.fx.ball > 0 && !!findPower({ key: KEY });

/** Is the ball in your hand now, instead of what that slot holds? */
export const ballInHand = () =>
  hasBall() && P.ball === P.sel && !P.form && G.mode !== 'spectator' && rocketSlot() < 0;

function castBall() {
  const owned = findPower({ key: KEY });
  const info = powerInfo(owned);
  return makeCast({ move: info.moves[SLOT], info, owned, power: strength(owned.level) });
}

export function makeEnergyBall({ move, look }) {
  if (P.form) {
    return 'You need your own hands for that. Change back first.';
  }
  P.fists = null;
  P.ball = P.sel;
  P.fx.ball = move.time;
  look('orbit', P.p, { s: 1, d: 0.8, follow: true });
  say('An energy ball is in your hand for 2 minutes. Hit somebody with it, or throw it with a right click.');
  return undefined;
}

/** The hit button, while the ball is in your hand. */
export function strikeWithBall() {
  P.cool = HIT_PAUSE;
  if (P.fx.freeze > 0) {
    return;
  }
  const cast = castBall();
  const target = cast.ahead(cast.reach + (S.third ? BEHIND : 0));
  if (!target) {
    return;
  }
  cast.hit([target]);
  cast.look('ring', target.p, { s: 2 });
  noteUse(cast.owned);
  tone(520, 0.2, 'sawtooth', 120);
}

/** The use button, while the ball is in your hand. The ball is gone, whatever it hits. */
export function throwBall() {
  if (P.fx.freeze > 0) {
    return;
  }
  const cast = castBall();
  const from = muzzle(cast.direction, HAND);
  const way = aimFrom(from, cast.direction);
  launchBall({
    p: from,
    v: way,
    touch(point) {
      // Where the feet of a player are whose middle is here.
      const feet = point.clone().setY(point.y - 0.85);
      const target = cast
        .near(point, WIDEST)
        .find((other) =>
          other.peer ? other.p.distanceTo(feet) < TOUCH : creatureHitBy({ p: point }, [other]),
        );
      if (target) {
        cast.hit([target], { from: point.clone().addScaledVector(way, -2) });
      }
      return !!target;
    },
  });
  const rounded = (vector, digits) => vector.toArray().map((value) => +value.toFixed(digits));
  netSend({ k: 'shot', e: 1, p: rounded(from, 1), v: rounded(way, 3), s: 30, c: cast.info.c });
  P.fx.ball = 0;
  glowing = false;
  startWait(cast.owned, SLOT, cast.move.rest);
  noteUse(cast.owned);
}

/** A line for the power panel, or an empty text. */
export function ballText() {
  if (!hasBall()) {
    return '';
  }
  const left = Math.ceil(P.fx.ball);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return `Energy ball: ${time}. ${ballInHand() ? 'Hit somebody, or throw it with a right click.' : `It is in slot ${P.ball + 1}.`}`;
}

export function stepEnergyBall() {
  const has = hasBall();
  if (glowing && !has) {
    say('Your energy ball fades.');
  }
  glowing = has;
  if (shown !== ballInHand()) {
    shown = !shown;
    // Draws the hand again as well.
    drawHud();
  }
}
