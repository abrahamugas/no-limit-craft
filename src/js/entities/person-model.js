/*
 * The player model.
 *
 * What: builds the blocky person shown for other players and for yourself in third person.
 * How: two legs, a body, a head with a cap and two arms. When a suit is given, the suit's colours cover
 *   the body and extra trim pieces (fins, pads, crest, spikes, scarf, wings) are added.
 *   group.userData.legs lists the four swinging limbs in the order left leg, right leg, left arm,
 *   right arm; the walk animation in main.js relies on that order.
 * Exports: buildPersonModel.
 * Careful: the model is added to the scene here; remove it with removeModel() from models.js.
 */
import { scene } from '../core/renderer.js';
import { addPart, partMaterial } from './models.js';

const TROUSERS = '#3a3460';
const SKIN = '#e8b48c';
const CAP = '#ff7a66';
const EYES = '#1c102a';

function addSuitTrim(group, trim, color) {
  if (trim === 'fins') {
    for (const x of [-0.27, 0.27]) {
      addPart(group, color, 0.05, 0.2, 0.4, x, 1.72, -0.08);
    }
  }
  if (trim === 'pads') {
    for (const x of [-0.4, 0.4]) {
      addPart(group, color, 0.3, 0.16, 0.36, x, 1.32, 0);
    }
  }
  if (trim === 'crest') {
    addPart(group, color, 0.08, 0.26, 0.5, 0, 1.92, -0.02);
  }
  if (trim === 'spikes') {
    for (const side of [-1, 1]) {
      addPart(group, color, 0.24, 0.14, 0.34, side * 0.39, 1.34, 0);
      addPart(group, color, 0.09, 0.26, 0.09, side * 0.43, 1.5, 0.08);
      addPart(group, color, 0.09, 0.2, 0.09, side * 0.4, 1.47, -0.1);
      addPart(group, color, 0.08, 0.24, 0.08, side * 0.17, 1.93, 0);
    }
    addPart(group, color, 0.08, 0.34, 0.08, 0, 1.97, 0);
    addPart(group, color, 0.3, 0.3, 0.06, 0, 1.08, 0.18);
  }
  if (trim === 'scarf') {
    addPart(group, color, 0.5, 0.12, 0.42, 0, 1.32, 0);
    addPart(group, color, 0.16, 0.6, 0.06, 0.14, 1.05, -0.22);
  }
  if (trim === 'wings') {
    for (const side of [-1, 1]) {
      addPart(group, color, 0.6, 0.12, 0.05, side * 0.5, 1.3, -0.24);
      addPart(group, color, 0.4, 0.12, 0.05, side * 0.42, 1.15, -0.24);
      addPart(group, color, 0.22, 0.12, 0.05, side * 0.34, 1, -0.24);
    }
  }
}

/** bodyColor is the shirt or suit colour; suit is a SUITS record or undefined. */
export function buildPersonModel(bodyColor, suit, eyeColor = EYES) {
  const group = new THREE.Group();
  const limbs = [];
  const addLimb = (x, y, color) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    addPart(pivot, color, 0.2, 0.65, 0.22, 0, -0.32, 0);
    group.add(pivot);
    limbs.push(pivot);
  };
  addLimb(-0.13, 0.7, TROUSERS);
  addLimb(0.13, 0.7, TROUSERS);
  addPart(group, bodyColor, 0.55, 0.62, 0.32, 0, 1, 0);
  addPart(group, SKIN, 0.42, 0.42, 0.42, 0, 1.52, 0);
  addPart(group, CAP, 0.46, 0.16, 0.46, 0, 1.74, 0);
  addPart(group, CAP, 0.2, 0.08, 0.2, 0, 1.8, -0.25);
  addLimb(-0.37, 1.28, bodyColor);
  addLimb(0.37, 1.28, bodyColor);
  for (const x of [-0.1, 0.1]) {
    addPart(group, eyeColor, 0.07, 0.1, 0.04, x, 1.55, 0.22).userData.eye = true;
  }
  group.userData.legs = limbs;

  if (suit) {
    const trimColor = suit.c2 || '#ffffff';
    for (let i = 0; i < 2; i++) {
      limbs[i].children[0].material = partMaterial(bodyColor);
      addPart(limbs[i], trimColor, 0.24, 0.2, 0.28, 0, -0.56, 0.02);
    }
    for (let i = 2; i < 4; i++) {
      addPart(limbs[i], trimColor, 0.24, 0.2, 0.26, 0, -0.52, 0);
    }
    // Helmet, visor, belt and chest stripe.
    addPart(group, bodyColor, 0.46, 0.46, 0.46, 0, 1.53, 0);
    addPart(group, bodyColor, 0.48, 0.18, 0.48, 0, 1.74, 0);
    addPart(group, suit.vis || '#fff', 0.36, 0.1, 0.05, 0, 1.55, 0.24);
    addPart(group, trimColor, 0.57, 0.08, 0.34, 0, 0.76, 0);
    addPart(group, trimColor, 0.1, 0.5, 0.34, 0.16, 1.02, 0);
    addSuitTrim(group, suit.trim, trimColor);
  }
  scene.add(group);
  return group;
}
