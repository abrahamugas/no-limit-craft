/*
 * Drawing up to hundreds of Cairnroots.
 *
 * What: draws the full, animated Cairnroots with a handful of draw calls instead of about forty each.
 * How: the normal model is built once and the boxes of each limb (legs, stones, loose stones) are merged
 *   into one shape with the colours in its corners. herdModel() gives a creature the same skeleton without
 *   boxes, which creature-draw.js animates as usual. drawHerd() then copies where every limb is into one
 *   InstancedMesh per limb. The glowing parts have their own meshes, because light doesn't change them.
 * Exports: herdModel, drawHerd.
 * Careful: only entities/crowd.js uses this. Shape changers and pictures use buildCreatureModel(). The
 *   shapes are made again when the graphics mode changes.
 */
import { S } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { buildCreatureModel } from './creature-models.js';
import { cubeGeometry, makeRounded, removeModel } from './models.js';
import { GOLD_COLORS, GOLD_FLAG } from './gold.js';

const KEY = 'cairnroot';
const ROOM = 128;
/** What the colours of a golem are multiplied with: nothing, or gold for a statue. */
const plain = new THREE.Color('#ffffff');
const golden = new THREE.Color(GOLD_COLORS[1]).convertSRGBToLinear().multiplyScalar(2.4);
const solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Rounder than a cube, but with far fewer corners than one single creature gets. */
const roundedParts = makeRounded(8, 6);

/** For each limb: { mesh, glow }, either can be null. */
let limbs = null;
let madeFor = -1;
let skeleton = null;

/** Merge boxes into one geometry, each in its own colour. */
function merge(parts) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  for (const part of parts) {
    part.updateMatrix();
    const shape = (S.gfx ? roundedParts : cubeGeometry).clone().applyMatrix4(part.matrix);
    const start = positions.length / 3;
    positions.push(...shape.attributes.position.array);
    normals.push(...shape.attributes.normal.array);
    for (let i = 0; i < shape.attributes.position.count; i++) {
      colors.push(...part.material.color.toArray());
    }
    indices.push(...Array.from(shape.index.array, (index) => index + start));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

function herdMesh(parts, material, room) {
  if (!parts.length) {
    return null;
  }
  const mesh = new THREE.InstancedMesh(merge(parts), material, room);
  mesh.frustumCulled = false;
  mesh.castShadow = material === solidMaterial;
  scene.add(mesh);
  return mesh;
}

function makeLimbs(room) {
  for (const { mesh, glow } of limbs || []) {
    for (const old of [mesh, glow].filter(Boolean)) {
      scene.remove(old);
      old.geometry.dispose();
      old.dispose();
    }
  }
  const model = buildCreatureModel(KEY);
  removeModel(model);
  skeleton = model;
  madeFor = S.gfx;
  limbs = model.userData.legs.map((limb) => {
    const boxes = limb.children.filter((child) => child.isMesh);
    const glowing = boxes.filter((box) => box.material.isMeshBasicMaterial);
    return {
      mesh: herdMesh(
        boxes.filter((box) => !glowing.includes(box)),
        solidMaterial,
        room,
      ),
      glow: glowing.length ? herdMesh(glowing, glowing[0].material, room) : null,
      room,
    };
  });
}

/** The skeleton of one Cairnroot: what buildCreatureModel() returns, without anything to see. */
export function herdModel() {
  if (!skeleton) {
    makeLimbs(ROOM);
  }
  const group = new THREE.Group();
  group.scale.copy(skeleton.scale);
  group.userData.legs = skeleton.userData.legs.map((limb) => {
    const pivot = new THREE.Group();
    pivot.position.copy(limb.position);
    pivot.userData = { ...limb.userData };
    group.add(pivot);
    return pivot;
  });
  scene.add(group);
  return group;
}

/** Every frame, after the creatures have been animated. */
export function drawHerd(creatures) {
  const herd = creatures.filter((creature) => creature.g && creature.t.look === 'cairn');
  if (!limbs) {
    return;
  }
  if (herd.length && (madeFor !== S.gfx || herd.length > limbs[0].room)) {
    makeLimbs(Math.max(ROOM, herd.length * 2));
  }
  herd.forEach(({ g }) => g.updateMatrixWorld());
  limbs.forEach(({ mesh, glow }, position) => {
    for (const shape of [mesh, glow]) {
      if (!shape) {
        continue;
      }
      shape.count = herd.length;
      shape.visible = herd.length > 0;
      herd.forEach(({ g, flags }, i) => {
        shape.setMatrixAt(i, g.userData.legs[position].matrixWorld);
        shape.setColorAt(i, flags & GOLD_FLAG ? golden : plain);
      });
      shape.instanceMatrix.needsUpdate = true;
      if (shape.instanceColor) {
        shape.instanceColor.needsUpdate = true;
      }
    }
  });
}
