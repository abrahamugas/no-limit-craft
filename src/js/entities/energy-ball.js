/*
 * What the energy ball looks like.
 *
 * What: a ball of glowing energy with sparks flying around it, for the first-person hand and for the hand of a person.
 * How: buildEnergyBall() returns a group, about 0.4 wide, that turnEnergyBall() keeps moving. In pixel graphics it is
 *   built out of small cubes, in realistic graphics out of round shells. wearEnergyBall(model, on) puts one in the
 *   right hand of a person model and can be called every frame.
 * Exports: buildEnergyBall, turnEnergyBall, wearEnergyBall.
 * Careful: geometry and materials are shared by all balls, so never dispose or change them for one of them. It glows
 *   by itself, so it isn't tracked in modelParts.
 */
import { S } from '../core/state.js';
import { cubeGeometry } from './models.js';

const glow = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).convertSRGBToLinear(),
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  });
const WHITE = glow('#f6fff0');
const PALE = glow('#a8fff0');
const TEAL = glow('#38e0c8');
const HAZE = glow('#14c4ae', 0.42);
const INNER_HAZE = glow('#7df5e2', 0.6);

const CELL = 0.06;
const RADIUS = 2.4;
const SPARKS = 6;

const ballGeometry = new THREE.SphereGeometry(0.5, 20, 14);
/** One geometry of small cubes for each of the three colours, made when the first ball is. */
let cubes = null;

/** Many small cubes in one geometry, so that a ball is only a few things to draw. */
function joinCubes(cells) {
  const positions = [];
  for (const [x, y, z] of cells) {
    const cube = cubeGeometry.toNonIndexed();
    cube.scale(CELL, CELL, CELL).translate(x * CELL, y * CELL, z * CELL);
    positions.push(...cube.attributes.position.array);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function cubesOfBall() {
  const byColor = [[], [], []];
  for (let x = -2; x <= 2; x++) {
    for (let y = -2; y <= 2; y++) {
      for (let z = -2; z <= 2; z++) {
        const far = Math.hypot(x, y, z);
        // Only the outside can be seen.
        if (far <= RADIUS && far > 1.3) {
          byColor[(x * 7 + y * 5 + z * 3 + 60) % 3].push([x, y, z]);
        }
      }
    }
  }
  return byColor.map(joinCubes);
}

export function buildEnergyBall() {
  const ball = new THREE.Group();
  const core = new THREE.Group();
  const add = (group, geometry, material, size) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.setScalar(size);
    group.add(mesh);
    return mesh;
  };
  if (S.gfx) {
    add(core, ballGeometry, WHITE, 0.13);
    add(core, ballGeometry, INNER_HAZE, 0.2);
    add(core, ballGeometry, HAZE, 0.26);
    add(core, ballGeometry, HAZE, 0.32);
  } else {
    cubes = cubes || cubesOfBall();
    [WHITE, PALE, TEAL].forEach((material, i) => add(core, cubes[i], material, 1));
  }
  const sparks = Array.from({ length: SPARKS }, (_, i) =>
    add(ball, S.gfx ? ballGeometry : cubeGeometry, i % 2 ? PALE : WHITE, 0.03),
  );
  ball.add(core);
  ball.userData = { core, sparks };
  turnEnergyBall(ball, 0);
  return ball;
}

export function turnEnergyBall(ball, clock) {
  const { core, sparks } = ball.userData;
  core.rotation.set(clock * 0.9, clock * 1.6, 0);
  core.scale.setScalar(1 + Math.sin(clock * 6) * 0.05);
  sparks.forEach((spark, i) => {
    const angle = clock * (2.4 + i * 0.3) + i * 2.1;
    const tilt = i * 1.05;
    spark.position.set(
      Math.cos(angle) * 0.24,
      Math.sin(angle) * Math.sin(tilt) * 0.24,
      Math.sin(angle) * Math.cos(tilt) * 0.24,
    );
  });
}

export function wearEnergyBall(model, on, clock) {
  let ball = model.userData.energyBall;
  if (ball && (!on || ball.userData.gfx !== S.gfx)) {
    ball.parent.remove(ball);
    ball = model.userData.energyBall = null;
  }
  if (!on) {
    return;
  }
  if (!ball) {
    ball = model.userData.energyBall = buildEnergyBall();
    ball.userData.gfx = S.gfx;
    ball.scale.setScalar(1.3);
    // This is the arm on the right when you see yourself from behind, like the hand in first person.
    ball.position.set(0, -0.78, 0.1);
    model.userData.legs[2].add(ball);
  }
  turnEnergyBall(ball, clock);
}
