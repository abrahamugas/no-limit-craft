/*
 * Where your own typed traps are (player/order-traps.js).
 *
 * What: a ring of small glowing cubes on the ground around every trap of the local player.
 * How: one InstancedMesh for all of them, filled again whenever the list changes.
 * Exports: showOwnTraps.
 * Careful: only for whoever made them. For everybody else a trap can't be seen.
 */
import { scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';

const MOST = 20;
const CUBES = 12;
const RADIUS = 1.1;

const mesh = new THREE.InstancedMesh(
  cubeGeometry,
  new THREE.MeshBasicMaterial({ color: '#ffb84a', transparent: true, opacity: 0.75, toneMapped: false }),
  MOST * CUBES,
);
mesh.frustumCulled = false;
mesh.visible = false;
scene.add(mesh);

const matrix = new THREE.Matrix4();

/** spots are positions at the feet. */
export function showOwnTraps(spots) {
  mesh.count = Math.min(MOST, spots.length) * CUBES;
  mesh.visible = mesh.count > 0;
  spots.slice(0, MOST).forEach(({ x, y, z }, n) => {
    for (let i = 0; i < CUBES; i++) {
      const angle = (i / CUBES) * Math.PI * 2;
      matrix.makeScale(0.14, 0.14, 0.14);
      matrix.setPosition(x + Math.cos(angle) * RADIUS, y + 0.08, z + Math.sin(angle) * RADIUS);
      mesh.setMatrixAt(n * CUBES + i, matrix);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
}
