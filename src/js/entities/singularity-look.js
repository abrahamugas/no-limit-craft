/*
 * What Singularity looks like on players and in the world.
 *
 * What: Demons wear a crooked ring of cinder horns and glowing eyes, and dark embers rise off them. Everybody under a
 *   potion or a curse has small cubes in its colours circling around them. Your own marked spots show as a floating
 *   crystal that only you can see.
 * How: drawEffects(model, isDemon, effect keys, clock) is called every frame for each person and builds or removes
 *   what changed. drawMarks() keeps one crystal for each of your spots in this dimension.
 * Exports: drawEffects, drawMarks.
 * Careful: an original design; keep it that way. The cubes and crystals use shared materials. Horns are made with
 *   addPart(), so they have to leave modelParts when they come off.
 */
import { G, P } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { EFFECTS } from '../data/effects.js';
import { marksHere } from '../player/singularity.js';
import { addPart, cubeGeometry, modelParts } from './models.js';

const HORN = '#2a1c20';
const HORN_TIP = '#8a3a22';
const SMOKE = ['#1d1318', '#3b1a20', '#ff6a2a'];
const EMBERS = 14;
const CUBES_PER_EFFECT = 2;

const glowMaterials = {};
const glow = (color) =>
  (glowMaterials[color] ||= new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).convertSRGBToLinear(),
    toneMapped: false,
  }));

function glowCube(group, color, size) {
  const cube = new THREE.Mesh(cubeGeometry, glow(color));
  cube.scale.setScalar(size);
  group.add(cube);
  return cube;
}

/** Seven horns of different lengths in a tilted ring, the longest one over the left ear. */
function buildHorns() {
  const horns = new THREE.Group();
  [0.5, 0.34, 0.2, 0.14, 0.16, 0.24, 0.4].forEach((tall, i) => {
    const horn = new THREE.Group();
    const angle = (i / 7) * Math.PI * 2 + 0.4;
    horn.position.set(Math.cos(angle) * 0.21, 1.74, Math.sin(angle) * 0.21);
    horn.rotation.set(Math.sin(angle) * 0.55, 0, -Math.cos(angle) * 0.55);
    addPart(horn, HORN, 0.12, tall * 0.6, 0.12, 0, tall * 0.3, 0);
    addPart(horn, HORN, 0.08, tall * 0.4, 0.08, 0.02, tall * 0.75, 0);
    addPart(horn, HORN_TIP, 0.05, tall * 0.25, 0.05, 0.05, tall, 0);
    horns.add(horn);
  });
  for (const x of [-0.1, 0.1]) {
    const eye = glowCube(horns, '#ff7a2a', 0.09);
    eye.position.set(x, 1.56, 0.215);
    eye.scale.z = 0.04;
  }
  return horns;
}

function takeOff(model, name) {
  const worn = model.userData[name];
  if (worn) {
    model.remove(worn);
    worn.traverse((part) => modelParts.delete(part));
    model.userData[name] = null;
  }
}

function drawDemon(model, on, clock) {
  if (!on) {
    takeOff(model, 'demon');
    return;
  }
  let { demon } = model.userData;
  if (!demon) {
    demon = buildHorns();
    demon.userData.embers = Array.from({ length: EMBERS }, (unused, i) =>
      glowCube(demon, SMOKE[i % 5 === 0 ? 2 : i % 2], 0.1),
    );
    model.add(demon);
    model.userData.demon = demon;
  }
  demon.userData.embers.forEach((ember, i) => {
    const age = (clock * 0.45 + i / EMBERS) % 1;
    const angle = i * 2.4 + age * 1.6;
    const out = 0.34 + age * 0.22;
    ember.position.set(Math.cos(angle) * out, 0.15 + age * 2.1, Math.sin(angle) * out);
    ember.scale.setScalar(0.13 * Math.sin(Math.min(1, age * 1.15) * Math.PI) + 0.001);
  });
}

function drawOrbit(model, keys, clock) {
  const wanted = keys.join();
  if (model.userData.orbitOf !== wanted) {
    takeOff(model, 'orbit');
    model.userData.orbitOf = wanted;
    if (keys.length) {
      const orbit = new THREE.Group();
      keys.forEach((key) => {
        for (let i = 0; i < CUBES_PER_EFFECT; i++) {
          glowCube(orbit, EFFECTS[key].c, 0.08);
        }
      });
      model.add(orbit);
      model.userData.orbit = orbit;
    }
  }
  model.userData.orbit?.children.forEach((cube, i, { length }) => {
    const angle = (i / length) * Math.PI * 2 + clock * 1.5;
    cube.position.set(
      Math.cos(angle) * 0.62,
      1 + Math.sin(clock * 2 + i * 1.7) * 0.45,
      Math.sin(angle) * 0.62,
    );
    cube.rotation.set(clock + i, clock * 1.3, 0);
  });
}

export function drawEffects(model, isDemon, keys, clock) {
  drawDemon(model, isDemon, clock);
  drawOrbit(model, keys, clock);
}

// ---- marks ----

const crystals = new Map();

function buildCrystal() {
  const crystal = new THREE.Group();
  const core = glowCube(crystal, '#7a5cff', 0.3);
  core.rotation.set(0.6, 0, 0.6);
  glowCube(crystal, '#f0e8ff', 0.16);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    glowCube(crystal, i % 2 ? '#7a5cff' : '#1b1030', 0.08).position.set(
      Math.cos(angle) * 0.42,
      0,
      Math.sin(angle) * 0.42,
    );
  }
  scene.add(crystal);
  return crystal;
}

export function drawMarks(clock) {
  const marks = G.on ? marksHere() : [];
  for (const [mark, crystal] of crystals) {
    if (!marks.includes(mark)) {
      scene.remove(crystal);
      crystals.delete(mark);
    }
  }
  for (const mark of marks) {
    if (!crystals.has(mark)) {
      crystals.set(mark, buildCrystal());
    }
    const crystal = crystals.get(mark);
    const [x, y, z] = mark.p;
    // Out of the way while you stand in it.
    const isNear = Math.hypot(P.p.x - x, P.p.z - z) < 1.2 && Math.abs(P.p.y - y) < 3;
    crystal.visible = !isNear;
    crystal.position.set(x, y + 1.1 + Math.sin(clock * 1.6 + x) * 0.12, z);
    crystal.rotation.y = clock * 0.9;
  }
}
