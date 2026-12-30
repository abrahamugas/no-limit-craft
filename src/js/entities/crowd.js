/*
 * Drawing any number of creatures.
 *
 * What: gives the creatures near the player a full, animated model and draws all others as simple
 *   figures, so that a world can hold thousands.
 * How: four times a second (or at once when creatures were added) sortCrowd() ranks creatures by
 *   distance. The nearest FULL_MODELS within FULL_DISTANCE get a model (creature.g), a few new ones per
 *   frame; models that are no longer needed are removed. Everybody else is two or three boxes in
 *   one InstancedMesh, which costs a single draw call.
 *   Cairnroots come in hundreds, so theirs are drawn together too (golem-herd.js).
 * Exports: drawCreatures.
 * Careful: creature.g can be null at any time, so only this module and creature-draw.js should use it.
 */
import { E, P, G } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { cubeGeometry, removeModel } from './models.js';
import { buildCreatureModel } from './creature-models.js';
import { herdModel, drawHerd } from './golem-herd.js';
import { drawCreature } from './creature-draw.js';
import { GOLD_COLORS, GOLD_FLAG } from './gold.js';

const FULL_MODELS = 110;
const FULL_DISTANCE = 70;
const NEW_MODELS_PER_FRAME = 12;
/** Boxes in the largest simple figure. */
const MOST_BOXES = 3;
const CAIRN_MOSS = '#8a9a35';

let figures = null;
let sortTimer = 0;
let sortedCount = -1;
let lastFirst = null;
const matrix = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const color = new THREE.Color();

function sortCrowd() {
  const centre = G.on ? P.p : null;
  const ranked = E.mobs.map((creature) => [centre ? creature.p.distanceToSquared(centre) : 0, creature]);
  ranked.sort((a, b) => a[0] - b[0]);
  ranked.forEach(([squared, creature], rank) => {
    creature.near = rank < FULL_MODELS && squared < FULL_DISTANCE * FULL_DISTANCE;
    if (!creature.near && creature.g) {
      removeModel(creature.g);
      creature.g = null;
    }
  });
}

function growFigures(count) {
  if (figures && figures.instanceMatrix.count >= count) {
    return;
  }
  if (figures) {
    scene.remove(figures);
    figures.dispose();
  }
  figures = new THREE.InstancedMesh(
    cubeGeometry,
    new THREE.MeshLambertMaterial(),
    Math.ceil(count * 1.5) + 200,
  );
  figures.frustumCulled = false;
  scene.add(figures);
}

function addBox(index, creature, hex, width, height, depth, y, forward) {
  const size = creature.t.s * creature.s;
  turn.setFromAxisAngle(up, creature.yaw);
  position.set(
    creature.p.x + Math.sin(creature.yaw) * forward * size,
    creature.p.y + y * size,
    creature.p.z + Math.cos(creature.yaw) * forward * size,
  );
  scale.set(width * size, height * size, depth * size);
  figures.setMatrixAt(index, matrix.compose(position, turn, scale));
  figures.setColorAt(
    index,
    color.set(creature.flags & GOLD_FLAG ? GOLD_COLORS[1] : hex).convertSRGBToLinear(),
  );
}

export function drawCreatures(dt, clock) {
  sortTimer -= dt;
  const mobs = E.mobs;
  if (sortTimer <= 0 || mobs.length !== sortedCount || mobs[0] !== lastFirst) {
    sortTimer = 0.25;
    sortedCount = mobs.length;
    lastFirst = mobs[0];
    sortCrowd();
  }
  let budget = NEW_MODELS_PER_FRAME;
  let simple = 0;
  for (const creature of mobs) {
    if (creature.near && !creature.g && budget-- > 0) {
      creature.g = creature.t.look === 'cairn' ? herdModel() : buildCreatureModel(creature.k);
    }
    if (creature.g) {
      drawCreature(creature, dt, clock);
    } else {
      simple++;
    }
  }
  drawHerd(mobs);
  if (!simple) {
    if (figures) {
      figures.count = 0;
    }
    return;
  }
  growFigures(simple * MOST_BOXES);
  let index = 0;
  for (const creature of mobs) {
    if (creature.g) {
      continue;
    }
    const upright = creature.t.look === 'biped' || creature.t.look === 'tickler';
    if (creature.t.look === 'cairn') {
      addBox(index++, creature, creature.t.c, 0.95, 0.55, 0.8, 0.35, 0);
      addBox(index++, creature, creature.t.c, 0.7, 0.45, 0.6, 0.85, 0);
      addBox(index++, creature, CAIRN_MOSS, 0.75, 0.12, 0.65, 1.13, 0);
    } else if (creature.t.look === 'hand') {
      addBox(index++, creature, creature.t.c, 0.27, 0.9, 0.25, 0.45, 0);
      addBox(index++, creature, creature.t.c, 0.5, 0.65, 0.2, 1.15, 0);
    } else if (creature.t.look === 'sprig') {
      addBox(index++, creature, creature.t.c, 0.2, 0.9, 0.2, 0.45, 0);
      addBox(index++, creature, creature.t.c, 0.6, 0.45, 0.6, 1.05, 0.15);
    } else if (upright) {
      addBox(index++, creature, creature.t.c, 0.55, 1.1, 0.35, 0.6, 0);
      addBox(index++, creature, creature.t.c2, 0.45, 0.42, 0.42, 1.4, 0);
    } else {
      addBox(index++, creature, creature.t.c, 0.55, 0.55, 0.9, 0.55, 0);
      addBox(index++, creature, creature.t.c2, 0.4, 0.4, 0.35, 0.85, 0.5);
    }
  }
  figures.count = index;
  figures.instanceMatrix.needsUpdate = true;
  figures.instanceColor.needsUpdate = true;
}
