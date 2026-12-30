/*
 * Creature models.
 *
 * What: builds the box model for any creature type.
 * How: each "look" (biped, quad, bug, blob, float, bird, fly, tickler) has a builder that lays out the
 *   shared body, then adds extras for particular creatures (a hat, horns, a shell, ...). Limbs that
 *   swing are pivot groups collected in group.userData.legs; entities/creature-draw.js animates them.
 *   Wings carry userData.w (-1 left, +1 right) and Tickler arms carry userData.arm.
 *   A Cairnroot is a pile of stones on four root legs: each stone turns by itself (userData.stone) and two
 *   loose stones circle it (userData.orbit).
 *   A shadow hand is an arm and fingers whose joints bend (userData.reach: 1 the arm, 2 a finger).
 * Exports: buildCreatureModel.
 * Careful: the order of the limbs matters to the walk animation (bipeds: two legs then two arms;
 *   quads: four legs). Sizes are in blocks before the creature's own scale is applied. The model is
 *   added to the scene here; remove it with removeModel() from models.js.
 */
import { lighten } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { CREATURES } from '../data/creatures.js';
import { addPart } from './models.js';

const WHITE = '#fff';
const EYE_DARK = '#1c102a';
const LIT = new THREE.MeshBasicMaterial({ color: '#f59a1c', toneMapped: false });

/** Helpers bound to one model: part(), eyes() and leg(). */
function makeTools(group, limbs) {
  const part = (color, width, height, depth, x, y, z) => addPart(group, color, width, height, depth, x, y, z);
  const eyes = (y, z, size = 0.1, spacing = 0.13) => {
    for (const x of [-spacing, spacing]) {
      part(WHITE, size * 1.3, size * 1.5, 0.05, x, y, z);
      part(EYE_DARK, size * 0.7, size * 0.9, 0.05, x, y - 0.01, z + 0.03);
    }
  };
  const leg = (x, z, length, thickness, color, pivotY = length) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, pivotY, z);
    addPart(pivot, color, thickness, length, thickness, 0, -length / 2, 0);
    group.add(pivot);
    limbs.push(pivot);
  };
  return { part, eyes, leg };
}

function buildBiped(key, body, accent, { part, eyes, leg }) {
  leg(-0.15, 0, 0.6, 0.22, accent);
  leg(0.15, 0, 0.6, 0.22, accent);
  part(body, 0.62, 0.6, 0.36, 0, 0.88, 0);
  part(accent, 0.64, 0.14, 0.38, 0, 0.74, 0);
  part(body, 0.5, 0.44, 0.46, 0, 1.42, 0);
  eyes(1.46, 0.24);
  part(accent, 0.24, 0.06, 0.05, 0, 1.28, 0.24);
  leg(-0.42, 0, 0.6, 0.18, body, 1.15);
  leg(0.42, 0, 0.6, 0.18, body, 1.15);
  if (key === 'zombie') {
    part(accent, 0.6, 0.1, 0.56, 0, 1.68, 0);
    part(accent, 0.2, 0.2, 0.2, 0, 1.8, 0);
  }
  if (key === 'robot') {
    part(accent, 0.05, 0.3, 0.05, 0, 1.8, 0);
    part('#ffe98a', 0.14, 0.14, 0.14, 0, 1.98, 0);
  }
  if (key === 'gloomcap') {
    part(accent, 1, 0.3, 1, 0, 1.75, 0);
    part(accent, 0.6, 0.2, 0.6, 0, 1.95, 0);
    part(WHITE, 0.2, 0.1, 0.2, 0.3, 1.9, 0.25);
    part(WHITE, 0.2, 0.1, 0.2, -0.3, 1.9, -0.1);
  }
  if (key === 'frostimp') {
    for (const x of [-0.35, 0.35]) {
      part(body, 0.35, 0.14, 0.08, x, 1.5, 0);
    }
  }
  if (key === 'ogre') {
    part(body, 0.8, 0.5, 0.6, 0, 0.85, 0.12);
    for (const x of [-0.12, 0.12]) {
      part('#fff4e6', 0.07, 0.16, 0.07, x, 1.34, 0.27);
    }
  }
  if (key === 'stoneling') {
    part(accent, 0.5, 0.4, 0.12, 0, 1.12, 0.26);
    part(accent, 0.3, 0.2, 0.3, 0, 1.72, 0);
  }
  if (key === 'golem') {
    part(accent, 0.7, 0.3, 0.5, 0, 1.2, -0.1);
  }
  if (key === 'skeleton') {
    part('#7a4a2c', 0.1, 0.6, 0.1, 0.42, 0.9, 0.3);
  }
}

function buildQuad(key, body, accent, { part, eyes, leg }) {
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.3, 0.3]) {
      leg(x, z, 0.4, 0.16, accent);
    }
  }
  part(body, 0.62, 0.55, 1, 0, 0.66, 0);
  part(body, 0.42, 0.42, 0.4, 0, 1, 0.6);
  eyes(1.05, 0.81, 0.08, 0.11);
  part(accent, 0.24, 0.14, 0.12, 0, 0.88, 0.84);
  part(body, 0.1, 0.2, 0.08, -0.16, 1.28, 0.56);
  part(body, 0.1, 0.2, 0.08, 0.16, 1.28, 0.56);
  part(accent, 0.1, 0.1, 0.35, 0, 0.8, -0.62);
  if (key === 'cow') {
    part(accent, 0.3, 0.3, 0.4, 0.2, 0.75, 0.1);
    part(accent, 0.25, 0.2, 0.3, -0.22, 0.6, -0.25);
  }
  if (key === 'sheep') {
    part(body, 0.8, 0.7, 1.05, 0, 0.75, -0.05);
  }
  if (key === 'horse') {
    part(accent, 0.1, 0.5, 0.5, 0, 1.2, 0.35);
  }
}

/** Extras keyed by creature rather than by look. In practice all of these are quads. */
function addSpeciesExtras(key, body, accent, { part }) {
  if (key === 'bear') {
    part(accent, 0.64, 0.12, 0.3, 0, 0.7, 0.15);
    part(accent, 0.64, 0.12, 0.3, 0, 0.7, -0.3);
  }
  if (key === 'goat') {
    for (const x of [-0.2, 0.2]) {
      part(accent, 0.1, 0.35, 0.1, x, 1.35, 0.5);
      part(accent, 0.1, 0.1, 0.3, x, 1.5, 0.36);
    }
  }
  if (key === 'boar') {
    for (const x of [-0.15, 0.15]) {
      part(accent, 0.07, 0.2, 0.07, x, 0.92, 0.9);
    }
  }
  if (key === 'rabbit') {
    for (const x of [-0.12, 0.12]) {
      part(body, 0.12, 0.5, 0.08, x, 1.42, 0.55);
    }
  }
  if (key === 'deer') {
    for (const x of [-0.18, 0.18]) {
      part(accent, 0.06, 0.5, 0.06, x, 1.45, 0.55);
      part(accent, 0.3, 0.06, 0.06, x * 1.7, 1.55, 0.55);
    }
  }
  if (key === 'turtle') {
    part(accent, 0.95, 0.55, 1.05, 0, 0.8, -0.1);
    part('#ff8a75', 0.2, 0.2, 0.2, 0.1, 1.1, -0.1);
  }
  if (key === 'thornback') {
    for (let i = 0; i < 4; i++) {
      part(accent, 0.12, 0.35, 0.12, i % 2 ? 0.12 : -0.12, 1.05, 0.3 - i * 0.22);
    }
  }
  if (key === 'cinderpup') {
    for (let i = 0; i < 3; i++) {
      part(i % 2 ? '#ffd83d' : accent, 0.2, 0.25, 0.2, 0, 1.02, 0.2 - i * 0.28);
    }
  }
  if (key === 'panda') {
    part(accent, 0.65, 0.57, 0.3, 0, 0.67, 0.25);
  }
}

/** Extras of the creatures of the private dimensions (data/natives.js). */
function addNativeExtras({ k: key, native, part: role, look }, body, accent, { part }) {
  if (role === 'boss') {
    // A crown of spikes, heavy shoulders and a lit heart.
    for (let i = -2; i <= 2; i++) {
      part(accent, 0.09, 0.42 - Math.abs(i) * 0.09, 0.09, i * 0.12, 1.8 - Math.abs(i) * 0.03, 0);
    }
    for (const side of [-1, 1]) {
      part(accent, 0.34, 0.2, 0.46, side * 0.44, 1.24, 0);
      part(accent, 0.1, 0.34, 0.1, side * 0.5, 1.46, 0.08);
      part(accent, 0.1, 0.26, 0.1, side * 0.36, 1.42, -0.1);
    }
    part(accent, 0.12, 0.4, 0.12, 0, 1.1, -0.24);
    part('#ffb84a', 0.18, 0.18, 0.06, 0, 0.98, 0.2).material = LIT;
  } else if (look === 'biped') {
    if (role === 'friend') {
      // A little hat: snow, moss or petals.
      part(accent, 0.62, 0.1, 0.58, 0, 1.68, 0);
      part(native === 'garden' ? '#ffe28a' : body, 0.28, 0.16, 0.28, 0, 1.79, 0);
    } else {
      for (const [x, tall] of [
        [-0.18, 0.26],
        [0, 0.4],
        [0.18, 0.26],
      ]) {
        part(accent, 0.1, tall, 0.1, x, 1.62 + tall / 2, 0);
      }
      part(accent, 0.2, 0.2, 0.2, 0.42, 0.6, 0.1);
    }
  }
  if (key === 'frosthorn') {
    for (const x of [-0.17, 0.17]) {
      part(accent, 0.07, 0.55, 0.07, x, 1.5, 0.56);
      part(accent, 0.26, 0.07, 0.07, x * 1.8, 1.55, 0.56);
    }
  }
  if (key === 'fernback') {
    for (let i = 0; i < 4; i++) {
      part(accent, 0.5 - (i % 2) * 0.16, 0.26, 0.12, 0, 1.03, 0.36 - i * 0.24);
    }
  }
  if (key === 'icefang' || key === 'bramblehound') {
    for (let i = 0; i < 4; i++) {
      part(accent, 0.1, 0.34 - i * 0.04, 0.1, i % 2 ? 0.1 : -0.1, 1.06, 0.34 - i * 0.24);
    }
    for (const x of [-0.12, 0.12]) {
      part(WHITE, 0.06, 0.18, 0.06, x, 0.76, 0.86);
    }
  }
  if (key === 'rootling' || key === 'gloomcrawler') {
    part(accent, 0.16, 0.2, 0.16, 0, 0.74, -0.2);
    part(accent, 0.1, 0.14, 0.1, 0.16, 0.7, 0.02);
  }
}

function buildBug(key, body, accent, { part, eyes, leg }) {
  for (const x of [-0.35, 0.35]) {
    for (const z of [-0.25, 0, 0.25]) {
      leg(x, z, 0.35, 0.09, body);
    }
  }
  part(body, 0.6, 0.34, 0.6, 0, 0.45, -0.1);
  part(body, 0.4, 0.3, 0.3, 0, 0.45, 0.32);
  eyes(0.56, 0.48, 0.09);
  part(accent, 0.3, 0.05, 0.3, 0, 0.63, -0.1);
  if (key === 'snapper') {
    for (const x of [-0.45, 0.45]) {
      part(accent, 0.22, 0.2, 0.35, x, 0.45, 0.5);
    }
    for (let i = 0; i < 3; i++) {
      part(i > 1 ? accent : body, 0.18, 0.25, 0.18, 0, 0.65 + i * 0.22, -0.45 + (i > 1 ? 0.12 : 0));
    }
  }
  if (key === 'crab') {
    part(body, 0.25, 0.2, 0.3, -0.5, 0.5, 0.45);
    part(body, 0.25, 0.2, 0.3, 0.5, 0.5, 0.45);
  }
}

function buildBlob(key, body, accent, { part, eyes }) {
  part(body, 1, 0.8, 1, 0, 0.42, 0);
  part(lighten(body), 0.7, 0.3, 0.7, 0, 0.9, 0);
  eyes(0.55, 0.51, 0.13, 0.2);
  part(accent, 0.3, 0.07, 0.05, 0, 0.3, 0.51);
}

function buildFloater(key, body, accent, { part, eyes }) {
  part(body, 0.7, 0.8, 0.6, 0, 1, 0);
  part(body, 0.5, 0.3, 0.4, 0, 0.5, -0.1);
  part(body, 0.25, 0.25, 0.2, 0, 0.28, -0.2);
  eyes(1.08, 0.31, 0.12, 0.15);
  part(accent, 0.16, 0.16, 0.05, 0, 0.85, 0.31);
  if (key === 'lanternjaw') {
    part(body, 0.06, 0.4, 0.06, 0, 1.55, 0.1);
    part(accent, 0.18, 0.18, 0.18, 0, 1.75, 0.25);
    part(WHITE, 0.5, 0.08, 0.05, 0, 0.75, 0.31);
  }
  if (key === 'jelly') {
    for (const x of [-0.2, 0, 0.2]) {
      part(accent, 0.07, 0.6, 0.07, x, 0.2, 0);
    }
  }
}

function buildBird(key, body, accent, { part, eyes, leg }) {
  leg(-0.12, 0, 0.3, 0.08, accent);
  leg(0.12, 0, 0.3, 0.08, accent);
  part(body, 0.55, 0.5, 0.7, 0, 0.55, 0);
  part(body, 0.36, 0.36, 0.34, 0, 0.98, 0.3);
  eyes(1.03, 0.48, 0.08, 0.1);
  part(accent, 0.16, 0.1, 0.2, 0, 0.92, 0.54);
  part('#d8383f', 0.08, 0.16, 0.2, 0, 1.22, 0.28);
}

function buildFlyer(key, body, accent, { part, eyes }, group, limbs) {
  part(body, 0.5, 0.45, 0.9, 0, 0.8, 0);
  part(body, 0.4, 0.38, 0.4, 0, 1, 0.6);
  eyes(1.08, 0.81, 0.09, 0.11);
  part(accent, 0.52, 0.15, 0.2, 0, 0.8, 0.1);
  part(accent, 0.52, 0.15, 0.2, 0, 0.8, -0.25);
  part(body, 0.16, 0.16, 0.7, 0, 0.75, -0.7);
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.25, 1, 0);
    wing.userData.w = side;
    addPart(wing, key === 'bee' ? '#e6fbff' : accent, 0.9, 0.06, 0.5, side * 0.45, 0, 0);
    group.add(wing);
    limbs.push(wing);
  }
}

function buildTickler(key, body, accent, { part, eyes, leg }, group, limbs) {
  leg(-0.16, 0, 0.6, 0.2, '#ffd83d');
  leg(0.16, 0, 0.6, 0.2, '#8d4fd1');
  part(body, 0.75, 0.7, 0.45, 0, 0.95, 0);
  part(accent, 0.8, 0.12, 0.5, 0, 0.95, 0);
  part('#fff4e6', 0.6, 0.5, 0.5, 0, 1.55, 0);
  eyes(1.62, 0.27, 0.13, 0.15);
  part('#d8383f', 0.4, 0.1, 0.05, 0, 1.4, 0.27);
  part(accent, 0.7, 0.1, 0.6, 0, 1.84, 0);
  part(body, 0.3, 0.35, 0.3, -0.18, 2.02, 0);
  part('#ffd83d', 0.3, 0.3, 0.3, 0.2, 2, 0);
  // Four tickling arms, each ending in a feather.
  for (const x of [-0.5, 0.5]) {
    for (const y of [1.2, 0.95]) {
      const arm = new THREE.Group();
      arm.position.set(x, y, 0);
      addPart(arm, body, 0.14, 0.14, 0.7, 0, 0, 0.35);
      addPart(arm, WHITE, 0.1, 0.3, 0.25, 0, 0.05, 0.8);
      arm.userData.arm = 1;
      group.add(arm);
      limbs.push(arm);
    }
  }
}

/** A dark arm that reaches out of the ground, with an open hand. */
function buildHand(key, skin, glow, tools, group, limbs) {
  const DEEP = '#0e0a1a';
  addPart(group, DEEP, 0.62, 0.06, 0.62, 0, 0.03, 0);
  addPart(group, glow, 0.4, 0.05, 0.4, 0, 0.06, 0);
  const joint = (parent, x, y, z, reach) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.userData.reach = reach;
    parent.add(pivot);
    limbs.push(pivot);
    return pivot;
  };
  const arm = joint(group, 0, 0, 0, 1);
  addPart(arm, DEEP, 0.32, 0.4, 0.3, 0, 0.2, 0);
  addPart(arm, skin, 0.25, 0.5, 0.23, 0, 0.6, 0);
  addPart(arm, glow, 0.03, 0.55, 0.02, 0.05, 0.55, 0.125);
  addPart(arm, skin, 0.46, 0.4, 0.18, 0, 1.02, 0);
  addPart(arm, DEEP, 0.34, 0.26, 0.05, 0, 1.02, 0.1);
  for (const [x, long] of [
    [-0.18, 0.26],
    [-0.06, 0.34],
    [0.06, 0.32],
    [0.18, 0.24],
  ]) {
    const finger = joint(arm, x, 1.2, 0, 2);
    addPart(finger, skin, 0.09, long, 0.1, 0, long / 2, 0);
    const tip = joint(finger, 0, long, 0, 2);
    addPart(tip, skin, 0.08, long * 0.7, 0.09, 0, long * 0.35, 0);
    addPart(tip, glow, 0.06, 0.08, 0.06, 0, long * 0.72, 0.02);
  }
  const thumb = new THREE.Group();
  thumb.position.set(0.24, 0.92, 0.02);
  thumb.rotation.z = -0.9;
  arm.add(thumb);
  addPart(thumb, skin, 0.1, 0.3, 0.11, 0, 0.15, 0);
  addPart(thumb, glow, 0.07, 0.08, 0.07, 0, 0.32, 0.01);
}

/** A snapping plant on a stem, walking on leaves. The two jaws are limbs that creature-draw.js opens and closes. */
function buildSprig(key, green, pink, tools, group, limbs) {
  const DARK = '#3f6826';
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Group();
    leaf.rotation.y = (i / 6) * Math.PI * 2;
    addPart(leaf, i % 2 ? '#5f9a3a' : '#4d8230', 0.24, 0.05, 0.5, 0, 0.09, 0.3).rotation.x = 0.25;
    group.add(leaf);
  }
  addPart(group, DARK, 0.2, 0.45, 0.2, 0, 0.3, -0.04);
  addPart(group, green, 0.17, 0.45, 0.17, 0, 0.7, -0.08);
  for (const side of [-1, 1]) {
    addPart(group, '#5f9a3a', 0.42, 0.05, 0.2, side * 0.28, 0.62, -0.02).rotation.z = side * 0.45;
  }
  for (const jaw of [1, -1]) {
    const half = new THREE.Group();
    half.position.set(0, 1.05, -0.14);
    half.userData.jaw = jaw;
    addPart(half, green, 0.6, 0.14, 0.6, 0, jaw * 0.09, 0.3);
    addPart(half, DARK, 0.42, 0.09, 0.42, 0, jaw * 0.19, 0.28);
    addPart(half, pink, 0.5, 0.04, 0.5, 0, jaw * 0.01, 0.3);
    for (let i = 0; i < 4; i++) {
      addPart(half, '#efe9cf', 0.05, 0.13, 0.05, -0.225 + i * 0.15, jaw * -0.05, 0.58);
    }
    group.add(half);
    limbs.push(half);
  }
}

/** A cairn that walks: no arms and no face, only three small lights in the middle stone. */
function buildCairn(key, stone, root, tools, group, limbs) {
  const MOSS = '#7f8f35';
  for (const [x, z] of [
    [-0.34, -0.3],
    [0.34, -0.3],
    [-0.34, 0.3],
    [0.34, 0.3],
  ]) {
    // A thick root that bends outwards and splits into toes.
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.42, z);
    addPart(pivot, root, 0.17, 0.24, 0.17, x * 0.2, -0.08, z * 0.2);
    addPart(pivot, root, 0.2, 0.2, 0.2, x * 0.55, -0.24, z * 0.55);
    addPart(pivot, '#744a31', 0.1, 0.08, 0.26, x * 0.75, -0.38, z * 1.1);
    addPart(pivot, '#744a31', 0.26, 0.08, 0.1, x * 1.15, -0.38, z * 0.75);
    group.add(pivot);
    limbs.push(pivot);
  }
  const layer = (order, y) => {
    const pivot = new THREE.Group();
    pivot.position.y = y;
    pivot.userData.stone = order;
    group.add(pivot);
    limbs.push(pivot);
    return pivot;
  };
  const bottom = layer(1, 0.55);
  addPart(bottom, stone, 0.92, 0.3, 0.78, 0, 0, 0);
  addPart(bottom, '#7d7768', 0.7, 0.1, 0.86, 0.04, 0.02, 0);
  addPart(bottom, root, 0.98, 0.07, 0.2, 0, 0.06, 0.28);
  addPart(bottom, MOSS, 0.4, 0.06, 0.3, -0.22, 0.17, 0.2);
  const middle = layer(2, 0.88);
  addPart(middle, '#8a8372', 0.7, 0.32, 0.62, 0.03, 0, 0);
  addPart(middle, root, 0.09, 0.38, 0.68, -0.2, 0, 0);
  for (const [x, y] of [
    [0.02, -0.06],
    [0.24, -0.06],
    [0.13, 0.08],
  ]) {
    addPart(middle, '#ffb84a', 0.09, 0.09, 0.05, x, y, 0.32).material = LIT;
  }
  const top = layer(3, 1.18);
  addPart(top, '#5f5b50', 0.54, 0.24, 0.5, -0.03, 0, 0);
  addPart(top, MOSS, 0.6, 0.09, 0.56, -0.03, 0.15, 0);
  addPart(top, '#a9b53c', 0.18, 0.09, 0.16, -0.18, 0.23, 0.1);
  // A sprout that leans forward with a lit seed pod at its end.
  addPart(top, root, 0.06, 0.3, 0.06, 0.08, 0.32, 0);
  addPart(top, root, 0.06, 0.06, 0.24, 0.08, 0.46, 0.1);
  addPart(top, '#ffb84a', 0.13, 0.16, 0.13, 0.08, 0.37, 0.22).material = LIT;
  for (const side of [-1, 1]) {
    const loose = new THREE.Group();
    loose.userData.orbit = side;
    addPart(loose, '#7d7768', 0.26, 0.24, 0.28, 0, 0, 0);
    addPart(loose, root, 0.29, 0.06, 0.1, 0, 0.03, 0);
    addPart(loose, MOSS, 0.16, 0.05, 0.16, 0, 0.14, 0);
    group.add(loose);
    limbs.push(loose);
  }
}

export function buildCreatureModel(key) {
  const type = CREATURES[key];
  const group = new THREE.Group();
  const limbs = [];
  const tools = makeTools(group, limbs);
  const body = type.c;
  const accent = type.c2;
  if (type.look === 'biped') {
    buildBiped(key, body, accent, tools);
  }
  if (type.look === 'quad') {
    buildQuad(key, body, accent, tools);
  }
  addSpeciesExtras(key, body, accent, tools);
  if (type.native) {
    addNativeExtras(type, body, accent, tools);
  }
  if (type.look === 'bug') {
    buildBug(key, body, accent, tools);
  }
  if (type.look === 'blob') {
    buildBlob(key, body, accent, tools);
  }
  if (type.look === 'float') {
    buildFloater(key, body, accent, tools);
  }
  if (type.look === 'bird') {
    buildBird(key, body, accent, tools);
  }
  if (type.look === 'fly') {
    buildFlyer(key, body, accent, tools, group, limbs);
  }
  if (type.look === 'tickler') {
    buildTickler(key, body, accent, tools, group, limbs);
  }
  if (type.look === 'hand') {
    buildHand(key, body, accent, tools, group, limbs);
  }
  if (type.look === 'sprig') {
    buildSprig(key, body, accent, tools, group, limbs);
  }
  if (type.look === 'cairn') {
    buildCairn(key, body, accent, tools, group, limbs);
  }
  group.userData.legs = limbs;
  group.scale.setScalar(type.s);
  scene.add(group);
  return group;
}
