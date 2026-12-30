/*
 * What somebody looks like who turned into their own domain.
 *
 * What: a person made of what the domain is made of, in a swirl: snow and ice for a Frost Realm, leaves and petals for
 *   a Plant Domain, dark and glowing Gloomroot for a Gloom Domain. Small pieces of both whirl around them.
 * How: buildDomainBody(kind) takes the ordinary person model and gives its parts pictures painted here: a spiral for the
 *   body (bands around it in realistic graphics) and stripes that wind around arms and legs. The pictures are made of the two blocks in LOOKS and painted once
 *   for each kind and graphics mode. What glows as a block is given an emissive picture, so that it glows here too.
 *   whirlAround() turns the pieces every frame.
 * Exports: buildDomainBody, whirlAround, limbMaterial, pieceMaterial.
 * Careful: the materials are shared and stay, so never dispose of them with a model. player/domain-body.js decides who
 *   looks like this; friends learn it from presence field c.
 */
import { makeCanvas } from '../core/utils.js';
import { S } from '../core/state.js';
import { BLOCKS, GLOOMGLOW, GLOOMROOT, LIVEHEDGE, PETALS, REALMICE, SNOW } from '../data/blocks.js';
import { paintFace } from '../world/textures.js';
import { cubeGeometry } from './models.js';
import { buildPersonModel } from './person-model.js';

/** kind of domain -> its two blocks, and the colour of the eyes. */
const LOOKS = {
  frost: { blocks: [SNOW, REALMICE], eyes: '#2c6f86' },
  garden: { blocks: [LIVEHEDGE, PETALS], eyes: '#ffd75e' },
  gloom: { blocks: [GLOOMROOT, GLOOMGLOW], eyes: '#ffb84a' },
};
const PIECES = 14;
/** Blocks shown from one side of a picture to the other. */
const TILES = 2;

/** Which of the two blocks is at u, v (0 to 1)? */
const PATTERNS = {
  swirl(u, v) {
    const [x, y] = [u - 0.5, v - 0.5];
    const turn = Math.atan2(y, x) / (Math.PI * 2) + Math.hypot(x, y) * 2.2;
    return (((turn * 2) % 1) + 1) % 1 < 0.5 ? 1 : 0;
  },
  // A whole number of stripes from side to side, so that they go on around the corner.
  stripes: (u, v) => ((u + v * 3) % 1 < 0.45 ? 1 : 0),
  // The parts of realistic graphics are round, where a spiral would be cut to pieces.
  winding: (u, v) => ((u * 3 + v * 2) % 1 < 0.5 ? 1 : 0),
  first: () => 0,
  second: () => 1,
};

const materials = new Map();

function textureOf(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.magFilter = S.gfx ? THREE.LinearFilter : THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

function material(kind, pattern) {
  const key = `${kind}/${pattern}/${S.gfx}`;
  if (!materials.has(key)) {
    const tile = S.gfx ? 64 : 16;
    const size = tile * TILES;
    const { blocks } = LOOKS[kind];
    const pictures = blocks.map((block) => {
      const context = makeCanvas(size).getContext('2d');
      for (let i = 0; i < TILES * TILES; i++) {
        paintFace(context, (i % TILES) * tile, Math.floor(i / TILES) * tile, tile, block, 0);
      }
      return context.getImageData(0, 0, size, size).data;
    });
    const canvas = makeCanvas(size);
    const glow = makeCanvas(size);
    const [colors, lights] = [canvas, glow].map((one) => one.getContext('2d').createImageData(size, size));
    for (let i = 0; i < size * size; i++) {
      const which = PATTERNS[pattern](((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size);
      for (let part = 0; part < 3; part++) {
        const value = pictures[which][i * 4 + part];
        colors.data[i * 4 + part] = value;
        lights.data[i * 4 + part] = BLOCKS[blocks[which]].glow ? value : 0;
      }
      colors.data[i * 4 + 3] = 255;
      lights.data[i * 4 + 3] = 255;
    }
    canvas.getContext('2d').putImageData(colors, 0, 0);
    glow.getContext('2d').putImageData(lights, 0, 0);
    materials.set(
      key,
      new THREE.MeshLambertMaterial({
        map: textureOf(canvas),
        ...(blocks.some((block) => BLOCKS[block].glow)
          ? { emissive: new THREE.Color('#ffffff'), emissiveMap: textureOf(glow) }
          : {}),
      }),
    );
  }
  return materials.get(key);
}

/** For the arm that you see yourself (player/hand.js). */
export const limbMaterial = (kind) => material(kind, 'stripes');

/** What glows or shines in this kind of domain, for entities/root-trail.js. */
export const pieceMaterial = (kind) => material(kind, 'second');

export function buildDomainBody(kind) {
  const look = LOOKS[kind];
  const group = buildPersonModel('#ffffff', undefined, look.eyes);
  const limbs = group.userData.legs;
  const body = S.gfx ? 'winding' : 'swirl';
  group.traverse((part) => {
    if (part.isMesh && !part.userData.eye) {
      part.material = material(kind, limbs.includes(part.parent) ? 'stripes' : body);
    }
  });
  const whirl = new THREE.Group();
  for (let i = 0; i < PIECES; i++) {
    const piece = new THREE.Mesh(cubeGeometry, material(kind, i % 2 ? 'second' : 'first'));
    piece.scale.setScalar(0.07 + (i % 3) * 0.025);
    whirl.add(piece);
  }
  group.add(whirl);
  group.userData.whirl = whirl;
  return group;
}

/** Every frame: the pieces climb around the body in two spirals. Does nothing for other models. */
export function whirlAround(group, clock) {
  group.userData.whirl?.children.forEach((piece, i) => {
    const climb = (i / PIECES + clock * 0.14) % 1;
    const angle = climb * Math.PI * 4 + (i % 2) * Math.PI + clock * 1.2;
    const out = 0.62 + 0.16 * Math.sin(climb * Math.PI);
    piece.position.set(Math.sin(angle) * out, climb * 2, Math.cos(angle) * out);
    piece.rotation.set(clock + i, clock * 1.3 + i, 0);
  });
}
