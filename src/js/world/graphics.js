/*
 * Switching between pixel and storybook graphics.
 *
 * What: setGraphics(0) is the blocky pixel look, setGraphics(1) the smoother "storybook realistic" look.
 * How: the mode changes five things at once: the block texture atlas and materials on every chunk
 *   mesh, cube versus rounded geometry on every creature part, shadows, tone mapping, and the held item.
 *   The choice is saved in settings as `story`.
 * Exports: setGraphics.
 * Careful: materials need `needsUpdate` after shadows or tone mapping change, otherwise three.js keeps
 *   using the shader compiled for the old mode.
 */
import { G, S, saveSettings } from '../core/state.js';
import { renderer } from '../core/renderer.js';
import { modelParts, cubeGeometry, roundedGeometry, partMaterials } from '../entities/models.js';
import { refreshHand } from '../player/hand.js';
import { blockMaterials, chunkMeshes } from './chunks.js';
import { sunLight } from './sky.js';
import { useAtlas } from './textures.js';

export function setGraphics(mode) {
  S.gfx = mode;
  useAtlas(mode);
  G.set.story = !!mode;
  saveSettings();
  renderer.shadowMap.enabled = !!mode;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sunLight.castShadow = !!mode;
  renderer.toneMapping = mode ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.25;
  modelParts.forEach((part) => {
    part.geometry = mode ? roundedGeometry : cubeGeometry;
  });
  for (const meshes of chunkMeshes.values()) {
    for (const mesh of meshes) {
      mesh.material = blockMaterials[mode][mesh.userData.k];
    }
  }
  for (const materialSet of blockMaterials) {
    for (const kind in materialSet) {
      materialSet[kind].needsUpdate = true;
    }
  }
  for (const color in partMaterials) {
    partMaterials[color].needsUpdate = true;
  }
  S.handKey = '';
  refreshHand();
}
