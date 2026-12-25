/*
 * The first-person hand and held item.
 *
 * What: the model in the bottom-right corner showing your arm and what you are holding.
 * How: the hand lives in its own small scene with its own lights and camera. renderHand() draws it after the
 *   world, on a cleared depth buffer, so a held weapon can never disappear into a block.
 *   refreshHand() rebuilds the model only when the held item, the graphics mode or the suit changed
 *   (compared through S.handKey). Weapons come from entities/weapon-art.js as one solid piece, blocks are
 *   a small textured cube. animateHand() bobs and swings it.
 * Exports: handGroup, refreshHand, animateHand, renderHand.
 * Careful: set S.handKey = '' to force a rebuild. Arm parts must be taken out of modelParts when they are
 *   replaced or they leak. renderHand() must run right after the world was rendered.
 */
import { P, S, G } from '../core/state.js';
import { camera, renderer } from '../core/renderer.js';
import { BLOCKS } from '../data/blocks.js';
import { WEAPONS } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { CREATURES } from '../data/creatures.js';
import { makeCanvas } from '../core/utils.js';
import { paintFace } from '../world/textures.js';
import { addPart, modelParts } from '../entities/models.js';
import { buildWeaponMesh } from '../entities/weapon-art.js';

const handScene = new THREE.Scene();
const handCamera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
const skyLight = new THREE.HemisphereLight('#ffffff', '#8a7a70', 0.62);
const keyLight = new THREE.DirectionalLight('#fff4de', 0.75);
keyLight.position.set(-1.2, 2.2, 1.6);
export const handGroup = new THREE.Group();
handScene.add(skyLight, keyLight, handGroup);

const BARE_ARM = '#b98a68';

function blockCube(id) {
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
  cube.scale.setScalar(0.27);
  cube.position.set(0, 0.1, -0.2);
  cube.rotation.y = 0.5;
  cube.userData.textures = faces.map((material) => material.map);
  return cube;
}

function weaponModel(weapon) {
  const mesh = buildWeaponMesh(weapon, S.gfx);
  if (weapon.shape === 'gun') {
    // Drawn pointing right, so turn it to point forwards.
    mesh.scale.setScalar(0.5);
    mesh.rotation.set(0, Math.PI / 2 + 0.12, 0);
    mesh.position.set(0, 0.12, -0.2);
  } else {
    const small = weapon.shape === 'orb' || weapon.shape === 'book';
    mesh.scale.setScalar(small ? 0.36 : 0.78);
    mesh.rotation.set(-0.45, -0.5, small ? 0 : 0.12);
    // The grip is near the bottom of the picture, so lift the model until the fist is around it.
    mesh.position.set(0, small ? 0.16 : 0.27, small ? -0.2 : -0.24);
  }
  return mesh;
}

function disposeModel(object) {
  modelParts.delete(object);
  if (object.userData.textures || object.material?.vertexColors) {
    object.geometry.dispose();
    [object.material].flat().forEach((material) => material.dispose());
    object.userData.textures?.forEach((texture) => texture.dispose());
  }
}

export function refreshHand() {
  const itemKey = P.bar[P.sel] || '';
  const cacheKey = itemKey + '/' + S.gfx + (P.armor || '');
  if (cacheKey === S.handKey) {
    return;
  }
  S.handKey = cacheKey;
  handGroup.children.slice().forEach((child) => {
    child.traverse(disposeModel);
    handGroup.remove(child);
  });
  const group = new THREE.Group();
  handGroup.add(group);
  addPart(group, P.armor ? SUITS[P.armor].col : BARE_ARM, 0.13, 0.13, 0.5, 0, -0.05, 0.12);
  const id = itemKey.slice(2);
  if (itemKey[0] === 'w' && WEAPONS[id]) {
    group.add(weaponModel(WEAPONS[id]));
  }
  if (itemKey[0] === 'b' && BLOCKS[+id]) {
    group.add(blockCube(+id));
  }
  if (itemKey[0] === 'm' && CREATURES[id]) {
    addPart(group, CREATURES[id].c, 0.16, 0.2, 0.16, 0, 0.1, -0.2);
  }
  handGroup.traverse((object) => {
    object.castShadow = false;
  });
}

/** Per-frame: fade the swing, hide the hand in third person, bob while walking. */
export function animateHand(dt, clock) {
  S.swing = Math.max(0, S.swing - dt * 4);
  handGroup.visible = !S.third && (G.mode !== 'spectator' || !!P.bar[P.sel]);
  const bob = Math.sin(clock * 7) * Math.min(0.02, Math.hypot(P.v.x, P.v.z) * 0.004);
  handGroup.position.set(0.42, -0.36 + bob, -0.72);
  handGroup.rotation.x = -Math.sin(S.swing * 3.14) * 0.9;
}

/** Draw the hand on top of the finished world. `daylight` dims it at night. */
export function renderHand(daylight) {
  if (!handGroup.visible) {
    return;
  }
  skyLight.intensity = 0.28 + daylight * 0.3;
  keyLight.intensity = 0.15 + daylight * 0.5;
  handCamera.aspect = camera.aspect;
  handCamera.updateProjectionMatrix();
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(handScene, handCamera);
  renderer.autoClear = true;
}
