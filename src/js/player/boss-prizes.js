/*
 * What only the bosses of the private dimensions drop.
 *
 * What: three weapons, each from one boss, on top of the gear of that dimension (`prize` in data/natives.js):
 *     Avalanche maul    from the Glacier Gorilla. A hit shakes the ground and throws everybody hostile around it into the air
 *     Knight's shield   from the Gloom Knight. Holding it stops most of every hit. Hitting with it knocks back
 *     Snapjaw           from Thornmaw. A snapping plant on a stick: it bites far away, drags what it bit to you, and
 *                       heals you with every bite
 * How: `prize` on the weapon in data/weapons.js says which one it is.
 *     prizeDirection()  which way a hit pushes
 *     afterHit()        what happens besides, after the local player hit a creature
 *     heldGuard()       the part of a hit that gets through
 * Exports: prizeDirection, afterHit, heldGuard.
 */
import { E, G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { WEAPONS } from '../data/weapons.js';
import { netSend } from '../net/link.js';
import { hitCreatures, isAngry } from '../entities/creatures.js';
import { showLook } from '../entities/power-looks.js';
import { drawHud } from '../ui/hud.js';
import { heal } from './body.js';

const QUAKE_REACH = 6;
const QUAKE_DAMAGE = 9;
const BITE_HEALS = 1.5;
const GETS_THROUGH = 0.3;

/** The snapjaw drags what it bites towards you. */
export const prizeDirection = (weapon, direction) =>
  weapon?.prize === 'bite' ? direction.clone().negate() : direction;

function quake(creature) {
  const look = {
    t: 'ring',
    p: creature.p.toArray().map((value) => +value.toFixed(1)),
    s: QUAKE_REACH,
    d: 0.6,
    c: ['#e9fbff', '#8fdcf5'],
  };
  showLook(look);
  netSend({ k: 'look', ...look });
  tone(70, 0.4, 'sawtooth', 35);
  const others = E.mobs.filter(
    (other) => other !== creature && isAngry(other) && other.p.distanceTo(creature.p) < QUAKE_REACH,
  );
  hitCreatures(others, QUAKE_DAMAGE, 'launch', (other) => other.p.clone().sub(P.p).setY(0).normalize());
}

/** The local player just hit this creature with this weapon. */
export function afterHit(weapon, creature) {
  if (weapon?.prize === 'quake') {
    quake(creature);
  }
  if (weapon?.prize === 'bite' && P.hp < 20 && G.mode !== 'creative') {
    heal(BITE_HEALS);
    drawHud();
  }
}

/** 1, or less while you hold the shield. */
export function heldGuard() {
  const held = P.bar[P.sel];
  return held?.[0] === 'w' && WEAPONS[held.slice(2)]?.prize === 'guard' ? GETS_THROUGH : 1;
}
