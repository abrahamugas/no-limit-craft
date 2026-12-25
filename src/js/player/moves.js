/*
 * Using a power (Z, X and C).
 *
 * What: performs one of the three moves of the active power.
 * How: useMove(slot) looks up the move (data/powers.js), checks its waiting time (P.fx.move0 to move2) and
 *   runs the function for its kind. Everything grows with the power's level: damage, reach and time go up
 *   and waiting goes down. Each use earns one point and each creature hit earns three.
 *   Moves with `hold` do nothing here. The Gloomroot moves are in player/gloomroot.js and Mimic's in
 *   player/form.js.
 * Exports: useMove, moveReady.
 * Careful: creatures are hurt through hitCreature(), so this works for clients too. Blink stops in front
 *   of solid blocks. The host limits one hit to 25 damage.
 */
import { G, P, S, E } from '../core/state.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { powerInfo } from '../data/powers.js';
import { netSend } from '../net/link.js';
import { collides } from '../entities/physics.js';
import { burst } from '../entities/particles.js';
import { hitCreature } from '../entities/creatures.js';
import { shoot } from '../entities/projectiles.js';
import { say } from '../ui/log.js';
import { activePower, gainXp } from './abilities.js';
import { bloomburst, raise } from './gloomroot.js';
import { changeBack, copyLooked } from './form.js';
import { openShapeBox } from '../ui/shape-box.js';
import { bodyHalf, bodyHeight, heal } from './body.js';

/** Level 1 is about three quarters of the listed numbers, level 10 double. */
const strength = (level) => 0.6 + level * 0.14;
const rounded = (vector, digits) => vector.toArray().map((value) => +value.toFixed(digits));

const creaturesWithin = (reach) => E.mobs.filter((creature) => creature.p.distanceTo(P.p) < reach);

const KINDS = {
  bolt({ move, info, power, owned, direction }) {
    const origin = camera
      .getWorldPosition(new THREE.Vector3())
      .addScaledVector(direction, S.third ? 4.6 : 0.9);
    shoot(origin, direction, move.speed, {
      dmg: move.dmg * power,
      fx: move.fx,
      col: info.c,
      size: (move.size || 1.2) * (0.8 + owned.level * 0.06),
      power: 1,
      onHit: () => gainXp(owned, 3),
    });
    netSend({ k: 'shot', p: rounded(origin, 1), v: rounded(direction, 2), s: move.speed, c: info.c });
  },
  ring({ move, info, power, owned }) {
    const targets = creaturesWithin(move.reach + owned.level * 0.4);
    for (const creature of targets) {
      hitCreature(creature, move.dmg * power, move.fx, creature.p.clone().sub(P.p).setY(0).normalize());
    }
    if (move.heal) {
      heal(targets.length * move.heal);
    }
    gainXp(owned, Math.min(5, targets.length) * 3);
    burst(P.p, [info.c, info.c2], 70, 7 + move.reach * 0.6);
  },
  dash({ info, power, direction }) {
    P.v.addScaledVector(direction, 24 + 8 * power);
    P.v.y = Math.max(P.v.y, 4);
    P.fx.safe = Math.max(P.fx.safe || 0, 0.8);
    for (const creature of creaturesWithin(4)) {
      hitCreature(creature, 4 * power, 'fire', direction.clone().setY(0).normalize());
    }
    burst(P.p, [info.c, info.c2], 40, 5);
  },
  blink({ info, owned, direction }) {
    burst(P.p, [info.c, info.c2], 24, 4);
    const probe = P.p.clone();
    for (let i = 0; i < 28 + owned.level * 5; i++) {
      probe.addScaledVector(direction, 0.25);
      if (probe.y < 1 || collides(probe, bodyHalf(), bodyHeight())) {
        break;
      }
      P.p.copy(probe);
    }
    P.v.y = Math.max(0, P.v.y);
    burst(P.p, [info.c, info.c2], 24, 4);
  },
  soar({ move, power }) {
    P.fx.soar = move.time * power;
    P.v.y = 12;
    say(`You soar for ${Math.round(P.fx.soar)} seconds. Space goes up, Shift goes down.`);
  },
  shield({ move, info, power }) {
    P.fx.safe = move.time * power;
    burst(P.p, [info.c, info.c2], 50, 4);
    say(`${move.n}: nothing hurts for ${Math.round(P.fx.safe)} seconds.`);
  },
  mend({ info, power }) {
    heal(9 * power);
    burst(P.p, [info.c, info.c2], 40, 4);
    say('That feels better.');
  },
  cloak({ move, info, power }) {
    P.fx.cloak = move.time * power;
    burst(P.p, [info.c, info.c2], 40, 3);
    say(`Creatures can\u2019t see you for ${Math.round(P.fx.cloak)} seconds.`);
  },
  surge({ move, info, power }) {
    P.fx.surge = move.time * power;
    P.fx.soar = P.fx.surge;
    burst(P.p, [info.c, info.c2], 60, 6);
    say(`You are faster and can fly for ${Math.round(P.fx.surge)} seconds.`);
  },
  bloom: bloomburst,
  raise,
  copy({ owned }) {
    if (copyLooked(owned)) {
      gainXp(owned, 2);
    } else {
      P.fx.move0 = 0.3;
    }
  },
  shape: openShapeBox,
  revert() {
    say(changeBack());
  },
};

export const moveReady = (slot) => !(P.fx['move' + slot] > 0);

export function useMove(slot) {
  const owned = activePower();
  if (!owned) {
    say('You have no powers yet. Eat a power fruit, or choose one at the PowerSchool.');
    return;
  }
  if (!moveReady(slot) || G.mode === 'spectator' || G.role === 'visitor' || P.fx.freeze > 0) {
    return;
  }
  const info = powerInfo(owned);
  const move = info.moves[slot];
  if (move.hold) {
    // Works for as long as the key is down, see player/gloomroot.js.
    return;
  }
  P.fx['move' + slot] = move.wait * (1.1 - owned.level * 0.05);
  S.swing = 1;
  tone(240 + slot * 90, 0.25, 'triangle', 700 + slot * 150);
  KINDS[move.kind]({
    move,
    info,
    owned,
    power: strength(owned.level),
    direction: camera.getWorldDirection(new THREE.Vector3()),
  });
  gainXp(owned, 1);
}
