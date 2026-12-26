/*
 * The gauntlets of Rocket Fists.
 *
 * What: steel gloves with a launching tube on top, worn on both arms by whoever has Rocket Fists as their
 *   active power. The tip of the loaded rocket looks out of the tube in its own colour.
 * How: buildGauntlet(slot) returns a group that points along -z, with the wrist at z 0. slot is the loaded kind
 *   (0 to 2) or -1 for empty tubes. wearGauntlets(model, slot) puts a pair on a person model and can be called
 *   every frame; null takes them off.
 * Exports: buildGauntlet, wearGauntlets.
 * Careful: an original design in worn steel, leather and brass. Materials are shared, so nothing has to be disposed.
 */
import { ROCKETS, ROCKET_TYPES } from '../data/rockets.js';
import { addPart, modelParts } from './models.js';

const STEEL = '#7f868d';
const PLATE = '#9aa1a7';
const DARK = '#2c3035';
const LEATHER = '#4a3021';
const BRASS = '#a98545';

export function buildGauntlet(slot) {
  const glove = new THREE.Group();
  addPart(glove, LEATHER, 0.17, 0.17, 0.08, 0, 0, 0.06);
  addPart(glove, STEEL, 0.19, 0.19, 0.2, 0, 0, -0.07);
  addPart(glove, BRASS, 0.2, 0.2, 0.025, 0, 0, 0.01);
  addPart(glove, BRASS, 0.2, 0.2, 0.025, 0, 0, -0.15);
  addPart(glove, DARK, 0.17, 0.16, 0.12, 0, -0.01, -0.23);
  for (let i = 0; i < 4; i++) {
    addPart(glove, PLATE, 0.035, 0.07, 0.06, -0.06 + i * 0.04, 0.03, -0.3);
  }
  addPart(glove, DARK, 0.11, 0.1, 0.32, 0, 0.14, -0.1);
  addPart(glove, PLATE, 0.125, 0.115, 0.03, 0, 0.14, -0.25);
  addPart(glove, PLATE, 0.125, 0.115, 0.03, 0, 0.14, 0.03);
  if (slot >= 0) {
    const { c } = ROCKETS[ROCKET_TYPES[slot]];
    addPart(glove, c, 0.075, 0.075, 0.08, 0, 0.14, -0.29);
    addPart(glove, c, 0.04, 0.04, 0.05, 0, 0.14, -0.35);
  }
  return glove;
}

/** slot: 0 to 2 loaded, -1 empty, null without the power. */
export function wearGauntlets(model, slot) {
  const worn = model.userData.gauntlets;
  if ((worn?.slot ?? null) === slot) {
    return;
  }
  worn?.gloves.forEach((glove) => {
    glove.parent.remove(glove);
    glove.traverse((part) => modelParts.delete(part));
  });
  model.userData.gauntlets = null;
  if (slot === null) {
    return;
  }
  // The last two limbs are the arms, which hang down.
  const gloves = model.userData.legs.slice(2).map((arm) => {
    const glove = buildGauntlet(slot);
    glove.scale.setScalar(1.4);
    glove.rotation.x = -Math.PI / 2;
    glove.position.y = -0.34;
    arm.add(glove);
    return glove;
  });
  model.userData.gauntlets = { slot, gloves };
}
