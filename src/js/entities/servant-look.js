/*
 * What corruption looks like.
 *
 * What: moss that creeps up a creature or player while they turn, and stays on servants, with a few glowing
 *   buds. The body of a player also has their name above it.
 * How: drawMoss() keeps one group of cubes on the model it is given, in group.userData.moss, and shows more of
 *   them the further it has got. It is the same for everybody, only wider and lower for animals.
 * Exports: drawMoss, nameServant.
 * Careful: runs every frame for every full model, so it does nothing when nothing changed.
 */
import { cubeGeometry, makeLabel } from './models.js';

const PIECES = 26;
const GREENS = ['#7f8f35', '#a9b53c', '#5f6f2a'].map((color) => new THREE.MeshLambertMaterial({ color }));
const BUD = new THREE.MeshBasicMaterial({ color: '#ffb84a', toneMapped: false });

function build(width, height) {
  const moss = new THREE.Group();
  for (let i = 0; i < PIECES; i++) {
    const t = i / PIECES;
    // The golden angle spreads them without a pattern, and the same for everybody.
    const angle = i * 2.4;
    const bud = i % 6 === 4;
    const piece = new THREE.Mesh(cubeGeometry, bud ? BUD : GREENS[i % 3]);
    const size = bud ? 0.08 : 0.11 + (i % 4) * 0.035;
    piece.scale.set(size * 1.3, size, size * 1.3);
    const out = width * (t > 0.85 ? 0.5 : 1);
    piece.position.set(Math.sin(angle) * out, 0.1 + t * height, Math.cos(angle) * out);
    piece.rotation.y = angle;
    moss.add(piece);
  }
  return moss;
}

/** amount 0 to 1. width and height are in the model's own units. */
export function drawMoss(group, amount, width = 0.34, height = 1.6) {
  const count = Math.ceil(amount * PIECES);
  const data = group.userData;
  if (!count && !data.moss) {
    return;
  }
  if (!data.moss) {
    data.moss = build(width, height);
    group.add(data.moss);
  }
  if (data.mossCount !== count) {
    data.mossCount = count;
    data.moss.children.forEach((piece, i) => (piece.visible = i < count));
  }
}

/** The name of the player inside. */
export function nameServant(group, name) {
  if (!name || group.userData.label) {
    return;
  }
  const label = makeLabel(name);
  label.position.y = 2.3;
  group.add(label);
  group.userData.label = label;
}
