/*
 * What only the bosses of the private dimensions drop.
 *
 * What: nine weapons, each from one boss, on top of the gear of that dimension (PRIZES in data/natives.js):
 *     Avalanche maul   Glacier Gorilla   a hit throws everybody hostile around it into the air
 *     Rime halberd     Rime Knight       icicles fall on the monsters near the one you hit, and freeze them
 *     Frostmaw bloom   Frostmaw          breathes cold over everything in front of you
 *     Rotback fist     Rotback Gorilla   leaves a cloud of spores that hurts monsters for some seconds
 *     Knight's shield  Gloom Knight      holding it stops most of every hit. Hitting with it knocks back
 *     Gloommaw bulb    Gloommaw          jaws come out of the ground under up to three monsters in front of you
 *     Bramble fists    Bramble Gorilla   very quick, and every hit sends a line of thorns on
 *     Rose lance       Rose Knight       reaches far, and petals whirl around you and push monsters away
 *     Snapjaw          Thornmaw          bites far away, drags what it bit to you, and heals you with every bite
 * How: `prize` on the weapon in data/weapons.js says which one it is.
 *     prizeDirection()  which way a hit pushes
 *     afterHit()        what happens besides, after the local player hit a creature
 *     swingPrize()      those that need no creature in reach
 *     heldGuard()       the part of a hit that gets through
 * Exports: prizeNote, prizeDirection, afterHit, swingPrize, heldGuard.
 * Careful: only creatures that are angry are hurt by what spreads, never a cow or somebody's golem.
 */
import { E, G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { WEAPONS } from '../data/weapons.js';
import { netSend } from '../net/link.js';
import { later } from '../entities/boss-moves.js';
import { hitCreatures, isAngry } from '../entities/creatures.js';
import { showLook } from '../entities/power-looks.js';
import { cutsOff } from '../world/private-space.js';
import { drawHud } from '../ui/hud.js';
import { heal } from './body.js';

const ICE = ['#e9fbff', '#8fdcf5'];
const ROT = ['#8a9a35', '#5a3f2c', '#ffb84a'];
const THORNS = ['#5c9a35', '#3f6826', '#d63a68'];
const PETALS = ['#d63a68', '#f7b3cd', '#ffd75e'];

const QUAKE_REACH = 6;
const HAIL_REACH = 8;
const BREATH_LONG = 10;
const CLOUD_REACH = 3.5;
const CLOUD_TICKS = 6;
const AMBUSH_LONG = 20;
const THORNS_LONG = 10;
const WHIRL_REACH = 5;
const BITE_HEALS = 1.5;
const GETS_THROUGH = 0.3;

const NOTES = {
  quake: 'A hit throws every monster around it into the air.',
  hail: 'A hit makes icicles fall on the monsters nearby and freezes them.',
  breath: 'It breathes cold over everything in front of you.',
  cloud: 'A hit leaves a cloud of spores that keeps hurting monsters.',
  guard: 'Hold it, and most of every hit is stopped.',
  ambush: 'Jaws come out of the ground under the monsters in front of you.',
  thorns: 'It is very quick, and every hit sends out a line of thorns.',
  whirl: 'It reaches far, and petals push away the monsters around you.',
  bite: 'It bites far away, drags monsters to you and heals you.',
};
/** One sentence about what this item key does. */
export const prizeNote = (key) => NOTES[WEAPONS[key.slice(2)].prize];

/** The snapjaw drags what it bites towards you. */
export const prizeDirection = (weapon, direction) =>
  weapon?.prize === 'bite' ? direction.clone().negate() : direction;

const rounded = (vector) => vector.toArray().map((value) => +value.toFixed(2));

/** Friends see it too. */
function show(look) {
  showLook(look);
  netSend({ k: 'look', ...look });
}

const monsters = (test) =>
  E.mobs.filter(
    (creature) => isAngry(creature) && !creature.owner && !cutsOff(P.p, creature.p) && test(creature),
  );
const awayFrom = (place) => (creature) => {
  const way = creature.p.clone().sub(place).setY(0);
  return way.lengthSq() ? way.normalize() : new THREE.Vector3(0, 0, 1);
};
/** Flat distance along `way` and beside it, from the player. */
function along(creature, way) {
  const to = creature.p.clone().sub(P.p);
  const flat = way.clone().setY(0).normalize();
  const far = to.x * flat.x + to.z * flat.z;
  return { far, aside: Math.hypot(to.x - flat.x * far, to.z - flat.z * far), up: Math.abs(to.y) };
}

/** What a hit does besides, by the `prize` of the weapon. */
const AFTER = {
  quake(creature) {
    show({ t: 'ring', p: rounded(creature.p), s: QUAKE_REACH, d: 0.6, c: ICE });
    tone(70, 0.4, 'sawtooth', 35);
    const others = monsters((other) => other !== creature && other.p.distanceTo(creature.p) < QUAKE_REACH);
    hitCreatures(others, 9, 'launch', awayFrom(P.p));
  },
  hail(creature) {
    const place = creature.p.clone();
    const others = monsters((other) => other !== creature && other.p.distanceTo(place) < HAIL_REACH)
      .sort((a, b) => a.p.distanceTo(place) - b.p.distanceTo(place))
      .slice(0, 4);
    for (const other of others) {
      show({ t: 'rain', p: rounded(other.p), s: 0.9, d: 0.7, c: ICE });
    }
    later(0.45, () => hitCreatures(others, 9, 'freeze', awayFrom(place)));
  },
  cloud(creature) {
    const place = creature.p.clone();
    show({ t: 'field', p: rounded(place), s: CLOUD_REACH, d: CLOUD_TICKS * 0.7, c: ROT });
    for (let i = 1; i <= CLOUD_TICKS; i++) {
      // No push: they would leave the cloud at once.
      later(i * 0.7, () =>
        hitCreatures(
          monsters((other) => other.p.distanceTo(place) < CLOUD_REACH),
          3,
          'slow',
          () => new THREE.Vector3(),
        ),
      );
    }
  },
  thorns(creature, way) {
    const flat = way.clone().setY(0).normalize();
    show({ t: 'spikes', p: rounded(P.p), v: rounded(flat), s: THORNS_LONG, d: 0.6, c: THORNS });
    const others = monsters((other) => {
      const { far, aside, up } = along(other, flat);
      return other !== creature && far > 0 && far < THORNS_LONG && aside < 1.4 && up < 3;
    });
    hitCreatures(others, 5, null, () => flat);
  },
  whirl(creature) {
    show({ t: 'swirl', p: rounded(P.p), s: WHIRL_REACH * 0.8, d: 0.7, c: PETALS });
    const others = monsters((other) => other !== creature && other.p.distanceTo(P.p) < WHIRL_REACH);
    hitCreatures(others, 7, 'shove', awayFrom(P.p));
  },
  bite() {
    if (P.hp < 20 && G.mode !== 'creative') {
      heal(BITE_HEALS);
      drawHud();
    }
  },
};

/** The local player just hit this creature with this weapon, looking this way. */
export function afterHit(weapon, creature, way) {
  if (Object.hasOwn(AFTER, weapon?.prize || '')) {
    AFTER[weapon.prize](creature, way);
  }
}

/** The local player swings. True when that was all, so nothing in front of them is hit or broken in the usual way. */
export function swingPrize(weapon, way) {
  if (weapon?.prize === 'breath') {
    const from = P.p.clone();
    from.y += 1.2;
    show({ t: 'cone', p: rounded(from), v: rounded(way), s: BREATH_LONG, d: 0.6, c: ICE });
    tone(700, 0.5, 'sine', 220);
    const caught = monsters((other) => {
      const { far, aside, up } = along(other, way);
      return far > 0 && far < BREATH_LONG && aside < 1.2 + far * 0.35 && up < 6;
    });
    hitCreatures(caught, weapon.dmg, 'freeze', awayFrom(P.p));
    return true;
  }
  if (weapon?.prize === 'ambush') {
    const caught = monsters((other) => {
      const { far, aside, up } = along(other, way);
      return far > 0 && far < AMBUSH_LONG && aside < 2 + far * 0.4 && up < 8;
    })
      .sort((a, b) => a.p.distanceTo(P.p) - b.p.distanceTo(P.p))
      .slice(0, 3);
    if (!caught.length) {
      return false;
    }
    for (const other of caught) {
      show({ t: 'fountain', p: rounded(other.p), s: 2, d: 0.6, c: ROT });
    }
    tone(90, 0.4, 'square', 180);
    hitCreatures(caught, 14, 'launch', awayFrom(P.p));
    return true;
  }
  return false;
}

/** 1, or less while you hold the shield. */
export function heldGuard() {
  const held = P.bar[P.sel];
  return held?.[0] === 'w' && WEAPONS[held.slice(2)]?.prize === 'guard' ? GETS_THROUGH : 1;
}
