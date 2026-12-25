/*
 * The three.js scene, camera and renderer.
 *
 * What: the one scene everything is added to, the first-person camera and the WebGL renderer.
 * How: created once at load from the #view canvas. resizeView() keeps them matched to the window.
 * Exports: canvas, scene, camera, renderer, resizeView.
 * Careful: THREE is a global from the classic script tag in index.html, not an import. This module is
 *   imported by many others at load time, so it must not import game modules.
 */
import { $ } from './utils.js';

export const canvas = $('view');

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#8fd6e8', 40, 110);

export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));

export const camera = new THREE.PerspectiveCamera(72, 1, 0.08, 260);
scene.add(camera);

export function resizeView() {
  const width = innerWidth;
  const height = innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = width < height ? 82 : 72;
  camera.updateProjectionMatrix();
}
