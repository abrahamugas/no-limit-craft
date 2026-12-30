/*
 * Chunk meshes.
 *
 * What: turns the voxel array into the triangle meshes that are drawn.
 * How: the world is cut into 16 x 16 columns ("chunks"). buildChunk() walks every block in one column
 *   and emits a quad for each face that is not hidden by an opaque neighbour, into one of four
 *   buckets: o opaque, a see-through, g glowing (unlit), c cut-out (cage bars). Each bucket becomes one
 *   mesh. Big worlds are streamed: rebuildDirtyChunks() meshes dirty chunks around the player, nearest
 *   first and a few per frame, and drops chunks that are far away (they turn dirty again). Chunks of the land
 *   around the middle turn dirty when somebody comes near (findFarChunks), as there are far too many to list.
 *   Inside the PowerSchool each storey is a mesh of its own (world/indoors.js). updateRooms() builds the ones
 *   near you, hides the others, and shows dark panes ("shade", bucket s) in the windows of hidden ones.
 *   What changed in the sky above the land and in the deep below it (world/tall-land.js) is meshed in cubes of 16,
 *   so that one block on a high tower does not mean building all of the tower again.
 * Exports: VIEW_CHUNKS, blockMaterials, chunkMeshes, rebuildDirtyChunks, updateRooms, clearChunks.
 * Careful: brightness is baked into vertex colours (a fixed shade per face direction plus a little
 *   darkening next to walls), so a block change must mark neighbouring chunks dirty too; markDirty() in
 *   voxels.js does that. There is one material set per graphics mode; graphics.js swaps them.
 */
import { WORLD_Y, WORLD_BOTTOM, CHUNK_SIZE, LAND_FROM, POCKET_X } from '../core/constants.js';
import { S } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { BLOCKS } from '../data/blocks.js';
import { getBlock, dirtyChunks, dirtySections, inWorld, inMiddle } from './voxels.js';
import { sectionsAt as keptSections } from './tall-land.js';
import { pocketSections } from './pocket-land.js';
import { groupOf, roomsNear, shownGroups } from './indoors.js';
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
  s: new THREE.MeshBasicMaterial({ color: '#27303a' }),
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

/** The sections of a column with something to draw: those somebody changed, and the caves of a private dimension. */
const sectionsAt = (x, z) =>
  x < POCKET_X ? keptSections(x, z) : [...new Set([...keptSections(x, z), ...pocketSections(x, z)])];

function isOpaque(block) {
  const record = block && BLOCKS[block];
  return record && !record.alpha && !record.box && !record.cut;
}

const emptyBucket = () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] });

/** `getBlock` reads a cell. `rooms` and `group`: only the faces that you can see from inside that group, or from outdoors for -1. */
function addBlockFaces(buckets, x, y, z, id, rooms, group, getBlock) {
  const block = BLOCKS[id];
  const bucket = buckets[block.cut ? 'c' : block.alpha ? 'a' : block.glow ? 'g' : 'o'];
  const box = block.box;
  for (const [normal, corners, faceShade] of FACES) {
    const neighbour = getBlock(x + normal[0], y + normal[1], z + normal[2]);
    if (!box && (isOpaque(neighbour) || (neighbour === id && block.alpha))) {
      continue;
    }
    if (y === WORLD_BOTTOM && normal[1] < 0) {
      continue;
    }
    if (rooms.length) {
      const seenFrom = box
        ? groupOf(rooms, x, y, z)
        : groupOf(rooms, x + normal[0], y + normal[1], z + normal[2]);
      if (seenFrom !== group) {
        continue;
      }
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

function bucketToMesh(bucket, kind, group) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
  if (kind !== 's') {
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3));
  }
  geometry.setIndex(bucket.indices);
  const mesh = new THREE.Mesh(geometry, blockMaterials[S.gfx][kind]);
  mesh.userData.k = kind;
  mesh.userData.group = group;
  mesh.castShadow = kind === 'o' || kind === 'c';
  mesh.receiveShadow = kind !== 'g' && kind !== 's';
  return mesh;
}

function dropChunk(key) {
  for (const mesh of chunkMeshes.get(key) || []) {
    scene.remove(mesh);
    mesh.geometry.dispose();
  }
  chunkMeshes.delete(key);
  indoorChunks.delete(key);
}

/** Remove every mesh. Used when another world loads. */
export function clearChunks() {
  centreChunk = '';
  for (const key of [...chunkMeshes.keys()]) {
    dropChunk(key);
  }
}

/** Turn every block of a chunk between two heights into meshes, for one group or for outdoors (-1). */
function meshBlocks(chunkX, chunkZ, y0, y1, rooms, group, read = getBlock) {
  const buckets = { o: emptyBucket(), a: emptyBucket(), g: emptyBucket(), c: emptyBucket() };
  for (let y = y0; y <= y1; y++) {
    for (let z = chunkZ * CHUNK_SIZE; z < chunkZ * CHUNK_SIZE + CHUNK_SIZE; z++) {
      for (let x = chunkX * CHUNK_SIZE; x < chunkX * CHUNK_SIZE + CHUNK_SIZE; x++) {
        const id = read(x, y, z);
        if (id && BLOCKS[id]) {
          addBlockFaces(buckets, x, y, z, id, rooms, group, read);
        }
      }
    }
  }
  const meshes = [];
  for (const kind in buckets) {
    if (buckets[kind].indices.length) {
      meshes.push(bucketToMesh(buckets[kind], kind, group));
    }
  }
  return meshes;
}

/** Add dark panes over every opening of a room, seen from outside it. */
function addShade(bucket, chunkX, chunkZ, room) {
  const [x0, z0] = [chunkX * CHUNK_SIZE, chunkZ * CHUNK_SIZE];
  const from = [Math.max(room.x0, x0), room.y0, Math.max(room.z0, z0)];
  const to = [Math.min(room.x1, x0 + CHUNK_SIZE - 1), room.y1, Math.min(room.z1, z0 + CHUNK_SIZE - 1)];
  const low = [room.x0, room.y0, room.z0];
  const high = [room.x1, room.y1, room.z1];
  for (const [normal, corners] of FACES) {
    const axis = normal.findIndex(Boolean);
    const side = normal[axis] > 0 ? high[axis] : low[axis];
    if (side < from[axis] || side > to[axis]) {
      continue;
    }
    const start = [...from];
    const end = [...to];
    start[axis] = side;
    end[axis] = side;
    for (let x = start[0]; x <= end[0]; x++) {
      for (let y = start[1]; y <= end[1]; y++) {
        for (let z = start[2]; z <= end[2]; z++) {
          const beyond = getBlock(x + normal[0], y + normal[1], z + normal[2]);
          if (isOpaque(getBlock(x, y, z)) || isOpaque(beyond)) {
            continue;
          }
          const first = bucket.positions.length / 3;
          for (const corner of corners) {
            bucket.positions.push(x + corner[0], y + corner[1], z + corner[2]);
            bucket.normals.push(...normal);
          }
          bucket.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
      }
    }
  }
}

function addMeshes(key, meshes) {
  meshes.forEach((mesh) => scene.add(mesh));
  chunkMeshes.get(key).push(...meshes);
}

/** "cx,cz" -> { chunkX, chunkZ, rooms in it, near rooms, built groups, shaded } for chunks with an indoors. */
const indoorChunks = new Map();

function buildChunk(chunkX, chunkZ) {
  const key = chunkX + ',' + chunkZ;
  dropChunk(key);
  chunkMeshes.set(key, []);
  const [x, z] = [chunkX * CHUNK_SIZE, chunkZ * CHUNK_SIZE];
  // One block further, because a wall's inner face can be in the next chunk's room.
  const near = roomsNear(x - 1, z - 1, x + CHUNK_SIZE, z + CHUNK_SIZE);
  addMeshes(key, meshBlocks(chunkX, chunkZ, 0, WORLD_Y - 1, near, -1));
  if (near.length) {
    const rooms = roomsNear(x, z, x + CHUNK_SIZE - 1, z + CHUNK_SIZE - 1);
    indoorChunks.set(key, { chunkX, chunkZ, rooms, near, built: new Set(), shaded: '' });
    buildRooms(key, shown);
    showOrHide(key);
  }
  for (const number of sectionsAt(x, z)) {
    dirtySections.add(key + ',' + number);
  }
}

const AROUND = CHUNK_SIZE + 2;
const cube = new Uint16Array(AROUND ** 3);

/** Reads the blocks of a section and one more on all sides once, because the rock in the deep is worked out each time. */
function readerOf(x0, y0, z0) {
  const placeOf = (x, y, z) => x - x0 + 1 + (z - z0 + 1) * AROUND + (y - y0 + 1) * AROUND * AROUND;
  for (let y = y0 - 1; y <= y0 + CHUNK_SIZE; y++) {
    for (let z = z0 - 1; z <= z0 + CHUNK_SIZE; z++) {
      for (let x = x0 - 1; x <= x0 + CHUNK_SIZE; x++) {
        cube[placeOf(x, y, z)] = getBlock(x, y, z);
      }
    }
  }
  return (x, y, z) => cube[placeOf(x, y, z)];
}

/** Mesh one kept section of the sky or the deep again. Its chunk has to be there already. */
function buildSection(key, number) {
  const meshes = chunkMeshes.get(key);
  for (let i = meshes.length - 1; i >= 0; i--) {
    if (meshes[i].userData.section === number) {
      scene.remove(meshes[i]);
      meshes[i].geometry.dispose();
      meshes.splice(i, 1);
    }
  }
  const [chunkX, chunkZ] = key.split(',').map(Number);
  if (!sectionsAt(chunkX * CHUNK_SIZE, chunkZ * CHUNK_SIZE).includes(number)) {
    return;
  }
  const y = number * CHUNK_SIZE;
  const made = meshBlocks(
    chunkX,
    chunkZ,
    Math.max(WORLD_BOTTOM, y),
    y + CHUNK_SIZE - 1,
    [],
    -1,
    readerOf(chunkX * CHUNK_SIZE, y, chunkZ * CHUNK_SIZE),
  );
  made.forEach((mesh) => (mesh.userData.section = number));
  addMeshes(key, made);
}

/** The groups that are shown now. */
let shown = new Set();

function buildRooms(key, groups) {
  const { chunkX, chunkZ, near, built } = indoorChunks.get(key);
  for (const room of near) {
    if (groups.has(room.group) && !built.has(room.group)) {
      built.add(room.group);
      addMeshes(key, meshBlocks(chunkX, chunkZ, room.y0 - 1, room.y1 + 1, near, room.group));
    }
  }
}

/** Match a chunk to `shown`: hide the other groups, and shade the rooms that are hidden or not built yet. */
function showOrHide(key) {
  const entry = indoorChunks.get(key);
  const { chunkX, chunkZ, rooms, built } = entry;
  const isOpen = (group) => shown.has(group) && built.has(group);
  for (const mesh of chunkMeshes.get(key)) {
    const { group } = mesh.userData;
    if (group >= 0) {
      mesh.visible = isOpen(group);
    }
  }
  const hidden = rooms.filter(({ group }) => !isOpen(group));
  const shaded = hidden.map(({ group }) => group).join();
  if (shaded === entry.shaded) {
    return;
  }
  entry.shaded = shaded;
  const meshes = chunkMeshes.get(key);
  const old = meshes.findIndex((mesh) => mesh.userData.k === 's');
  if (old >= 0) {
    scene.remove(meshes[old]);
    meshes[old].geometry.dispose();
    meshes.splice(old, 1);
  }
  const bucket = emptyBucket();
  hidden.forEach((room) => addShade(bucket, chunkX, chunkZ, room));
  if (bucket.indices.length) {
    addMeshes(key, [bucketToMesh(bucket, 's', -1)]);
  }
}

const ROOM_BUDGET_MS = 6;

/** Every frame: show the indoor spaces around `view`, building a few of the missing ones, nearest first. */
export function updateRooms(view) {
  if (!indoorChunks.size) {
    return;
  }
  const wanted = shownGroups(view);
  const changed = wanted.size !== shown.size || [...wanted].some((group) => !shown.has(group));
  shown = wanted;
  const waiting = [];
  for (const [key, { chunkX, chunkZ, near, built }] of indoorChunks) {
    if (near.some(({ group }) => shown.has(group) && !built.has(group))) {
      const distance = Math.hypot((chunkX + 0.5) * CHUNK_SIZE - view.x, (chunkZ + 0.5) * CHUNK_SIZE - view.z);
      waiting.push([distance, key]);
    }
  }
  waiting.sort((a, b) => a[0] - b[0]);
  const started = performance.now();
  for (const [, key] of waiting) {
    buildRooms(key, shown);
    showOrHide(key);
    if (performance.now() - started > ROOM_BUDGET_MS) {
      break;
    }
  }
  if (changed) {
    [...indoorChunks.keys()].forEach(showOrHide);
  }
}

/** How far the player can see, in chunks. */
export const VIEW_CHUNKS = 8;
const FRAME_BUDGET_MS = 7;

/** The chunk around which findFarChunks() looked last. */
let centreChunk = '';

/** Mark the chunks of far land dirty that came into view, each time the viewer enters another chunk. */
function findFarChunks(x, z) {
  const [cx, cz] = [Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];
  if (LAND_FROM === 0 || centreChunk === cx + ',' + cz) {
    return;
  }
  centreChunk = cx + ',' + cz;
  const reach = VIEW_CHUNKS + 1;
  for (let a = cx - reach; a <= cx + reach; a++) {
    for (let b = cz - reach; b <= cz + reach; b++) {
      const [left, front] = [a * CHUNK_SIZE, b * CHUNK_SIZE];
      if (inWorld(left, 0, front) && !inMiddle(left, front) && !chunkMeshes.has(a + ',' + b)) {
        dirtyChunks.add(a + ',' + b);
      }
    }
  }
}

/**
 * Mesh up to `limit` dirty chunks near (x, z), and as many sections, nearest first, and forget chunks that are far away.
 * Stops early when it has used its share of the frame, but always builds at least one.
 */
export function rebuildDirtyChunks(limit, x, z, y = 0) {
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
  findFarChunks(x, z);
  rebuildChunks(limit, distanceOf);
  rebuildSections(limit, distanceOf, y, x >= POCKET_X);
}

function rebuildChunks(limit, distanceOf) {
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
    if (inWorld(chunkX * CHUNK_SIZE, 0, chunkZ * CHUNK_SIZE)) {
      buildChunk(chunkX, chunkZ);
    }
    if (performance.now() - started > FRAME_BUDGET_MS && limit < 30) {
      break;
    }
  }
}

/** How far away caves are drawn, in chunks. The fog hides the rest. */
const CAVE_CHUNKS = 6.5;

function rebuildSections(limit, distanceOf, y, isCaves) {
  if (!dirtySections.size) {
    return;
  }
  const waiting = [];
  for (const name of dirtySections) {
    const comma = name.lastIndexOf(',');
    const [key, number] = [name.slice(0, comma), +name.slice(comma + 1)];
    if (chunkMeshes.has(key)) {
      const distance = Math.hypot(distanceOf(key), number + 0.5 - y / CHUNK_SIZE);
      // In a private dimension there are caves below everything. They wait until somebody is close.
      if (!isCaves || distance < CAVE_CHUNKS) {
        waiting.push([distance, key, number]);
      }
    } else {
      // Building the chunk brings it back.
      dirtySections.delete(name);
    }
  }
  waiting.sort((a, b) => a[0] - b[0]);
  const started = performance.now();
  for (const [, key, number] of waiting.slice(0, limit)) {
    dirtySections.delete(key + ',' + number);
    buildSection(key, number);
    if (performance.now() - started > FRAME_BUDGET_MS && limit < 30) {
      break;
    }
  }
}
