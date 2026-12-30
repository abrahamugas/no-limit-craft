/*
 * The body the player has right now.
 *
 * What: the size, suit and healing of the local player, whether they are themselves or changed by Mimic.
 * How: P.form is null, or the shape from player/form.js with its abilities. While changed, your own suit
 *   does nothing: a copied suit or player brings its own. A shape has its own health (P.form.hp), and
 *   heal() mends both that and your own.
 * Exports: bodyHalf, bodyHeight, eyeHeight, wornSuitKey, wornSuit, heal, isCloaked, isHidden.
 * Careful: read sizes and suits through these functions, never P.armor, for anything the player can do.
 *   P.armor stays what is saved. A living suit (P.worn, player/living-suit.js) goes over it.
 */
import { E, P } from '../core/state.js';
import { SUITS } from '../data/suits.js';
import { hasEffect } from './effects.js';

const HALF_WIDTH = 0.3;
const HEIGHT = 1.7;
const EYE_HEIGHT = 1.6;
/** A block or an item has to stand still this long before creatures stop noticing it. */
export const STILL_SECONDS = 0.6;

export const bodyHalf = () => P.form?.half ?? HALF_WIDTH;
export const bodyHeight = () => P.form?.height ?? HEIGHT;
export const eyeHeight = () => P.form?.eye ?? EYE_HEIGHT;

export const wornSuitKey = () => (P.form ? P.form.suit || null : P.worn?.suit || P.armor);
export const wornSuit = () => SUITS[wornSuitKey()];

export function heal(amount) {
  P.hp = Math.min(20, P.hp + amount);
  if (E.duel) {
    E.duel.hp = Math.min(20, E.duel.hp + amount);
  }
  if (P.form) {
    P.form.hp = Math.min(P.form.max, P.form.hp + amount);
  }
}

/** Creatures can't see the player: made of their domain and looking like a block or in the ground, a shadow cloak, or a block or item that keeps still, or the cloud of the storm power. */
export const isCloaked = () =>
  !!(P.blend || P.sunk) ||
  !!P.wearer ||
  P.fx.cloak > 0 ||
  P.storm?.kind === 2 ||
  (!!P.form?.hides && P.still > STILL_SECONDS);

/** The same, or by a potion or being a Demon. Teachers in a battle see through those, because they last so long. */
export const isHidden = () => isCloaked() || hasEffect('hidden');
