/*
 * Fists and spikes that shoot out of the ground, for the alchemy power.
 *
 * What: a giant fist made of the block it comes out of, and a row of spikes that leads up to it.
 * How: showFists() builds them from boxes that all wear the picture of one block (entities/block-model.js), drawn
 *   as one InstancedMesh for the fist and one for the spikes. They come up fast, stand for a moment and sink again.
 *   Friends get the same in a "fists" message (net/alchemy-messages.js).
 * Exports: showFists, stepFists, clearFists, fistCount.
 * Careful: only a picture: no block of the world changes. player/alchemy.js decides who gets hurt. Every
 *   showFists() makes its own textures, which drop() frees.
 */
import { scene } from '../core/renderer.js';
import { burst } from './particles.js';
import { BLOCKS } from '../data/blocks.js';
import { buildBlockMesh, disposeOwnMesh } from './block-model.js';

const RISE = 0.16;
const STAY = 0.75;
const SINK = 0.5;
const MOST = 6;
const SPIKE_STEPS = [
  [0.95, 0.9],
  [0.72, 0.8],
  [0.48, 0.7],
  [0.24, 0.6],
];

let shown = [];

/** Boxes of a fist whose knuckles are `height` above the ground: [x, y, z, width, height, depth]. */
function fistBoxes(height) {
  const boxes = [];
  const wrist = Math.max(0.5, height - 2.6);
  // Forearm, a little narrower towards the wrist, from under the ground.
  for (let y = -1; y < wrist; y += 0.85) {
    const wide = 0.98 - 0.2 * Math.max(0, y / wrist);
    for (const x of [-0.5, 0.5]) {
      for (const z of [-0.5, 0.5]) {
        boxes.push([x * wide, y + 0.42, z * wide, wide, 0.86, wide]);
      }
    }
  }
  // Back of the hand.
  for (const x of [-0.9, 0, 0.9]) {
    for (const y of [0.45, 1.3]) {
      boxes.push([x, wrist + y, -0.35, 0.9, 0.86, 1.05]);
    }
  }
  // Four fingers folded over the top and down the front, with gaps between them.
  [-1.02, -0.34, 0.34, 1.02].forEach((x, i) => {
    const long = i === 1 || i === 2 ? 0.12 : 0;
    boxes.push([x, wrist + 2 + long, 0.1, 0.6, 0.62, 1.5]);
    boxes.push([x, wrist + 1.35 + long, 0.72, 0.6, 0.9, 0.6]);
  });
  // The thumb across them.
  boxes.push([1.32, wrist + 0.5, 0.35, 0.5, 0.75, 0.9]);
  boxes.push([0.62, wrist + 0.62, 0.95, 1.35, 0.5, 0.5]);
  return boxes;
}

const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const scale = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();

/** The same block picture on many boxes: [x, y, z, width, height, depth, tilt x, tilt z]. */
function manyOf(block, boxes) {
  const mesh = new THREE.InstancedMesh(block.geometry, block.material, boxes.length);
  boxes.forEach(([x, y, z, wide, high, deep, tiltX = 0, tiltZ = 0], i) => {
    turn.setFromEuler(euler.set(tiltX, 0, tiltZ));
    mesh.setMatrixAt(i, matrix.compose(place.set(x, y, z), turn, scale.set(wide, high, deep)));
  });
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

/** One spike as boxes that get smaller, leaning a little. `i` makes each one different. */
function spikeBoxes(i, x, y, z, tall) {
  const [tiltX, tiltZ] = [Math.sin(i * 2.7) * 0.22, Math.cos(i * 1.9) * 0.22];
  let up = 0;
  return SPIKE_STEPS.map(([wide, high]) => {
    const at = up + (high * tall) / 2;
    up += high * tall * 0.92;
    return [x - tiltZ * at, y + at, z + tiltX * at, wide, high * tall, wide, tiltX, tiltZ];
  });
}

/**
 * block: what they are made of. p: where the fist comes up. height: how high its knuckles get. yaw: the way it
 * looks. spikes: places [x, y, z] in a row, the first one first.
 */
export function showFists({ block, p, height, yaw, spikes }) {
  const model = buildBlockMesh(block);
  const fist = manyOf(model, fistBoxes(height));
  fist.rotation.y = yaw;
  const rows = spikes.map(([x, y, z], i) => {
    const mesh = manyOf(model, spikeBoxes(i, 0, 0, 0, 0.7 + (i / spikes.length) * 0.5));
    mesh.position.set(x, y, z);
    return { mesh, y, tall: 3.4, wait: i * 0.025 };
  });
  const parts = [...rows, { mesh: fist, y: p.y, tall: height + 1, wait: spikes.length * 0.025 }];
  fist.position.copy(p);
  shown.push({ model, parts, age: 0 });
  const colors = [BLOCKS[block].c, BLOCKS[block].top || BLOCKS[block].c];
  burst(p, colors, 26, 6);
  spikes.filter((spot, i) => i % 3 === 1).forEach((spot) => burst(new THREE.Vector3(...spot), colors, 5, 4));
  if (shown.length > MOST) {
    drop(shown.shift());
  }
  stepFists(0);
}

function drop({ model, parts }) {
  parts.forEach(({ mesh }) => {
    scene.remove(mesh);
    mesh.dispose();
  });
  disposeOwnMesh(model);
}

export function stepFists(dt) {
  for (const entry of [...shown]) {
    entry.age += dt;
    let going = false;
    for (const { mesh, y, tall, wait } of entry.parts) {
      const age = entry.age - wait;
      const up =
        age < RISE ? Math.max(0, age / RISE) : age < RISE + STAY ? 1 : 1 - (age - RISE - STAY) / SINK;
      going = going || age < RISE + STAY + SINK;
      // A little too far at first, as if it was thrown.
      const over = age > RISE && age < RISE + 0.12 ? 0.25 : 0;
      mesh.position.y = y - (1 - Math.max(0, up)) * tall + over;
      mesh.visible = up > 0;
    }
    if (!going) {
      drop(entry);
      shown = shown.filter((other) => other !== entry);
    }
  }
}

export function clearFists() {
  shown.forEach(drop);
  shown = [];
}

export const fistCount = () => shown.length;
