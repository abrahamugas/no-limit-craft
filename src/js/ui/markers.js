/*
 * Direction markers.
 *
 * What: the pointers for what the energy eye is looking for and for danger it has noticed.
 * How: every frame a world position is projected onto the screen. When it is out of view the marker sticks
 *   to the edge nearest to it, with an arrow. The label carries the distance in blocks.
 *   The first one goes away by itself when isFound() in player/eye.js says that the search is over.
 * Exports: updateMarkers, clearTarget.
 */
import { $, clamp } from '../core/utils.js';
import { P, S } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { isFound } from '../player/eye.js';

const EDGE = 60;
const spot = new THREE.Vector3();

function place(element, position, label) {
  spot.copy(position).applyMatrix4(camera.matrixWorldInverse);
  const behind = spot.z > 0;
  spot.applyMatrix4(camera.projectionMatrix);
  let x = spot.x;
  let y = spot.y;
  if (behind) {
    x = -x;
    y = -Math.abs(y) - 1;
  }
  const onScreen = !behind && Math.abs(x) < 0.94 && Math.abs(y) < 0.88;
  const reach = onScreen ? 1 : Math.max(Math.abs(x), Math.abs(y), 0.001);
  const left = clamp((x / reach + 1) / 2, 0, 1) * innerWidth;
  const top = clamp((1 - y / reach) / 2, 0, 1) * innerHeight;
  element.hidden = false;
  element.lastElementChild.textContent = label;
  const side = Math.max(EDGE, element.offsetWidth / 2 + 10);
  element.style.left = clamp(left, side, innerWidth - side) + 'px';
  element.style.top = clamp(top, EDGE + 40, innerHeight - EDGE - 90) + 'px';
  element.firstElementChild.style.transform = onScreen ? 'rotate(180deg)' : `rotate(${Math.atan2(x, y)}rad)`;
}

export function clearTarget() {
  S.target = null;
}

export function updateMarkers() {
  const target = S.target;
  if (target && isFound(target)) {
    clearTarget();
  }
  if (S.target) {
    const distance = Math.round(target.p.distanceTo(P.p));
    place($('mark'), target.p, `${target.n}, ${distance} ${distance === 1 ? 'block' : 'blocks'}`);
  } else {
    $('mark').hidden = true;
  }
  if (S.danger) {
    place($('warn'), S.danger.p, S.danger.n);
  } else {
    $('warn').hidden = true;
  }
}
