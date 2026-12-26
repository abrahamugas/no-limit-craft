/*
 * The look of a Cairnroot that bursts.
 *
 * What: its stones fly apart, and a crown of thorny roots whips out of the ground where it stood and
 *   sinks back again.
 * How: setCount bursts share one InstancedMesh of cubes. The first ROOTS cubes of a set are thin roots that
 *   grow up and outwards, the others are stones and glowing seeds that fly in an arc.
 * Exports: setCount, showRootburst, stepRootbursts.
 * Careful: only a picture. player/golem-burst.js decides who is hurt, and friends draw it when they get a
 *   "rootburst" message. An army is bigger than setCount: only the golems nearest to their owner are drawn.
 */
import { tone } from '../core/audio.js';
import { rnd, pick } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';

/** How many can be seen at once. */
export const setCount = 40;
const ROOTS = 9;
const PIECES = 22;
const SECONDS = 1.1;
const ROOT_COLORS = ['#5a3524', '#6e4630', '#4a3a22'];
const STONE_COLORS = ['#6f6a5e', '#8a8474', '#7f8f35', '#ffb84a'];

const total = setCount * PIECES;
const mesh = new THREE.InstancedMesh(
  cubeGeometry,
  new THREE.MeshLambertMaterial({ color: '#ffffff' }),
  total,
);
mesh.frustumCulled = false;
mesh.visible = false;
scene.add(mesh);

const pieces = Array.from({ length: total }, () => ({ life: 0 }));
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const color = new THREE.Color();
const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
let nextSet = 0;

for (let slot = 0; slot < total; slot++) {
  mesh.setMatrixAt(slot, nothing);
  mesh.setColorAt(slot, color);
}

export function showRootburst(at, loud) {
  for (let i = 0; i < PIECES; i++) {
    const slot = nextSet * PIECES + i;
    const root = i < ROOTS;
    pieces[slot] = {
      life: SECONDS,
      at: at.clone(),
      root,
      angle: root ? (i / ROOTS) * Math.PI * 2 + rnd(-0.2, 0.2) : rnd(0, Math.PI * 2),
      out: root ? rnd(0.7, 1.6) : rnd(3, 8),
      up: root ? rnd(1.8, 3.4) : rnd(4, 9),
      size: root ? rnd(0.12, 0.2) : rnd(0.15, 0.5),
      spin: rnd(-8, 8),
    };
    mesh.setColorAt(slot, color.set(pick(root ? ROOT_COLORS : STONE_COLORS)).convertSRGBToLinear());
  }
  mesh.instanceColor.needsUpdate = true;
  mesh.visible = true;
  nextSet = (nextSet + 1) % setCount;
  if (loud) {
    // Stone cracking, then the snap of the roots.
    tone(85, 0.7, 'sawtooth', 30);
    tone(1300, 0.09, 'triangle', 240);
  }
}

function place(piece, slot) {
  const age = SECONDS - piece.life;
  const { at, angle, out, up, size } = piece;
  if (piece.root) {
    // Whips out in a moment, stands, and sinks back.
    const grown = Math.min(1, age * 7) * Math.min(1, piece.life * 2.5);
    const height = up * grown;
    position.set(
      at.x + Math.sin(angle) * out * (0.5 + grown * 0.5),
      at.y + height * 0.42,
      at.z + Math.cos(angle) * out * (0.5 + grown * 0.5),
    );
    turn.setFromEuler(euler.set(0.55 * Math.cos(angle), 0, -0.55 * Math.sin(angle)));
    scale.set(size, Math.max(0.01, height), size);
  } else {
    const left = Math.min(1, piece.life * 3) * size;
    position.set(
      at.x + Math.sin(angle) * out * age,
      Math.max(at.y + left / 2, at.y + 1 + up * age - 11 * age * age),
      at.z + Math.cos(angle) * out * age,
    );
    turn.setFromEuler(euler.set(piece.spin * age, piece.spin * 0.6 * age, 0));
    scale.setScalar(left);
  }
  mesh.setMatrixAt(slot, matrix.compose(position, turn, scale));
}

export function stepRootbursts(dt) {
  if (!mesh.visible) {
    return;
  }
  let alive = false;
  pieces.forEach((piece, slot) => {
    if (piece.life <= 0) {
      return;
    }
    piece.life -= dt;
    if (piece.life > 0) {
      alive = true;
      place(piece, slot);
    } else {
      mesh.setMatrixAt(slot, nothing);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = alive;
}
