/*
 * What the G moves of ice, Gloomroot and Thornbloom armor look like.
 *
 * What: ice     a wall of ice comes up behind the target, a giant shard flies out of your hand and turns into rows of
 *               spikes, which go on until they close around the target.
 *       root    the ground breaks open towards the target, and claws of root close over it while it sinks.
 *       thorn   vines run along the ground and grow into a cage of thorns with flowers.
 * How: every trap is one InstancedMesh of boxes. spike() piles up boxes that get thinner; each box has the second at
 *   which it grows. shard boxes fly instead. player/gear-moves.js says when one starts and ends, in every player's game.
 * Exports: showGearTrap, endGearTrap, stepGearTraps, clearGearTraps, travelTime.
 * Careful: only a picture. No block of the world changes, so nothing has to be put back or saved.
 */
import { clamp, pick, rnd } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { isSolid } from '../world/voxels.js';
import { cubeGeometry } from './models.js';
import { burst } from './particles.js';

const COLORS = {
  ice: ['#e9fbff', '#bdf1ff', '#8fdcf5', '#5fb4dc'],
  root: ['#5a3f2c', '#46301f', '#6b4c34', '#74803a'],
  thorn: ['#3f6a2b', '#4c7a34', '#5f8f3c'],
};
const TIPS = { ice: ['#ffffff'], root: ['#ffb84a'], thorn: ['#e8d9a0'] };
const FLOWERS = ['#d63a68', '#f07ba0', '#ffe28a'];
const GROW = 0.22;
const FADE = 0.45;
const SHARD_SECONDS = 0.45;

/** Number of the trap -> { mesh, boxes, age, ending, kind, to }. */
const traps = new Map();
const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();

/** Seconds until it has closed around a target this far away. */
export const travelTime = (distance) => 0.8 + Math.min(1.6, distance * 0.06);

/** The height to stand at in this column, close to y, or y itself in the air. */
function floorAt(x, z, y) {
  for (let cell = Math.floor(y) + 3; cell > y - 5; cell--) {
    if (isSolid(Math.floor(x), cell, Math.floor(z)) && !isSolid(Math.floor(x), cell + 1, Math.floor(z))) {
      return cell + 1;
    }
  }
  return y;
}

/**
 * Pile up boxes from `base`. `lean` is how far the top is to the side, and `bend` above 1 makes most of that happen
 * near the top.
 */
function spike(boxes, kind, { base, lean, high, wide, at, parts = 5, bend = 1.4, thin = 0.86, tip = true }) {
  for (let i = 0; i < parts; i++) {
    const t = (i + 0.5) / parts;
    const out = Math.pow(t, bend);
    const w = wide * (1 - t * thin);
    boxes.push({
      x: base.x + lean.x * out,
      y: base.y - 0.15 + high * t,
      z: base.z + lean.z * out,
      base: base.y - 0.4,
      s: [w, (high / parts) * 1.25, w],
      turn: rnd(-0.35, 0.35),
      at: at + t * 0.12,
      color: pick(tip && i === parts - 1 ? TIPS[kind] : COLORS[kind]),
    });
  }
}

const speck = (boxes, spot, s, at, colors) =>
  boxes.push({ ...spot, base: spot.y, s: [s, s, s], turn: rnd(0, 1.5), at, color: pick(colors) });

/** The boxes of a whole trap. from and to are at the feet, `high` is how tall the target is. */
function build(kind, from, to, travel, high) {
  const boxes = [];
  const ahead = to.clone().sub(from).setY(0);
  const distance = ahead.length() || 1;
  ahead.divideScalar(distance);
  const side = new THREE.Vector3(ahead.z, 0, -ahead.x);
  const big = clamp(high / 1.7, 0.8, 2.6);
  const ring = 0.75 + big * 0.45;
  /** A spot around the target. angle 0 is behind it, seen from whoever did this. */
  const around = (angle, radius) => {
    const spot = to
      .clone()
      .addScaledVector(ahead, Math.cos(angle) * radius)
      .addScaledVector(side, Math.sin(angle) * radius);
    spot.y = floorAt(spot.x, spot.z, to.y);
    return spot;
  };
  const inward = (spot, far) => to.clone().sub(spot).setY(0).normalize().multiplyScalar(far);

  // The way there.
  const end = distance - ring - 0.3;
  const start = kind === 'ice' ? Math.min(end, 1.5 + distance * 0.3) : 1;
  const starts = kind === 'ice' ? SHARD_SECONDS : 0.1;
  for (let along = start; along < end; along += 0.75) {
    const part = along / distance;
    const at = starts + (travel - starts - 0.15) * clamp((along - start) / Math.max(0.1, end - start), 0, 1);
    for (const across of kind === 'ice' ? [-0.75, 0, 0.75] : [-0.35, 0.35]) {
      const spot = from
        .clone()
        .addScaledVector(ahead, along + rnd(-0.2, 0.2))
        .addScaledVector(side, across + rnd(-0.15, 0.15));
      spot.y = floorAt(spot.x, spot.z, from.y + (to.y - from.y) * part);
      const lean = ahead
        .clone()
        .multiplyScalar(0.45)
        .addScaledVector(side, across * 0.6);
      if (kind === 'ice') {
        spike(boxes, kind, {
          base: spot,
          lean,
          high: (1.2 + part * 1.9) * rnd(0.75, 1.15) * (across ? 0.7 : 1.1),
          wide: 0.6 + part * 0.25,
          at,
          parts: 7,
        });
      } else {
        spike(boxes, kind, {
          base: spot,
          lean: lean.multiplyScalar(1.4),
          high: rnd(0.35, 0.65),
          wide: 0.42,
          at,
          parts: 3,
          bend: 0.7,
          thin: 0.5,
          tip: Math.random() < 0.25,
        });
        if (kind === 'thorn' && Math.random() < 0.5) {
          speck(boxes, { x: spot.x, y: spot.y + 0.55, z: spot.z }, 0.22, at + 0.1, FLOWERS);
        }
      }
    }
  }

  if (kind === 'ice') {
    // The wall behind the target comes first.
    for (let k = -3; k <= 3; k++) {
      const spot = around(k * 0.36, ring + 0.75);
      spike(boxes, kind, {
        base: spot,
        lean: inward(spot, 0.35),
        high: (3.7 - Math.abs(k) * 0.4) * (0.55 + big * 0.45),
        wide: 0.95 * (0.7 + big * 0.3),
        at: 0.04 + Math.abs(k) * 0.05,
        parts: 6,
        thin: 0.6,
      });
    }
    for (let k = -3; k <= 3; k++) {
      const spot = around(Math.PI + k * 0.52, ring);
      spike(boxes, kind, {
        base: spot,
        lean: inward(spot, 0.5),
        high: rnd(1.1, 1.6) * big,
        wide: 0.55,
        parts: 6,
        at: travel - 0.12 + Math.abs(k) * 0.03,
      });
    }
    const hand = from
      .clone()
      .add(new THREE.Vector3(0, 1.3, 0))
      .addScaledVector(ahead, 0.8);
    const lands = from.clone().addScaledVector(ahead, start);
    lands.y = floorAt(lands.x, lands.z, from.y + (to.y - from.y) * (start / distance)) + 0.4;
    for (let i = 0; i < 7; i++) {
      const w = 0.95 - Math.abs(i - 2) * 0.18;
      boxes.push({
        fly: [hand, lands],
        off: ahead.clone().multiplyScalar((i - 3) * 0.36),
        s: [w, w, w],
        turn: rnd(-0.4, 0.4),
        at: 0,
        color: pick(COLORS.ice),
      });
    }
    return boxes;
  }

  const bars = kind === 'root' ? 7 : 9;
  for (let k = 0; k < bars; k++) {
    const spot = around((k / bars) * Math.PI * 2, ring);
    spike(boxes, kind, {
      base: spot,
      lean: inward(spot, ring * (kind === 'root' ? 0.75 : 0.97)),
      high: high * (kind === 'root' ? rnd(0.9, 1.15) : 1.35) + 0.2,
      wide: kind === 'root' ? 0.52 : 0.26,
      at: travel - 0.15 + k * 0.02,
      parts: 8,
      bend: 2.6,
      thin: kind === 'root' ? 0.75 : 0.3,
    });
    if (kind !== 'thorn') {
      continue;
    }
    for (let i = 0; i < 4; i++) {
      const t = 0.18 + i * 0.2;
      const near = spot.clone().add(inward(spot, ring * 0.97 * Math.pow(t, 2.6)));
      const out = inward(spot, -0.2);
      speck(
        boxes,
        { x: near.x + out.x, y: spot.y + (high * 1.35 + 0.2) * t, z: near.z + out.z },
        i % 2 ? 0.26 : 0.13,
        travel + 0.1 + i * 0.04,
        i % 2 ? FLOWERS : TIPS.thorn,
      );
    }
  }
  if (kind === 'thorn') {
    // Two vines go all the way round.
    for (const t of [0.28, 0.58]) {
      for (let k = 0; k < 22; k++) {
        const spot = around((k / 22) * Math.PI * 2, ring * (1 - Math.pow(t, 2.6)));
        spot.y = to.y + high * 1.35 * t + Math.sin(k) * 0.07;
        speck(boxes, spot, 0.24, travel + k * 0.01, COLORS.thorn);
      }
    }
  } else {
    for (let k = 0; k < 16; k++) {
      speck(boxes, around(rnd(0, 6.3), rnd(0.2, ring + 0.3)), rnd(0.2, 0.42), travel - 0.2, COLORS.root);
    }
  }
  return boxes;
}

/** kind 'ice', 'root' or 'thorn'. from and to are positions at the feet. */
export function showGearTrap(i, kind, from, to, travel, high) {
  removeTrap(i);
  const boxes = build(kind, from, to, travel, high);
  const material = new THREE.MeshLambertMaterial(
    kind === 'ice' ? { transparent: true, opacity: 0.88, emissive: '#1d4a63' } : { emissive: '#0c0a06' },
  );
  const mesh = new THREE.InstancedMesh(cubeGeometry, material, boxes.length);
  mesh.frustumCulled = false;
  const color = new THREE.Color();
  boxes.forEach((box, n) => {
    mesh.setMatrixAt(n, matrix.makeScale(0, 0, 0));
    mesh.setColorAt(n, color.set(box.color).convertSRGBToLinear());
  });
  scene.add(mesh);
  traps.set(i, { mesh, boxes, age: 0, ending: 0, kind, to: to.clone() });
}

/** It lets go, or it breaks into pieces with whoever is inside. */
export function endGearTrap(i, broken) {
  const trap = traps.get(i);
  if (trap && !trap.ending) {
    trap.ending = 0.001;
    burst(trap.to, [...COLORS[trap.kind], ...TIPS[trap.kind]], broken ? 70 : 24, broken ? 7 : 3);
  }
}

function removeTrap(i) {
  const trap = traps.get(i);
  if (trap) {
    scene.remove(trap.mesh);
    trap.mesh.material.dispose();
    trap.mesh.dispose();
    traps.delete(i);
  }
}

export const clearGearTraps = () => [...traps.keys()].forEach(removeTrap);

/** Up to 1, and a little over it on the way. */
const spring = (t) => (t >= 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2));

export function stepGearTraps(dt) {
  for (const [i, trap] of traps) {
    trap.age += dt;
    if (trap.ending) {
      trap.ending += dt;
    }
    if (trap.ending > FADE) {
      removeTrap(i);
      continue;
    }
    const left = trap.ending ? 1 - trap.ending / FADE : 1;
    trap.boxes.forEach((box, n) => {
      let grown = Math.max(0, spring(clamp((trap.age - box.at) / GROW, 0, 1))) * left;
      if (box.fly) {
        const t = trap.age / SHARD_SECONDS;
        grown = t < 1 ? Math.min(1, 0.3 + t * 3) : 0;
        place.lerpVectors(...box.fly, Math.min(1, t)).add(box.off);
      } else {
        place.set(box.x, box.base + (box.y - box.base) * grown, box.z);
      }
      turn.setFromEuler(euler.set(0, box.turn, 0));
      size.set(...box.s).multiplyScalar(grown);
      trap.mesh.setMatrixAt(n, matrix.compose(place, turn, size));
    });
    trap.mesh.instanceMatrix.needsUpdate = true;
  }
}
