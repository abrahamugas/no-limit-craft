/*
 * The trail of somebody who moves through the ground of their Gloom Domain.
 *
 * What: a mound of glowing Gloomroot over the player, and a trail of smaller ones behind them that sinks away.
 * How: drawRootTrail(position) is called every frame while the player is below (player/domain-powers.js), and with null
 *   otherwise. It drops a mound every STEP blocks. They get lower until they are gone after LASTS seconds.
 * Exports: drawRootTrail.
 * Careful: these are models, not blocks, and are drawn in this game only: nobody else may see the trail.
 */
import { scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';
import { pieceMaterial } from './domain-body.js';

const STEP = 0.7;
const LASTS = 5;
const MOST = 120;

/** Lowest first is oldest: { mesh, left, wide }. */
const mounds = [];
let head = null;
let last = null;

function mound() {
  const mesh = new THREE.Mesh(cubeGeometry, pieceMaterial('gloom'));
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
}

function drop(position) {
  const wide = 0.45 + Math.random() * 0.3;
  const mesh = mound();
  mesh.position.set(
    position.x + Math.random() * 0.3 - 0.15,
    position.y,
    position.z + Math.random() * 0.3 - 0.15,
  );
  mesh.rotation.y = Math.random() * 3;
  mounds.push({ mesh, left: LASTS, wide });
  if (mounds.length > MOST) {
    scene.remove(mounds.shift().mesh);
  }
}

export function drawRootTrail(position, dt) {
  if (position) {
    head ??= mound();
    head.visible = true;
    head.position.copy(position);
    head.rotation.y += dt * 2;
    head.scale.set(0.95, 0.5, 0.95);
    if (!last || last.distanceTo(position) > STEP) {
      drop(position);
      last = position.clone();
    }
  } else {
    last = null;
    if (head) {
      head.visible = false;
    }
  }
  for (const one of [...mounds]) {
    one.left -= dt;
    if (one.left <= 0) {
      scene.remove(one.mesh);
      mounds.splice(mounds.indexOf(one), 1);
    } else {
      const high = one.left / LASTS;
      one.mesh.scale.set(one.wide, 0.32 * high + 0.02, one.wide);
    }
  }
}
