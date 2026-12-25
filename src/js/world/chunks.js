/*
 * Chunk meshes.
 *
 * What: turns the voxel array into the triangle meshes that are drawn.
 * How: the world is cut into 16 x 16 columns ("chunks"). buildChunk() walks every block in one column
 *   and emits a quad for each face that is not hidden by an opaque neighbour, into one of four
 *   buckets: o opaque, a see-through, g glowing (unlit), c cut-out (cage bars). Each bucket becomes one
 *   mesh. Big worlds are streamed: rebuildDirtyChunks() meshes dirty chunks around the player, nearest
 *   first and a few per frame, and drops chunks that are far away (they turn dirty again).
 * Exports: VIEW_CHUNKS, blockMaterials, chunkMeshes, rebuildDirtyChunks, clearChunks.
 * Careful: brightness is baked into vertex colours (a fixed shade per face direction plus a little
 *   darkening next to walls), so a block change must mark neighbouring chunks dirty too; markDirty() in
 *   voxels.js does that. There is one material set per graphics mode; graphics.js swaps them.
 */
import { WORLD_X, WORLD_Y, WORLD_Z, CHUNK_SIZE } from '../core/constants.js';
import { W, S } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { BLOCKS } from '../data/blocks.js';
import { voxelIndex, getBlock, dirtyChunks } from './voxels.js';
import { atlasTextures, tilesFor, TILES_PER_ROW } from './textures.js';

/** blockMaterials[graphicsMode][bucket] */
export const blockMaterials = [0, 1].map((mode) => ({
  o: new THREE.MeshLambertMaterial({ map: atlasTextures[mode], vertexColors: true }),
  a: new THREE.MeshLambertMaterial({
    map: atlasTextures[mode],
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  g: new THREE.MeshBasicMaterial({ map: atlasTextures[mode], vertexColors: true }),
  c: new THREE.MeshLambertMaterial({
    map: atlasTextures[mode],
    vertexColors: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  }),
}));

/** "cx,cz" -> list of meshes for that chunk. */
export const chunkMeshes = new Map();

/** [normal, four corners (counter-clockwise), baked brightness] for each of the six cube faces. */
const FACES = [
  [
    [1, 0, 0],
    [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    0.86,
  ],
  [
    [-1, 0, 0],
    [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    0.86,
  ],
  [
    [0, 1, 0],
    [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    1,
  ],
  [
    [0, -1, 0],
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    0.6,
  ],
  [
    [0, 0, 1],
    [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    0.94,
  ],
  [
    [0, 0, -1],
    [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    0.94,
  ],
];

const SIDE_NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function isOpaque(block) {
  const record = block && BLOCKS[block];
  return record && !record.alpha && !record.box && !record.cut;
}

const emptyBucket = () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] });

function addBlockFaces(buckets, x, y, z, id) {
  const block = BLOCKS[id];
  const bucket = buckets[block.cut ? 'c' : block.alpha ? 'a' : block.glow ? 'g' : 'o'];
  const box = block.box;
  for (const [normal, corners, faceShade] of FACES) {
    const neighbour = getBlock(x + normal[0], y + normal[1], z + normal[2]);
    if (!box && (isOpaque(neighbour) || (neighbour === id && block.alpha))) {
      continue;
    }
    if (y === 0 && normal[1] < 0) {
      continue;
    }
    const tile = tilesFor(id)[normal[1] ? 1 : 0];
    const u0 = ((tile % TILES_PER_ROW) + 0.02) / TILES_PER_ROW;
    const v0 = 1 - (Math.floor(tile / TILES_PER_ROW) + 0.98) / TILES_PER_ROW;
    const tileSpan = 0.96 / TILES_PER_ROW;
    const firstVertex = bucket.positions.length / 3;
    // The surface of a liquid sits a little below the top of its cell.
    const heightScale = block.liquid && getBlock(x, y + 1, z) !== id ? 0.86 : 1;
    let occlusion = 1;
    if (!block.glow && normal[1] === 1) {
      for (const [dx, dz] of SIDE_NEIGHBOURS) {
        if (isOpaque(getBlock(x + dx, y + 1, z + dz))) {
          occlusion -= 0.05;
        }
      }
    }
    corners.forEach((corner, i) => {
      const point = box
        ? [corner[0] ? box[3] : box[0], corner[1] ? box[4] : box[1], corner[2] ? box[5] : box[2]]
        : corner;
      bucket.positions.push(x + point[0], y + point[1] * heightScale, z + point[2]);
      bucket.normals.push(...normal);
      bucket.uvs.push(u0 + (i === 1 || i === 2 ? tileSpan : 0), v0 + (i > 1 ? tileSpan : 0));
      const brightness = faceShade * occlusion;
      bucket.colors.push(brightness, brightness, brightness);
    });
    bucket.indices.push(
      firstVertex,
      firstVertex + 1,
      firstVertex + 2,
      firstVertex,
      firstVertex + 2,
      firstVertex + 3,
    );
  }
}

function bucketToMesh(bucket, kind) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3));
  geometry.setIndex(bucket.indices);
  const mesh = new THREE.Mesh(geometry, blockMaterials[S.gfx][kind]);
  mesh.userData.k = kind;
  mesh.castShadow = kind === 'o' || kind === 'c';
  mesh.receiveShadow = kind !== 'g';
  return mesh;
}

function dropChunk(key) {
  for (const mesh of chunkMeshes.get(key) || []) {
    scene.remove(mesh);
    mesh.geometry.dispose();
  }
  chunkMeshes.delete(key);
}

/** Remove every mesh. Used when another world loads. */
export function clearChunks() {
  for (const key of [...chunkMeshes.keys()]) {
    dropChunk(key);
  }
}

function buildChunk(chunkX, chunkZ) {
  const key = chunkX + ',' + chunkZ;
  dropChunk(key);
  const buckets = { o: emptyBucket(), a: emptyBucket(), g: emptyBucket(), c: emptyBucket() };
  for (let y = 0; y < WORLD_Y; y++) {
    for (let z = chunkZ * CHUNK_SIZE; z < chunkZ * CHUNK_SIZE + CHUNK_SIZE; z++) {
      for (let x = chunkX * CHUNK_SIZE; x < chunkX * CHUNK_SIZE + CHUNK_SIZE; x++) {
        const id = W.vox[voxelIndex(x, y, z)];
        if (id && BLOCKS[id]) {
          addBlockFaces(buckets, x, y, z, id);
        }
      }
    }
  }
  const meshes = [];
  for (const kind in buckets) {
    if (!buckets[kind].indices.length) {
      continue;
    }
    const mesh = bucketToMesh(buckets[kind], kind);
    scene.add(mesh);
    meshes.push(mesh);
  }
  chunkMeshes.set(key, meshes);
}

/** How far the player can see, in chunks. */
export const VIEW_CHUNKS = 8;
const FRAME_BUDGET_MS = 7;

/**
 * Mesh up to `limit` dirty chunks near (x, z), nearest first, and forget chunks that are far away.
 * Stops early when it has used its share of the frame, but always builds at least one.
 */
export function rebuildDirtyChunks(limit, x, z) {
  const centreX = x / CHUNK_SIZE - 0.5;
  const centreZ = z / CHUNK_SIZE - 0.5;
  const distanceOf = (key) => {
    const comma = key.indexOf(',');
    return Math.hypot(+key.slice(0, comma) - centreX, +key.slice(comma + 1) - centreZ);
  };
  for (const key of chunkMeshes.keys()) {
    if (distanceOf(key) > VIEW_CHUNKS + 2) {
      dropChunk(key);
      dirtyChunks.add(key);
    }
  }
  if (!dirtyChunks.size) {
    return;
  }
  const waiting = [];
  for (const key of dirtyChunks) {
    const distance = distanceOf(key);
    if (distance <= VIEW_CHUNKS) {
      waiting.push([distance, key]);
    }
  }
  waiting.sort((a, b) => a[0] - b[0]);
  const started = performance.now();
  for (const [, key] of waiting.slice(0, limit)) {
    dirtyChunks.delete(key);
    const [chunkX, chunkZ] = key.split(',').map(Number);
    if (chunkX * CHUNK_SIZE < WORLD_X && chunkZ * CHUNK_SIZE < WORLD_Z) {
      buildChunk(chunkX, chunkZ);
    }
    if (performance.now() - started > FRAME_BUDGET_MS && limit < 30) {
      break;
    }
  }
}
