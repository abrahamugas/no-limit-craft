/*
 * The Snowcrown crown and cloak.
 *
 * What: a crown of frosted twigs with berries and a copper band, worn with a quilted berry-red cloak by
 *   whoever has Snowcrown as their active power. The huge move drops a giant one.
 * How: buildCrown() returns a group about one block wide with its band at y 0. wearCrown(model, on) puts crown
 *   and cloak on a person model, or takes them off, and can be called every frame.
 * Exports: buildCrown, wearCrown.
 * Careful: an original design: a twig crown and a quilted cloak in berry, copper and snow. Parts are shared
 *   materials, so nothing here has to be disposed.
 */
import { addPart, modelParts } from './models.js';

const COPPER = '#b8743c';
const TWIG = '#6b4a3a';
const SNOW = '#f6f2ec';
const BERRY = '#a82f4c';
const CLOAK = '#7d2b45';
const FUR = '#efe6da';

const POINTS = 9;

export function buildCrown() {
  const crown = new THREE.Group();
  for (let i = 0; i < POINTS; i++) {
    const angle = (i / POINTS) * Math.PI * 2;
    const side = new THREE.Group();
    side.rotation.y = angle;
    crown.add(side);
    addPart(side, COPPER, 0.37, 0.12, 0.05, 0, 0.06, 0.48);
    const tall = [0.62, 0.34, 0.46][i % 3];
    const twig = new THREE.Group();
    twig.position.set(0, 0.1, 0.48);
    twig.rotation.x = 0.22;
    side.add(twig);
    addPart(twig, TWIG, 0.07, tall, 0.07, 0, tall / 2, 0);
    addPart(twig, SNOW, 0.1, 0.09, 0.1, 0, tall, 0);
    // Two side shoots, leaning away from the middle.
    for (const lean of [-1, 1]) {
      const shoot = addPart(twig, TWIG, 0.045, tall * 0.42, 0.045, lean * 0.09, tall * 0.62, 0);
      shoot.rotation.z = -lean * 0.75;
      addPart(twig, SNOW, 0.07, 0.05, 0.07, lean * 0.18, tall * 0.76, 0);
    }
    if (i % 3 !== 1) {
      addPart(side, BERRY, 0.11, 0.11, 0.11, 0.1, 0.17, 0.5);
      addPart(side, BERRY, 0.08, 0.08, 0.08, -0.02, 0.2, 0.52);
    }
  }
  return crown;
}

function buildCloak() {
  const cloak = new THREE.Group();
  for (let row = 0; row < 4; row++) {
    const width = 0.6 + row * 0.07;
    addPart(cloak, row % 2 ? '#8c3450' : CLOAK, width, 0.27, 0.07, 0, 1.12 - row * 0.26, -0.21 - row * 0.035);
  }
  addPart(cloak, FUR, 0.86, 0.09, 0.12, 0, 0.2, -0.33);
  addPart(cloak, FUR, 0.66, 0.14, 0.44, 0, 1.28, -0.02);
  addPart(cloak, COPPER, 0.12, 0.12, 0.05, 0, 1.24, 0.22);
  return cloak;
}

export function wearCrown(model, on) {
  const worn = model.userData.crown;
  if (on && !worn) {
    const crown = buildCrown();
    crown.scale.setScalar(0.5);
    crown.position.y = 1.8;
    const outfit = new THREE.Group();
    outfit.add(crown);
    if (!model.userData.whirl) {
      // It would cover the snow and ice of somebody who turned into their domain (entities/domain-body.js).
      outfit.add(buildCloak());
    }
    model.add(outfit);
    model.userData.crown = outfit;
  } else if (!on && worn) {
    model.remove(worn);
    worn.traverse((part) => modelParts.delete(part));
    model.userData.crown = null;
  }
}
