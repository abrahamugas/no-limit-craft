/*
 * One block as a model of its own, outside the world.
 *
 * What: a small textured block, for the hand and for players who turned into a block with Mimic.
 * How: paints the side and the top with paintFace() and puts them on a box of the block's real shape.
 * Exports: buildBlockMesh, disposeOwnMesh.
 * Careful: every call makes its own textures. Call disposeOwnMesh() when the mesh goes.
 */
import { makeCanvas } from '../core/utils.js';
import { S } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { paintFace } from '../world/textures.js';

/** Centred on its own middle, 1 unit for a full block. */
export function buildBlockMesh(id) {
  const faces = [0, 1].map((face) => {
    const size = S.gfx ? 64 : 16;
    const canvas = makeCanvas(size);
    paintFace(canvas.getContext('2d'), 0, 0, size, id, face);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.magFilter = S.gfx ? THREE.LinearFilter : THREE.NearestFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    return new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.4, transparent: !!BLOCKS[id].alpha });
  });
  const box = BLOCKS[id].box;
  const [width, height, depth] = box ? [box[3] - box[0], box[4] - box[1], box[5] - box[2]] : [1, 1, 1];
  const [side, top] = faces;
  const cube = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [
    side,
    side,
    top,
    top,
    side,
    side,
  ]);
  cube.userData.textures = faces.map((material) => material.map);
  return cube;
}

/** Free a mesh that has its own geometry and material: a block from here or a weapon. */
export function disposeOwnMesh(object) {
  if (object.userData.textures || object.material?.vertexColors) {
    object.geometry.dispose();
    [object.material].flat().forEach((material) => material.dispose());
    object.userData.textures?.forEach((texture) => texture.dispose());
  }
}
