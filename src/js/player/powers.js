/*
 * Suit powers (the G key).
 *
 * What: the special move of the suit the player is wearing.
 * How: each suit record names a power in `pw`. usePower() checks the cooldown (P.fx.pw, seconds), then
 *   runs it: blast (three bolts), dash, blink (teleport ahead until something is in the way), shield,
 *   heal, or one of the area powers that hit every creature within 8 blocks with an effect.
 *   The three suits from the private dimensions trap somebody instead (gear-moves.js).
 * Exports: usePower.
 * Careful: the default cooldown is 2 s; blast, shield and heal set their own. Spectators and visitors
 *   cannot use powers, and nobody can in somebody else's domain. Area powers go through hitCreature() so they also work for clients.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { G, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { netSend } from '../net/link.js';
import { collides } from '../entities/physics.js';
import { burst } from '../entities/particles.js';
import { hitCreature, targets } from '../entities/creatures.js';
import { shoot } from '../entities/projectiles.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { bodyHalf, bodyHeight, heal, wornSuit } from './body.js';
import { isGearMove, isGripped, startGearMove } from './gear-moves.js';
import { relay } from './living-suit.js';
import { isGolden } from './golden.js';

/** power name -> [damage, effect] for powers that hit everything near the player */
const AREA_POWERS = {
  fireburst: [5, 'fire'],
  iceburst: [2, 'freeze'],
  shock: [8, 'launch'],
  bubbles: [1, 'fan'],
  party: [0, 'dance'],
};

function hitEverythingNear(suit, damage, effect) {
  for (const creature of [...targets()]) {
    if (creature.p.distanceTo(P.p) < 8) {
      hitCreature(creature, damage, effect, creature.p.clone().sub(P.p).setY(0).normalize());
    }
  }
  burst(P.p, [suit.c2, suit.vis, '#ffffff'], 50, 9);
}

function blast(suit, direction) {
  P.fx.pw = 0.7;
  const origin = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, S.third ? 4.6 : 0.8);
  for (const angle of [-0.07, 0, 0.07]) {
    const boltDirection = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    shoot(origin, boltDirection, 46, { dmg: 9, fx: null, col: suit.c2 });
    netSend({
      k: 'shot',
      p: origin.toArray().map((value) => +value.toFixed(1)),
      v: boltDirection.toArray().map((value) => +value.toFixed(2)),
      s: 46,
      c: suit.c2,
    });
  }
}

function blink(suit, direction) {
  burst(P.p, [suit.c2], 20, 4);
  const probe = P.p.clone();
  for (let i = 0; i < 48; i++) {
    probe.addScaledVector(direction, 0.25);
    if (probe.y < WORLD_BOTTOM + 1 || collides(probe, bodyHalf(), bodyHeight())) {
      break;
    }
    P.p.copy(probe);
  }
  burst(P.p, [suit.c2], 20, 4);
}

export function usePower() {
  if (relay('power')) {
    return;
  }
  const suit = wornSuit();
  if (!suit?.pw) {
    say('Put on a power suit first. Look in Items, then Suits.');
    return;
  }
  if (isGearMove(suit.pw) && P.fx.pw > 1 && !isGripped()) {
    say(`Your ${suit.n} needs ${Math.ceil(P.fx.pw)} more seconds.`);
    return;
  }
  if (isGolden() || isGripped() || P.fx.pw > 0 || G.mode === 'spectator' || G.role === 'visitor') {
    return;
  }
  if (isCanceled()) {
    say(CANCELED);
    return;
  }
  if (isGearMove(suit.pw)) {
    startGearMove();
    return;
  }
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const power = suit.pw;
  P.fx.pw = 2;
  tone(260, 0.3, 'sawtooth', 900);
  if (power === 'blast') {
    blast(suit, direction);
  }
  if (power === 'dash') {
    P.v.addScaledVector(direction, 30);
    P.v.y = Math.max(P.v.y, 4);
    burst(P.p, [suit.c2], 16, 3);
  }
  if (power === 'blink') {
    blink(suit, direction);
  }
  if (power === 'shield') {
    P.fx.pw = 9;
    P.fx.safe = 5;
    say('Shield up for 5 seconds.');
    burst(P.p, [suit.c2], 40, 5);
  }
  if (power === 'heal') {
    P.fx.pw = 8;
    heal(20);
    burst(P.p, ['#ff8a75', '#74e3c5'], 30, 4);
    say('All better.');
  }
  if (AREA_POWERS[power]) {
    hitEverythingNear(suit, ...AREA_POWERS[power]);
  }
}
