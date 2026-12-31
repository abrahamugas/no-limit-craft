/*
 * The energy ball, Z of the Energy power.
 *
 * What: a ball of energy in your hand for two minutes. Every hit with it hurts one creature or player a lot.
 * How: makeEnergyBall() starts the timer P.fx.ball and remembers in P.ball which hotbar slot it is in. In any other
 *   slot you have your usual things, and back in that one the ball is there again. ballInHand() is the one question
 *   everything else asks. hit() in player/tools.js calls strikeWithBall() instead of hitting while it is true.
 *   The waiting time starts together with the ball and is 30 seconds longer (data/move-kinds.js).
 * Exports: makeEnergyBall, ballInHand, strikeWithBall, ballText, stepEnergyBall.
 * Careful: hurt others only through cast.hit(), which also reaches players (player/smite.js) and the host.
 */
import { P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { powerInfo } from '../data/powers.js';
import { drawHud } from '../ui/hud.js';
import { say } from '../ui/log.js';
import { findPower } from './abilities.js';
import { makeCast } from './casting.js';
import { noteUse } from './duel.js';
import { rocketSlot } from './rocket-fists.js';

const KEY = 'energy';
const SLOT = 0;
const HIT_PAUSE = 0.5;
/** The camera is this much further away when you see yourself. */
const BEHIND = 4;
const strength = (level) => 0.6 + level * 0.14;

let glowing = false;
let shown = false;

const hasBall = () => P.fx.ball > 0 && !!findPower({ key: KEY });

/** Is the ball in your hand now, instead of what that slot holds? */
export const ballInHand = () => hasBall() && P.ball === P.sel && !P.form && rocketSlot() < 0;

export function makeEnergyBall({ move, look }) {
  if (P.form) {
    return 'You need your own hands for that. Change back first.';
  }
  P.fists = null;
  P.ball = P.sel;
  P.fx.ball = move.time;
  look('orbit', P.p, { s: 1, d: 0.8, follow: true });
  say('An energy ball is in your hand for 2 minutes. Hit somebody with it!');
  return undefined;
}

/** The hit button, while the ball is in your hand. */
export function strikeWithBall() {
  P.cool = HIT_PAUSE;
  if (P.fx.freeze > 0) {
    return;
  }
  const owned = findPower({ key: KEY });
  const info = powerInfo(owned);
  const cast = makeCast({ move: info.moves[SLOT], info, owned, power: strength(owned.level) });
  const target = cast.ahead(cast.reach + (S.third ? BEHIND : 0));
  if (!target) {
    return;
  }
  cast.hit([target]);
  cast.look('ring', target.p, { s: 2 });
  noteUse(owned);
  tone(520, 0.2, 'sawtooth', 120);
}

/** A line for the power panel, or an empty text. */
export function ballText() {
  if (!hasBall()) {
    return '';
  }
  const left = Math.ceil(P.fx.ball);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return `Energy ball: ${time}. ${ballInHand() ? 'Hit somebody with it.' : `It is in slot ${P.ball + 1}.`}`;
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
