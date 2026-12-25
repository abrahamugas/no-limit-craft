/*
 * How teachers attack in a battle.
 *
 * What: seven styles, from thrown bolts to healing. data/classes.js gives every teacher three of them.
 * How: ATTACKS[style] is { ready, go(fight) }. `ready` is how many seconds the teacher gets ready first, and an
 *   optional warn(fight) runs at the start of that time and returns what go() needs to remember, such as the
 *   marked places. `fight` is what player/duel.js offers:
 *     foe, damage      the teacher's record, and how much one hit takes
 *     hurt(amount)     take battle health from the player
 *     look(type, p, options)   show a picture from entities/power-looks.js in the colours of the class
 *     every(seconds, step(dt, age))   run a function each frame for a while; returning true ends it early
 *     colors           [main, second] of the class
 *   Everything can be dodged: step out of marked circles, jump over waves, and walk sideways from the rest.
 * Exports: ATTACKS.
 * Careful: these run in the game of the player who battles, never on the host, and must only hurt through hurt().
 */
import { clamp, rnd } from '../core/utils.js';
import { P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { shoot } from '../entities/projectiles.js';
import { bodyHeight } from './body.js';

const flatTo = (from, to) => {
  const way = to.clone().sub(from).setY(0);
  return way.lengthSq() > 0.001 ? way.normalize() : new THREE.Vector3(0, 0, -1);
};
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const RING = 3;
const DROP = 2;

function markSpot({ look }, spot, size, seconds) {
  look('field', spot, { s: size, d: seconds });
  look('orbit', spot, { s: size, d: seconds });
}

function strikeSpot({ look, hurt, damage }, spot, size, factor = 1) {
  look('ring', spot, { s: size });
  if (flatDistance(P.p, spot) < size && Math.abs(P.p.y - spot.y) < 2.5) {
    hurt(damage * factor);
  }
}

export const ATTACKS = {
  /** Three shots, one at you and one on each side. */
  bolt: {
    ready: 0.6,
    go({ foe, damage, hurt, colors }) {
      const from = foe.p.clone();
      from.y += 1.3;
      const target = P.p.clone();
      target.y += bodyHeight() * 0.6;
      const way = target.sub(from).normalize();
      for (const angle of [-0.16, 0, 0.16]) {
        const direction = way.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        shoot(from.clone().addScaledVector(direction, 0.7), direction, 15, {
          dmg: 0,
          fx: 'fan',
          col: colors[0],
          size: 1.8,
          onPlayer: () => hurt(damage),
        });
      }
      tone(500, 0.15, 'square', 260);
    },
  },

  /** The floor under you is marked, and bursts a moment later. */
  ring: {
    ready: 1.05,
    warn(fight) {
      const spot = P.p.clone().setY(fight.foe.floor);
      markSpot(fight, spot, RING, 1.05);
      return spot;
    },
    go(fight, spot) {
      strikeSpot(fight, spot, RING, 1.2);
      tone(120, 0.3, 'sawtooth', 60);
    },
  },

  /** A dash straight at where you stand. */
  rush: {
    ready: 0.7,
    warn({ look, foe }) {
      look('pull', foe.p, { s: 1.6, d: 0.7 });
      return flatTo(foe.p, P.p);
    },
    go({ foe, every, hurt, damage, look }, way) {
      const reach = clamp(flatDistance(foe.p, P.p) + 3, 6, 16);
      look('cone', foe.p.clone().setY(foe.p.y + 0.8), { v: way.toArray(), s: 4 });
      let hit = false;
      every(reach / 17, () => {
        foe.v.x = way.x * 17;
        foe.v.z = way.z * 17;
        if (!hit && foe.p.distanceTo(P.p) < 1.6) {
          hit = true;
          hurt(damage * 1.2);
          P.v.addScaledVector(way, 9);
          P.v.y = Math.max(P.v.y, 5);
        }
      });
      tone(220, 0.3, 'triangle', 700);
    },
  },

  /** A low wave along the floor. Jump over it, or get out of its way. */
  wave: {
    ready: 0.8,
    go({ foe, every, hurt, damage, look }) {
      const way = flatTo(foe.p, P.p);
      const side = new THREE.Vector3(way.z, 0, -way.x);
      const start = foe.p.clone();
      const speed = 10;
      const reach = 18;
      look('wave', start, { v: way.toArray(), s: reach, d: reach / speed });
      every(reach / speed, (dt, age) => {
        const to = P.p.clone().sub(start);
        const inside = Math.abs(to.dot(way) - age * speed) < 0.9 && Math.abs(to.dot(side)) < 4.8;
        if (inside && to.y < 0.9) {
          hurt(damage * 1.1);
          return true;
        }
        return false;
      });
      tone(180, 0.5, 'sawtooth', 90);
    },
  },

  /** Several places around you, one of them right where you are. */
  rain: {
    ready: 1.1,
    warn(fight) {
      const spots = [0, 1, 2, 3].map((i) => {
        const angle = rnd(0, Math.PI * 2);
        const out = i ? rnd(3, 6) : 0;
        return new THREE.Vector3(
          P.p.x + Math.cos(angle) * out,
          fight.foe.floor,
          P.p.z + Math.sin(angle) * out,
        );
      });
      spots.forEach((spot) => {
        markSpot(fight, spot, DROP, 1.1);
        fight.look('rain', spot, { s: DROP, d: 1.3 });
      });
      return spots;
    },
    go(fight, spots) {
      spots.forEach((spot) => strikeSpot(fight, spot, DROP));
      tone(700, 0.3, 'triangle', 200);
    },
  },

  /** Gets some health back, unless you stop it in time. */
  heal: {
    ready: 1.4,
    warn({ look, foe }) {
      look('rain', foe.p, { s: 1.6, d: 1.4 });
    },
    go({ foe, look }) {
      foe.hp = Math.min(foe.max, foe.hp + foe.max * 0.1);
      look('dome', foe.p, { s: 1.7, d: 0.8 });
      tone(440, 0.4, 'sine', 880);
    },
  },

  /** For three seconds hits do much less. */
  shield: {
    ready: 0.4,
    go({ foe, look }) {
      foe.st.shield = 3;
      look('dome', foe.p, { s: 1.7, d: 3, follow: foe });
      tone(300, 0.4, 'triangle', 500);
    },
  },
};
