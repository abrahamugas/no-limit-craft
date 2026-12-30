/*
 * Sky, sun, clouds, light and weather.
 *
 * What: everything in the scene that is not blocks or creatures, and how it changes with the time of day.
 * How: created once at load. updateSky() runs every frame: it blends the sky dome between night, day
 *   (tinted per terrain) and dusk colours, matches the fog to the horizon, moves the sun or moon and
 *   the shadow light around the camera, drifts the clouds and animates rain or snow.
 *   A private dimension (world/pockets.js) has its own time, weather and colours.
 * Exports: sunLight, updateSky.
 * Careful: the sky dome, sun and rain follow the camera so they never get closer. Rain shows as snow in
 *   the frost terrain. Light strengths differ per graphics mode because storybook mode tone-maps.
 */
import { clamp, rnd } from '../core/utils.js';
import { G, P, W, S, pocketAt } from '../core/state.js';
import { WORLD_Y } from '../core/constants.js';
import { DIMENSIONS } from '../data/dimensions.js';
import { scene, camera } from '../core/renderer.js';
import { cubeGeometry } from '../entities/models.js';

const hemisphereLight = new THREE.HemisphereLight('#dff4ff', '#7a5a80', 0.75);
export const sunLight = new THREE.DirectionalLight('#fff1d0', 0.8);
scene.add(hemisphereLight, sunLight, sunLight.target);
sunLight.shadow.mapSize.set(1536, 1536);
Object.assign(sunLight.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
sunLight.shadow.bias = -0.0006;
sunLight.shadow.normalBias = 0.03;

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(230, 20, 14),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
    vertexShader:
      'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'uniform vec3 a,b;varying float h;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(-.02,.55,h)),1.);\n#include <encodings_fragment>\n}',
  }),
);
scene.add(skyDome);

const sunOrMoon = new THREE.Mesh(
  new THREE.SphereGeometry(9, 20, 14),
  new THREE.MeshBasicMaterial({ color: '#fff3c0', fog: false }),
);
scene.add(sunOrMoon);

const clouds = new THREE.Group();
for (let i = 0; i < 22; i++) {
  const cloud = new THREE.Mesh(
    cubeGeometry,
    new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75, fog: false }),
  );
  cloud.scale.set(rnd(8, 22), 1.6, rnd(6, 14));
  cloud.userData = { x: rnd(0, 220), y: rnd(3, 13), z: rnd(0, 220) };
  clouds.add(cloud);
}
scene.add(clouds);

/** [zenith colour, horizon colour] */
const SKY = { day: ['#4a8fc9', '#cfe3ea'], dusk: ['#7a4aa8', '#ffab7a'], night: ['#120d2e', '#3a2a66'] };
const TERRAIN_DAY_SKY = {
  candy: ['#e58ad0', '#ffe3ee'],
  ember: ['#6a2c50', '#ff9a66'],
  dream: ['#7f6be0', '#ffd0ec'],
};
const POCKET_SKY = {
  frost: ['#5f9fd0', '#e6f3f7'],
  garden: ['#d47fae', '#ffe9c4'],
  gloom: ['#3a2a5c', '#7f8f3a'],
};
const scratchZenith = new THREE.Color();
const scratchHorizon = new THREE.Color();
const scratchMatrix = new THREE.Matrix4();

const DROP_COUNT = 260;
const raindrops = new THREE.InstancedMesh(
  cubeGeometry,
  new THREE.MeshBasicMaterial({ color: '#dff2ff', transparent: true, opacity: 0.7 }),
  DROP_COUNT,
);
const dropOffsets = Array.from(
  { length: DROP_COUNT },
  () => new THREE.Vector3(rnd(-14, 14), rnd(-6, 14), rnd(-14, 14)),
);
raindrops.frustumCulled = false;
raindrops.visible = false;
scene.add(raindrops);

/** Clouds drift, and wrap around so that there are always some near the camera. */
function driftClouds(clock, eye) {
  const wrap = (value, centre) => ((((value - centre + 110) % 220) + 220) % 220) + centre - 110;
  for (const cloud of clouds.children) {
    const { x, y, z } = cloud.userData;
    cloud.position.set(wrap(x + clock * 0.6, eye.x), WORLD_Y + y, wrap(z, eye.z));
  }
}

function updateWeather(dt, eye, pocket) {
  raindrops.visible = !!(pocket || G).rain && G.on;
  if (!raindrops.visible) {
    return;
  }
  const snowing = pocket ? pocket.kind === 'frost' : W.terrain === 'frost';
  dropOffsets.forEach((offset, i) => {
    offset.y -= (snowing ? 4 : 22) * dt;
    if (offset.y < -8) {
      offset.y += 22;
    }
    scratchMatrix
      .makeScale(snowing ? 0.09 : 0.03, snowing ? 0.09 : 0.6, snowing ? 0.09 : 0.03)
      .setPosition(eye.x + offset.x, eye.y + offset.y, eye.z + offset.z);
    raindrops.setMatrixAt(i, scratchMatrix);
  });
  raindrops.instanceMatrix.needsUpdate = true;
}

/** Returns how light it is, 0 to 1. */
export function updateSky(dt, clock) {
  const pocket = G.on ? pocketAt(P.p) : null;
  const sunAngle = (pocket || G).time * Math.PI * 2 - 0.6;
  const sunHeight = Math.sin(sunAngle);
  // It never gets brighter than dusk in Umbra, and in a Gloom Dimension.
  const isGloomy = pocket ? pocket.kind === 'gloom' : W.terrain === 'umbra';
  const daylight = clamp(sunHeight * 3 + 0.35, 0, isGloomy ? 0.35 : 1);
  const daySky =
    (pocket && POCKET_SKY[pocket.kind]) ||
    DIMENSIONS[W.dimension]?.sky ||
    TERRAIN_DAY_SKY[W.terrain] ||
    SKY.day;
  const duskAmount = clamp(1 - Math.abs(sunHeight) * 3.2, 0, 1) * 0.8;
  const uniforms = skyDome.material.uniforms;
  uniforms.a.value
    .set(SKY.night[0])
    .lerp(scratchZenith.set(daySky[0]), daylight)
    .lerp(scratchZenith.set(SKY.dusk[0]), duskAmount * daylight);
  uniforms.b.value
    .set(SKY.night[1])
    .lerp(scratchHorizon.set(daySky[1]), daylight)
    .lerp(scratchHorizon.set(SKY.dusk[1]), duskAmount);
  scene.fog.color.copy(uniforms.b.value);
  scene.fog.near = S.gfx ? 28 : 45;
  scene.fog.far = S.gfx ? 125 : 115;

  // A potion of night sight.
  const light = S.sight && G.on ? Math.max(daylight, 0.9) : daylight;
  hemisphereLight.intensity = 0.3 + light * (S.gfx ? 0.42 : 0.5);
  sunLight.intensity = 0.12 + light * (S.gfx ? 1.15 : 0.62);
  sunLight.color.set(sunHeight > 0.25 ? '#fff1d0' : '#ffb98a');
  // Below the horizon the same orb comes back from the other side as the moon.
  const side = sunHeight >= -0.1 ? 1 : -1;
  const eye = camera.getWorldPosition(new THREE.Vector3());
  sunLight.position.set(
    eye.x + Math.cos(sunAngle) * 50 * side,
    eye.y + Math.max(14, Math.abs(sunHeight) * 60),
    eye.z + 26,
  );
  sunLight.target.position.copy(eye);
  skyDome.position.copy(eye);
  sunOrMoon.position.set(
    eye.x + Math.cos(sunAngle) * 190 * side,
    eye.y + Math.abs(sunHeight) * 170 - 6,
    eye.z + 80,
  );
  sunOrMoon.material.color.set(side > 0 ? '#fff3c0' : '#cfd6ff');
  driftClouds(clock, eye);

  updateWeather(dt, eye, pocket);
  return light;
}
