/*
 * Gold statues.
 *
 * What: what the alchemy power's golden circle does to creatures, and how gold looks on any body.
 * How: creature.gold is the number of hits that are still needed to break it free, 0 for a living creature. While it
 *   is above 0 creature-ai.js only lets it fall, and creatures.js sends every hit to chipGold() instead of taking
 *   health. Flag 1024 tells friends. drawGold() gives every part of a model the gold material and remembers the one
 *   it had, so it works on creatures, people, teachers' clothes and the shapes of Mimic alike.
 *   What it does to a player is in player/golden.js.
 * Exports: GOLD_HITS, GOLD_FLAG, GOLD_COLORS, turnToGold, chipGold, freeCreature, drawGold.
 * Careful: turnToGold(), chipGold() and freeCreature() are for the machine that simulates creatures. Hits that come
 *   faster than CHIP_PAUSE count as one, or a quick weapon would break a statue at once.
 */
import { S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { GOLD } from '../data/blocks.js';
import { buildBlockMesh } from './block-model.js';
import { burst, floatWord } from './particles.js';

export const GOLD_HITS = 3;
export const GOLD_FLAG = 1024;
export const GOLD_COLORS = ['#ffe9a8', '#e0a83a', '#a8741c'];
const CHIP_PAUSE = 0.25;

/** Returns false when it was gold already. */
export function turnToGold(creature) {
  if (creature.gone || creature.gold > 0) {
    return false;
  }
  creature.gold = GOLD_HITS;
  creature.flags = (creature.flags || 0) | GOLD_FLAG;
  creature.v.set(0, 0, 0);
  // Creatures that came by themselves vanish when nobody is near. A statue stays.
  creature.wild = 0;
  burst(creature.p, GOLD_COLORS, 12, 3);
  return true;
}

export function freeCreature(creature) {
  creature.gold = 0;
  creature.flags &= ~GOLD_FLAG;
  floatWord(creature.p, 'free!');
  burst(creature.p, GOLD_COLORS, 30, 5);
}

/** A player hit the statue. */
export function chipGold(creature) {
  if (creature.st.chip > 0) {
    return;
  }
  creature.st.chip = CHIP_PAUSE;
  creature.gold--;
  tone(900, 0.12, 'triangle', 500);
  if (creature.gold <= 0) {
    freeCreature(creature);
  } else {
    burst(creature.p, GOLD_COLORS, 8, 3);
    floatWord(creature.p, creature.gold === 1 ? 'crack!' : 'clink!');
  }
}

/** One for each graphics mode: the picture of the Gold block on square parts, or smooth polished metal. */
const materials = [];

function goldMaterial() {
  if (!materials[S.gfx]) {
    const metal = {
      specular: new THREE.Color('#ffe2a0').convertSRGBToLinear(),
      emissive: new THREE.Color('#5a3a08').convertSRGBToLinear(),
      emissiveIntensity: 0.5,
      shininess: 55,
    };
    materials[S.gfx] = S.gfx
      ? new THREE.MeshPhongMaterial({ ...metal, color: new THREE.Color('#d99f2b').convertSRGBToLinear() })
      : new THREE.MeshPhongMaterial({ ...metal, map: buildBlockMesh(GOLD).material[0].map });
  }
  return materials[S.gfx];
}

export function drawGold(group, isGold) {
  const wanted = isGold ? goldMaterial() : null;
  if ((group.userData.gilded || null) === wanted) {
    return;
  }
  group.userData.gilded = wanted;
  group.traverse((part) => {
    if (!part.isMesh || part.isInstancedMesh) {
      return;
    }
    if (wanted) {
      part.userData.plain ??= part.material;
      part.material = wanted;
    } else if (part.userData.plain) {
      part.material = part.userData.plain;
      part.userData.plain = undefined;
    }
  });
}
