/*
 * The three.js scene, camera and renderer.
 *
 * What: the one scene everything is added to, the first-person camera and the WebGL renderer.
 * How: created once at load from the #view canvas. resizeView() keeps them matched to the window.
 *   setRenderScale(fraction) draws fewer pixels and lets the browser stretch the picture back to
 *   full size, which is less work for the graphics card. Menus and text are HTML, so they stay sharp.
 * Exports: canvas, scene, camera, renderer, resizeView, MIN_RENDER_SCALE, setRenderScale.
 * Careful: THREE is a global from the classic script tag in index.html, not an import. This module is
 *   imported by many others at load time, so it must not import game modules.
 */
import { $ } from './utils.js';

export const canvas = $('view');

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#8fd6e8', 40, 110);

export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputEncoding = THREE.sRGBEncoding;

/** Far enough to see across a Frost Realm (world/frost-realm.js). */
export const camera = new THREE.PerspectiveCamera(72, 1, 0.08, 420);
scene.add(camera);

/** The lowest render scale. Zero would leave nothing to draw. */
export const MIN_RENDER_SCALE = 0.2;
let renderScale = 1;

/** Draw at a fraction of full resolution: 1 is full, MIN_RENDER_SCALE the least. Bad values mean full. */
export function setRenderScale(fraction) {
  renderScale = Math.min(1, Math.max(MIN_RENDER_SCALE, Number(fraction) || 1));
  resizeView();
}

export function resizeView() {
  const width = innerWidth;
  const height = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75) * renderScale);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = width < height ? 82 : 72;
  camera.updateProjectionMatrix();
}
