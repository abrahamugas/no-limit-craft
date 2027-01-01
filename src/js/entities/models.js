/*
 * Model building blocks.
 *
 * What: the shared geometry and materials that creatures, players and the held item are made of, plus
 *   floating name labels.
 * How: every model is a group of scaled boxes ("parts"). In pixel graphics a part is a cube, in
 *   storybook graphics a rounded cube; modelParts tracks every live part so graphics.js can swap the
 *   geometry when the mode changes. Materials are cached per colour.
 * Exports: cubeGeometry, makeRounded, roundedGeometry, partMaterials, partMaterial, modelParts, addPart, removeModel,
 *   makeLabel.
 * Careful: always remove a model with removeModel() so its parts leave modelParts; otherwise they are
 *   kept alive forever. Geometry and materials are shared, so never dispose or mutate them per model.
 */
import { makeCanvas } from '../core/utils.js';
import { S } from '../core/state.js';
import { scene } from '../core/renderer.js';

export const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);

/** A sphere pushed out towards a cube: a box with very round corners. */
export function makeRounded(around, high) {
  const geometry = new THREE.SphereGeometry(0.5, around, high);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const squared = [positions.getX(i), positions.getY(i), positions.getZ(i)].map(
      (value) => (Math.sign(value) * Math.pow(Math.abs(value) * 2, 0.55)) / 2,
    );
    positions.setXYZ(i, ...squared);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export const roundedGeometry = makeRounded(18, 14);

/** colour string -> shared material */
export const partMaterials = {};

export function partMaterial(color) {
  if (!partMaterials[color]) {
    partMaterials[color] = new THREE.MeshLambertMaterial({
      color: new THREE.Color(color).convertSRGBToLinear(),
    });
  }
  return partMaterials[color];
}

export const modelParts = new Set();

/** Add one box to a group: colour, size (width, height, depth) and centre position. */
export function addPart(group, color, width, height, depth, x, y, z) {
  const mesh = new THREE.Mesh(S.gfx ? roundedGeometry : cubeGeometry, partMaterial(color));
  mesh.scale.set(width, height, depth);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  modelParts.add(mesh);
  return mesh;
}

export function removeModel(group) {
  scene.remove(group);
  group.userData.dispose?.();
  group.traverse((object) => {
    modelParts.delete(object);
    if (object.isSprite) {
      // A name label, which has a picture of its own.
      object.material.map?.dispose();
      object.material.dispose();
    }
  });
}

/** A text sprite that always faces the camera (player names, floating words). */
export function makeLabel(text) {
  const canvas = makeCanvas(256, 64);
  const context = canvas.getContext('2d');
  context.font = '800 30px Nunito,sans-serif';
  context.textAlign = 'center';
  context.lineWidth = 7;
  context.strokeStyle = '#1c102a';
  context.strokeText(text, 128, 42);
  context.fillStyle = '#fff';
  context.fillText(text, 128, 42);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }),
  );
  sprite.scale.set(2, 0.5, 1);
  return sprite;
}
