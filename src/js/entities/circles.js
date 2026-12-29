/*
 * The glowing circles of the alchemy power.
 *
 * What: a circle of chalk light on the ground, which follows every step and hole of it.
 * How: showCircle() lays one flat square on top of each block inside the circle and paints one picture across all
 *   of them, so that the circle bends over hills. A circle that spreads grows by zooming in on its picture, not by
 *   making new squares. The picture is drawn once for each graphics mode, in coarse pixels or fine lines.
 *   Slow motion holds a circle back by where its middle is, like the gold itself (player/alchemy.js).
 *   Friends get the same circle in a "circle" message (net/alchemy-messages.js).
 * Exports: showCircle, stepCircles, clearCircles, circleCount.
 * Careful: only a picture. The drawing is original to this game: rings, a turned square, small dots and plain
 *   strokes. Don't add signs from films, shows or other games.
 */
import { makeCanvas } from '../core/utils.js';
import { S } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { speedAt } from '../player/slow-time.js';
import { getBlock, isSolid } from '../world/voxels.js';
import { BLOCKS } from '../data/blocks.js';

const FADE = 0.6;
const MOST = 12;
/** How far above and below the middle the ground is looked for. */
const UP = 7;
const DOWN = 10;

let circles = [];
/** One picture for each graphics mode. */
const pictures = [];

function paint(size) {
  const canvas = makeCanvas(size);
  const context = canvas.getContext('2d');
  context.scale(size / 200, size / 200);
  context.translate(100, 100);
  context.strokeStyle = '#ffffff';
  context.fillStyle = '#ffffff';
  const ring = (radius, width) => {
    context.lineWidth = width;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();
  };
  ring(94, 4);
  ring(80, 2.5);
  ring(38, 3);
  // Strokes between the two outer rings, some long and some short, like the marks on a clock.
  for (let i = 0; i < 48; i++) {
    context.save();
    context.rotate((i / 48) * Math.PI * 2);
    context.fillRect(-0.9, i % 4 ? 85 : 81, 1.8, i % 4 ? 5 : 12);
    context.restore();
  }
  // Two squares turned against each other, with a dot on every corner of one of them.
  for (const turn of [0, Math.PI / 4]) {
    context.save();
    context.rotate(turn);
    context.lineWidth = turn ? 1.8 : 3;
    context.strokeRect(-56, -56, 112, 112);
    context.restore();
  }
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i / 4) * Math.PI * 2;
    context.beginPath();
    context.arc(Math.cos(angle) * 60, Math.sin(angle) * 60, 7, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(Math.cos(angle) * 38, Math.sin(angle) * 38);
    context.lineTo(Math.cos(angle) * 14, Math.sin(angle) * 14);
    context.stroke();
  }
  ring(14, 3);
  return canvas;
}

function pictureNow() {
  pictures[S.gfx] ??= paint(S.gfx ? 512 : 96);
  const texture = new THREE.CanvasTexture(pictures[S.gfx]);
  texture.magFilter = S.gfx ? THREE.LinearFilter : THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.center.set(0.5, 0.5);
  return texture;
}

/** The top of the ground in this column, near the height y, or null. */
function floorAt(x, z, y) {
  for (let high = y + UP; high > y - DOWN; high--) {
    if (isSolid(x, high, z) && !isSolid(x, high + 1, z)) {
      const box = BLOCKS[getBlock(x, high, z)]?.box;
      return high + (box ? box[4] : 1);
    }
  }
  return null;
}

/** One square for each column inside the circle. */
function layOut(p, r) {
  const positions = [];
  const uvs = [];
  const [cx, cy, cz] = [p.x, Math.floor(p.y + 0.1), p.z];
  for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    for (let z = Math.floor(cz - r); z <= cz + r; z++) {
      if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) > r + 0.8) {
        continue;
      }
      const top = floorAt(x, z, cy);
      if (top === null) {
        continue;
      }
      const corner = (dx, dz) => {
        positions.push(x + dx - cx, top + 0.05 - p.y, z + dz - cz);
        uvs.push((x + dx - cx) / r / 2 + 0.5, (z + dz - cz) / r / 2 + 0.5);
      };
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 1],
        [1, 0],
      ].forEach((spot) => corner(...spot));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

function drop(circle) {
  scene.remove(circle.mesh);
  circle.mesh.geometry.dispose();
  circle.mesh.material.map.dispose();
  circle.mesh.material.dispose();
}

/**
 * p: middle, on the ground. r: blocks from the middle to the edge. seconds: how long it stays.
 * grow: seconds that it takes to spread. spin: turns per second.
 */
export function showCircle({ p, r, seconds, grow = 0.4, color = '#ffd06a', spin = 0.04 }) {
  const material = new THREE.MeshBasicMaterial({
    map: pictureNow(),
    color: new THREE.Color(color).convertSRGBToLinear(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(layOut(p, r), material);
  mesh.position.copy(p);
  mesh.renderOrder = 3;
  scene.add(mesh);
  circles.push({ mesh, age: 0, seconds, grow, spin });
  if (circles.length > MOST) {
    drop(circles.shift());
  }
}

export function stepCircles(dt) {
  for (const circle of [...circles]) {
    circle.age += dt * speedAt(circle.mesh.position);
    const left = circle.seconds - circle.age;
    if (left <= 0) {
      drop(circle);
      circles = circles.filter((other) => other !== circle);
      continue;
    }
    const { map } = circle.mesh.material;
    const size = Math.max(0.02, Math.min(1, circle.age / circle.grow));
    map.repeat.setScalar(1 / size);
    map.rotation = circle.age * circle.spin * Math.PI * 2;
    circle.mesh.material.opacity = Math.min(1, left / FADE) * (0.85 + Math.sin(circle.age * 5) * 0.15);
  }
}

export function clearCircles() {
  circles.forEach(drop);
  circles = [];
}

export const circleCount = () => circles.length;
