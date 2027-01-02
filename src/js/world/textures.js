/*
 * Block textures.
 *
 * What: paints block faces, and keeps the ones in use in two texture atlases, one per graphics mode.
 * How: paintFace() draws one face at any size. It samples the block's surface pattern
 *   (relief-patterns.js) at every pixel, lights it from the top left using the height differences, and
 *   then adds the flat sign, if any (tile-patterns.js). The atlases are 32 x 32 tiles: 16 px tiles for the pixel look,
 *   64 px for the realistic look. There are over 2,000 blocks, so tiles are handed out only when a
 *   block is first drawn in the world: tilesFor(id) returns [side tile, top tile]. Only the atlas of the graphics mode
 *   in use is painted. useAtlas() paints the other one when somebody switches.
 * Exports: TILES_PER_ROW, atlasTextures, useAtlas, tilesFor, forgetBlockTexture, resetTiles, paintFace.
 * Careful: 1024 tiles is room for at least 512 different blocks in one world. When they run out, further
 *   blocks reuse the first tile. resetTiles() runs whenever a world loads, and every chunk must be
 *   rebuilt after it. Call forgetBlockTexture() when a block id gets a new meaning.
 */
import { makeCanvas, shade } from '../core/utils.js';
import { BLOCKS } from '../data/blocks.js';
import { PATTERNS } from './tile-patterns.js';
import { RELIEF, makeSampler } from './relief-patterns.js';

export const TILES_PER_ROW = 32;
const MAX_TILES = TILES_PER_ROW * TILES_PER_ROW;
const TILE_SIZES = [16, 64];

/** Only the atlas of the mode in use has its full size. The realistic one alone takes 16 MB, twice. */
const atlasCanvases = TILE_SIZES.map(() => makeCanvas(1));
const atlasContexts = atlasCanvases.map((canvas) => canvas.getContext('2d'));
/** The mode in use, or -1 before the first one is chosen. */
let atlasMode = -1;

export const atlasTextures = atlasCanvases.map((canvas, mode) => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = mode ? THREE.LinearFilter : THREE.NearestFilter;
  texture.minFilter = mode ? THREE.LinearFilter : THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.encoding = THREE.sRGBEncoding;
  return texture;
});

/** Surface drawn underneath a flat sign. */
const SIGN_BASE = {
  door: 'vplank',
  chest: 'wideplank',
  goldchest: 'wideplank',
  crafttable: 'wideplank',
  rainbow: 'wool',
  stripe: 'smooth',
  frame: 'smooth',
};

const parseHex = (hex) => {
  const number = parseInt(hex.slice(1), 16);
  return [number >> 16, (number >> 8) & 255, number & 255];
};

function paintSurface(context, size, block, face, color, seed) {
  const relief = RELIEF[block.pat] || RELIEF[SIGN_BASE[block.pat]] || RELIEF.smooth;
  const sampler = makeSampler(seed, block, face);
  const heights = new Float32Array(size * size);
  const image = context.createImageData(size, size);
  const base = parseHex(color);
  const pixels = image.data;
  const tones = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const sample = relief((x + 0.5) / size, (y + 0.5) / size, sampler);
      heights[i] = sample.h;
      tones[i] = sample.tone;
      const rgb = sample.hex ? parseHex(sample.hex) : base;
      pixels[i * 4] = rgb[0];
      pixels[i * 4 + 1] = rgb[1];
      pixels[i * 4 + 2] = rgb[2];
      pixels[i * 4 + 3] = sample.hole ? 0 : 255;
    }
  }
  const reach = size > 16 ? 2 : 1;
  const strength = block.glow ? 0.1 : 0.26;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const left = heights[y * size + ((x - reach + size) % size)];
      const above = heights[((y - reach + size) % size) * size + x];
      const light = Math.max(-0.4, Math.min(0.4, (heights[i] * 2 - left - above) * strength));
      const amount = tones[i] + light;
      for (let channel = 0; channel < 3; channel++) {
        const value = pixels[i * 4 + channel];
        pixels[i * 4 + channel] = amount < 0 ? value * (1 + amount) : value + (255 - value) * amount * 0.8;
      }
    }
  }
  return image;
}

function paintBars(rect, color) {
  for (let x = 1; x < 16; x += 4) {
    rect(x, 0, 2, 16, color);
    rect(x, 0, 1, 16, shade(color, 0.3));
  }
  rect(0, 0, 16, 2, shade(color, -0.3));
  rect(0, 14, 16, 2, shade(color, -0.3));
}

/** Draw one face (0 side, 1 top) of block `id` with its corner at (left, top). */
export function paintFace(context, left, top, size, id, face) {
  const block = BLOCKS[id];
  const color = face === 1 && block.top ? block.top : block.c;
  const unit = size / 16;
  const rect = (x, y, width, height, fill) => {
    context.fillStyle = fill;
    context.fillRect(left + x * unit, top + y * unit, width * unit, height * unit);
  };
  if (block.pat === 'bars') {
    context.clearRect(left, top, size, size);
    paintBars(rect, color);
    return;
  }
  context.putImageData(paintSurface(context, size, block, face, color, id * 2 + face), left, top);
  const painter = PATTERNS[block.pat];
  if (painter) {
    context.save();
    context.beginPath();
    context.rect(left, top, size, size);
    context.clip();
    painter({ rect, dark: shade(color, -0.32), light: shade(color, 0.4), block, face });
    context.restore();
  }
}

/** block id -> [side tile, top tile] */
let tileMap = new Map();
/** Tile -> [block id, face]. */
let painted = [];

/** Patterns whose top differs from their sides even when the colour is the same. */
const DIFFERENT_TOP = new Set(['turf', 'log', 'beam', 'pillar', 'books', 'register', 'bell']);

function paintTile(tile, id, face) {
  const size = TILE_SIZES[atlasMode];
  const left = (tile % TILES_PER_ROW) * size;
  const top = Math.floor(tile / TILES_PER_ROW) * size;
  paintFace(atlasContexts[atlasMode], left, top, size, id, face);
  atlasTextures[atlasMode].needsUpdate = true;
}

/** Give the atlas of this graphics mode its size and paint the tiles in use, and empty the other one. */
export function useAtlas(mode) {
  if (mode === atlasMode) {
    return;
  }
  atlasMode = mode;
  atlasCanvases.forEach((canvas, i) => {
    // three.js can't change the size of a texture that the graphics card has, so that one has to go first.
    atlasTextures[i].dispose();
    canvas.width = canvas.height = i === mode ? TILE_SIZES[i] * TILES_PER_ROW : 1;
  });
  painted.forEach(([id, face], tile) => paintTile(tile, id, face));
}

function paintNewTile(id, face) {
  if (painted.length >= MAX_TILES) {
    return 0;
  }
  const tile = painted.push([id, face]) - 1;
  if (atlasMode >= 0) {
    paintTile(tile, id, face);
  }
  return tile;
}

export function tilesFor(id) {
  let tiles = tileMap.get(id);
  if (!tiles) {
    const block = BLOCKS[id];
    const side = paintNewTile(id, 0);
    tiles = [side, block.top || DIFFERENT_TOP.has(block.pat) ? paintNewTile(id, 1) : side];
    tileMap.set(id, tiles);
  }
  return tiles;
}

export const forgetBlockTexture = (id) => tileMap.delete(id);

export function resetTiles() {
  tileMap = new Map();
  painted = [];
}
