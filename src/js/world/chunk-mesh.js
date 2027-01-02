/*
 * The memory side of chunk meshes.
 *
 * What: collects the faces of a chunk and makes a mesh of them that takes as little memory as possible.
 * How: a corner is 14 whole numbers of 16 bits in one list (place, normal, place in the atlas, brightness) instead
 *   of 11 decimal ones of 32 bits in four. They come in twos and fours, and the biggest counts as 1, because other
 *   kinds are turned into something bigger again by many graphics cards. Places are counted in steps of 1/400 block from the first cell of the
 *   mesh, which is exact for everything in BLOCKS, and the mesh is scaled back. All meshes share one index, because
 *   every face is the same two triangles. Once the graphics card has a mesh, the copy in the page is thrown away.
 * Exports: newBucket, pushFace, toMesh, releaseMesh.
 * Careful: a mesh may be at most 81 blocks high and wide, or its places don't fit in 16 bits. newBucket(name) uses the
 *   same memory every time: call toMesh() before you ask for a bucket with that name again. Remove meshes with
 *   releaseMesh(), which keeps the shared index. After the graphics card was lost the meshes have to be built again
 *   (world/chunks.js), because nothing here remembers them.
 */
const STEPS = 400;
/** The biggest number in 16 bits, which the graphics card reads as 1. */
const ONE = 32767;
/** Numbers for one corner: x, y, z, -, normal x, y, z, -, u, v, red, green, blue, 1. */
const STRIDE = 14;
const PER_FACE = STRIDE * 4;

const buckets = {};

/** An empty list of faces. */
export function newBucket(name) {
  const bucket = (buckets[name] ??= { numbers: new Int16Array(PER_FACE * 1024), faces: 0 });
  bucket.faces = 0;
  return bucket;
}

/**
 * Add one face. corners are four [0 or 1, 0 or 1, 0 or 1], stretched to `box` if there is one; x, y, z is the cell,
 * counted from the first cell of the mesh; (u, v) is the corner of its tile.
 */
export function pushFace(
  bucket,
  { corners, normal, box, heightScale = 1, x, y, z, u = 0, v = 0, tileSpan = 0, brightness = 1 },
) {
  let i = bucket.faces * PER_FACE;
  if (i === bucket.numbers.length) {
    const more = new Int16Array(i * 2);
    more.set(bucket.numbers);
    bucket.numbers = more;
  }
  const { numbers } = bucket;
  const light = Math.round(brightness * ONE);
  for (let corner = 0; corner < 4; corner++) {
    const [a, b, c] = corners[corner];
    const [px, py, pz] = box ? [a ? box[3] : box[0], b ? box[4] : box[1], c ? box[5] : box[2]] : [a, b, c];
    numbers[i] = Math.round((x + px) * STEPS);
    numbers[i + 1] = Math.round((y + py * heightScale) * STEPS);
    numbers[i + 2] = Math.round((z + pz) * STEPS);
    numbers[i + 4] = normal[0] * ONE;
    numbers[i + 5] = normal[1] * ONE;
    numbers[i + 6] = normal[2] * ONE;
    numbers[i + 8] = Math.round((u + (corner === 1 || corner === 2 ? tileSpan : 0)) * ONE);
    numbers[i + 9] = Math.round((v + (corner > 1 ? tileSpan : 0)) * ONE);
    numbers[i + 10] = light;
    numbers[i + 11] = light;
    numbers[i + 12] = light;
    numbers[i + 13] = ONE;
    i += STRIDE;
  }
  bucket.faces++;
}

function makeIndex(List, faces) {
  const list = new List(faces * 6);
  for (let face = 0; face < faces; face++) {
    const first = face * 4;
    list.set([first, first + 1, first + 2, first, first + 2, first + 3], face * 6);
  }
  return new THREE.BufferAttribute(list, 1);
}

/** As many faces as numbers of 16 bits can count the corners of. */
const SMALL = 16384;
const smallIndex = makeIndex(Uint16Array, SMALL);
/** For the few meshes with more faces. Made when one comes along. */
let bigIndex = null;

function indexFor(faces) {
  if (faces <= SMALL) {
    return smallIndex;
  }
  if (!bigIndex || bigIndex.count < faces * 6) {
    bigIndex = makeIndex(Uint32Array, faces * 2);
  }
  return bigIndex;
}

function forget() {
  this.array = null;
}

/** A mesh of everything in the bucket. `base` is [x, y, z] of its first cell. */
export function toMesh(bucket, material, base) {
  const buffer = new THREE.InterleavedBuffer(bucket.numbers.slice(0, bucket.faces * PER_FACE), STRIDE);
  const part = (size, offset) => new THREE.InterleavedBufferAttribute(buffer, size, offset, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', part(4, 0));
  geometry.setAttribute('normal', part(4, 4));
  geometry.setAttribute('uv', part(2, 8));
  geometry.setAttribute('color', part(4, 10));
  geometry.setIndex(indexFor(bucket.faces));
  geometry.setDrawRange(0, bucket.faces * 6);
  // Now, because the places are gone once it has been drawn.
  geometry.computeBoundingSphere();
  buffer.onUpload(forget);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.fromArray(base);
  mesh.scale.setScalar(ONE / STEPS);
  return mesh;
}

/** Give back the memory of a mesh that is not in the scene any more. */
export function releaseMesh({ geometry }) {
  // dispose() would throw away the index, which the other meshes still need.
  geometry.setIndex(null);
  geometry.dispose();
}
