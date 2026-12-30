/*
 * Plants wound around a body.
 *
 * What: the look of the plant power on whoever it hits: dark ivy with red-edged leaves for the poison, and
 *   pale herbs with small white and violet flowers for the medicine.
 * How: drawVines(group, kind, amount, width, height) winds two strings of leaves around any model, from the feet
 *   up, as `amount` goes from 0 to 1. Kind is 'ivy', 'thorns' (Thornbloom armor), 'herbs' or '' to take them off.
 * Exports: drawVines.
 * Careful: only a picture, and safe to call every frame. Materials are shared, so nothing has to be disposed.
 */
import { cubeGeometry, partMaterial } from './models.js';

const PIECES = 44;
const LOOKS = {
  ivy: { stem: '#3a4a22', leaves: ['#2f5a24', '#47762c', '#7a3226'], extra: '#c9d36a' },
  thorns: { stem: '#3f6a2b', leaves: ['#4c7a34', '#5f8f3c', '#3f6a2b'], extra: '#d63a68' },
  herbs: { stem: '#8aa66a', leaves: ['#9cc47c', '#b9d89a', '#7fae74'], extra: '#f3efff' },
};

function build(kind) {
  const { stem, leaves, extra } = LOOKS[kind];
  const vines = new THREE.Group();
  vines.userData.kind = kind;
  for (let i = 0; i < PIECES; i++) {
    const piece = new THREE.Group();
    const side = i % 2 ? Math.PI : 0;
    const t = i / PIECES;
    const angle = side + t * Math.PI * 5;
    piece.position.set(Math.cos(angle), t, Math.sin(angle));
    piece.rotation.y = -angle;
    const add = (color, w, h, d, x, y, z) => {
      const part = new THREE.Mesh(cubeGeometry, partMaterial(color));
      part.scale.set(w, h, d);
      part.position.set(x, y, z);
      piece.add(part);
      return part;
    };
    add(stem, 0.08, 0.08, 0.34, 0, 0, 0);
    add(leaves[i % 3], 0.05, 0.17, 0.17, 0.07, 0.07, 0.05).rotation.set(0.7, 0, 0.35);
    if (i % 4 === 1) {
      add(kind === 'herbs' && i % 8 === 1 ? '#a78bd0' : extra, 0.09, 0.09, 0.09, 0.1, -0.04, -0.09);
    }
    vines.add(piece);
  }
  return vines;
}

/** width is how far from the middle the vines run, in the model's own units. */
export function drawVines(group, kind, amount = 1, width = 0.5, height = 1.6) {
  let { vines } = group.userData;
  if (vines && vines.userData.kind !== kind) {
    group.remove(vines);
    group.userData.vines = null;
    vines = null;
  }
  if (!kind) {
    return;
  }
  if (!vines) {
    vines = build(kind);
    group.userData.vines = vines;
    group.add(vines);
  }
  const grown = Math.min(1, amount * 3);
  vines.children.forEach((piece, i) => {
    const t = i / PIECES;
    const angle = (i % 2 ? Math.PI : 0) + t * Math.PI * 5;
    piece.position.set(Math.cos(angle) * width, 0.08 + t * height, Math.sin(angle) * width);
    piece.visible = t <= grown;
  });
}
